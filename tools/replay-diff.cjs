// Where does a recording's replay in the game's page part from its replay in plain Node? Replays it in both, the page drawing a frame every two ticks as a film does,
// takes every soldier's and giant's fields (tools/replay-diff-lib.mjs) each tick from --from on, and names the first field that differs and its tick.
//   node tools/replay-diff.cjs <recording.json> <dev server url> [--from 0] [--to end]
// The url is a dev server of your own (the live game's port, 8790, is refused)
const fs = require('fs'), path = require('path'), { pathToFileURL } = require('url');
const argv = process.argv.slice(2), arg = (k, d) => { const i = argv.indexOf(k); return i >= 0 ? argv[i + 1] : d; };
const file = argv[0], url = argv.find(a => /^https?:/.test(a)); if (!file || !url) { console.error('usage: node tools/replay-diff.cjs <recording.json> <dev server url> [--from n] [--to n]'); process.exit(2); }
if (/:8790(\/|$)/.test(url)) { console.error('refused: 8790 is the live game'); process.exit(2); }
const rec = JSON.parse(fs.readFileSync(file, 'utf8')), from = +arg('--from', 0), to = +arg('--to', rec.steps.length);
(async () => {
  const lib = await import(pathToFileURL(path.join(__dirname, 'replay-diff-lib.mjs')).href), sim = await import(pathToFileURL(path.join(__dirname, '../src/sim/index.js')).href);
  const { startReplay } = await import(pathToFileURL(path.join(__dirname, '../src/sandbox/replay.js')).href), THREE = await import('three');
  const r = startReplay(rec, sim, n => n === 'Vector3' ? new THREE.Vector3() : n === 'Quaternion' ? new THREE.Quaternion() : {}), node = new Map();
  while (r.w.tick < to) { r.feed(); sim.step(r.w); sim.drainEvents(r.w); r.check(); if (r.w.tick >= from) node.set(r.w.tick, lib.snapshot(r.w)); } r.done();
  console.log(`node: ${r.diverged === null ? 'replays to every hash' : 'diverged at ' + r.diverged}`);
  const { chromium } = require('playwright'), { ARGS } = require('./e2e-lib.cjs');
  const browser = await chromium.launch({ executablePath: process.env.CHROME, args: ARGS }), page = await (await browser.newContext({ viewport: { width: 640, height: 360 } })).newPage(); page.setDefaultTimeout(600000);
  page.on('pageerror', e => console.log('page error:', e.message));
  await page.goto(url); await page.waitForFunction(() => window.__battleroom && __battleroom.state.mode === 'title', null, { polling: 250, timeout: 180000 });
  const res = await page.evaluate(async ([rec, from, to]) => {
    const b = __battleroom, sim = await import('/src/sim/index.js'), { startReplay } = await import('/src/sandbox/replay.js'), lib = await import('/tools/replay-diff-lib.mjs'), T = b.THREE;
    b.setManual(true); const r = startReplay(rec, sim, n => n === 'Vector3' ? new T.Vector3() : n === 'Quaternion' ? new T.Quaternion() : {}), w = r.w;
    b.startBattle(rec.cfg.battle, { online: { world: w, pilot: -1, watch: true } }); b.state.online = false; b.setManual(true);
    b.tap((tw, phase) => { if (tw !== w) return; if (phase) r.check(); else r.feed(); });
    const snaps = [], frame = () => new Promise(ok => requestAnimationFrame(() => ok()));
    while (w.tick < to) { b.step(1); if (w.tick >= from) snaps.push(lib.snapshot(w)); if (w.tick % 2 === 0) await frame(); }
    r.done(); return { snaps, diverged: r.diverged };
  }, [rec, from, to]);
  console.log(`page: ${res.diverged === null ? 'replays to every hash' : 'diverged at ' + res.diverged}`);
  let found = null; for (const s of res.snaps) { const d = lib.firstDiff(node.get(s.tick), s); if (d) { found = { tick: s.tick, ...d }; break; } }
  console.log(found ? `first difference: tick ${found.tick}, ${found.path}: node ${JSON.stringify(found.a)}, page ${JSON.stringify(found.b)}` : 'no field differs');
  await browser.close();
})().catch(e => { console.error(e); process.exit(1); });
