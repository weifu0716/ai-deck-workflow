// 驗收工具：逐頁量字級、溢出／裁切、文字重疊、壓頁腳、孤字、畫面字數、不自然留白；整份查節奏與備忘稿。
// 用法：node qc.mjs <專案資料夾>                 整份（含節奏、備忘稿）
//       node qc.mjs <專案資料夾> --only 012,013   只量這幾頁（不查整份節奏）
//       加 --final：插圖佔位（.ph）也算錯（交付前用）
// 結果：印在畫面＋寫 out/qc_report.txt；有 ✗ 就 exit 1。✗＝一定要修，△＝看圖判斷。
// data-type="ref" 的頁（例如圖示清單）只截圖、不驗收。
import { chromium } from 'playwright';
import fs from 'fs'; import path from 'path'; import { pathToFileURL } from 'url';
import { assemble, KIT } from './assemble.mjs';

const args = process.argv.slice(2);
const proj = path.resolve(args[0] || '.');
const opt = k => { const i = args.indexOf(k); return i >= 0 ? args[i + 1] : null; };
const only = opt('--only') ? opt('--only').split(',') : null;
const FINAL = args.includes('--final');
const L = JSON.parse(fs.readFileSync(path.join(KIT, 'layouts.json'), 'utf8')).types;

const outFile = path.join(proj, 'out', only ? 'qc_preview.html' : 'deck.html');
const { pages } = assemble(proj, { only, outFile });

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1920, height: 1080 }, deviceScaleFactor: 1 });
const loadErr = [];
page.on('pageerror', e => loadErr.push('pageerror：' + e.message));
page.on('requestfailed', r => loadErr.push('載入失敗：' + decodeURIComponent(r.url())));
await page.goto(pathToFileURL(outFile).href, { waitUntil: 'load' });
await page.evaluate(async () => { await document.fonts.ready; await Promise.all([...document.images].map(i => i.decode().catch(() => {}))); });
await page.waitForTimeout(300);

const fontsOk = await page.evaluate(async () => {
  const r = {};
  for (const [fam, spec] of [['Deck Head', '900 40px "Deck Head"'], ['Deck Body', '400 40px "Deck Body"'], ['Deck Mono', '800 40px "Deck Mono"']]) {
    const faces = await document.fonts.load(spec, '簡報12'); r[fam] = faces.length > 0;
  }
  return r;
});

