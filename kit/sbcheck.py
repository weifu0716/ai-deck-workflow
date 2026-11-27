"""分鏡檢查：排版前先把分鏡（storyboard.md）的格式與節奏規則檢查一遍。格式見 storyboard_spec.md。

用法：python sbcheck.py <storyboard.md>（Windows 用 py -3）
✗＝一定要改才能交審；△＝提醒。
"""
import json, os, re, sys
sys.stdout.reconfigure(encoding="utf-8", line_buffering=True)

KIT = os.path.dirname(os.path.abspath(__file__))
L = json.load(open(os.path.join(KIT, "layouts.json"), encoding="utf-8"))["types"]
NO_UNIT = {"cover", "back", "chapter", "summary"}
FIELDS = ["記住一句", "畫面", "圖解", "插圖／圖示", "備忘稿", "來源"]

src = open(sys.argv[1], encoding="utf-8").read()
heads = list(re.finditer(r"^## P(\d+)｜([^｜\n]*)｜([a-z]+(?:/[a-z]+)?)｜(深|淺)\s*$", src, re.M))
bad_heads = [l for l in re.findall(r"^## P.*$", src, re.M) if not re.match(r"^## P(\d+)｜([^｜\n]*)｜([a-z]+(?:/[a-z]+)?)｜(深|淺)\s*$", l)]
E, W, pages = [], [], []
for h in bad_heads:
    E.append(f"標題列格式不對：{h}（要 ## P012｜1-4｜diagram/flow｜淺）")

for i, m in enumerate(heads):
    body = src[m.end(): heads[i + 1].start() if i + 1 < len(heads) else len(src)]
    no, unit, kind, tone = int(m[1]), m[2].strip(), m[3], m[4]
    typ, _, chart = kind.partition("/")
    tag = f"P{no:03d}"
    p = {"no": no, "unit": unit, "type": typ, "chart": chart, "tone": tone}
    pages.append(p)
    f = {}
    for name in FIELDS + ["講", "補充", "出處"]:
        top = name in FIELDS  # 頂層欄位吃到下一個頂層「- 」為止（含縮排子項）；講／補充／出處吃到下一個子項
        mm = re.search(rf"^\s*- {re.escape(name)}：(.*?)(?=^- |\Z)" if top else rf"^\s*- {re.escape(name)}：(.*?)(?=^\s*- |\Z)", body, re.M | re.S)
        f[name] = mm[1].strip() if mm else None
    for name in FIELDS + ["講", "出處"]:
        if f[name] is None:
            E.append(f"{tag}：少了「{name}」欄")
    if typ not in L:
        E.append(f"{tag}：頁型 {typ} 不在頁型庫（{'/'.join(L)}）"); continue
    if "charts" in L[typ] and chart not in L[typ]["charts"]:
        E.append(f"{tag}：圖解頁要寫種類 diagram/{'|'.join(L[typ]['charts'])}")
    if typ not in NO_UNIT and not unit:
        E.append(f"{tag}：{typ} 頁要寫單元號")
    one = f["記住一句"] or ""
    if not one:
        E.append(f"{tag}：「記住一句」是空的（這頁只讓人記住的那句）")
    elif len(one) > 24:
        W.append(f"{tag}：「記住一句」{len(one)} 字，超過 24 字放不進一行標題")
    if f["畫面"] is not None and not f["畫面"].strip():
        E.append(f"{tag}：「畫面」欄是空的")
    if f["畫面"] and re.search(r"\[\d{1,2}:\d{2}", f["畫面"]):
        E.append(f"{tag}：畫面欄出現時間碼 → 時間碼只放備忘稿出處")
    if typ == "diagram":
        g = f["圖解"] or ""
        if not g or g.startswith("無"):
            E.append(f"{tag}：圖解頁的「圖解」欄要寫形狀＋①②③")
        elif not re.search(r"[①1].*[②2]", g):
            W.append(f"{tag}：圖解欄沒看到 ①② 編號（圖上編號要跟解讀欄對應）")
        if "所以呢" not in (f["畫面"] or ""):
            W.append(f"{tag}：圖解頁畫面欄沒寫「所以呢」那一句")
    if typ == "case" and (not f["插圖／圖示"] or f["插圖／圖示"].startswith("無")):
        E.append(f"{tag}：案例頁一定要有物件插圖（寫清楚畫什麼）")
    say = f["講"] or ""
    n = len(re.findall(r"[。！？]", say))
    if say and n < 3 and typ not in ("cover", "back"):
        E.append(f"{tag}：備忘稿「講」只有 {n} 句（要 3～6 句口語）")
    elif n > 6:
        W.append(f"{tag}：備忘稿「講」{n} 句，多的移到補充")
    if not (f["來源"] or "").strip():
        E.append(f"{tag}：來源是空的（寫原稿檔名＋段落；沒有原稿就寫「口述」，審稿要回去對）")

# ---- 整份節奏 ----
for a, b in zip(pages, pages[1:]):
    if b["no"] != a["no"] + 1:
        W.append(f"頁號不連續：P{a['no']:03d} → P{b['no']:03d}")
for i in range(2, len(pages)):
    t = [pages[j]["type"] for j in (i - 2, i - 1, i)]
    if len(set(t)) == 1:
        E.append(f"P{pages[i-2]['no']:03d}～P{pages[i]['no']:03d} 連續 3 頁都是 {t[0]}")
    tn = [pages[j]["tone"] for j in (i - 2, i - 1, i)]
    if len(set(tn)) == 1:
        W.append(f"P{pages[i-2]['no']:03d}～P{pages[i]['no']:03d} 連續 3 頁都是{tn[0]}底")
cnt = {}
for p in pages:
    if p["type"] not in NO_UNIT and p["unit"]:
        cnt[p["unit"]] = cnt.get(p["unit"], 0) + 1
for u, c in cnt.items():
    if c < 2:
        E.append(f"單元 {u} 只有 {c} 頁（每個單元至少 2 頁）")
for i, p in enumerate(pages):
    if p["type"] == "chapter" and i + 1 < len(pages) and pages[i + 1]["type"] in ("summary", "chapter"):
        E.append(f"P{p['no']:03d} 章節扉頁後面直接接 {pages[i+1]['type']}")

dist = {}
for p in pages:
    dist[p["type"]] = dist.get(p["type"], 0) + 1
print(f"共 {len(pages)} 頁　" + "　".join(f"{k} {v}（{v * 100 // max(len(pages), 1)}%）" for k, v in sorted(dist.items(), key=lambda x: -x[1])))
if len(pages) >= 20 and dist.get("diagram", 0) / len(pages) > 0.5:
    W.append("圖解頁超過一半：整份會很像，穿插觀念／引言／數字／案例／對照頁")
for e in E: print("✗", e)
for w in W: print("△", w)
print(f"結果：✗ {len(E)}　△ {len(W)}　{'可以交審' if not E else '先改完 ✗ 再交'}")
sys.exit(1 if E else 0)
