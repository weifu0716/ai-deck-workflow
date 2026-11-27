"""用 OpenAI 圖片 API 生一張圖（簡報插圖用）。只用 Python 內建模組，不用另外安裝套件。

金鑰從環境變數 OPENAI_API_KEY 讀，⛔ 不要把金鑰寫進任何檔案或貼進對話。
模型預設 gpt-image-2，可用環境變數 OPENAI_IMAGE_MODEL 改。

用法（Windows 用 py -3，Mac／Linux 用 python3）：
  python kit/gen_image.py "圖的描述" 輸出.png [--quality low|medium|high] [--size 1024x1024|1536x1024|1024x1536] [--transparent]
  python kit/gen_image.py --test      生一張最低品質的小圖到 out/_test_image.png，確認金鑰、儲值、模型權限都通

花錢的事：每呼叫一次就計費一次。量產前先跟使用者報「幾張 × 單價」的預估，對方同意才跑。
"""
import base64, json, os, sys, urllib.error, urllib.request
sys.stdout.reconfigure(encoding="utf-8", line_buffering=True); sys.stderr.reconfigure(encoding="utf-8")


def opt(a, k, d=None):
    return a[a.index(k) + 1] if k in a else d


def main():
    a = sys.argv[1:]
    if not a:
        print(__doc__); sys.exit(1)
    key = os.environ.get("OPENAI_API_KEY", "").strip()
    if not key:
        sys.exit("✗ 找不到環境變數 OPENAI_API_KEY。設定方法見 skill/做簡報/SKILL.md 第 0 步。（設完要重開終端機）")
    model = os.environ.get("OPENAI_IMAGE_MODEL", "gpt-image-2")
    if a[0] == "--test":
        prompt, out, quality, size = "a simple flat icon of a presentation slide with a bar chart, minimal, navy and gold", os.path.join("out", "_test_image.png"), "low", "1024x1024"
    else:
        prompt, out = a[0], a[1]
        quality, size = opt(a, "--quality", "low"), opt(a, "--size", "1024x1024")
    body = {"model": model, "prompt": prompt, "size": size, "quality": quality, "n": 1}
    if "--transparent" in a:
        body["background"] = "transparent"
    req = urllib.request.Request("https://api.openai.com/v1/images/generations", data=json.dumps(body).encode(),
                                 headers={"Authorization": "Bearer " + key, "Content-Type": "application/json"})
    try:
        res = json.load(urllib.request.urlopen(req, timeout=300))
    except urllib.error.HTTPError as e:
        msg = e.read().decode("utf-8", "replace")
        hint = {401: "金鑰錯了或被撤銷", 403: "這個模型要先完成組織驗證（platform 的 Organization → General → Verify）",
                429: "額度用完、沒儲值，或撞到上限（到 Billing 看餘額與 Limits）", 400: "參數不對（模型名稱、尺寸、品質）"}.get(e.code, "")
        sys.exit(f"✗ HTTP {e.code} {hint}\n{msg[:600]}")
    d = res["data"][0]
    img = base64.b64decode(d["b64_json"]) if d.get("b64_json") else urllib.request.urlopen(d["url"]).read()
    os.makedirs(os.path.dirname(os.path.abspath(out)), exist_ok=True)
    open(out, "wb").write(img)
    u = res.get("usage") or {}
    print(f"✓ {out}（{len(img) // 1024} KB，{model}，{quality}，{size}）" + (f"　用量：{u}" if u else ""))


if __name__ == "__main__":
    main()
