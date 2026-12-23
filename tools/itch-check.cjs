#!/usr/bin/env node
// What itch.io refuses or breaks, looked for before an upload: `node tools/itch-check.cjs <dist-itch>` (mise run itch runs it).
// The page's limits are itch's own (https://itch.io/docs/creators/html5). Then the page is played as itch shows it: in a frame,
// from a folder of another site, with no game server behind it.
const fs = require('node:fs'), path = require('node:path'), http = require('node:http');
const { chromium } = require('playwright');
const root = path.resolve(process.argv[2] || 'dist-itch'), page5 = path.join(root, 'html5');
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.wasm': 'application/wasm', '.json': 'application/json', '.webmanifest': 'application/manifest+json', '.mp4': 'video/mp4', '.webp': 'image/webp', '.png': 'image/png' };
let bad = 0; const say = (ok, what) => { if (!ok) bad++; console.log(`${ok ? 'ok  ' : 'FAIL'}  ${what}`); };
const walk = d => fs.readdirSync(d, { withFileTypes: true }).flatMap(e => e.isDirectory() ? walk(path.join(d, e.name)) : [path.join(d, e.name)]);
(async () => {
  const files = walk(page5), sizes = files.map(f => fs.statSync(f).size), mb = n => Math.round(n / 1e6), total = sizes.reduce((a, b) => a + b, 0), big = Math.max(...sizes);
  say(files.length <= 1000 && total <= 500e6 && big <= 200e6 && files.every(f => path.relative(page5, f).length <= 240), `the page is inside itch's limits: ${files.length} files of 1000, ${mb(total)} MB of 500, the biggest ${mb(big)} of 200`);
  for (const [os, exe] of [['windows', 'Hold That.exe'], ['linux', 'hold-that']]) {
    say(fs.existsSync(path.join(root, os, exe)) && fs.readFileSync(path.join(root, os, '.itch.toml'), 'utf8').includes(`"${exe}"`), `${os}: the itch app is told what to start, and it is there`);
    say(fs.readFileSync(path.join(root, os, 'resources', 'app.asar')).includes('{"url":""}'), `${os}: the game's own updater is off`);
  }
  const missing = new Set();
  const cdn = http.createServer((q, r) => {
    const f = path.join(page5, decodeURIComponent(new URL(q.url, 'http://x').pathname).replace(/^\/html\/123\//, '')); // itch serves an upload from a folder like this one
    if (!q.url.startsWith('/html/123/') || !f.startsWith(page5 + path.sep) || !fs.existsSync(f) || !fs.statSync(f).isFile()) { missing.add(q.url); r.writeHead(403).end(); return; }
    r.writeHead(200, { 'content-type': TYPES[path.extname(f)] || 'application/octet-stream' }); fs.createReadStream(f).pipe(r);
  });
  await new Promise(d => cdn.listen(0, '127.0.0.1', d));
  const src = `http://127.0.0.1:${cdn.address().port}/html/123/index.html`;
  const site = http.createServer((q, r) => r.writeHead(200, { 'content-type': 'text/html' }).end(`<body style="margin:0"><iframe src="${src}" allow="autoplay; fullscreen *; gamepad; pointer-lock" allowfullscreen style="border:0;width:1280px;height:720px"></iframe>`));
  await new Promise(d => site.listen(0, '127.0.0.1', d));
  const browser = await chromium.launch({ executablePath: process.env.CHROME || undefined, args: ['--no-sandbox', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const p = await browser.newPage({ viewport: { width: 1280, height: 720 } }), errors = []; p.on('pageerror', e => errors.push(e.message));
  await p.goto(`http://localhost:${site.address().port}/`); // (localhost and 127.0.0.1 are two sites to a browser, as itch.io and its file server are)
  const game = await (await p.waitForSelector('iframe')).contentFrame();
  const played = await game.waitForFunction(() => window.__holdthat && __holdthat.state.mode === 'title', null, { polling: 250, timeout: 90000 }).then(async () => {
    if (process.argv[3]) await p.screenshot({ path: process.argv[3] });
    await game.click('#trainMenu'); await game.click('#trainBtn'); await p.waitForTimeout(500); await game.evaluate(() => __holdthat.skipIntro());
    await game.waitForFunction(() => __holdthat.state.mode === 'play' && __holdthat.world.time > 0, null, { polling: 250, timeout: 60000 }); return true;
  }).catch(e => { console.log(String(e).slice(0, 300)); return false; });
  if (process.argv[4]) await p.screenshot({ path: process.argv[4] });
  say(played, 'the page starts and plays in a frame, from a folder of another site');
  // (the page asks its own server what it offers, and does without when there is none. The service worker is left out on purpose)
  const lost = [...missing].filter(u => u !== '/api/info' && !u.endsWith('/sw.js') && u !== '/favicon.ico');
  say(!lost.length, lost.length ? `the page asked for what is not there: ${lost.slice(0, 5).join(', ')}` : 'the page finds every file it asks for');
  say(!errors.length, errors.length ? `the page threw: ${errors.slice(0, 3).join(' | ')}` : 'the page throws nothing');
  await browser.close(); cdn.close(); site.close(); process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
