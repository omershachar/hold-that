// The audit's page: index.html in a folder the walker filled, from its pictures and audit.json. No report is written for you:
// the page is every picture by screen size, and under it what the walker counted (small type, small touch targets, things off
// the screen, a main button below the fold). `mise run page <folder>` serves it.   node tools/audit/page.cjs <folder>
const fs = require('fs'), path = require('path');
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const GROUPS = [['Desktop, 1280 x 720', 'desk'], ['Phone upright, 390 x 844', 'port'], ['Phone sideways, 844 x 390', 'land']];
const CSS = `
:root{--bg:#f6f7f8;--panel:#fff;--text:#1b2127;--dim:#5c6873;--line:#d5dbe0;--link:#1f6fb0;--note:#fff6dc;--bad:#c0392b}
@media (prefers-color-scheme:dark){:root{--bg:#101316;--panel:#1a1f24;--text:#dde4e8;--dim:#9aa6b0;--line:#3d474f;--link:#7fc2ee;--note:#2b2613;--bad:#ff8a7a}}
*{box-sizing:border-box}body{margin:0;background:var(--bg);color:var(--text);font:15px/1.5 system-ui,sans-serif}
main{max-width:1100px;margin:0 auto;padding:24px 16px 80px}h1{font-size:28px;margin:12px 0 4px}h2{font-size:21px;margin:40px 0 10px;padding-top:12px;border-top:1px solid var(--line)}h3{font-size:16px;margin:24px 0 8px}
a{color:var(--link)}code{font:12.5px ui-monospace,monospace;overflow-wrap:anywhere}.dim{color:var(--dim)}.bad{color:var(--bad);font-weight:600}
.tw{overflow-x:auto;margin:10px 0}table{border-collapse:collapse;width:100%;background:var(--panel)}th,td{border:1px solid var(--line);padding:6px 9px;text-align:left;vertical-align:top;font-size:14px}th{font-size:12px;text-transform:uppercase;letter-spacing:.05em;color:var(--dim)}
.note{background:var(--note);border-left:4px solid #d9a521;padding:10px 14px;margin:14px 0}nav{font-size:14px}nav a{margin-right:12px;white-space:nowrap}
.grid{display:grid;gap:10px;grid-template-columns:repeat(auto-fill,minmax(230px,1fr))}.grid.port{grid-template-columns:repeat(auto-fill,minmax(120px,1fr))}
.grid a{display:block;text-decoration:none;color:var(--dim);font:11px ui-monospace,monospace;overflow-wrap:anywhere}.grid img,.pair img{width:100%;height:auto;display:block;border:1px solid var(--line);background:#000}
.pair{display:grid;gap:8px;grid-template-columns:repeat(3,1fr);margin:6px 0 22px}.pair.two{grid-template-columns:repeat(2,1fr)}.pair figure{margin:0}.pair figcaption{font:11px ui-monospace,monospace;color:var(--dim)}
summary{cursor:pointer;margin:14px 0}
`;
const html = (title, body) => `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>${esc(title)}</title><style>${CSS}</style></head><body><main>\n${body}\n</main></body></html>`;

function build(dir) {
  let a = { sizes: {} }; try { a = JSON.parse(fs.readFileSync(path.join(dir, 'audit.json'), 'utf8')); } catch { }
  const have = new Set(fs.readdirSync(dir).filter(f => f.endsWith('.jpg'))); let n = 0, gal = '', rows = '', errs = '';
  for (const [title, p] of GROUPS) {
    // the walker's order when it is known (the order a player meets the screens), else by name
    const known = ((a.sizes[p] || {}).shots || []).filter(f => have.has(f)), shots = [...known, ...[...have].filter(f => f.startsWith(p + '-') && !known.includes(f)).sort()];
    if (!shots.length) continue; n += shots.length;
    gal += `<h3 id="${p}">${title} (${shots.length})</h3><div class="grid ${p}">` + shots.map(f => `<a href="${esc(f)}" target="_blank"><img loading="lazy" src="${esc(f)}" alt="${esc(f)}"><span>${esc(f.slice(p.length + 1, -4))}</span></a>`).join('') + '</div>';
    const M = (a.sizes[p] || {}).metrics || {};
    for (const f of shots) { const m = M[f]; if (!m) continue; const small = Object.entries(m.small || {}).map(([k, v]) => `${k}: ${v.join(', ')}`), o = m.overlay;
      const cells = [small.join('; '), (m.tiny || []).join(', '), (m.off || []).join(', '), o && o.primaryBelowFold ? `"${o.primary}" is below the fold (${o.pages} screens long)` : '', m.prompt && m.prompt.coversCross ? 'the prompt covers the crosshair' : ''];
      if (cells.some(Boolean)) rows += `<tr><td><a href="${esc(f)}" target="_blank"><code>${esc(f.slice(0, -4))}</code></a></td>${cells.map(c => `<td>${esc(c)}</td>`).join('')}</tr>`; }
    for (const e of (a.sizes[p] || {}).errors || []) errs += `<li><code>${esc(p)}</code> ${esc(e)}</li>`;
  }
  const body = `<h1>Battle Room: screen audit</h1><p class="dim">${a.version ? 'v' + esc(a.version) + ', ' : ''}${a.made ? esc(a.made.slice(0, 16).replace('T', ' ')) + ' UTC, ' : ''}${n} pictures. Made by <code>mise run audit</code>; compare two of these folders with <code>mise run audit --compare</code>.</p>
<nav>${GROUPS.map(([t, p]) => `<a href="#${p}">${t}</a>`).join('')}<a href="#counted">What the walker counted</a></nav>
${errs ? `<div class="note"><b>The walk had errors</b>, so some screens may be missing:<ul>${errs}</ul></div>` : ''}
<h2>Every picture</h2>${gal || '<p>No pictures here yet.</p>'}
<h2 id="counted">What the walker counted</h2><p class="dim">What a picture cannot show at a glance. Type under 11 px (the size, then where), touch targets under 40 px (phones only), buttons that leave the screen sideways, a main button a first-time player has to scroll to.</p>
${rows ? `<div class="tw"><table><tr><th>Picture</th><th>Small type</th><th>Small targets</th><th>Off the screen</th><th>Main button</th><th>Prompt</th></tr>${rows}</table></div>` : '<p>Nothing counted.</p>'}`;
  fs.writeFileSync(path.join(dir, 'index.html'), html('Battle Room: screen audit', body));
  return n;
}
module.exports = { build, html, esc };
if (require.main === module) { const dir = process.argv[2]; if (!dir || !fs.existsSync(dir)) { console.error('usage: node tools/audit/page.cjs <folder>'); process.exit(2); } console.log(build(path.resolve(dir)), 'pictures, index.html written'); }
