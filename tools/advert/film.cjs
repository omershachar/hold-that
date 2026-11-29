// Film one scene of the advert under a faked clock (true game speed), built on tools/clip.cjs.
//   node tools/advert/film.cjs <scene> [--preview] [--url http://127.0.0.1:8801/] [--out clips/advert]
// It needs a server of its own (npm run build, then HOST=127.0.0.1 node server/serve.mjs 8801). Frames go to <out>/frames/<scene>/,
// or <out>/preview/ at a third of the frames and a quarter of the pixels. Filming is about 1.7 s a frame at top quality,
// and three scenes can be filmed at once. Then tools/advert/edit.sh cuts the frames into the advert.
// A scene (scenes.cjs) is { mode, tick, seconds, fp, init, frame }: init and frame are page-side functions.
// init(b, H) runs once after the battle has been stepped to world.tick === tick; frame(b, H, i, t) runs before each
// drawn frame and sets the camera (H.cam(pos, look)) and any staged commands. H is the helper object below.
const fs = require('fs'), path = require('path'), { execFileSync } = require('child_process');
const { chromium } = require('playwright');
const { ARGS } = require('../e2e-lib.cjs');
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
  await page.goto(url); await page.waitForFunction(() => window.__battleroom && __battleroom.state.mode === 'title', null, { polling: 250, timeout: 120000 });
  await page.addStyleTag({ content: 'html.clip-outside body > :not(#c) { visibility: hidden !important; } #lockhint { display: none !important; }' });
  const info = await page.evaluate(([mode, tick, q, init, frame, fp]) => {
    const b = __battleroom, V = b.THREE.Vector3; b.GFX.auto = false; b.applyQuality(q < 0 ? b.QUALITY.length - 1 : q, 'film'); b.startBattle(mode, { side: 0 }); b.skipIntro(); b.setManual(true);
    while (b.world.tick < tick) b.step(1);
    document.documentElement.classList.toggle('clip-outside', !fp);
    const H = window.__H = { V, v: (x, y, z) => new V(x, y, z), S: id => b.world.soldiers[id], st: {},
      // where a soldier will be when the frame is drawn (the sim moves two ticks between setting the camera and drawing)
      at: s => s.pos.clone().addScaledVector(s.vel, 1 / 30),
      cam(p, look) { b.freecam(p.toArray(), look.toArray()); },
      // a camera that eases toward where it is asked to be
      ease(p, look, k = 0.2) { const st = H.st; st.p = st.p ? st.p.lerp(p, k) : p.clone(); st.l = st.l ? st.l.lerp(look, Math.min(1, k * 2)) : look.clone(); H.cam(st.p, st.l); },
      // park everyone but these ids far away, still and out of the fight
      park(keep) { let n = 0; for (const m of b.world.soldiers) if (!keep.includes(m.id)) { m.pos.set(300 + 6 * n++, 300, 300); m.vel.set(0, 0, 0); m.dormant = true; if (m.ai) { m.ai.think = 1e9; m.ai.cmd.fire = false; m.ai.cmd.push = null; m.ai.cmd.move = [0, 0]; } } },
      // a bot put somewhere, facing a direction, holding still, doing only what the scene tells it
      place(id, pos, face, hand) { const m = b.world.soldiers[id], c = m.ai.cmd, d = new V(...face).normalize(); m.pos.set(...pos); m.vel.set(0, 0, 0); m.spin.set(0, 0, 0); m.grab = false; m.contact = null; m.crawl = null; m.swing = null; m.shieldT = -99; m.ai.think = 1e9;
        // the command's q is a camera's, looking along -Z: the body faces where it looks
        const q = new b.THREE.Quaternion().setFromUnitVectors(new V(0, 0, -1), d); if (d.z > 0.9999) q.set(0, 1, 0, 0);
        c.q = q.toArray(); c.aim = d.toArray(); c.move = [0, 0]; c.push = null; c.fire = false; c.guard = false; c.slash = false; c.throw = false; c.line = 0; c.grab = false; c.autoCatch = false; c.tuck = false; if (hand) m.hand = hand; return m; },
      aim(id, toward) { const m = b.world.soldiers[id]; m.ai.cmd.aim = toward.clone().sub(m.pos).normalize().toArray(); },
    };
    window.__frame = new Function('b', 'H', 'i', 't', `return (${frame})(b, H, i, t)`);
    window.__init = () => { if (init) new Function('b', 'H', `return (${init})(b, H)`)(b, H); b.setManual(false); return b.world.tick; };
    window.__drawn = 0; const count = () => { window.__drawn++; requestAnimationFrame(count); }; requestAnimationFrame(count);
    return { tick: b.world.tick, quality: b.GFX.level, n: b.world.soldiers.length, now: Date.now() };
  }, [sc.mode, sc.tick || 0, preview ? 1 : -1, sc.init ? sc.init.toString() : null, sc.frame.toString(), !!sc.fp]);
  console.log(name, JSON.stringify(info));
  // the world is held (manual) until the clock is paused and the page is drawing a frame for every step of it:
  // otherwise it runs on by itself while four browsers fight for the processor, and the scene starts late
  await page.clock.pauseAt(new Date((await page.evaluate(() => Date.now())) + 120000)); // far enough ahead that a busy machine cannot have passed it already
  // after the jump the page may not draw for a while of its own clock: run that out in big steps (the world is held), then make sure small steps draw
  const drawn = () => page.evaluate(() => window.__drawn);
  for (let k = 0, d0 = await drawn(); ; k++) { await page.clock.runFor(1000); if (await drawn() > d0) break; if (k > 900) throw new Error('the page never drew'); }
  for (let k = 0, d0 = await drawn(); ; k++) { await page.clock.runFor(1000 / FPS); if (await drawn() >= d0 + 3) break; if (k > 900) throw new Error('the page stopped drawing'); }
  const tick0 = await page.evaluate(() => window.__init()); console.log(name, 'starts at tick', tick0);
  const t0 = Date.now(), notes = [];
  for (let i = 0; i < N; i++) {
    const note = await page.evaluate(([i, t]) => window.__frame(__battleroom, window.__H, i, t), [i, i / FPS]);
    if (note) notes.push(`${i}: ${typeof note === 'string' ? note : JSON.stringify(note)}`);
    await page.clock.runFor(1000 / FPS);
    if (i % EVERY === 0) await page.screenshot({ path: path.join(dir, `f${String(i / EVERY).padStart(5, '0')}.jpg`), type: 'jpeg', quality: preview ? 80 : 93 });
    if (!preview && i % 30 === 0) console.log(`${name} ${i}/${N} (${Math.round((Date.now() - t0) / 1000)} s)`);
  }
  const tick1 = await page.evaluate(() => __battleroom.world.tick); console.log(`${name}: ${tick1 - tick0} ticks in ${N} frames (true speed is ${N * 2})`);
  await browser.close();
  if (notes.length) console.log(notes.join('\n'));
  // a contact sheet to read: sixteen frames across the scene
  const n = Math.ceil(N / EVERY), sheet = path.join(OUT, `${name}.jpg`);
  execFileSync('ffmpeg', ['-v', 'error', '-y', '-i', path.join(dir, 'f%05d.jpg'), '-vf', `select='not(mod(n\\,${Math.max(1, Math.ceil(n / 16))}))',scale=480:-1,tile=4x4`, '-frames:v', '1', '-q:v', '4', sheet]);
  console.log(`${name}: ${n} frames in ${Math.round((Date.now() - t0) / 1000)} s -> ${sheet}`);
})().catch(e => { console.error(e); process.exit(1); });