// ---------- 單頁量測（在瀏覽器裡跑） ----------
const measure = (idx) => {
  const S = document.querySelectorAll('section.slide')[idx];
  const SR = S.getBoundingClientRect();
  const out = { chars: 0, text: '', min: 999, errs: [], warns: [] };
  const PUNCT = /[，。、；：！？「」『』（）《》—…・,.;:!?()\s]/g;
  const skip = el => el.closest('.foot,.dial,[data-qc-skip],style,script');
  const isSvg = el => el instanceof SVGElement;
  const blockOf = el => { let e = el; while (e && e !== S) { if (isSvg(e)) return e.closest('text') || e; const st = getComputedStyle(e); if (!st.display.startsWith('inline') || st.position === 'absolute' || st.position === 'fixed') return e; e = e.parentElement; } return S; };
  const walker = document.createTreeWalker(S, NodeFilter.SHOW_TEXT);
  const nodes = []; let n;
  while ((n = walker.nextNode())) { if (!n.textContent.trim()) continue; const el = n.parentElement; if (skip(el)) continue; nodes.push(n); }
  const clipAnc = el => { const a = []; let e = el.parentElement; while (e && e !== S) { const o = getComputedStyle(e); if (/(hidden|clip)/.test(o.overflow + o.overflowX + o.overflowY) || e.tagName === 'svg') a.push(e); e = e.parentElement; } return a; };
  const boxes = []; const seenFont = new Set();
  for (const t of nodes) {
    const el = t.parentElement; const txt = t.textContent.replace(/\s+/g, '');
    out.chars += txt.length; out.text += txt;
    const cs = getComputedStyle(el); if (cs.visibility === 'hidden' || cs.display === 'none' || +cs.opacity === 0) continue;
    let fs = parseFloat(cs.fontSize); if (isSvg(el) && el.getScreenCTM) fs *= el.getScreenCTM().a;
    fs = Math.round(fs * 10) / 10;
    const blk = blockOf(el); const blen = (blk.textContent || '').replace(/\s+/g, '').length;
    out.min = Math.min(out.min, fs);
    const key = txt.slice(0, 12);
    if (fs < 24 && !seenFont.has(key)) { seenFont.add(key); out.errs.push(`字太小 ${fs}px（任何字 ≥24）：「${key}」`); }
    else if (fs < 30 && blen >= 16 && !seenFont.has(key)) { seenFont.add(key); out.errs.push(`內文太小 ${fs}px（一句話以上 ≥30）：「${key}」`); }
    const r = document.createRange(); r.selectNodeContents(t);
    const rr = r.getBoundingClientRect();
    if (rr.right > SR.right + 2 || rr.bottom > SR.bottom + 2 || rr.left < SR.left - 2 || rr.top < SR.top - 2) out.errs.push(`超出版面：「${key}」`);
    for (const a of clipAnc(el)) { const ar = a.getBoundingClientRect(); if (rr.right > ar.right + 2 || rr.bottom > ar.bottom + 2 || rr.left < ar.left - 2 || rr.top < ar.top - 2) { out.errs.push(`被容器裁掉：「${key}」`); break; } }
    // 行框比字形高（大字尤其明顯）：只取中線上下 0.42em 當「字實際佔的範圍」，避免把行距當重疊
    for (const lr of r.getClientRects()) if (lr.width > 2 && lr.height > 2) { const cy = (lr.top + lr.bottom) / 2, hh = Math.min(lr.height / 2, fs * 0.42); boxes.push({ blk, r: { left: lr.left, right: lr.right, top: cy - hh, bottom: cy + hh, width: lr.width, height: hh * 2 }, key }); }
  }
  // 文字互相重疊（不同區塊之間）
  const seenOv = new Set();
  for (let i = 0; i < boxes.length; i++) for (let j = i + 1; j < boxes.length; j++) {
    const A = boxes[i], B = boxes[j]; if (A.blk === B.blk || A.blk.contains(B.blk) || B.blk.contains(A.blk)) continue;
    const w = Math.min(A.r.right, B.r.right) - Math.max(A.r.left, B.r.left), h = Math.min(A.r.bottom, B.r.bottom) - Math.max(A.r.top, B.r.top);
    if (w <= 0 || h <= 0) continue;
    const small = Math.min(A.r.width * A.r.height, B.r.width * B.r.height);
    if (w * h > small * 0.2) { const k = A.key + '|' + B.key; if (!seenOv.has(k)) { seenOv.add(k); out.errs.push(`文字重疊：「${A.key}」×「${B.key}」`); } }
  }
  // 壓到頁腳
  const foot = S.querySelector('.foot');
  if (foot) { const fr = [...foot.children].map(c => c.getBoundingClientRect());
    for (const b of boxes) for (const f of fr) if (b.r.bottom > f.top - 6 && b.r.right > f.left && b.r.left < f.right) { out.errs.push(`壓到頁腳：「${b.key}」`); break; } }
  // 孤字：一段文字最後一行只剩 1 個字（不算標點）
  const blocks = new Set(nodes.map(t => blockOf(t.parentElement)).filter(b => !isSvg(b)));
  for (const b of blocks) {
    const tops = []; const w = document.createTreeWalker(b, NodeFilter.SHOW_TEXT); let t;
    while ((t = w.nextNode())) { if (skip(t.parentElement)) continue; for (let k = 0; k < t.length; k++) { const ch = t.data[k]; if (/\s/.test(ch)) continue; const rg = document.createRange(); rg.setStart(t, k); rg.setEnd(t, k + 1); const rc = rg.getBoundingClientRect(); if (rc.width) tops.push({ top: rc.top, bot: rc.bottom, ch }); } }
    if (tops.length < 4) continue;
    const lines = []; for (const x of tops) { const l = lines.find(l => Math.min(l.bot, x.bot) - Math.max(l.top, x.top) > 0.5 * Math.min(l.bot - l.top, x.bot - x.top)); l ? (l.s += x.ch, l.top = Math.min(l.top, x.top), l.bot = Math.max(l.bot, x.bot)) : lines.push({ top: x.top, bot: x.bot, s: x.ch }); }
    if (lines.length < 2) continue;
    const last = lines.sort((a, b) => a.top - b.top)[lines.length - 1].s;
    if (last.replace(PUNCT, '').length <= 2) out.warns.push(`孤字：最後一行只剩「${last}」（${b.textContent.trim().slice(0, 10)}…）→ 改字或用 <br> 在標點斷行`);
  }
  // 圖片沒載入
  for (const im of S.querySelectorAll('img')) if (!im.naturalWidth) out.errs.push('圖片沒載入：' + decodeURIComponent(im.getAttribute('src') || ''));
  out.hasIll = !!S.querySelector('.ill'); out.ph = [...S.querySelectorAll('.ph')].map(p => p.textContent.trim().slice(0, 30));
  out.read = S.querySelector('.read') ? { pts: S.querySelectorAll('.read .pt').length, so: !!S.querySelector('.read .so') } : null;
  out.textBlocks = blocks.size;
  return out;
};

