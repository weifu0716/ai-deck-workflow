# kit：頁型庫＋一鍵出檔＋驗收工具

把一份簡報拆成「一頁一個 HTML 檔」，用現成頁型排版，再一鍵產出 **PDF＋PowerPoint 圖片版**（每頁一張滿版圖、講者備忘稿寫在 notes）。HTML 只是原稿，不做網頁導覽。

> 指令裡的 `python`：Windows 用 `py -3`，Mac／Linux 用 `python3`。下面都從 repo 根目錄執行。

---

## 先看這三個
1. **頁型總覽**：`docs/gallery_overview.png`（示範簡報 15 頁，每種頁型都有，用的是它自己的主題 `gallery/deck.css`）；自己 build 之後在 `kit/gallery/out/contact_01.png`，單頁大圖在 `out/shots/`
2. **變體與圖示清單**：`docs/templates_overview.png`（kit 中性預設主題；插圖佔位、章節扉頁照片版、單一數字頁、對照兩條、圖示列、觀念頁右欄三種變體、5 卡小結、34 個圖示）
3. **分鏡格式**：`storyboard_spec.md`＋範例 `storyboard_example.md`

## 流程
```
① 寫分鏡  <專案>/storyboard.md          → python kit/sbcheck.py <專案>/storyboard.md   ✗ 清零
② 審分鏡（一章一批）                       → 通過才排版
③ 排版    <專案>/pages/NNN_名字.html      ← 從 kit/gallery/pages 複製最像的那頁改字
          <專案>/notes/NNN_名字.json      ← 備忘稿（格式見 kit/templates/_note.json）
④ 改一頁看一頁  python kit/build.py <專案> --only 012,013   → out/preview/*.png＋該頁 qc
⑤ 整份    python kit/build.py <專案>      → 截圖→PDF→PPTX→縮圖總覽→qc
⑥ 目視    out/contact_*.png 看節奏，再逐頁看大圖；qc ✗ 清零、△ 逐條判斷
⑦ 交付前  python kit/build.py <專案> --final  （插圖佔位也算錯）
```
小份簡報可以跳過 ①②，直接從 ③ 開始。

## 專案資料夾長這樣
```
my-deck/
  deck.json          {"title": "...", "output": "輸出檔名", "pages": ["001_cover", ...]}（pages 省略＝照檔名排序）
  storyboard.md      分鏡（大份才需要）
  pages/001_cover.html  一個檔一頁，只放一個 <section class="slide ...">
  notes/001_cover.json  {"say": "...", "detail": ["...", "..."], "source": "..."}
  img/               這份自己的插圖（頁面裡寫 img/xxx.png）
  deck.css           （可選）這份專用的主題與小調整，build 會自動載入
  out/               build 產物：deck.html、shots/、PDF、PPTX、contact_*.png、qc_report.txt
```
頁面裡用 `@kit/` 開頭指 kit 資料夾。頁碼、頁腳進度條由 build 自動加，頁面只寫 `data-foot="單元名"`。

---

## 主題：從你的簡報靈魂推出來

`kit.css` 最上面的 `:root` 是主題變數。**預設主題是中性的**：白底、灰階、一個灰藍強調色——它只是讓版型能跑，不是設計，**不要直接拿預設交件**。每份簡報的主題變數都要從它自己的「靈魂三行」推出來（見 `skill/做簡報/references/設計心法.md`）。

| 變數 | 角色 | 中性預設 |
|---|---|---|
| `--ink` `--ink2` `--ink3` | 主色：深底的底色、淺底的文字色（由淺到深三階） | 炭灰藍 |
| `--accent` `--accentD` `--accentL` | 強調色：線條、編號、小標（深底用、淺底用的深一階、深底上的淡字） | 灰藍 |
| `--hot` | 重點色：一頁只用一處，畫在這頁最重要的東西上 | 紅 |
| `--paper` `--paper2` | 淺底的紙色 | 白／淺灰 |
| `--grey` `--mute` | 次要文字 | 灰 |
| `.art` 槽 | 主圖形：封面、章節扉頁、引言頁、封底右側的空槽，放這份自己畫的 inline SVG 或圖片 | 空的 |

做法：在專案資料夾放一個 `deck.css`，覆寫 `:root`（build 會自動載入，排在 kit.css 後面），需要時再加幾條這份專用的樣式。

