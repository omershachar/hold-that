// Two audits side by side, before and after a change: pictures of the same name are paired, their pixels compared, and the
// pairs that differ come first with the difference drawn. `mise run audit --compare <before> <after>`.
//   node tools/audit/compare.cjs <before> <after> [--out folder] [--tolerance percent]
// The pixels are read in the browser the checks already use (a canvas), so nothing new is installed. A pair differs when more
// than --tolerance percent of its pixels (default 0) moved by more than 8 of 255 on any channel: JPEG ripple stays under that.
// The page is one flat folder (the pictures are copied in as a-*, b-*, diff-*), so `mise run page <folder>` serves it.
const fs = require('fs'), path = require('path');
const { launch } = require('../e2e-lib.cjs');
const { html, esc } = require('./page.cjs');
const args = process.argv.slice(2), opt = (k, d) => { const i = args.indexOf('--' + k); if (i < 0) return d; const v = args[i + 1]; args.splice(i, 2); return v; };
const tol = +opt('tolerance', 0), outArg = opt('out', ''), [A, B] = args.map(a => path.resolve(a));
const die = m => { console.error('audit --compare: ' + m); process.exit(2); };
if (!A || !B) die('give two folders: the run before and the run after');
for (const d of [A, B]) if (!fs.existsSync(d)) die(`no folder ${d}`);
const OUT = path.resolve(outArg || path.join(__dirname, '..', '..', 'clips', `audit-compare-${path.basename(A)}-${path.basename(B)}`));
if ([A, B].includes(OUT) || path.basename(OUT) === 'ui-audit') die('the page needs a folder of its own: give another --out');
// the page's folder is emptied of a-*, b-*, diff-* and its index.html written over: only in a folder a compare made (or an empty one)
if (fs.existsSync(OUT) && !fs.existsSync(path.join(OUT, 'compare.json')) && (!fs.statSync(OUT).isDirectory() || fs.readdirSync(OUT).length)) die(`${OUT} is there already and was not made by a compare (it has no compare.json). Give an --out that is new, empty or an earlier compare's.`);
const pics = d => fs.readdirSync(d).filter(f => /^(desk|port|land)-.*\.(jpg|png)$/.test(f)).sort();

// in the page: both pictures onto canvases, a count of the pixels that moved, and a picture of where (red on a faded copy)
async function diffInPage([a, b]) {
  const load = async u => { const i = new Image(); i.src = u; await i.decode(); const c = document.createElement('canvas'); c.width = i.naturalWidth; c.height = i.naturalHeight; const x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(i, 0, 0); return { c, x, w: c.width, h: c.height }; };
  const p = await load(a), q = await load(b); if (p.w !== q.w || p.h !== q.h) return { resized: `${p.w}x${p.h} to ${q.w}x${q.h}` };
  const d1 = p.x.getImageData(0, 0, p.w, p.h), d2 = q.x.getImageData(0, 0, p.w, p.h).data, o = d1.data; let n = 0;
  for (let i = 0; i < o.length; i += 4) { if (Math.abs(o[i] - d2[i]) > 8 || Math.abs(o[i + 1] - d2[i + 1]) > 8 || Math.abs(o[i + 2] - d2[i + 2]) > 8) { n++; o[i] = 255; o[i + 1] = 0; o[i + 2] = 40; } else { const g = (o[i] + o[i + 1] + o[i + 2]) / 3 * 0.35 + 20; o[i] = o[i + 1] = o[i + 2] = g; } }
  if (!n) return { n: 0, pct: 0 };
  p.x.putImageData(d1, 0, 0); return { n, pct: 100 * n / (p.w * p.h), png: p.c.toDataURL('image/png') };
}