// ---------- 留白：截圖切 40px 格，找最大的「整片同色」矩形 ----------
const gapOf = async (el) => {
  const b64 = (await el.screenshot()).toString('base64');
  return page.evaluate(async (b64) => {
    const bmp = await createImageBitmap(await (await fetch('data:image/png;base64,' + b64)).blob());
    const W = bmp.width, H = bmp.height, c = new OffscreenCanvas(W, H), g = c.getContext('2d'); g.drawImage(bmp, 0, 0);
    const d = g.getImageData(0, 0, W, H).data, CS = 40, C = Math.floor(W / CS), R = Math.floor(H / CS);
    const empty = [];
    for (let r = 0; r < R; r++) { empty.push([]); for (let col = 0; col < C; col++) {
      let mn = [255, 255, 255], mx = [0, 0, 0];
      for (let y = r * CS; y < (r + 1) * CS; y += 4) for (let x = col * CS; x < (col + 1) * CS; x += 4) { const i = (y * W + x) * 4; for (let k = 0; k < 3; k++) { mn[k] = Math.min(mn[k], d[i + k]); mx[k] = Math.max(mx[k], d[i + k]); } }
      empty[r].push(Math.max(mx[0] - mn[0], mx[1] - mn[1], mx[2] - mn[2]) <= 14);
    } }
    const h = new Array(C).fill(0); let best = { a: 0 };
    for (let r = 0; r < R; r++) {
      for (let col = 0; col < C; col++) h[col] = empty[r][col] ? h[col] + 1 : 0;
      const st = [];
      for (let col = 0; col <= C; col++) { const cur = col < C ? h[col] : 0;
        while (st.length && h[st[st.length - 1]] >= cur) { const top = st.pop(); const height = h[top]; const left = st.length ? st[st.length - 1] + 1 : 0; const a = height * (col - left);
          if (a > best.a) best = { a, x: left * CS, y: (r - height + 1) * CS, w: (col - left) * CS, h: height * CS }; }
        st.push(col); }
    }
    best.frac = best.a / (C * R); return best;
  }, b64);
};

