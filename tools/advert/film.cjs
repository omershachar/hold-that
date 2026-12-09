// Film one scene of the advert under a faked clock (true game speed), built on tools/clip.cjs.
//   node tools/advert/film.cjs <scene> [--preview] [--url http://127.0.0.1:8801/] [--out clips/advert]
// It needs a server of its own (npm run build, then HOST=127.0.0.1 node server/serve.mjs 8801). Frames go to <out>/frames/<scene>/,
// or <out>/preview/ at a third of the frames and a quarter of the pixels. Filming is about 1.7 s a frame at top quality,
// and three scenes can be filmed at once. Then tools/advert/edit.sh cuts the frames into the advert.
// A scene (scenes.cjs) is { mode, map, tick, seconds, fp, init, frame } (map: a room by name, else the page's chosen one): init and frame are page-side functions.
// init(b, H) runs once after the battle has been stepped to world.tick === tick; frame(b, H, i, t) runs before each
// drawn frame and sets the camera (H.cam(pos, look)) and any staged commands. H is the helper (makeHelper in src/sandbox/situations.js).
const fs = require('fs'), path = require('path'), { execFileSync } = require('child_process');
const { chromium } = require('playwright');
const { ARGS } = require('../e2e-lib.cjs'), { holdClock } = require('../clip.cjs');
const argv = process.argv.slice(2), arg = (k, d) => { const i = argv.indexOf(k); return i >= 0 ? argv[i + 1] : d; };
const scenes = require('./scenes.cjs'), name = argv[0], sc = scenes[name], preview = argv.includes('--preview'), url = arg('--url', 'http://127.0.0.1:8801/');
if (!sc) { console.error('scenes: ' + Object.keys(scenes).join(', ')); process.exit(1); }
const FPS = 30, EVERY = preview ? 3 : 1, N = Math.round(sc.seconds * FPS), OUT = path.resolve(arg('--out', 'clips/advert'), preview ? 'preview' : 'frames'), dir = path.join(OUT, name);
fs.rmSync(dir, { recursive: true, force: true }); fs.mkdirSync(dir, { recursive: true });

(async () => {
  const browser = await chromium.launch({ args: ARGS }), size = preview ? { width: 640, height: 360 } : { width: 1280, height: 720 };
  const page = await (await browser.newContext({ viewport: size })).newPage(); page.setDefaultTimeout(240000);
  page.on('pageerror', e => console.log('page error:', e.message));
  await page.clock.install();
  await page.goto(url); await page.waitForFunction(() => window.__holdthat && __holdthat.state.mode === 'title', null, { polling: 250, timeout: 120000 });
  await page.addStyleTag({ content: 'html.clip-outside body > :not(#c) { visibility: hidden !important; } #lockhint { display: none !important; }' });
  const info = await page.evaluate(([mode, tick, q, init, frame, fp, helper, map]) => {
    const b = __holdthat; b.GFX.auto = false; b.applyQuality(q < 0 ? b.QUALITY.length - 1 : q, 'film'); b.startBattle(mode, { side: 0, ...(map ? { map } : {}) }); b.skipIntro(); b.setManual(true);
    while (b.world.tick < tick) b.step(1);
    document.documentElement.classList.toggle('clip-outside', !fp);
    const H = window.__H = new Function('b', `return (${helper})(b)`)(b); // the helper that places and commands bots: makeHelper in src/sandbox/situations.js
    window.__frame = new Function('b', 'H', 'i', 't', `return (${frame})(b, H, i, t)`);
    window.__init = () => { if (init) new Function('b', 'H', `return (${init})(b, H)`)(b, H); b.setManual(false); return b.world.tick; };
    return { tick: b.world.tick, map: b.world.map, quality: b.GFX.level, n: b.world.soldiers.length, now: Date.now() };
  }, [sc.mode, sc.tick || 0, preview ? 1 : -1, sc.init ? sc.init.toString() : null, sc.frame.toString(), !!sc.fp, scenes.makeHelper.toString(), sc.map || null]);
  console.log(name, JSON.stringify(info));
  // the world is held (manual) until the clock is paused and the page is drawing a frame for every step of it (holdClock in tools/clip.cjs)
  await holdClock(page, FPS);
  const tick0 = await page.evaluate(() => window.__init()); console.log(name, 'starts at tick', tick0);
  const t0 = Date.now(), notes = [];
  for (let i = 0; i < N; i++) {
    const note = await page.evaluate(([i, t]) => window.__frame(__holdthat, window.__H, i, t), [i, i / FPS]);
    if (note) notes.push(`${i}: ${typeof note === 'string' ? note : JSON.stringify(note)}`);
    await page.clock.runFor(1000 / FPS);
    if (i % EVERY === 0) await page.screenshot({ path: path.join(dir, `f${String(i / EVERY).padStart(5, '0')}.jpg`), type: 'jpeg', quality: preview ? 80 : 93 });
    if (!preview && i % 30 === 0) console.log(`${name} ${i}/${N} (${Math.round((Date.now() - t0) / 1000)} s)`);
  }
  const tick1 = await page.evaluate(() => __holdthat.world.tick); console.log(`${name}: ${tick1 - tick0} ticks in ${N} frames (true speed is ${N * 2})`);
  await browser.close();
  if (notes.length) console.log(notes.join('\n'));
  // a contact sheet to read: sixteen frames across the scene
  const n = Math.ceil(N / EVERY), sheet = path.join(OUT, `${name}.jpg`);
  execFileSync('ffmpeg', ['-v', 'error', '-y', '-i', path.join(dir, 'f%05d.jpg'), '-vf', `select='not(mod(n\\,${Math.max(1, Math.ceil(n / 16))}))',scale=480:-1,tile=4x4`, '-frames:v', '1', '-q:v', '4', sheet]);
  console.log(`${name}: ${n} frames in ${Math.round((Date.now() - t0) / 1000)} s -> ${sheet}`);
})().catch(e => { console.error(e); process.exit(1); });
