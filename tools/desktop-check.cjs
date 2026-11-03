#!/usr/bin/env node
// Launch the desktop app and check it the way a player would see it: the window opens on the title screen,
// the game runs offline from inside the app, a battle starts. Linux CI runs it under xvfb-run.
//   (cd desktop && npm ci && npm run app) && xvfb-run -a node tools/desktop-check.cjs [screenshot.png]
const path = require('node:path');
const { _electron: electron } = require('playwright');
(async () => {
  const app = await electron.launch({ args: [path.join(__dirname, '..', 'desktop'), '--no-sandbox', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'], executablePath: require(path.join(__dirname, '..', 'desktop', 'node_modules', 'electron')) });
  const win = await app.firstWindow(); const errors = [], requests = [];
  win.on('console', m => { if (m.type() === 'error') errors.push(m.text()); }); win.on('pageerror', e => errors.push(e.message));
  win.on('request', r => requests.push(r.url()));
  win.on('console', m => console.error('[page]', m.type(), m.text()));
  const loaded = await win.waitForFunction(() => window.__battleroom && __battleroom.state.mode === 'title', null, { timeout: 30000 }).then(() => true, () => false);
  if (!loaded) { if (process.argv[2]) await win.screenshot({ path: process.argv[2] }); console.log(JSON.stringify({ ok: false, url: win.url(), errors, requests: requests.slice(0, 10) })); await app.close(); process.exit(1); }
  const title = await win.title();
  await win.click('#trainBtn'); await win.waitForTimeout(500); await win.evaluate(() => __battleroom.skipIntro()); await win.waitForTimeout(1500);
  const r = await win.evaluate(() => ({ mode: __battleroom.state.mode, time: __battleroom.world.time, origin: location.origin, fonts: document.fonts.check('700 20px "Big Shoulders Display"') }));
  if (process.argv[2]) await win.screenshot({ path: process.argv[2] });
  await app.close();
  const outside = requests.filter(u => !u.startsWith('app://'));
  const ok = /Battle Room/.test(title) && r.mode === 'play' && r.time > 0 && r.fonts && errors.length === 0 && outside.length === 0;
  console.log(JSON.stringify({ ok, title, ...r, errors: errors.slice(0, 3), outside: outside.slice(0, 3) }));
  process.exit(ok ? 0 : 1);
})().catch(e => { console.error(e); process.exit(2); });
