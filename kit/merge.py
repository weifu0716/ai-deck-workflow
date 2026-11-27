"""把好幾個子專案（例如一章一個資料夾）接成一份 PDF＋PowerPoint 圖片版，講者備忘稿一起帶。

設定檔（JSON，路徑都相對於設定檔所在的資料夾）：
  {
    "title": "整份簡報的標題",
    "output": "整份輸出的檔名（不含副檔名）",
    "out": "out",                      ← 合併結果放哪（可省，預設 out）
    "parts": ["ch01", "ch02-03", {"dir": "ch04", "prefix": "04_"}]
  }
  parts 照順序排；寫成物件時 prefix 可以只取那個子專案裡檔名開頭相同的頁。

用法（Windows 用 py -3，Mac／Linux 用 python3）：
  python kit/merge.py merge.json --set   依各子專案現在的頁數，寫好每個 deck.json 的 deckTotal／pageStart
                                          （頁碼和頁腳進度條才會跨章連續）→ 之後每個子專案要重 build 一次
  python kit/merge.py merge.json         合併（各子專案要先 build 過，有 out/manifest.json）
"""
import glob, io, json, os, sys
sys.stdout.reconfigure(encoding="utf-8", line_buffering=True); sys.stderr.reconfigure(encoding="utf-8")
KIT = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, KIT)
from build import note_text, image_bytes  # noqa: E402


def load_plan(cfg_path):
    cfg = json.load(open(cfg_path, encoding="utf-8"))
    base = os.path.dirname(os.path.abspath(cfg_path))
    plan = []
    for p in cfg["parts"]:
        d, pre = (p, None) if isinstance(p, str) else (p["dir"], p.get("prefix"))
        plan.append((os.path.join(base, d), pre))
    return cfg, base, plan


def count_pages(proj, pre):
    j_path = os.path.join(proj, "deck.json")
    j = json.load(open(j_path, encoding="utf-8")) if os.path.exists(j_path) else {}
    files = j.get("pages") or [os.path.basename(f)[:-5] for f in glob.glob(os.path.join(proj, "pages", "*.html"))]
    return len([f for f in files if not pre or f.startswith(pre)])


def set_numbers(plan):
    counts = [count_pages(d, pre) for d, pre in plan]
    total, start = sum(counts), 1
    for (d, pre), n in zip(plan, counts):
        p = os.path.join(d, "deck.json")
        j = json.load(open(p, encoding="utf-8")) if os.path.exists(p) else {}
        j["deckTotal"] = total
        if pre:
            ps = j.get("pageStart") if isinstance(j.get("pageStart"), dict) else {}
            ps[pre] = start
            j["pageStart"] = ps
        else:
            j["pageStart"] = start
        json.dump(j, open(p, "w", encoding="utf-8"), ensure_ascii=False, indent=1)
        print(f"{os.path.basename(d)}{'（' + pre + '）' if pre else ''}  {n} 頁  從第 {start} 頁起")
        start += n
    print(f"整份 {total} 頁。各子專案重 build 之後再跑一次（不加 --set）合併。")


def merge(cfg, base, plan):
    import fitz
    from pptx import Presentation
    from pptx.util import Emu
    pages = []
    for proj, pre in plan:
        mp = os.path.join(proj, "out", "manifest.json")
        if not os.path.exists(mp):
            sys.exit(f"✗ {proj} 還沒 build（找不到 out/manifest.json）")
        for p in json.load(open(mp, encoding="utf-8"))["pages"]:
            if pre and not p["file"].startswith(pre):
                continue
            pages.append((proj, p))
    print("總頁數", len(pages))
    name = cfg.get("output") or "merged"
    out = os.path.join(base, cfg.get("out", "out"))
    os.makedirs(os.path.join(out, "shots"), exist_ok=True)
    pdf, prs = fitz.open(), Presentation()
    prs.slide_width, prs.slide_height = Emu(12192000), Emu(6858000)
    blank, empty = prs.slide_layouts[6], []
    manifest = []
    for i, (proj, p) in enumerate(pages, 1):
        data = image_bytes(p["shot"], 90)
        shot = os.path.join(out, "shots", f"p{i:03d}.png")
        open(shot, "wb").write(open(p["shot"], "rb").read())
        pdf.new_page(width=1920, height=1080).insert_image(fitz.Rect(0, 0, 1920, 1080), stream=data)
        s = prs.slides.add_slide(blank)
        s.shapes.add_picture(io.BytesIO(data), 0, 0, prs.slide_width, prs.slide_height)
        t = note_text(proj, p["id"])
        if not t:
            empty.append(f"{i}:{p['id']}")
        s.notes_slide.notes_text_frame.text = t
        manifest.append({**p, "no": i, "shot": shot})
    json.dump({"title": cfg.get("title"), "output": name, "total": len(pages), "pages": manifest},
              open(os.path.join(out, "manifest.json"), "w", encoding="utf-8"), ensure_ascii=False, indent=1)
    pdf.set_metadata({"title": cfg.get("title") or name})
    pdf_path, pptx_path = os.path.join(out, name + ".pdf"), os.path.join(out, name + "_圖片版.pptx")
    pdf.save(pdf_path, deflate=True, garbage=3)
    prs.save(pptx_path)
    mb = lambda f: f"{os.path.getsize(f) / 1048576:.1f} MB"
    print("PDF ", pdf_path, mb(pdf_path))
    print("PPTX", pptx_path, mb(pptx_path))
    if empty:
        print("⚠ 沒有備忘稿：", ", ".join(empty))
    # 合併後的縮圖總覽：總控要從這裡逐頁看
    import subprocess
    subprocess.run([sys.executable, os.path.join(KIT, "contact.py"), out])


if __name__ == "__main__":
    a = sys.argv[1:]
    if not a or a[0].startswith("-"):
        print(__doc__); sys.exit(1)
    cfg, base, plan = load_plan(a[0])
    set_numbers(plan) if "--set" in a else merge(cfg, base, plan)
