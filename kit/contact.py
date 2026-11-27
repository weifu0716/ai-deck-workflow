"""縮圖總覽：把 out/shots 拼成一張張總覽圖，給人（或 AI）目視整份節奏（深淺交錯、頁型變化、留白）。

用法：python contact.py <專案資料夾> [--cols 5] [--rows 6]
輸出：out/contact_01.png、contact_02.png…（每張 cols×rows 頁，每格下方標 頁碼｜頁型｜單元）
"""
import json, os, sys
sys.stdout.reconfigure(encoding="utf-8", line_buffering=True)
from PIL import Image, ImageDraw, ImageFont

args = sys.argv[1:]
proj = os.path.abspath(args[0]) if args else os.getcwd()
cols = int(args[args.index("--cols") + 1]) if "--cols" in args else 5
rows = int(args[args.index("--rows") + 1]) if "--rows" in args else 6
# 傳專案資料夾（讀 <專案>/out/manifest.json）或直接傳含 manifest.json 的輸出資料夾（merge.py 用）
outdir = proj if os.path.exists(os.path.join(proj, "manifest.json")) else os.path.join(proj, "out")
man = json.load(open(os.path.join(outdir, "manifest.json"), encoding="utf-8"))
pages = man["pages"]

TW, TH, LAB, PAD = 384, 216, 40, 10
# 標籤字型：依序找系統裡有中文的字（Windows／Mac／Linux），都沒有就用 Pillow 內建字
WINFONTS = os.path.join(os.environ.get("WINDIR", r"C:\Windows"), "Fonts")
CANDIDATES = [os.path.join(WINFONTS, n) for n in ("msjhbd.ttc", "msjh.ttc", "NotoSansTC-VF.ttf", "mingliu.ttc")] + [
    "/System/Library/Fonts/PingFang.ttc", "/System/Library/Fonts/STHeiti Medium.ttc", "/Library/Fonts/Arial Unicode.ttf",
    "/usr/share/fonts/opentype/noto/NotoSansCJK-Bold.ttc", "/usr/share/fonts/noto-cjk/NotoSansCJK-Bold.ttc",
    "/usr/share/fonts/truetype/noto/NotoSansCJK-Bold.ttc"]
font = None
for f in CANDIDATES:
    if os.path.exists(f):
        try:
            font = ImageFont.truetype(f, 22); break
        except OSError:
            pass
font = font or ImageFont.load_default()

per = cols * rows
for no, start in enumerate(range(0, len(pages), per), 1):
    chunk = pages[start:start + per]
    r = (len(chunk) + cols - 1) // cols
    sheet = Image.new("RGB", (cols * (TW + PAD) + PAD, r * (TH + LAB + PAD) + PAD), (90, 90, 90))
    d = ImageDraw.Draw(sheet)
    for i, p in enumerate(chunk):
        x = PAD + (i % cols) * (TW + PAD); y = PAD + (i // cols) * (TH + LAB + PAD)
        im = Image.open(p["shot"]).convert("RGB").resize((TW, TH), Image.LANCZOS)
        sheet.paste(im, (x, y))
        kind = p["type"] + ("/" + p["chart"] if p.get("chart") else "")
        lab = f'P{p["no"]:03d}  {kind}  {p.get("unit") or ""}'
        d.rectangle([x, y + TH, x + TW, y + TH + LAB - 4], fill=(45, 45, 45) if p.get("tone") == "dark" else (238, 238, 238))
        d.text((x + 10, y + TH + 7), lab, font=font, fill=(255, 255, 255) if p.get("tone") == "dark" else (40, 40, 40))
    out = os.path.join(outdir, f"contact_{no:02d}.png")
    sheet.save(out)
    print("縮圖總覽", out)
