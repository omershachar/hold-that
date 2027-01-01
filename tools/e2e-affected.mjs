// The browser suites a change touches, and only those: node tools/e2e-affected.mjs <url> [--base <commit>] [--jobs n] [--dry] [--all]
// The changed files (committed since --base, staged, unstaged, untracked) pick suites by the table below; a file no rule knows runs the short
// smoke and the desktop checks. On the GPU (tools/e2e-lib.cjs) suites run --jobs at once (3 by default; 1 in software, where two starve each other).
// The full run (npm run e2e) is for before a release; this is for every change. Each suite's log goes to clips/runs/affected-<suite>.log.
import { execFileSync, spawn } from 'node:child_process';
import fs from 'node:fs';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
import { released } from './released.mjs';

const require = createRequire(import.meta.url), { GPU } = require('./e2e-lib.cjs');
const argv = process.argv.slice(2), opt = k => { const i = argv.indexOf(k); return i >= 0 ? argv[i + 1] : null; };
const url = argv.find(a => /^https?:/.test(a)), base = opt('--base') || released(), jobs = Number(opt('--jobs') || (GPU ? 3 : 1)), dry = argv.includes('--dry');
if (!url && !dry) { console.error('usage: node tools/e2e-affected.mjs <url of a server of your own> [--base <commit>] [--jobs n] [--dry] [--all]'); process.exit(2); }
if (url && /:8790\b/.test(url)) { console.error(`refusing ${url}: port 8790 is the live game; start a server of your own`); process.exit(2); }

