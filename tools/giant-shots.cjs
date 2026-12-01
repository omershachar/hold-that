// Pictures of the giants (src/sim/giants.js, src/client/giantfig.js), staged through the debug hook on a dev server you name:
//   node tools/giant-shots.cjs <url> [--out clips/giants]
// a giant from the ground, one reaching for a pilot, the nape from behind, a giant that is down, and the wilds with giants outside the wall. Refuses the live game's port (8790)
const path = require('path'), fs = require('fs'), { chromium } = require('playwright');
const argv = process.argv.slice(2), url = argv.find(a => /^https?:/.test(a)), arg = (k, d) => { const i = argv.indexOf(k); return i >= 0 ? argv[i + 1] : d; };
if (!url) { console.error('usage: node tools/giant-shots.cjs <dev server url> [--out dir]'); process.exit(2); }
if (/:8790(\/|$)/.test(url)) { console.error('refused: 8790 is the live game'); process.exit(2); }
const OUT = path.resolve(arg('--out', 'clips/giants'));
(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const page = await (await browser.newContext({ viewport: { width: 1280, height: 720 }, serviceWorkers: 'block' })).newPage(); page.setDefaultTimeout(120000);
  const errors = []; page.on('pageerror', e => errors.push(String(e)));
  await page.goto(url.replace(/\/?$/, '/')); await page.waitForFunction(() => window.__battleroom && window.__battleroom.startBattle);
  const B = (fn, a) => page.evaluate(fn, a);
  const shot = async (name, wait = 600) => { await page.waitForTimeout(wait); const f = path.join(OUT, name + '.jpg'); await page.screenshot({ path: f, type: 'jpeg', quality: 85 }); console.log(f); };
  const start = map => B(map => { const b = window.__battleroom; b.startBattle('hunt', { map }); b.skipIntro(); b.setManual(true); document.getElementById('hud') && (document.getElementById('hud').style.visibility = 'hidden'); }, map);

  // the forest: giant 0 awake, the others standing; the pilot hovers where the shot needs them
  await start('forest');
  await B(() => { const b = window.__battleroom, w = b.world; for (const g of w.giants) g.still = g !== w.giants[0]; for (const s of w.soldiers) if (s !== b.player) s.dormant = true; });
  // 1. from the ground, in front of it, looking up
  await B(() => { const b = window.__battleroom, g = b.world.giants[0], f = g.face, p = b.player; p.pos.set(g.pos.x + f[0] * 40, g.pos.y + 30, g.pos.z + f[1] * 40); b.step(30);
    b.freecam([g.pos.x + f[0] * 9 + f[1] * 3, g.pos.y + 1.7, g.pos.z + f[1] * 9 - f[0] * 3], [g.pos.x, g.pos.y + 12.5, g.pos.z]); });
  await shot('1-from-the-ground', 1500);
  // 2. reaching for a pilot hovering in front of it
  const reach = await B(() => { const b = window.__battleroom, w = b.world, g = w.giants[0], f = g.face, p = b.player, at = [g.pos.x + f[0] * 6, g.pos.y + 10, g.pos.z + f[1] * 6];
    for (let i = 0; i < 400; i++) { if (!p.inHand) { p.pos.set(...at); p.vel.set(0, 0, 0); p.contact = null; } b.step(1); const a = g.act; if (a && (a.kind === 'hold' || a.kind === 'grab' && (w.time - a.t0) / a.T > 0.55 || a.kind === 'swipe' && (w.time - a.t0) / a.T > 0.55)) break; }
    b.freecam([g.pos.x + f[0] * 4 - f[1] * 16, g.pos.y + 8, g.pos.z + f[1] * 4 + f[0] * 16], [g.pos.x + f[0] * 4, g.pos.y + 10, g.pos.z + f[1] * 4]); return g.act && g.act.kind; });
  console.log('act', reach); await shot('2-reaching-for-a-pilot', 1200);
  // 3. the nape from behind, a little above, as you would come in on a rope
  await B(() => { const b = window.__battleroom, w = b.world, g = w.giants[0], p = b.player; for (const h of w.giants) h.still = true; p.pos.set(g.pos.x + 60, g.pos.y + 40, g.pos.z); b.step(5);
    const f = g.face, n = g.weak.c; b.freecam([n.x - f[0] * 6.5 + f[1] * 1.5, n.y + 2.2, n.z - f[1] * 6.5 - f[0] * 1.5], [n.x, n.y - 0.6, n.z]); });
  await shot('3-the-nape-from-behind', 1500);
  // 4. down: on its face, a body to stand on
  await B(() => { const b = window.__battleroom, g = b.world.giants[0], f = g.face; g.down = true; g.upAt = 1e9; b.freecam([g.pos.x + f[1] * 14 - f[0] * 4, g.pos.y + 6, g.pos.z - f[0] * 14 - f[1] * 4], [g.pos.x + f[0] * 7, g.pos.y, g.pos.z + f[1] * 7]); });
  await shot('4-a-giant-down', 2600);

  // 5. the wilds: from high over the wall, the giants out on the ground beyond it
  await start('wilds');
  const view = await B(() => { const b = window.__battleroom, w = b.world, t = w.town; for (const s of w.soldiers) if (s !== b.player) s.dormant = true;
    // the direction from the town with the most giants within 300 m of the wall
    let best = null, bn = -1; for (let k = 0; k < 16; k++) { const a = k * Math.PI / 8, n = w.giants.filter(g => { const d = Math.hypot(g.pos.x - t.x, g.pos.z - t.z), ga = Math.atan2(g.pos.z - t.z, g.pos.x - t.x); return d < t.r + 330 && Math.abs(Math.atan2(Math.sin(ga - a), Math.cos(ga - a))) < 0.5; }).length; if (n > bn) { bn = n; best = a; } }
    const c = Math.cos(best), s = Math.sin(best), y = t.ground; b.player.pos.set(t.x, y + 2, t.z); b.step(5);
    b.freecam([t.x + c * (t.r - 30), y + 75, t.z + s * (t.r - 30)], [t.x + c * (t.r + 170), y + 5, t.z + s * (t.r + 170)]); return bn; });
  console.log('giants that way', view); await shot('5-the-wilds-outside-the-wall', 3500);
  console.log(errors.length ? 'page errors: ' + errors.join(' | ') : 'no page errors');
  await browser.close();
})().catch(e => { console.error(e); process.exit(1); });
