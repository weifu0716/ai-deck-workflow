// 把一個專案資料夾的 pages/*.html 組成一份 deck.html（給 shoot.mjs、qc.mjs 共用）
// 專案資料夾結構：deck.json｜pages/NNN_名字.html｜notes/NNN_名字.json｜img/（可選）｜deck.css（可選）
import fs from 'fs'; import path from 'path';
import { pathToFileURL, fileURLToPath } from 'url';

export const KIT = path.dirname(fileURLToPath(import.meta.url));
const url = p => pathToFileURL(p).href.replace(/\/?$/, '/');

export function readDeck(proj) {
  const cfgPath = path.join(proj, 'deck.json');
  const cfg = fs.existsSync(cfgPath) ? JSON.parse(fs.readFileSync(cfgPath, 'utf8')) : {};
  let files = cfg.pages;
  if (!files) files = fs.readdirSync(path.join(proj, 'pages')).filter(f => f.endsWith('.html')).sort();
  files = files.map(f => f.endsWith('.html') ? f : f + '.html');
  return { cfg, files };
}

const attr = (tag, name) => { const m = tag.match(new RegExp(`\\s${name}="([^"]*)"`)); return m ? m[1] : ''; };

export function parsePage(proj, file) {
  const src = fs.readFileSync(path.join(proj, 'pages', file), 'utf8');
  const opens = src.match(/<section\b[^>]*class="[^"]*\bslide\b[^"]*"[^>]*>/g) || [];
  if (opens.length !== 1) throw new Error(`${file}：要剛好一個 <section class="slide …">，現在有 ${opens.length} 個`);
  const tag = opens[0]; const cls = attr(tag, 'class');
  return {
    file, id: file.replace(/\.html$/, ''), src,
    type: attr(tag, 'data-type'), chart: attr(tag, 'data-chart'), unit: attr(tag, 'data-unit'),
    foot: attr(tag, 'data-foot'), tone: /\bdark\b/.test(cls) ? 'dark' : (/\blight\b/.test(cls) ? 'light' : ''),
  };
}

// 頁腳：左邊單元名、右邊刻度尺＋紅秒針（位置＝頁數進度）＋頁碼。data-foot="" 就不放（封面、封底）
// 合併多章時（可選）：deck.json 設 deckTotal＝整份總頁數、pageStart＝本專案第一頁在整份的頁碼；
// 一個專案拆在兩處（例如 06_／08_ 中間夾別章）時 pageStart 用物件 {"06_":118,"08_":167}，依檔名前綴分組各自起算
export function globalNo(cfg, all, i) {
  const ps = cfg.pageStart;
  if (!ps) return i;
  if (typeof ps === 'number') return ps - 1 + i;
  const pre = Object.keys(ps).find(k => all[i].file.startsWith(k));
  if (!pre) return i;
  const first = all.findIndex(q => q.file.startsWith(pre));
  return ps[pre] - 1 + (i - first);
}

function withFoot(p, idx, total) {
  if (!p.foot) return p.src;
  const pct = total > 1 ? (idx / (total - 1) * 100).toFixed(1) : 0;
  const foot = `<div class="foot"><span class="lab">${p.foot}</span><span class="pg"><i class="ticks" style="--p:${pct}%"></i><b>${String(idx + 1).padStart(2, '0')}</b></span></div>`;
  const at = p.src.lastIndexOf('</section>');
  return p.src.slice(0, at) + foot + '\n' + p.src.slice(at);
}

export function assemble(proj, { only = null, outFile = null } = {}) {
  proj = path.resolve(proj);
  const { cfg, files } = readDeck(proj);
  const all = files.map(f => parsePage(proj, f));
  const total = all.length;
  const T = cfg.deckTotal || total;
  let pages = all.map((p, i) => ({ ...p, index: i, html: withFoot(p, globalNo(cfg, all, i), T) }));
  if (only) pages = pages.filter(p => only.some(o => p.file.startsWith(o) || p.id === o));
  const kitUrl = url(KIT);
  const extra = fs.existsSync(path.join(proj, 'deck.css')) ? `<link rel="stylesheet" href="${url(proj)}deck.css">` : '';
  const html = fs.readFileSync(path.join(KIT, 'base.html'), 'utf8')
    .replace('{{TITLE}}', cfg.title || path.basename(proj))
    .replace('{{BASE}}', url(proj)).replace('{{KIT}}', kitUrl).replace('{{EXTRA_CSS}}', extra)
    .replace('{{SPRITE}}', fs.readFileSync(path.join(KIT, 'sprite.svg'), 'utf8'))
    .replace('{{PAGES}}', pages.map(p => `<!-- ${p.file} -->\n` + p.html).join('\n'))
    .replaceAll('@kit/', kitUrl);
  const out = outFile || path.join(proj, 'out', 'deck.html');
  fs.mkdirSync(path.dirname(out), { recursive: true });
  fs.writeFileSync(out, html, 'utf8');
  return { cfg, proj, out, pages, total };
}
