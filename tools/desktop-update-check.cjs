#!/usr/bin/env node
// The proof that the desktop app updates on Windows, a step a command, run by .github/workflows/desktop-update.yml on a
// Windows runner ("Updates" in CONTRIBUTING.md). Every step prints what it saw as one JSON line and exits 1 when it is wrong.
//   versions                              the two versions the proof builds, after this checkout's: mid=, new=
//   set-version <v>                       this working copy's version, for a build (CI only: `mise run bump` moves the real one)
//   install <folder with one .exe> <v>    run the installer silently, then: one install, one folder, one shortcut, version v
//   mark <v> <text>                       launch the installed game, write <text> into its saves, close it
//   read <v> <text> dead|none             launch it: it is version v, the saves still hold <text>, no error, no update line; with a
//                                         feed address nobody answers (dead) it looked and failed unseen, with none it did not look
//   selfupdate <feed folder> <port> <from> <to>   serve the folder, launch version <from>, wait for <to> to be fetched, close, wait for the install
const fs = require('node:fs'), path = require('node:path'), http = require('node:http');
const { spawnSync } = require('node:child_process');
const ROOT = path.join(__dirname, '..');
const KEY = 'battleroom.updateProof';
const GL = ['--no-sandbox', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'];
const exe = () => path.join(process.env.LOCALAPPDATA, 'Programs', 'Battle Room', 'Battle Room.exe');
const logFile = () => path.join(process.env.APPDATA, 'Battle Room', 'update.log');
const sleep = ms => new Promise(r => setTimeout(r, ms));
const show = (step, o) => console.log(`${step} ${JSON.stringify(o)}`);
const fail = (step, why, o = {}) => { show(`FAIL ${step}: ${why}`, o); process.exit(1); };
const within = (p, ms, what) => Promise.race([p, sleep(ms).then(() => { throw new Error(`${what}: not within ${ms / 1000} s`); })]);
async function until(fn, ms, what) { const end = Date.now() + ms; for (;;) { const v = fn(); if (v) return v; if (Date.now() > end) throw new Error(`${what}: not within ${ms / 1000} s`); await sleep(2000); } }
const names = (dir, re, deep = false) => fs.existsSync(dir) ? fs.readdirSync(dir, { recursive: deep }).map(String).filter(n => re.test(path.basename(n))) : [];

// what Windows knows of the game: its entries under "installed apps", its folders, its shortcuts
function installed() {
  const keys = ['HKCU:\\Software', 'HKLM:\\Software', 'HKLM:\\Software\\WOW6432Node'].map(k => `'${k}\\Microsoft\\Windows\\CurrentVersion\\Uninstall\\*'`).join(',');
  const ps = `$e = @(Get-ItemProperty ${keys} -ErrorAction SilentlyContinue | Where-Object { $_.DisplayName -like 'Battle Room*' } | ForEach-Object { @{ key = $_.PSChildName; hive = $_.PSDrive.Name; name = $_.DisplayName; version = $_.DisplayVersion; where = $_.InstallLocation } }); ConvertTo-Json -Compress -Depth 4 -InputObject @{ entries = $e; desktop = [Environment]::GetFolderPath('Desktop'); start = [Environment]::GetFolderPath('Programs') }`;
  const r = spawnSync('powershell', ['-NoProfile', '-NonInteractive', '-Command', ps], { encoding: 'utf8', timeout: 60000 });
  if (r.status !== 0) throw new Error(`reading the registry failed: ${r.error || r.stderr}`);
  const o = JSON.parse(r.stdout), game = /battle ?room/i, lnk = /battle ?room.*\.lnk$/i;
  return { entries: o.entries, folders: names(path.join(process.env.LOCALAPPDATA, 'Programs'), game), desktop: [...names(o.desktop, lnk), ...names(path.join(process.env.PUBLIC || 'C:\\Users\\Public', 'Desktop'), lnk)], start: names(o.start, lnk, true), exe: fs.existsSync(exe()) };
}
// an installer still at work: the one a player runs, the one the app fetched, or the old version's uninstaller it calls
const installing = () => /"(BattleRoom-[^"]*\.exe|Un_[A-Z]\.exe|old-uninstaller\.exe|installer\.exe)"/i.test(spawnSync('tasklist', ['/FO', 'CSV', '/NH'], { encoding: 'utf8', timeout: 30000 }).stdout || '');
const oneInstall = (s, v) => s.entries.length === 1 && s.entries[0].version === v && s.folders.length === 1 && s.desktop.length === 1 && s.start.length === 1 && s.exe;
const updateLog = () => { try { return fs.readFileSync(logFile(), 'utf8').trim().split('\n').slice(-40); } catch { return null; } };

