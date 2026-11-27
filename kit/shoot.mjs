// 組裝＋逐頁截圖。通常由 build.py 呼叫，也可以單獨跑。
// 用法：node shoot.mjs <專案資料夾> [--only 012,013] [--scale 1.5]
//   全部：out/deck.html、out/shots/p001.png…、out/manifest.json
//   --only：只截指定頁到 out/preview/<頁檔名>.png（量產時改一頁看一頁，不動正式 shots）
import { chromium } from 'playwright';
import fs from 'fs'; import path from 'path'; import { pathToFileURL } from 'url';
import { assemble } from './assemble.mjs';

const args = process.argv.slice(2);
const proj = path.resolve(args[0] || '.');
const opt = k => { const i = args.indexOf(k); return i >= 0 ? args[i + 1] : null; };
const only = opt('--only') ? opt('--only').split(',') : null;
const scale = parseFloat(opt('--scale') || '1.5');

const { out, pages, total, cfg } = assemble(proj, { only });
const dir = path.join(proj, 'out', only ? 'preview' : 'shots');
fs.mkdirSync(dir, { recursive: true });
if (!only) for (const f of fs.readdirSync(dir)) if (/^p\d+\.png$/.test(f)) fs.unlinkSync(path.join(dir, f));

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1920, height: 1080 }, deviceScaleFactor: scale });
const errs = []; page.on('pageerror', e => errs.push(e.message));
page.on('requestfailed', r => errs.push('載入失敗 ' + decodeURIComponent(r.url())));
await page.goto(pathToFileURL(out).href, { waitUntil: 'load' });
await page.evaluate(async () => { await document.fonts.ready; await Promise.all([...document.images].map(i => i.decode().catch(() => {}))); });
await page.waitForTimeout(400);

const slides = await page.$$('section.slide');
const manifest = [];
for (let i = 0; i < slides.length; i++) {
  const p = pages[i];
  const name = only ? p.id + '.png' : `p${String(p.index + 1).padStart(3, '0')}.png`;
  await slides[i].screenshot({ path: path.join(dir, name) });
  manifest.push({ no: p.index + 1, file: p.file, id: p.id, type: p.type, chart: p.chart, unit: p.unit, tone: p.tone, shot: path.join(dir, name) });
}
if (!only) fs.writeFileSync(path.join(proj, 'out', 'manifest.json'), JSON.stringify({ title: cfg.title, output: cfg.output, total, pages: manifest }, null, 1), 'utf8');
console.log(`截圖 ${manifest.length} 頁 → ${dir}（scale ${scale}）`);
console.log('pageerror=' + errs.length + (errs.length ? '\n  ' + errs.join('\n  ') : ''));
await browser.close();
process.exit(errs.length ? 2 : 0);
