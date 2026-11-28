# START HERE（給 AI 讀的安裝說明）

> 使用者把這個檔交給你（Claude Code），意思是：「幫我把這套做簡報的流程裝好，然後開始做簡報。」
> 請照下面的步驟自己做完，每一步的結果用一兩句白話告訴使用者。使用者多半不是工程師：能自己查、自己裝的就自己來，需要他動手（例如輸入密碼、按允許）時才請他做，並說清楚要做什麼。全程用使用者的語言回覆（這份 repo 預設繁體中文）。

## 1. 確認 repo 位置

這個檔所在的資料夾就是 repo 根目錄（裡面有 `kit/`、`skill/`、`docs/`）。記下它的**絕對路徑**，下面叫 `<REPO>`。

## 2. 安裝 skill

把 `<REPO>/skill/做簡報/` 整個資料夾複製到使用者的 skills 資料夾（Claude Code 和 Codex 都適用，位置不同見下），並寫入 repo 路徑：

- **Mac／Linux**
  ```bash
  mkdir -p ~/.claude/skills
  cp -R "<REPO>/skill/做簡報" ~/.claude/skills/
  printf '%s\n' "<REPO>" > ~/.claude/skills/做簡報/KIT_PATH.txt
  ```
- **Windows（PowerShell）**
  ```powershell
  New-Item -ItemType Directory -Force "$HOME\.claude\skills" | Out-Null
  Copy-Item -Recurse -Force "<REPO>\skill\做簡報" "$HOME\.claude\skills\"
  Set-Content -Encoding utf8 "$HOME\.claude\skills\做簡報\KIT_PATH.txt" "<REPO>"
  ```

- **如果你是 Codex**：skills 資料夾是 `~/.agents/skills/`（Windows：`$HOME\.agents\skills\`），把上面指令裡的 `.claude` 換成 `.agents` 即可，`KIT_PATH.txt` 一樣要寫。

已經有同名資料夾時，先告訴使用者「要更新成這個版本」再覆蓋。

## 3. 檢查並安裝環境

需要：**Python 3.9 以上**（套件 PyMuPDF、python-pptx、Pillow）和 **Node.js 18 以上**（套件 playwright＋Chromium）。先檢查，缺什麼補什麼。

### Python
| | 檢查 | 沒有的話 |
|---|---|---|
| Windows | `py -3 --version` | `winget install -e --id Python.Python.3.12`（或到 https://www.python.org/downloads/ 下載，安裝時勾 Add to PATH） |
| Mac | `python3 --version` | `brew install python`（沒有 Homebrew：先裝 https://brew.sh ） |

裝套件（在 `<REPO>` 裡跑）：
- Windows：`py -3 -m pip install -r requirements.txt`
- Mac／Linux：`python3 -m pip install -r requirements.txt`（遇到 externally-managed-environment 錯誤就加 `--user`，或先建 venv：`python3 -m venv .venv && source .venv/bin/activate`）

確認：`py -3 -c "import fitz, pptx, PIL; print('ok')"`（Mac 用 `python3`）。

### Node.js＋playwright
| | 檢查 | 沒有的話 |
|---|---|---|
| Windows | `node --version` | `winget install -e --id OpenJS.NodeJS.LTS`，裝完重開終端機 |
| Mac | `node --version` | `brew install node` |

在 `<REPO>` 裡跑：
```
npm install
npx playwright install chromium
```

## 4. 試跑示範簡報（確認環境真的通）

在 `<REPO>` 裡跑：
- Windows：`py -3 kit/build.py kit/gallery`
- Mac／Linux：`python3 kit/build.py kit/gallery`

成功的樣子：
- 印出 `截圖 15 頁`、`pageerror=0`
- 產生 `kit/gallery/out/示範_不平淡的簡報.pdf` 和 `…_圖片版.pptx`
- 最後一行 `結果：✗ 0 個`（△ 是提醒，不算失敗；「指定字體沒找到、用系統字回退」也只是提醒）

打開 `kit/gallery/out/contact_01.png` 自己看一眼，再告訴使用者檔案在哪、可以打開 PDF 看看。

常見問題：
- `Executable doesn't exist`／找不到瀏覽器 → 再跑一次 `npx playwright install chromium`
- `Cannot find package 'playwright'` → 在 `<REPO>` 裡跑 `npm install`（要在 repo 根目錄，不是 kit 裡）
- `No module named fitz` → Python 套件裝到別的 Python 了；用同一個指令（`py -3` 或 `python3`）重裝
- 中文字變方塊 → 系統沒有中文字型；Windows／Mac 內建都有，Linux 裝 `fonts-noto-cjk`

## 5. 開工

環境通了，就照 skill 開始：讀剛裝好的 `做簡報/SKILL.md`（Claude Code 在 `~/.claude/skills/`、Codex 在 `~/.agents/skills/`），從 **Step 0** 開始問使用者三個先決（給誰看、交付格式、圖怎麼來）。

- 「圖怎麼來」那一步，三條路（Codex CLI／OpenAI API／無圖風格）都能做到交付；使用者沒有任何付費工具也可以直接選無圖風格開始。
- 以後使用者只要說「做簡報」，Claude Code 就會自動用這個 skill，不用再給這個檔。