async function open() {
  const { _electron: electron } = require('playwright');
  const app = await electron.launch({ executablePath: exe(), args: GL, timeout: 90000 });
  const win = await within(app.firstWindow(), 90000, 'the window'), errors = [];
  win.on('console', m => { if (m.type() === 'error') errors.push(m.text()); }); win.on('pageerror', e => errors.push(e.message));
  const t0 = Date.now();
  await win.waitForFunction(() => window.__battleroom && __battleroom.state.mode === 'title', null, { polling: 250, timeout: 240000 }).catch(e => { show('FAIL open: no title screen', { seconds: Math.round((Date.now() - t0) / 1000), errors, log: updateLog() }); throw e; });
  return { app, win, errors, titleSeconds: Math.round((Date.now() - t0) / 1000) };
}
// closed the way a player closes it: a real quit, so the app's own quit handlers run (the update is put in place by one)
async function quit(app) {
  const gone = new Promise(r => app.process().once('exit', r));
  await app.evaluate(({ app }) => { setTimeout(() => app.quit(), 200); }).catch(() => { });
  await within(gone, 60000, 'the app quitting');
}
const look = (win, key) => win.evaluate(async key => {
  const d = window.battleroomDesktop, note = document.getElementById('updateNote');
  return { page: document.getElementById('gameVersion').textContent, app: d ? await d.version() : null, update: d ? await d.update() : null, note: note && !note.hidden ? note.textContent : '', saved: localStorage.getItem(key), saves: Object.keys(localStorage).length };
}, key);