### 例子：示範簡報的靈魂三行 → `gallery/deck.css`

1. **核心靈魂**：「平淡」是一張灰階的模板，「有靈魂」是在上面加的那一抹顏色。
2. **從靈魂推出的視覺**：米白紙底、炭灰文字；整份只有一個靈魂色——朱橘，只點在每一頁的重點。反覆出現的動作是「灰色草稿被點上顏色」：灰色虛線卡片裡只有一格上色、灰的長條只有一條是朱橘、手寫感的圈選與底線。
3. **跟上一份哪裡不一樣**：以亮底為主，深色頁只有 3 頁、用炭灰；沒有任何金屬色和儀表圖形；封面、章節扉頁、封底的主圖形都是「被圈起來的草稿」。

推出來的變數長這樣（完整的在 `gallery/deck.css`）：
```css
:root{
  --ink:#2F2E2B;  --accent:#A19E95; --accentD:#6F6C64; --accentL:#D9D5CB;   /* 炭灰字、草稿的灰 */
  --hot:#E4572E;  --paper:#F7F4EE; --paper2:#ECE8DF;                        /* 朱橘一處、米白紙 */
}
```
同一套頁型，換一組三行就是另一個長相。例如心理學主題用冰山當靈魂：深海藍＝水面下、冰藍＝水面上，暖橘只留給「人的溫度」：
```css
:root{ --ink:#0F3B57; --ink2:#165273; --ink3:#0B2C42; --accent:#7FC8E8; --accentD:#2C7DA6; --accentL:#CFEAF6; --hot:#E8833A; --paper:#EEF6F9; --paper2:#DCEBF1; }
```

**手繪感強調**（可選）：`sprite.svg` 有 `#scrib-ring`（圈選）與 `#scrib-line`（底線），顏色吃 `currentColor`：
```html
<svg class="scrib" viewBox="0 0 300 120" preserveAspectRatio="none"><use href="#scrib-ring"/></svg>
```