(async () => {
  const a = pics(A), b = pics(B), both = a.filter(f => b.includes(f)), onlyA = a.filter(f => !b.includes(f)), onlyB = b.filter(f => !a.includes(f));
  if (!both.length) die('no picture has the same name in both folders');
  fs.mkdirSync(OUT, { recursive: true }); fs.writeFileSync(path.join(OUT, 'compare.json'), JSON.stringify({ before: A, after: B, unfinished: true })); // the folder is a compare's from here, even if this run dies
  for (const f of fs.readdirSync(OUT)) if (/^(a|b|diff)-/.test(f)) fs.rmSync(path.join(OUT, f));
  const browser = await launch(), page = await browser.newPage(); await page.setContent('<canvas></canvas>');
  const mime = f => f.endsWith('.png') ? 'image/png' : 'image/jpeg', rows = [];
  for (const f of both) {
    const x = fs.readFileSync(path.join(A, f)), y = fs.readFileSync(path.join(B, f)); let r = { n: 0, pct: 0 };
    if (!x.equals(y)) r = await page.evaluate(diffInPage, [x, y].map(d => `data:${mime(f)};base64,${d.toString('base64')}`));
    r.f = f; r.differs = !!r.resized || r.pct > tol; rows.push(r);
    fs.copyFileSync(path.join(A, f), path.join(OUT, 'a-' + f)); fs.copyFileSync(path.join(B, f), path.join(OUT, 'b-' + f));
    if (r.png) { fs.writeFileSync(path.join(OUT, `diff-${f.replace(/\.\w+$/, '.png')}`), Buffer.from(r.png.split(',')[1], 'base64')); delete r.png; r.diff = true; }
  }
  await browser.close();
  const changed = rows.filter(r => r.differs).sort((p, q) => (q.resized ? 100 : q.pct) - (p.resized ? 100 : p.pct)), same = rows.filter(r => !r.differs);
  const fig = (src, cap) => `<figure><a href="${esc(src)}" target="_blank"><img loading="lazy" src="${esc(src)}" alt="${esc(cap)}"></a><figcaption>${esc(cap)}</figcaption></figure>`;
  const pair = r => `<h3><code>${esc(r.f.replace(/\.\w+$/, ''))}</code> ${r.differs ? `<span class="bad">${r.resized ? 'size changed, ' + esc(r.resized) : r.pct.toFixed(r.pct < 0.1 ? 3 : 2) + '% of pixels differ (' + r.n + ')'}</span>` : `<span class="dim">${r.n ? r.n + ' pixels, under the tolerance' : 'the same'}</span>`}</h3><div class="pair${r.diff ? '' : ' two'}">${fig('a-' + r.f, 'before')}${fig('b-' + r.f, 'after')}${r.diff ? fig(`diff-${r.f.replace(/\.\w+$/, '.png')}`, 'what moved, in red') : ''}</div>`;
  const list = (t, l) => l.length ? `<p><b>${t}:</b> ${l.map(f => `<code>${esc(f)}</code>`).join(', ')}</p>` : '';
  const body = `<h1>Battle Room: two audits compared</h1><p class="dim">Before: <code>${esc(path.basename(A))}</code>. After: <code>${esc(path.basename(B))}</code>. ${both.length} pairs, tolerance ${tol}% of pixels.</p>
<div class="note"><b>${changed.length} of ${both.length} pairs differ</b>, ${same.length} are the same.${onlyA.length + onlyB.length ? ` ${onlyA.length} pictures are only in the run before and ${onlyB.length} only in the run after.` : ''} A screen with a live battle in it (the online ones, anything drawn on the wall clock) can differ with no change to the code: look at the red before believing it.</div>
${list('Only before', onlyA)}${list('Only after', onlyB)}
<h2>Differ (${changed.length})</h2>${changed.map(pair).join('') || '<p>None.</p>'}
<h2>The same (${same.length})</h2><details><summary>Show the ${same.length} pairs that did not change</summary>${same.map(pair).join('')}</details>`;
  fs.writeFileSync(path.join(OUT, 'index.html'), html('Battle Room: two audits compared', body));
  fs.writeFileSync(path.join(OUT, 'compare.json'), JSON.stringify({ before: A, after: B, tolerance: tol, pairs: both.length, differ: changed.map(r => ({ file: r.f, pixels: r.n, percent: r.pct && +r.pct.toFixed(4), resized: r.resized })), onlyBefore: onlyA, onlyAfter: onlyB }, null, 1));
  console.log(`${changed.length} of ${both.length} pairs differ${changed.length ? ': ' + changed.slice(0, 12).map(r => `${r.f.replace(/\.\w+$/, '')} ${r.resized ? 'resized' : r.pct.toFixed(2) + '%'}`).join(', ') + (changed.length > 12 ? ', ...' : '') : ''}`);
  console.log(`page: ${path.relative(process.cwd(), OUT)}/index.html (mise run page ${path.relative(process.cwd(), OUT)})`);
})().catch(e => { console.error(e); process.exit(2); });