const steps = {
  async versions() { const [a, b, c] = require(path.join(ROOT, 'package.json')).version.split('.').map(Number); console.log(`mid=${a}.${b}.${c + 1}\nnew=${a}.${b}.${c + 2}`); },
  async 'set-version'(v) {
    if (!process.env.CI) fail('set-version', 'only on a CI runner: `mise run bump` moves the real version');
    for (const f of ['package.json', 'desktop/package.json']) { const p = path.join(ROOT, f), j = JSON.parse(fs.readFileSync(p, 'utf8')); j.version = v; fs.writeFileSync(p, JSON.stringify(j, null, 2) + '\n'); }
    show('set-version', { version: v });
  },
  async install(dir, v) {
    const found = names(dir, /\.exe$/i); if (found.length !== 1) fail('install', `expected one installer in ${dir}`, { found });
    const file = path.resolve(dir, found[0]), before = installed();
    const r = spawnSync(file, ['/S'], { timeout: 300000 }); if (r.error || r.status !== 0) fail('install', 'the installer did not finish', { file, status: r.status, error: String(r.error || '') });
    const after = await until(() => { const s = installed(); return !installing() && oneInstall(s, v) && s; }, 120000, 'one install').catch(e => fail('install', e.message, { before, after: installed() }));
    show('install', { installer: found[0], bytes: fs.statSync(file).size, before: before.entries.map(e => e.name), after });
  },
  async mark(v, text) {
    const { app, win, errors } = await open();
    await win.evaluate(([k, t]) => localStorage.setItem(k, t), [KEY, text]);
    const seen = await look(win, KEY); await sleep(2000); await quit(app);
    if (seen.page !== `v${v}` || seen.saved !== text) fail('mark', 'not the version or the save expected', { seen, errors });
    show('mark', seen);
  },
  // feed: `dead` for a build with a feed address nobody answers (it must have looked, and failed unseen), `none` for a build with no address (it must not have looked)
  async read(v, text, feed) {
    if (feed !== 'dead' && feed !== 'none') fail('read', 'say whether this build has a feed address: dead or none');
    const t0 = new Date().toISOString(), { app, win, errors } = await open();
    await sleep(25000); // long enough for a look at a feed that is not there to fail
    const seen = await look(win, KEY); await quit(app);
    // the log's lines start with their time: a look made by this launch, and its failure, are the lines after t0
    const log = updateLog() || [], mine = log.filter(l => /^\d{4}-/.test(l) && l.slice(0, 24) >= t0), looked = mine.some(l => l.includes('Checking for update')), failed = mine.some(l => / error /.test(l));
    const ok = seen.page === `v${v}` && seen.app === v && seen.saved === text && seen.update === null && seen.note === '' && errors.length === 0 && (feed === 'dead' ? looked && failed : !looked);
    show(ok ? 'read' : 'FAIL read', { ...seen, errors, feed, looked, failed, log }); if (!ok) process.exit(1);
  },
  async selfupdate(dir, port, from, to) {
    const asked = [];
    const server = http.createServer((req, res) => {
      const file = path.join(dir, path.basename(decodeURIComponent(new URL(req.url, 'http://feed').pathname))), there = fs.existsSync(file) && fs.statSync(file).isFile();
      const a = { method: req.method, url: req.url, status: there ? 200 : 404, range: req.headers.range || null, sent: 0, id: 'x-user-staging-id' in req.headers, cookie: 'cookie' in req.headers }; asked.push(a);
      if (!there) { res.writeHead(404); res.end(); return; }
      // the whole file whatever range is asked for: a feed with no ranges, so a differential fetch falls back to the full installer
      res.writeHead(200, { 'content-length': fs.statSync(file).size }); fs.createReadStream(file).on('data', d => { a.sent += d.length; }).pipe(res);
    });
    await new Promise((ok, no) => server.once('error', no).listen(Number(port), '127.0.0.1', ok));
    show('feed', { url: `http://127.0.0.1:${port}/`, files: fs.readdirSync(dir).filter(n => fs.statSync(path.join(dir, n)).isFile()) });
    const t0 = Date.now(), { app, win, errors, titleSeconds } = await open(), first = await look(win, KEY);
    if (first.app !== from) fail('selfupdate', `the installed game is not ${from}`, { first });
    let got = false; for (const end = Date.now() + 720000; !got && Date.now() < end; got || await sleep(1000)) { const u = await win.evaluate(() => window.battleroomDesktop.update()); got = !!u && u.ready && u.version === to; }
    const seconds = Math.round((Date.now() - t0) / 1000), seen = await look(win, KEY);
    show('downloaded', { secondsFromLaunch: seconds, titleSeconds, bytesSent: asked.reduce((n, a) => n + a.sent, 0), ...seen, errors, asked, log: updateLog() });
    await quit(app);
    if (!got || !seen.note.includes(to)) { server.close(); fail('selfupdate', `version ${to} was not fetched, or the title does not say so`); }
    const after = await until(() => { const s = installed(); return !installing() && oneInstall(s, to) && s; }, 300000, `version ${to} in place`).catch(e => { server.close(); fail('selfupdate', e.message, { after: installed(), log: updateLog() }); });
    server.close(); await sleep(3000);
    const clean = asked.every(a => a.method === 'GET' && !a.id && !a.cookie);
    show(clean ? 'selfupdate' : 'FAIL selfupdate: something was sent besides a GET', { after, requests: asked.length });
    if (!clean) process.exit(1);
  },
};
const [name, ...args] = process.argv.slice(2);
if (!steps[name]) { console.error(`usage: node tools/desktop-update-check.cjs ${Object.keys(steps).join('|')} ...`); process.exit(2); }
steps[name](...args).then(() => process.exit(0), e => { console.error(e); process.exit(2); });
