"""ai-deck-workflow kit：組裝 → 逐頁截圖 → 用截圖組 PDF → PowerPoint 圖片版（講者備忘稿寫進 notes）→ 縮圖總覽 → qc。

用法（Windows 用 py -3，Mac／Linux 用 python3；需要 PyMuPDF、python-pptx、Pillow，以及 Node＋playwright）：
  python build.py <專案資料夾>                 全部做完（含 qc、contact）
  python build.py <專案資料夾> --only 012,013  只截這幾頁到 out/preview/，不出 PDF／PPTX（改版時用）
  其他旗標：--scale 1.5（截圖倍率）  --jpeg 90（PDF／PPTX 內圖片品質，0＝用 PNG）  --no-qc  --final（qc 嚴格：插圖佔位也算錯）

不用瀏覽器列印：PDF 每頁就是一張 1920×1080 的截圖，PPTX 每頁一張滿版圖。
備忘稿來源：notes/<頁檔名>.json，欄位 say（講的話）、detail（補充，字串或陣列）、source（出處）。
"""
import io, json, os, shutil, subprocess, sys
sys.stdout.reconfigure(encoding="utf-8", line_buffering=True)

KIT = os.path.dirname(os.path.abspath(__file__))
NODE = shutil.which("node") or "node"


def opt(args, k, default=None):
    return args[args.index(k) + 1] if k in args else default


def note_text(proj, pid):
    p = os.path.join(proj, "notes", pid + ".json")
    if not os.path.exists(p):
        return ""
    n = json.load(open(p, encoding="utf-8"))
    say = n.get("say", "").strip()
    det = n.get("detail", "")
    det = "\n".join("・" + d.lstrip("・") for d in det) if isinstance(det, list) else det.strip()
    src = n.get("source", "").strip()
    parts = []
    if say: parts.append("【這頁要講的話】\n" + say)
    if det: parts.append("【補充細節】\n" + det)
    if src: parts.append("【出處】" + src)
    return "\n\n".join(parts)


def image_bytes(png, q):
    if not q:
        return open(png, "rb").read()
    from PIL import Image
    buf = io.BytesIO()
    Image.open(png).convert("RGB").save(buf, "JPEG", quality=q, optimize=True, subsampling=0)
    return buf.getvalue()


def main():
    args = sys.argv[1:]
    if not args or args[0].startswith("-"):
        print(__doc__); sys.exit(1)
    proj = os.path.abspath(args[0])
    only = opt(args, "--only")
    scale = opt(args, "--scale", "1.5")
    q = int(opt(args, "--jpeg", "90"))

    cmd = [NODE, os.path.join(KIT, "shoot.mjs"), proj, "--scale", scale] + (["--only", only] if only else [])
    r = subprocess.run(cmd)
    if r.returncode not in (0,):
        print("⚠ 截圖階段有 pageerror／資源載入失敗，先修再出檔"); sys.exit(r.returncode)
    if only:
        subprocess.run([NODE, os.path.join(KIT, "qc.mjs"), proj, "--only", only])
        print("預覽圖在", os.path.join(proj, "out", "preview")); return

    import fitz
    from pptx import Presentation
    from pptx.util import Emu
    man = json.load(open(os.path.join(proj, "out", "manifest.json"), encoding="utf-8"))
    name = man.get("output") or os.path.basename(proj)
    out = os.path.join(proj, "out")

    pdf = fitz.open()
    prs = Presentation()
    prs.slide_width, prs.slide_height = Emu(12192000), Emu(6858000)  # 16:9 13.333×7.5 in
    blank = prs.slide_layouts[6]
    empty_notes = []
    for p in man["pages"]:
        data = image_bytes(p["shot"], q)
        page = pdf.new_page(width=1920, height=1080)
        page.insert_image(page.rect, stream=data)
        s = prs.slides.add_slide(blank)
        s.shapes.add_picture(io.BytesIO(data), 0, 0, prs.slide_width, prs.slide_height)
        t = note_text(proj, p["id"])
        if not t and p.get("type") != "ref": empty_notes.append(p["id"])
        s.notes_slide.notes_text_frame.text = t
    pdf_path = os.path.join(out, name + ".pdf")
    pptx_path = os.path.join(out, name + "_圖片版.pptx")
    pdf.set_metadata({"title": man.get("title") or name})
    pdf.save(pdf_path, deflate=True, garbage=3)
    prs.save(pptx_path)
    mb = lambda f: f"{os.path.getsize(f) / 1048576:.1f} MB"
    print(f"PDF  {pdf_path}（{len(man['pages'])} 頁，{mb(pdf_path)}）")
    print(f"PPTX {pptx_path}（{mb(pptx_path)}）")
    if empty_notes: print("⚠ 沒有備忘稿：", ", ".join(empty_notes))

    py = sys.executable
    subprocess.run([py, os.path.join(KIT, "contact.py"), proj])
    if "--no-qc" not in args:
        r = subprocess.run([NODE, os.path.join(KIT, "qc.mjs"), proj] + (["--final"] if "--final" in args else []))
        sys.exit(r.returncode)


if __name__ == "__main__":
    main()