const ALL = ['desktop', 'smoke', 'flow', 'pad', 'touch', 'line', 'grab', 'watch', 'render', 'view', 'dock', 'duo', 'pair', 'pairtalk', 'voice', 'board-editor', 'board-view', 'share'];
// these write on the server's Board and inbox, so each gets a server of its own with empty folders: on a shared one they fail on the notes the others left
const OWN = new Set(['voice', 'board-editor', 'board-view', 'share']);
// [what a path matches, the suites it touches]; the first rule that matches wins. 'all' is every suite
const RULES = [
  [/^(docs\/|\.claude\/|clips\/|.*\.md$|test\/)/, []], // words and unit tests: npm test covers them
  [/^beside\/(lab|agents|shops)\//, []], [/^beside\/testroom\//, ['view']], // (not in the game players get; the view suite builds the test room)
  [/^(tools\/e2e(-lib)?\.cjs|tools\/e2e-affected\.mjs|package(-lock)?\.json|vite\.config\.js|index\.html|src\/client\/sw\.js)$/, ['all']],
  [/^tools\/e2e-([\w-]+)\.cjs$/, m => fs.existsSync(m[0]) ? [m[1]] : []], // (a suite deleted on the branch is not run)
  [/^(pair\.html|src\/client\/(pair|lockstep)\.js|server\/pair\.mjs)$/, ['pair', 'pairtalk']], [/^(src\/client\/(pairtalk|aloud)\.js|src\/net\/pairsay\.js|server\/known\.mjs)$/, ['pairtalk']], [/^src\/client\/duo(seat|plan|card)\.js$/, ['duo', 'pair', 'pairtalk', 'smoke']],
  [/^(duo\.html|src\/client\/(duo\w*|chaseplay)\.(js|css)|src\/sim\/(chase|ways|mind\/cop)\.js)$/, ['duo', 'smoke']],
  [/^src\/sim\/(blade|combat|weapons)\.js$/, ['smoke', 'desktop', 'line', 'grab']],
  [/^src\/sim\/(line|gravity|physics)\.js$/, ['smoke', 'line', 'grab', 'view']],
  [/^src\/sim\//, ['smoke', 'desktop', 'flow', 'line']],
  [/^src\/net\/share\.js$|^server\/setup\.mjs$|^src\/client\/(share\w*|everyone)\.js$/, ['share', 'smoke']],
  [/^beside\/.*\.test\.mjs$/, []],
  [/^beside\/services\/board\//, ['board-editor', 'board-view', 'share', 'smoke']],
  [/^beside\/services\/(voice|tellus)\/|^src\/client\/(voice|wrist\w*)\.js$|^src\/net\/voicenote\.js$/, ['voice', 'watch', 'smoke']],
  [/^beside\/services\/news\//, ['dock', 'flow', 'desktop', 'smoke']],
  [/^beside\/services\/(client\.js|server\.mjs)$|^src\/client\/beside\.js$|^server\/beside\.mjs$/, ['voice', 'board-editor', 'board-view', 'share', 'watch', 'flow', 'desktop', 'smoke']],
  [/^beside\/services\//, ['smoke', 'watch']],
  [/^(src\/net\/|server\/)/, ['smoke', 'watch', 'line']],
  [/^src\/client\/net\.js$/, ['watch', 'line', 'smoke']],
  [/^src\/client\/(render|sphere|bladelist|motion|autoquality|aimmark|strikecue)\.js$/, ['render', 'view', 'smoke']],
  [/^src\/client\/(view|rig)\.js$/, ['view', 'render']],
  [/^src\/client\/sbx\w+\.js$/, ['grab', 'flow']],
  [/^src\/client\/(key(panel|chord|draw)|livetry|hudlayout|combopage)\.js$/, ['dock', 'pad', 'flow']],
  [/^src\/client\/(keys|input|touch|pad)\w*\.js$/, ['dock', 'pad', 'touch', 'desktop', 'share']],
  [/^src\/client\/(main|page|reelshow|lastfreeze|ghostplay|watching)\.js$/, ['dock', 'flow', 'desktop', 'smoke', 'touch', 'pad']], // (the phone's and the controller's input is in it too)
  [/^src\/client\/(words|juice|score|firstflight|logo)\.js$|^src\/client\/style\.css$/, ['dock', 'flow', 'desktop', 'smoke']],
  [/^src\/client\/settings\.js$/, ['flow', 'desktop', 'smoke', 'share']],
  [/^src\/client\/audio\.js$/, ['smoke']],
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

// how one suite runs alone: the desktop checks through e2e.cjs with no suite after them
const cmd = (s, at) => s === 'desktop' ? ['tools/e2e.cjs', at] : [`tools/e2e-${s}.cjs`, at];
const freePort = () => new Promise(res => { const s = net.createServer().listen(0, '127.0.0.1', () => { const { port } = s.address(); s.close(() => res(port)); }); });
async function ownServer() {
  const port = await freePort(), dir = fs.mkdtempSync(path.join(os.tmpdir(), 'holdthat-e2e-')), env = { ...process.env, HOST: '127.0.0.1', PORT: String(port), INBOX_DIR: path.join(dir, 'inbox'), BOARD_DIR: path.join(dir, 'board') };
  for (const d of [env.INBOX_DIR, env.BOARD_DIR]) fs.mkdirSync(d);
  const p = spawn(process.execPath, ['server/serve.mjs'], { stdio: 'ignore', env }), at = `http://127.0.0.1:${port}/`;
  for (let i = 0; i < 60; i++) { if (await fetch(at + 'healthz').then(r => r.ok, () => false)) break; await new Promise(r => setTimeout(r, 250)); }
  return { at, stop: () => { p.kill(); fs.rmSync(dir, { recursive: true, force: true }); } };
}
const out = path.join('clips', 'runs'); fs.mkdirSync(out, { recursive: true });
const runOne = async s => { if (!OWN.has(s)) return runAt(s, url); const own = await ownServer(); try { return await runAt(s, own.at); } finally { own.stop(); } };
const runAt = (s, at) => new Promise(res => {
  const log = path.join(out, `affected-${s}.log`), fd = fs.openSync(log, 'w'), t0 = Date.now();
  const p = spawn(process.execPath, cmd(s, at), { stdio: ['ignore', fd, fd], env: { ...process.env, ...(s === 'desktop' ? { SUITES: '' } : {}) } });
  p.on('exit', code => { fs.closeSync(fd); const text = fs.readFileSync(log, 'utf8'), lines = text.trim().split('\n'), fails = lines.filter(l => l.startsWith('FAIL'));
    const tally = lines.reverse().find(l => /\d+\/\d+ passed/.test(l)) || '(no tally: it did not finish; read the log)';
    res({ s, code, fails, tally, secs: Math.round((Date.now() - t0) / 1000), log }); });
});
const queue = [...suites], results = [];
await Promise.all(Array.from({ length: Math.max(1, jobs) }, async () => { while (queue.length) { const r = await runOne(queue.shift()); results.push(r); console.log(`${r.code === 0 && !r.fails.length ? 'ok  ' : 'FAIL'} ${r.s.padEnd(8)} ${r.tally.slice(0, 60)}  ${r.secs}s${r.fails.length ? '\n     ' + r.fails.map(f => f.slice(0, 160)).join('\n     ') : ''}`); } }));
const bad = results.filter(r => r.code !== 0 || r.fails.length);
console.log(bad.length ? `${bad.length} suite(s) failed; logs in ${out}/affected-*.log` : 'every touched suite passed');
process.exit(bad.length ? 1 : 0);
