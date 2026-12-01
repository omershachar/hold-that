// Pictures of the deepwood (src/sim/deepwood.js) and of the giants in their world (felling, sniffing, turning the head right round), staged through the debug hook on a dev server you name,
// and the draw calls at each quality level, measured:  node tools/deepwood-shots.cjs <url> [--out clips/giants-world]. Refuses the live game's port (8790)
const path = require('path'), fs = require('fs'), { chromium } = require('playwright');
const argv = process.argv.slice(2), url = argv.find(a => /^https?:/.test(a)), arg = (k, d) => { const i = argv.indexOf(k); return i >= 0 ? argv[i + 1] : d; };
if (!url) { console.error('usage: node tools/deepwood-shots.cjs <dev server url> [--out dir]'); process.exit(2); }
if (/:8790(\/|$)/.test(url)) { console.error('refused: 8790 is the live game'); process.exit(2); }
const OUT = path.resolve(arg('--out', 'clips/giants-world'));
(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const page = await (await browser.newContext({ viewport: { width: 1280, height: 720 }, serviceWorkers: 'block' })).newPage(); page.setDefaultTimeout(180000);
  const errors = []; page.on('pageerror', e => errors.push(String(e)));
  await page.goto(url.replace(/\/?$/, '/')); await page.waitForFunction(() => window.__battleroom && window.__battleroom.startBattle);
  const B = (fn, a) => page.evaluate(fn, a);
  const shot = async (name, wait = 600) => { await page.waitForTimeout(wait); const f = path.join(OUT, name + '.jpg'); await page.screenshot({ path: f, type: 'jpeg', quality: 85 }); console.log(f); };
  const start = map => B(map => { const b = window.__battleroom; b.startBattle('hunt', { map }); b.skipIntro(); b.setManual(true); const h = document.getElementById('hud'); if (h) h.style.visibility = 'hidden';
    for (const s of b.world.soldiers) if (s !== b.player) s.dormant = true; }, map);
  // the draw calls of one frame as the camera is now (renderer.info, summed over every pass)
  const calls = () => page.evaluate(() => new Promise(ok => { const r = window.__battleroom.renderer; r.info.autoReset = false; r.info.reset(); requestAnimationFrame(() => requestAnimationFrame(() => { const n = r.info.render.calls; r.info.autoReset = true; ok(n); })); }));
  // a giant doing one odd thing (giants.js startOdd), the player parked far off and still: the others are drawn again until it is that one
  const oddOne = (kind, secs) => B(([kind, secs]) => { const b = window.__battleroom, w = b.world, p = b.player, g = w.giants.find(x => !x.down);
    for (const h of w.giants) h.still = h !== g; p.pos.set(g.pos.x + 600, g.pos.y + 60, g.pos.z); p.vel.set(0, 0, 0);
    for (let i = 0; i < 4000 && !(g.odd && g.odd.kind === kind); i++) { if (g.odd) { g.odd = null; } g.oddAt = 0; g.hunt = 0; b.step(1); p.pos.set(g.pos.x + 600, g.pos.y + 60, g.pos.z); p.vel.set(0, 0, 0); }
    g.odd.T = 60; for (let i = 0; i < secs * 60; i++) { b.step(1); p.pos.set(g.pos.x + 600, g.pos.y + 60, g.pos.z); p.vel.set(0, 0, 0); }
    const f = [Math.cos(g.yaw), Math.sin(g.yaw)]; b.freecam([g.pos.x + f[0] * 10 * g.sc - f[1] * 18 * g.sc, g.pos.y + 6 * g.sc, g.pos.z + f[1] * 10 * g.sc + f[0] * 18 * g.sc], [g.pos.x, g.pos.y + 7 * g.sc, g.pos.z]);
    return { kind: g.odd && g.odd.kind, mode: g.mode, pose: g.pose, size: g.size }; }, [kind, secs]);

  // the deepwood
  await start('deepwood');
  const info = await B(() => { const b = window.__battleroom, w = b.world, s = w.starts[0], big = w.stars.filter(st => st.part === 'trunk' && st.max.y - st.min.y >= 100);
    return { boxes: w.stars.length, big: big.length, giants: w.giants.length, start: s }; }); console.log('deepwood', JSON.stringify(info));
  const draws = {};
  for (const level of [0, 1, 2]) { await B(l => window.__battleroom.applyQuality(l, 'shots'), level); await B(() => window.__battleroom.freecam(null)); await page.waitForTimeout(800); draws[level] = { game: await calls() };
    await B(() => { const b = window.__battleroom, s = b.world.starts[0]; b.freecam([s[0], s[1] + 3, s[2]], [0, s[1] + 20, 0]); }); await page.waitForTimeout(400); draws[level].across = await calls(); }
  console.log('draw calls (Low, Medium, High): ' + JSON.stringify(draws)); await B(() => window.__battleroom.applyQuality(1, 'shots'));
  // 1. over the forest from high up, toward the middle
  await B(() => { const b = window.__battleroom, s = b.world.starts[0]; b.freecam([s[0], s[1] + 170, s[2]], [s[0] * 0.3, s[1] + 40, s[2] * 0.3]); }); await shot('1-the-deepwood-from-above', 3000);
  // 2. on the ground among the giant trees: the nearest one to the start, from 30 m off, looking up its trunk
  await B(() => { const b = window.__battleroom, w = b.world, s = w.starts[0], t = w.stars.filter(st => st.part === 'trunk' && st.max.y - st.min.y >= 100).sort((a, c) => Math.hypot(a.c.x - s[0], a.c.z - s[2]) - Math.hypot(c.c.x - s[0], c.c.z - s[2]))[0];
    const d = Math.hypot(t.c.x - s[0], t.c.z - s[2]) || 1, ux = (t.c.x - s[0]) / d, uz = (t.c.z - s[2]) / d; b.freecam([t.c.x - ux * 34, t.min.y + 2, t.c.z - uz * 34], [t.c.x, t.min.y + 45, t.c.z]); }); await shot('2-under-a-giant-tree', 2500);
  // 3. the gorge: over its edge, looking along it
  await B(() => { const b = window.__battleroom, w = b.world, beds = w.stars.filter(st => st.part === 'bed' && st.max.x - st.min.x > 40 && Math.abs(st.c.x) < 400).sort((a, c) => Math.abs(a.c.x) - Math.abs(c.c.x)), g = beds[0];
    b.freecam([g.c.x - 60, g.max.y + 45, g.c.z + 30], [g.c.x + 80, g.max.y, g.c.z]); }); await shot('3-the-gorge', 2500);
  // 4, 5. a giant sniffing the ground; one with its head turned right round
  console.log('sniff', JSON.stringify(await oddOne('sniff', 1.5))); await shot('4-a-giant-sniffing', 1500);
  console.log('turn', JSON.stringify(await oddOne('turn', 4))); await shot('5-a-giant-turns-its-head-round', 1500);

  // 6, 7. the forest: a giant tears down the trunk a pilot hangs on; mid fall, then the log
  await start('forest');
  const fell = await B(() => { const b = window.__battleroom, w = b.world, g = w.giants[0], s = b.player; for (const h of w.giants) h.still = h !== g;
    const t = w.stars.filter(st => st.part === 'trunk').sort((a, c) => Math.hypot(a.c.x - g.pos.x, a.c.z - g.pos.z) - Math.hypot(c.c.x - g.pos.x, c.c.z - g.pos.z))[0], dx = g.pos.x - t.c.x, dz = g.pos.z - t.c.z, d = Math.hypot(dx, dz), ux = dx / d, uz = dz / d;
    g.pos.set(t.c.x + ux * 7.5, g.pos.y, t.c.z + uz * 7.5); g.yaw = g.look = Math.atan2(-uz, -ux); g.shook = t.i; const V = b.THREE.Vector3, p = new V(t.c.x + ux * 2.5, t.min.y + 30, t.c.z + uz * 2.5);
    s.line = { side: 1, at: new V(t.c.x + ux * 1.5, t.min.y + 32, t.c.z + uz * 1.5), body: null, r: 2, u: 0, t: 5, v0: 0 }; s.wasLine = 1; let fallAt = -1;
    for (let i = 0; i < 600 && fallAt < 0; i++) { s.pos.copy(p); s.vel.set(0, 8, 0); s.contact = null; b.step(1); if (w.felled && w.felled.length) fallAt = w.tick; }
    const rec = w.felled && w.felled[0]; if (!rec) return null; b.step(Math.round(rec.T * 0.55 * 60));
    b.freecam([t.c.x - rec.dir[1] * 55 + rec.dir[0] * 20, t.min.y + 18, t.c.z + rec.dir[0] * 55 + rec.dir[1] * 20], [t.c.x + rec.dir[0] * 20, t.min.y + 20, t.c.z + rec.dir[1] * 20]); return { tall: rec.h, T: rec.T, dir: rec.dir, star: rec.star }; });
  console.log('fell', JSON.stringify(fell)); await shot('6-a-tree-falling', 300);
  await B(() => { const b = window.__battleroom; b.step(150); }); await shot('7-the-log', 1500);
  console.log(errors.length ? 'page errors: ' + errors.join(' | ') : 'no page errors');
  await browser.close();
})().catch(e => { console.error(e); process.exit(1); });
