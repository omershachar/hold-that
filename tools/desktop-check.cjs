#!/usr/bin/env node
// Launch the desktop app and check it the way a player would see it: the window opens on the title screen,
// the game runs offline from inside the app, a battle starts. Linux CI runs it under xvfb-run.
//   (cd desktop && npm ci && npm run app) && xvfb-run -a node tools/desktop-check.cjs [screenshot.png]
//   APP_EXE=<installed or packaged executable> node tools/desktop-check.cjs   checks a built app instead
const path = require('node:path');
const { _electron: electron } = require('playwright');
// software GL on Linux and Windows, so the check runs on machines and CI runners without a GPU. macOS has no
// SwiftShader path in Electron: there the system's own (virtual) GPU is used
const GL = process.platform === 'darwin' ? [] : ['--no-sandbox', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'];
(async () => {
  const app = await electron.launch(process.env.APP_EXE
    ? { executablePath: process.env.APP_EXE, args: GL }
    : { executablePath: require(path.join(__dirname, '..', 'desktop', 'node_modules', 'electron')), args: [path.join(__dirname, '..', 'desktop'), ...GL] });
  // the game's window: on a first start the app also opens a page that is never shown, to read saves kept under the old name (desktop/main.cjs)
  let win = null; for (const end = Date.now() + 90000; !win && Date.now() < end; win || await new Promise(r => setTimeout(r, 250))) win = app.windows().find(w => /\/index\.html/.test(w.url())) || null;
  if (!win) { console.log(JSON.stringify({ ok: false, why: 'no game window', windows: app.windows().map(w => w.url()) })); await app.close(); process.exit(1); }
  const errors = [], requests = [];
  win.on('console', m => { if (m.type() === 'error') errors.push(m.text()); }); win.on('pageerror', e => errors.push(e.message));
  win.on('request', r => requests.push(r.url()));
  win.on('console', m => console.error('[page]', m.type(), m.text()));
  const loaded = await win.waitForFunction(() => window.__holdthat && __holdthat.state.mode === 'title', null, { polling: 250, timeout: 90000 }).then(() => true, () => false);
  if (!loaded) { if (process.argv[2]) await win.screenshot({ path: process.argv[2] }); console.log(JSON.stringify({ ok: false, url: win.url(), errors, requests: requests.slice(0, 10) })); await app.close(); process.exit(1); }
  const title = await win.title();
  // Training opens in place on the title: Full training is under it
  await win.click('#trainMenu'); await win.click('#trainBtn'); await win.waitForTimeout(500); await win.evaluate(() => __holdthat.skipIntro());
  // the battle clock advances on real frames, which a GPU-less runner draws seconds apart
  await win.waitForFunction(() => __holdthat.state.mode === 'play' && __holdthat.world.time > 0, null, { polling: 250, timeout: 60000 }).catch(() => { });
  const r = await win.evaluate(() => ({ mode: __holdthat.state.mode, time: __holdthat.world.time, origin: location.origin, fonts: document.fonts.check('700 20px "Big Shoulders Display"'), version: document.getElementById('gameVersion').textContent }));
  if (process.argv[2]) await win.screenshot({ path: process.argv[2] });
  await app.close();
  const outside = requests.filter(u => !u.startsWith('app://'));
  const ok = /Hold That/i.test(title) && r.mode === 'play' && r.time > 0 && r.fonts && r.version === `v${require('../package.json').version}` && errors.length === 0 && outside.length === 0;
  console.log(JSON.stringify({ ok, title, ...r, errors: errors.slice(0, 3), outside: outside.slice(0, 3) }));
  process.exit(ok ? 0 : 1);
})().catch(e => { console.error(e); process.exit(2); });