const rows = []; const E = []; const Wn = [];
const slides = await page.$$('section.slide');
const total = only ? null : pages.length;
for (let i = 0; i < slides.length; i++) {
  const p = pages[i]; const tag = `P${String(p.index + 1).padStart(3, '0')} ${p.file}`;
  const m = await page.evaluate(measure, i);
  const lay = L[p.type];
  const errs = [...m.errs], warns = [...m.warns];
  if (p.type === 'ref') { rows.push({ tag, p, m, max: 999, gap: { frac: 0 }, errs: [], warns: [] }); continue; }
  if (!lay) errs.push(`data-type="${p.type}" 不是頁型庫裡的頁型（${Object.keys(L).join('/')}）`);
  const max = lay ? (lay.charts?.[p.chart]?.max ?? lay.max) : 999;
  if (m.chars > max) errs.push(`畫面字數 ${m.chars} 超過上限 ${max}（${lay?.name}）→ 刪字，細節移到備忘稿`);
  if (lay && lay.charts && !lay.charts[p.chart]) errs.push(`圖解頁要寫 data-chart（${Object.keys(lay.charts).join('/')}）`);
  if (p.type === 'diagram' && (!m.read || m.read.pts < 2 || !m.read.so)) errs.push('圖解頁一定要有「怎麼看這張圖」：.read 裡 2～4 個 .pt＋一個 .so「所以呢」');
  if (p.type === 'case' && !m.hasIll) errs.push('案例頁要有物件插圖（.ill：inline SVG、img 或 .ph 佔位）');
  if (m.ph.length) (FINAL ? errs : warns).push('插圖還是佔位：' + m.ph.join('／'));
  if (/\[\d{1,2}:\d{2}(:\d{2})?\]|¶\d+/.test(m.text)) errs.push('畫面上出現時間碼／段落碼 → 移到備忘稿的出處');
  if (/TODO|XXX|lorem|\{\{|待填/i.test(m.text)) errs.push('畫面上有未填的佔位字');
  if (!p.foot && !['cover', 'back', 'chapter'].includes(p.type)) warns.push('沒有 data-foot（頁腳單元名＋頁碼）');
  if (!p.tone) errs.push('section 要寫 dark 或 light');
  const gap = await gapOf(slides[i]);
  const gmax = lay ? lay.gap : 0.2;
  if (gap.frac > gmax) warns.push(`大片空白 ${(gap.frac * 100).toFixed(0)}%（上限 ${(gmax * 100).toFixed(0)}%），位置 x${gap.x} y${gap.y} ${gap.w}×${gap.h} → 放大主角／補圖，或確定是構圖留白`);
  rows.push({ tag, p, m, max, gap, errs, warns });
}

// ---------- 整份：節奏＋備忘稿 ----------
const deckE = [], deckW = [];
if (!only) {
  const seq = pages.map(p => p.type);
  for (let i = 2; i < seq.length; i++) if (seq[i] === seq[i - 1] && seq[i] === seq[i - 2]) deckE.push(`P${i - 1}～P${i + 1} 連續 3 頁都是 ${seq[i]} → 中間換頁型`);
  const tones = pages.map(p => p.tone);
  for (let i = 2; i < tones.length; i++) if (tones[i] === tones[i - 1] && tones[i] === tones[i - 2]) deckW.push(`P${i - 1}～P${i + 1} 連續 3 頁都是${tones[i] === 'dark' ? '深' : '淺'}底 → 換一頁底色`);
  const units = {}; for (const p of pages) if (p.unit && !['chapter', 'summary', 'cover', 'back'].includes(p.type)) units[p.unit] = (units[p.unit] || 0) + 1;
  for (const [u, c] of Object.entries(units)) if (c < 2) deckE.push(`單元 ${u} 只有 ${c} 頁（每個單元至少 2 頁）`);
  for (const p of pages) {
    if (p.type === 'ref') continue;
    const f = path.join(proj, 'notes', p.id + '.json');
    if (!fs.existsSync(f)) { deckE.push(`${p.id}：沒有備忘稿 notes/${p.id}.json`); continue; }
    let n; try { n = JSON.parse(fs.readFileSync(f, 'utf8')); } catch (e) { deckE.push(`${p.id}：備忘稿 JSON 壞了（${e.message}）`); continue; }
    const say = (n.say || '').trim(); const sents = (say.match(/[。！？]/g) || []).length;
    if (!say) deckE.push(`${p.id}：備忘稿沒有 say（這頁要講的話）`);
    else if (sents < 3 && !['cover', 'back'].includes(p.type)) deckE.push(`${p.id}：講的話只有 ${sents} 句（要 3～6 句）`);
    else if (sents > 6) deckW.push(`${p.id}：講的話 ${sents} 句（建議 3～6 句，多的移到補充）`);
    if (!(n.source || '').trim() && !['cover', 'back', 'chapter', 'summary'].includes(p.type)) deckW.push(`${p.id}：備忘稿沒有出處 source（內容從哪來，方便之後回頭對）`);
  }
}

// ---------- 報告 ----------
const lines = [];
const fnt = Object.entries(fontsOk).filter(([, v]) => !v).map(([k]) => k);
if (fnt.length) deckW.push('指定字體沒找到、用系統字回退：' + fnt.join('、') + '（裝 Noto Sans TC／源泉圓體會更好看，見 kit/README.md）');
for (const e of loadErr) deckE.push(e);
for (const r of rows) {
  const st = r.errs.length ? '✗' : (r.warns.length ? '△' : '✓');
  lines.push(`${st} ${r.tag.padEnd(28)} ${r.p.type}${r.p.chart ? '/' + r.p.chart : ''}  字數 ${r.m.chars}/${r.max}  最小字 ${r.m.min === 999 ? '-' : r.m.min + 'px'}  最大空白 ${(r.gap.frac * 100).toFixed(0)}%`);
  for (const e of r.errs) lines.push('    ✗ ' + e);
  for (const w of r.warns) lines.push('    △ ' + w);
  E.push(...r.errs); Wn.push(...r.warns);
}
if (!only) { lines.push('— 整份 —'); for (const e of deckE) lines.push('  ✗ ' + e); for (const w of deckW) lines.push('  △ ' + w); if (!deckE.length && !deckW.length) lines.push('  ✓ 節奏、備忘稿都過'); }
else for (const e of deckE) lines.push('  ✗ ' + e);
E.push(...deckE); Wn.push(...deckW);
lines.push(`\n結果：✗ ${E.length} 個（一定要修）　△ ${Wn.length} 個（看圖判斷）　${E.length ? '未通過' : '通過'}`);
const report = lines.join('\n');
console.log(report);
fs.writeFileSync(path.join(proj, 'out', only ? 'qc_preview.txt' : 'qc_report.txt'), report, 'utf8');
await browser.close();
process.exit(E.length ? 1 : 0);
