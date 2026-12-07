// The browser suites a change touches, and only those: node tools/e2e-affected.mjs <url> [--base origin/main] [--jobs n] [--dry] [--all]
// The changed files (committed since --base, staged, unstaged, untracked) pick suites by the table below; a file no rule knows runs the short
// smoke and the desktop checks. On the GPU (tools/e2e-lib.cjs) suites run --jobs at once (3 by default; 1 in software, where two starve each other).
// The full run (npm run e2e) is for before a release; this is for every change. Each suite's log goes to clips/runs/affected-<suite>.log.
import { execFileSync, spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url), { GPU } = require('./e2e-lib.cjs');
const argv = process.argv.slice(2), opt = k => { const i = argv.indexOf(k); return i >= 0 ? argv[i + 1] : null; };
const url = argv.find(a => /^https?:/.test(a)), base = opt('--base') || 'origin/main', jobs = Number(opt('--jobs') || (GPU ? 3 : 1)), dry = argv.includes('--dry');
if (!url && !dry) { console.error('usage: node tools/e2e-affected.mjs <url of a server of your own> [--base origin/main] [--jobs n] [--dry] [--all]'); process.exit(2); }
if (url && /:8790\b/.test(url)) { console.error(`refusing ${url}: port 8790 is the live game; start a server of your own`); process.exit(2); }

const ALL = ['desktop', 'smoke', 'flow', 'pad', 'touch', 'line', 'grab', 'watch', 'render', 'view'];
// [what a path matches, the suites it touches]; the first rule that matches wins. 'all' is every suite
const RULES = [
  [/^(docs\/|\.claude\/|clips\/|.*\.md$|test\/)/, []], // words and unit tests: npm test covers them
  [/^(tools\/e2e(-lib)?\.cjs|tools\/e2e-affected\.mjs|package(-lock)?\.json|vite\.config\.js|index\.html|src\/client\/sw\.js)$/, ['all']],
  [/^tools\/e2e-(\w+)\.cjs$/, m => [m[1]]],
  [/^src\/sim\/(blade|combat|weapons)\.js$/, ['smoke', 'desktop', 'line', 'grab']],
  [/^src\/sim\/(line|gravity|physics)\.js$/, ['smoke', 'line', 'grab', 'view']],
  [/^src\/sim\//, ['smoke', 'desktop', 'flow', 'line']],
  [/^(src\/net\/|server\/)/, ['smoke', 'watch', 'line']],
  [/^src\/client\/net\.js$/, ['watch', 'line', 'smoke']],
  [/^src\/client\/(render|sphere|giantfig|bladedraw|swordshape|bladelist|motion|autoquality|aimmark|strikecue)\.js$/, ['render', 'view', 'smoke']],
  [/^src\/client\/(view|rig)\.js$/, ['view', 'render']],
  [/^src\/client\/(keys|input|touch|pad)\w*\.js$/, ['pad', 'touch', 'desktop']],
  [/^src\/client\/(main|words|settings|presets|tune|tunepanel|juice|news|score|coach|firstflight|giantsgame|field|logo)\.js$|^src\/client\/style\.css$/, ['flow', 'desktop', 'smoke']],
  [/^src\/client\/audio\.js$/, ['smoke']],
  [/^(src\/sandbox\/|sandbox\.html)/, ['sandbox', 'smoke']],
];
const git = (...a) => { try { return execFileSync('git', a, { encoding: 'utf8' }).split('\n').filter(Boolean); } catch { return []; } };
const files = [...new Set([...git('diff', '--name-only', `${base}...HEAD`), ...git('diff', '--name-only', 'HEAD'), ...git('ls-files', '--others', '--exclude-standard')])];
const pick = new Set(argv.includes('--all') ? ALL : []), why = {};
for (const f of files) {
  let got = null; for (const [re, s] of RULES) { const m = f.match(re); if (m) { got = typeof s === 'function' ? s(m) : s; break; } }
  if (!got) got = ['smoke', 'desktop']; // (a file no rule knows)
  for (const s of got.includes('all') ? ALL : got) { pick.add(s); (why[s] = why[s] || []).push(f); }
}
const suites = [...pick];
console.log(`${files.length} changed file(s) since ${base}; ${GPU ? 'GPU' : 'software'} rendering, ${jobs} at once`);
for (const s of suites) console.log(`  ${s.padEnd(8)} ${why[s] ? why[s].slice(0, 3).join(', ') + (why[s].length > 3 ? ` +${why[s].length - 3}` : '') : '(--all)'}`);
if (!suites.length) { console.log('no browser suite touched: npm test is enough'); process.exit(0); }
if (dry) process.exit(0);

// how one suite runs alone: the desktop checks through e2e.cjs with no suite after them; the sandbox through its own check (its own dev server)
const cmd = s => s === 'desktop' ? ['tools/e2e.cjs', url] : s === 'sandbox' ? ['tools/sandbox-check.cjs'] : [`tools/e2e-${s}.cjs`, url];
const out = path.join('clips', 'runs'); fs.mkdirSync(out, { recursive: true });
const runOne = s => new Promise(res => {
  const log = path.join(out, `affected-${s}.log`), fd = fs.openSync(log, 'w'), t0 = Date.now();
  const p = spawn(process.execPath, cmd(s), { stdio: ['ignore', fd, fd], env: { ...process.env, ...(s === 'desktop' ? { SUITES: '' } : {}) } });
  p.on('exit', code => { fs.closeSync(fd); const text = fs.readFileSync(log, 'utf8'), lines = text.trim().split('\n'), fails = lines.filter(l => l.startsWith('FAIL'));
    const tally = lines.reverse().find(l => /\d+\/\d+ passed/.test(l)) || '(no tally: it did not finish; read the log)';
    res({ s, code, fails, tally, secs: Math.round((Date.now() - t0) / 1000), log }); });
});
const queue = [...suites], results = [];
await Promise.all(Array.from({ length: Math.max(1, jobs) }, async () => { while (queue.length) { const r = await runOne(queue.shift()); results.push(r); console.log(`${r.code === 0 && !r.fails.length ? 'ok  ' : 'FAIL'} ${r.s.padEnd(8)} ${r.tally.slice(0, 60)}  ${r.secs}s${r.fails.length ? '\n     ' + r.fails.map(f => f.slice(0, 160)).join('\n     ') : ''}`); } }));
const bad = results.filter(r => r.code !== 0 || r.fails.length);
console.log(bad.length ? `${bad.length} suite(s) failed; logs in ${out}/affected-*.log` : 'every touched suite passed');
process.exit(bad.length ? 1 : 0);