**字型**：中文字用系統已安裝的字（依序找 Noto Sans TC、源泉圓體、微軟正黑體、蘋方），都是自動回退，不用設定。想要最好的效果，安裝這兩套開源字型（SIL OFL）：標題 [Noto Sans TC](https://fonts.google.com/noto/specimen/Noto+Sans+TC)（含 Black 900）、內文[源泉圓體](https://github.com/ButTaiwan/gensen-font)。數字用的 JetBrains Mono 已隨附在 `assets/fonts/`。

---

## 頁型庫（10 種＋圖解 5 種）

範本＝`gallery/pages/` 裡同號的檔（檔頭註解寫了可改的地方）。字數＝畫面上全部字（不含頁腳），qc 會量。

| 頁型 | data-type | 什麼時候用 | 字數上限 | 範本 |
|---|---|---|---|---|
| 封面 | cover | 每份第一頁 | 100 | 001 |
| 章節扉頁 | chapter | 每章第一頁；軌道上這章那格加 `.on`，右邊 `.art` 放主圖形；照片版見 templates v2 | 70 | 002 |
| 大字觀念頁 | concept | 單元核心觀念；右欄優先用有圖的變體（見下方），純清單（.plist）一章最多 2～3 次；沒例子就放大圖示（solo） | 120 | 003、007、templates v6／v8／v10 |
| 引言／金句頁 | quote | 原話、金句，一字不改 | 80 | 004 |
| 圖解・長條比例 | diagram／bar | 大小、多少、比例（2～5 條）；圖滿寬、解讀放下面（under） | 200 | 005 |
| 圖解・流程 | diagram／flow | 有先後的 3～4 步；會循環加回頭箭頭 | 200 | 006（深底版） |
| 圖解・矩陣 | diagram／matrix | 兩個維度分四格 | 200 | 008 |
| 數字頁 | numbers | 1～3 個關鍵數字，照原始資料；一個數字用 `one`；2～3 個數字加小圖解槽（`has-viz`） | 135 | 009（比例條）、templates v3／v5／v7 |
| 案例故事頁 | case | 真實發生過的案例；一定要有物件插圖 | 160 | 010、templates v1（佔位） |
| 前後對照頁 | beforeafter | 以前 vs 現在、錯 vs 對 | 140 | 011 |
| 圖解・因果 | diagram／cause | A、B、C 造成 D，最後變成 E | 200 | 012（深底版） |
| 圖解・對照 | diagram／compare | 兩種做法逐項比 3～5 個面向 | 260 | 013 |
| 本章小結頁 | summary | 每章最後一頁，每單元一張卡＋一句話帶走；用緊湊版 `packed` | 170 | 014（5 卡）、templates v9 |
| 封底 | back | 整份最後一頁，一句收尾話 | 70 | 015 |

圖解頁一律要有「怎麼看這張圖」：2～4 點＋「所以呢」。少了 qc 會 ✗。

### 讓最容易「平淡」的三種頁有主角

**數字頁＋小圖解槽**：`<section class="slide t-numbers dark has-viz">`，每格 `.n` 最後放一個 `.viz`，同一頁只用一種：
| 槽 | 什麼時候用 | 寫法 | 範本 |
|---|---|---|---|
| `.viz.ratio` 比例條 | 幾個數字是同一把尺；百分比用 0～100%，其他用「最大值＝100%」 | `<div class="viz ratio"><div class="track"><i style="--to:40%"></i></div></div>`；區間加 `--from`；門檻線 `<s style="--at:60%"></s>` | gallery 009 |
| `.viz.pair` 對照兩條 | 數字有「之前／之後」可以比 | `.row`（`.l` 標籤｜`<i style="--w:40%">`｜`<b>` 值）×2，重點那條加 `.on` | templates v5 |
| `.viz.icons` 圖示列 | 數字是可以數的人、東西 | ≤12 個重複 `<svg class="ico">`；十幾到一百多個用 `.viz.icons.dots` 重複 `<i></i>` | templates v7 |
規則：長度和個數照數字畫、只畫比例；畫面上不寫算出來的新數字。

**小結頁緊湊版**：`<section class="slide t-summary dark packed">`。每張卡＝`.hd`（圖示＋`.nm` 單元名）→ `.s` 帶走句（4 卡每行 ≤7 字、5 卡每行 ≤6 字，最多 3 行）→ `.ex` 一行例子（「例：」開頭、每行 ≤8 字×2 行，可省）。

**觀念頁右欄**（`panelled` 的 `.panel`）——右欄一定要有視覺主角：
| 變體 | 什麼時候用 | 寫法 | 範本 |
|---|---|---|---|
| 大圖示＋一句 | 右欄只有一句補充 | `.panel.big-ico`：`.lab`｜`.disc>svg.ico`｜`.say`（≤9 字×2 行）｜`.sub` | templates v6 |
| 迷你流程三格 | 有先後的 3 步 | `ol.mflow>li`：`span.dot>svg.ico`＋`<b>`（≤7 字）＋`<span>`（≤10 字×2 行） | gallery 003、templates v8 |
| 兩欄並排／小對照 | 兩個例子，或 A vs B | `.duo>.c`×2：`svg.ico`＋`<b>`（≤5 字）＋`<span>`（每行 ≤6 字）；對照加 `.on`＋`<i class="vs">vs</i>` | templates v10 |
| 純清單 | 4～5 項、沒有先後也沒有圖 | `.plist` | — |
同一種變體不要連著兩個觀念頁用。

## 排版規則（量產最常壞的地方都在這）

**字級**：任何字 ≥24px；一句話以上（≥16 字的段落）≥30px。qc 會量，SVG 裡的字也算。放不下就拆頁或刪字，不縮字。
**行長**（中文全形字）——超過就會斷在詞中間或剩孤字，寫完用 `<br>` 在標點處斷：
| 位置 | 每行最多 |
|---|---|
| 圖解頁右側解讀欄（31px） | 13 字 |
| 「所以呢」（33px） | 14 字 |
| under 版下方解讀每點 | 9 字；所以呢 10 字 |
| 小結卡片 .s | 4 卡 7 字／5 卡 6 字（3 行內） |
| 對照表每格 | 12 字 |
| 流程節點說明 | 8 字（3 個節點）／5 字（4 個節點） |
| 大字觀念 .big（124px） | 8～9 字 |

**顏色**：深底／淺底的比例照靈魂決定（qc 連 3 頁同底只是 △ 提醒）；強調色 `--accent`（深底）、`--accentD`（淺底上的強調字）；`--hot` 一頁只用在一個地方（頁腳進度條不算）。
**字體**：標題 `var(--head)`（`.h` 或 head 元素），內文 `var(--body)`，小數字（頁碼、編號、刻度）`var(--mono)`。大數字（章號、數字頁）用標題字——等寬字的 0 中間有一點，放到 200px 以上很怪。
**inline SVG 的顏色**：寫 `style="fill:var(--accent)"`、`style="stroke:var(--ink)"`，換主題才會跟著變（`fill="#C9A227"` 這種寫死的不會）。
**編號**：①②③ 一律 `<i class="badge">1</i>`（`.abs` 絕對定位、`.o` 空心、`.ink` 深、`.red` 紅）；圖上編號＝解讀欄編號。
**不准**：畫面放時間碼或出處代號；改原話；編數字；同一頁兩個以上紅色重點。

## 圖示與插圖

**圖示**（現成，34 個）：`<svg class="ico"><use href="#i-store"/></svg>`
`store hq truck box coin cash chart people person book stopwatch bowl cup glasses shoe factory pin link check alert card target calendar wok thickbook key slides eye pencil grid chat bulb ruler layers`
清單圖：`templates` build 後的 `out/shots/p004.png`。缺的照同風格（viewBox 64×64、stroke 3、圓角端點、`stroke="currentColor"`）加進 `sprite.svg`。

**物件插圖**（案例頁、前後對照頁）兩種做法：
1. **inline SVG**（優先，做得到就自己畫）：用主題變數上色、重點色最多一處，風格照 gallery 010 那疊投影片。
2. **生圖**（照 skill 第 0 步選的那條路：Codex CLI 或 OpenAI API）：
   - 分鏡「插圖／圖示」欄寫清楚：畫什麼物件、構圖、深底或淺底、要不要去背
   - 量產時先放佔位：`<div class="ill ph"><span>插圖需求一句話</span></div>`（見 `templates/pages/v1_case_placeholder.html`），qc 會 △、`--final` 會 ✗
   - 插圖到了放 `<專案>/img/ill_P012_描述.png`，改成 `<div class="ill"><img src="img/ill_P012_描述.png" alt=""></div>`
   - 插圖只畫物件與情境，不畫假數字、假招牌、假人物冒充真實案例

## 好幾章合成一份（大份）

每章一個子專案資料夾，各自 build。合併時寫一個設定檔（範例 `merge.example.json`）：
```
python kit/merge.py merge.json --set   # 依頁數寫好各章 deck.json 的 deckTotal／pageStart（頁碼才會跨章連續）
python kit/build.py ch01  …           # 每章重 build 一次
python kit/merge.py merge.json         # 合併成一份 PDF＋PPTX＋縮圖總覽
```

## 工具一覽
| 檔案 | 做什麼 |
|---|---|
| `kit.css` | 全部頁型的樣式；最上面是中性主題變數 |
| `base.html`／`sprite.svg` | 組裝外殼／圖示與手繪強調 |
| `assemble.mjs` | 把 pages 組成 deck.html（shoot、qc 共用） |
| `shoot.mjs` | 逐頁 1920×1080 截圖（預設 1.5 倍） |
| `build.py` | 一鍵：截圖→PDF（截圖組成，不用瀏覽器列印）→PPTX 圖片版＋notes→縮圖→qc |
| `qc.mjs` | 驗收：字級、溢出／裁切、文字重疊、壓頁腳、孤字、字數上限、大片空白、連續頁型、深淺連續、單元頁數、備忘稿 |
| `contact.py` | 縮圖總覽（每格標頁碼／頁型／單元） |
| `sbcheck.py` | 分鏡檢查（格式＋節奏規則） |
| `merge.py` | 多個子專案合併成一份 |
| `layouts.json` | 頁型字數上限與留白門檻（qc、sbcheck 讀這份） |

qc 的「大片空白」是看截圖裡最大的一塊同色區佔全頁幾 %，超過門檻是 △ 不是 ✗：觀念頁、引言頁、扉頁的留白多半是構圖，圖解頁、對照頁的大空白多半是內容沒撐滿。

## 檔案大小
1.5 倍截圖、JPEG 90：每頁約 0.35 MB，100 頁的 PDF／PPTX 各約 35 MB。要更小用 `--jpeg 85` 或 `--scale 1.25`。
