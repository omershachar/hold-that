// Films every move of a soldier with every weapon, played with real keys and mouse buttons, from two cameras at once: the game's own third person (left) and one held ahead of him (right).
//   node tools/moves-film.cjs <url of a server of your own> <out folder> [--suit base] [--only gun,blade-cut] [--jobs 3]
// Each take is a fresh battle of the sandbox under a held clock (tools/clip.cjs), so it plays at true speed. Writes <out>/<take>.mp4, <out>/<take>.jpg (twelve moments of it) and <out>/takes.json, where each take says what happened in the rules
const fs = require('fs'), path = require('path'), { execFileSync } = require('child_process'), { launch, flownPlayers } = require('./e2e-lib.cjs'), { holdClock } = require('./clip.cjs');
const argv = process.argv.slice(2), url = argv[0], out = argv[1], arg = (k, d) => { const i = argv.indexOf(k); return i < 0 ? d : argv[i + 1]; };
if (!url || !out || url.startsWith('--')) { console.error('usage: node tools/moves-film.cjs <url of your own server> <out> [--suit base] [--only a,b] [--jobs 3]'); process.exit(2); }
if (['8790', '5174'].includes(new URL(url).port)) { console.error('refused: that is the live game'); process.exit(2); }
const FPS = 30, W = 640, H = 480, suit = arg('--suit', 'base'), only = arg('--only', '').split(',').filter(Boolean), jobs = +arg('--jobs', 3);
// a take: [name, what it shows, weapon, where (air, star: standing over a big star; foe: an enemy within reach), seconds, presses]. A press: [second, what, for how long]
const L = 'left', R = 'right', M = 'middle', K = { push: 'Space', grab: 'ShiftLeft', use: 'KeyF', tuck: 'KeyC', w: 'KeyW', a: 'KeyA', s: 'KeyS', d: 'KeyD', ropeL: 'KeyQ', ropeR: 'KeyE', reload: 'KeyR', nade: 'KeyG', thro: 'KeyT', stow: 'KeyY', last: 'Tab', 1: 'Digit1', 2: 'Digit2', 3: 'Digit3', 4: 'Digit4' };
const GUNS = [['gun', 'Gun'], ['m24', 'Rifle']], ALLW = [['gun', 'Gun'], ['blade', 'Sword'], ['m24', 'Rifle'], ['grenade', 'Grenade'], ['hands', 'Free hands']];
const TAKES = [
  ...ALLW.flatMap(([w, n]) => [
    [w + '-left', n + ': left button', w, 'air', 1.8, [[0.4, L, 0.1], [1.0, L, 0.1]]], [w + '-right', n + ': right button held', w, 'air', 1.8, [[0.4, R, 0.9]]], [w + '-middle', n + ': middle button', w, 'air', 1.2, [[0.4, M, 0.2]]],
    [w + '-grab', n + ': Grab on an enemy, then Push throws him', w, 'foe', 2.4, [[0.3, 'grab', 1.5], [1.4, 'push', 0.1]]], [w + '-grab-star', n + ': Grab, crawl, crouch, push off', w, 'star', 3.4, [[0.1, 'grab', 2.4], [0.7, 'w', 0.6], [1.4, 'd', 0.5], [2.0, 'tuck', 0.4], [2.5, 'push', 0.5]]],
    [w + '-use', n + ': Use', w, 'air', 1.0, [[0.3, 'use', 0.2]]], [w + '-tuck', n + ': tuck and out', w, 'air', 1.8, [[0.3, 'tuck', 0.9]]], [w + '-rope-left', n + ': left rope', w, 'rope', 1.3, [[0.2, 'ropeL', 0.8]]], [w + '-rope-right', n + ': right rope', w, 'rope', 1.3, [[0.2, 'ropeR', 0.8]]], [w + '-rope-both', n + ': both ropes', w, 'rope', 1.3, [[0.2, 'ropeL', 0.8], [0.2, 'ropeR', 0.8]]]]),
  ...GUNS.map(([w, n]) => [w + '-reload', n + ': reload', w, 'air', 3.2, [[0.2, L, 0.1], [0.6, 'reload', 0.1]]]),
  ['blade-combo', 'Sword: three cuts', 'blade', 'air', 2.4, [[0.3, L, 0.1], [0.75, L, 0.1], [1.2, L, 0.1]]], ['blade-stab', 'Sword: block, then stab', 'blade', 'air', 2.0, [[0.3, R, 1.2], [0.7, 'w', 0.6], [0.9, L, 0.1]]], ['blade-two', 'Sword: both hands, a heavy cut', 'blade', 'air', 2.4, [[0.3, 'grab', 1.8], [0.9, L, 0.1]]],
  ['blade-cut-foe', 'Sword: a cut that lands', 'blade', 'foe', 2.0, [[0.4, L, 0.1]]], ['blade-throw', 'Sword: thrown', 'blade', 'air', 1.6, [[0.4, 'thro', 0.1]]],
  ['draw-sword', 'Gun to sword, and back', 'gun', 'air', 2.6, [[0.4, '2', 0.1], [1.5, '1', 0.1]]], ['draw-all', 'Gun, sword, rifle, grenade, gun', 'gun', 'air', 4.0, [[0.4, '2', 0.1], [1.2, '3', 0.1], [2.0, '4', 0.1], [2.8, '1', 0.1]]], ['kick', 'A kick at a body in front', 'gun', 'foe', 1.6, [[0.4, 'push', 0.1]]], ['stow', 'Weapon away, and out again', 'gun', 'air', 2.0, [[0.4, 'stow', 0.1], [1.3, 'stow', 0.1]]],
].filter(t => !only.length || only.some(o => t[0] === o || t[0].startsWith(o + '-')));
const unit = a => { const l = Math.hypot(...a); return a.map(v => v / l); };
async function open(browser, view) {
  const ctx = await browser.newContext({ viewport: { width: W, height: H } }); await ctx.addInitScript(s => localStorage.setItem('hold-that.settings', JSON.stringify(s)), { sfx: 0, music: 0, musicOn: 0, suit, third: view === 'third' ? 1 : 0, hints: 0 });
  const p = await ctx.newPage(); p.setDefaultTimeout(120000); p.on('pageerror', e => console.log('page error:', e.message)); await p.clock.install(); await p.goto(url + (url.includes('?') ? '&' : '?') + 'suit=' + suit); await p.waitForFunction(() => window.__holdthat && __holdthat.state.mode === 'title', null, { polling: 250 });
  await p.addStyleTag({ content: 'body > :not(#c) { visibility: hidden !important; }' }); await p.evaluate(() => { const h = __holdthat; h.GFX.auto = false; h.applyQuality(h.QUALITY.length - 1, 'film'); }); return p;
}
async function take(p, view, [name, , weapon, where, secs, presses], held) {
  const dir = path.join(out, 'frames', name, view); fs.rmSync(dir, { recursive: true, force: true }); fs.mkdirSync(dir, { recursive: true });
  await p.evaluate(([weapon, where, view]) => { const h = __holdthat, V = h.THREE.Vector3; h.freecam(null); h.setManual(true); const place = window.__place || [0, 14, 0], foe = where === 'foe';
    h.sandbox.load({ id: 'moves', title: 'moves', group: 'x', world: { battle: 'duel', map: 'steel', arms: 'all', grenades: true, ammo: 2, crouch: true, seats: [0], sandbox: true }, tick: 60, ops: { 60: [{ op: 'set', id: 0, at: place }, { op: 'set', id: 1, at: foe ? [place[0], place[1], place[2] - 1.5] : [place[0], place[1], place[2] - 40], face: [0, 0, 1], puppet: true }, { op: 'endless' }] }, setup: null }); h.setManual(true);
    h.P.dragLook = true; h.P.bodyQ.identity(); h.P.pitch = 0; const me = h.player;
    if (where === 'rope') { let best = null, bs = -1; for (const s of h.world.stars) { const r = s.h ? Math.min(s.h.x, s.h.y) : 0; if (r > bs) { bs = r; best = s; } } if (best) { me.pos.set(best.c.x, best.c.y, best.c.z + best.h.z + 11); me.vel.set(0, 0, 0); } }
    if (where === 'star') { let best = null, bs = -1; for (const s of h.world.stars) { const r = s.h ? Math.min(s.h.x, s.h.z) : 0; if (r > bs && s.c.y + (s.h ? s.h.y : 0) < 30) { bs = r; best = s; } } if (best) { me.pos.set(best.c.x, best.c.y + best.h.y + 1.15, best.c.z + best.h.z * 0.4); me.vel.set(0, -0.6, 0); window.__star = [best.h.x, best.h.y, best.h.z]; } }
    const n = { gun: 1, blade: 2, m24: 3, grenade: 4 }[weapon]; if (n) h.drawSlot(n); else h.stowHands(); for (let i = 0; i < 30; i++) h.step(1);
    window.__log = []; h.tap((w, k) => { if (k) for (const e of w.events) if (/cut|freeze|glance|clang|guard|clash|reload|kick|grip|throw/.test(e.type)) window.__log.push([w.tick, e.type, e.id, e.by, e.part].filter(x => x != null).join(' ')); }); window.__cam = () => { if (view === 'side') { const s = h.player, q = s.q, o = s.pos.clone().addScaledVector(s.vel, 1 / 30); h.freecam(new V(-1.6, 0.55, -2.1).add(o).toArray(), o.clone().add(new V(0, 0.05, 0)).toArray(), [0, 1, 0]); } };
    window.__look = () => { const s = h.player; return { hand: s.hand, stowed: s.stowed, guard: s.guard, tuck: s.tucked, hold: !!s.hold, grab: !!s.grab, contact: !!s.contact, arc: !!s.arc, line: !!s.line, line2: !!s.line2, v: +s.vel.length().toFixed(1), foe: Object.keys(h.world.soldiers[1].fr).filter(k => h.world.soldiers[1].fr[k]).join('+') }; };
  }, [weapon, where, view]);
  if (!held.on) { await holdClock(p, FPS); held.on = true; } await p.evaluate(() => { __holdthat.setManual(false); });
  const ev = []; for (const [t, what, len] of presses) ev.push([Math.round(t * FPS), what, true], [Math.round((t + len) * FPS), what, false]);
  const N = Math.round(secs * FPS), seen = []; for (let i = 0; i < N; i++) {
    for (const [f, what, down] of ev) if (f === i) { if ([L, R, M].includes(what)) await p.evaluate(([b, down]) => { const o = { button: b, buttons: down ? 1 : 0, bubbles: true, clientX: 320, clientY: 240 }; (down ? document.getElementById('c') : window).dispatchEvent(new MouseEvent(down ? 'mousedown' : 'mouseup', o)); }, [{ left: 0, middle: 1, right: 2 }[what], down]); else await p.keyboard[down ? 'down' : 'up'](K[what]); }
    await p.evaluate(() => window.__cam()); await p.clock.runFor(1000 / FPS); await p.screenshot({ path: path.join(dir, 'f' + String(i).padStart(4, '0') + '.jpg'), type: 'jpeg', quality: 88 });
    const s = JSON.stringify(await p.evaluate(() => window.__look()), (k, v) => k === 'v' ? undefined : v); if (!seen.length || seen[seen.length - 1][1] !== s) seen.push([+(i / FPS).toFixed(2), s]);
  }
  for (const [, what] of presses) if (K[what]) await p.keyboard.up(K[what]); return { events: await p.evaluate(() => window.__log), seen: seen.map(([t, s]) => [t, JSON.parse(s)]) };
}
(async () => { fs.mkdirSync(out, { recursive: true }); const browser = await launch(); flownPlayers(browser); const q = TAKES.slice(), done = {}; const t0 = Date.now();
  const line = async () => { const third = await open(browser, 'third'), side = await open(browser, 'side'), ha = {}, hb = {}; for (let t; (t = q.shift());) { try { const [a] = await Promise.all([take(third, 'third', t, ha), take(side, 'side', t, hb)]);
    const f = v => path.join(out, 'frames', t[0], v, 'f%04d.jpg'), mp4 = path.join(out, t[0] + '.mp4'), n = Math.round(t[4] * FPS);
    execFileSync('ffmpeg', ['-v', 'error', '-y', '-framerate', String(FPS), '-i', f('third'), '-framerate', String(FPS), '-i', f('side'), '-filter_complex', 'hstack', '-c:v', 'libx264', '-crf', '20', '-pix_fmt', 'yuv420p', '-movflags', '+faststart', mp4]);
    execFileSync('ffmpeg', ['-v', 'error', '-y', '-i', mp4, '-vf', `select='not(mod(n\\,${Math.max(1, Math.ceil(n / 12))}))',scale=640:-1,tile=3x4`, '-frames:v', '1', '-q:v', '4', path.join(out, t[0] + '.jpg')]);
    fs.rmSync(path.join(out, 'frames', t[0]), { recursive: true, force: true }); done[t[0]] = { title: t[1], weapon: t[2], ...a }; console.log(t[0], Math.round((Date.now() - t0) / 1000) + ' s'); } catch (e) { console.log('FAILED', t[0], e.message.split('\n')[0]); } } };
  await Promise.all(Array.from({ length: jobs }, line)); await browser.close(); const file = path.join(out, 'takes.json'), was = fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, 'utf8')) : {}; fs.writeFileSync(file, JSON.stringify({ ...was, ...done }, null, 1)); console.log(Object.keys(done).length + ' takes of ' + TAKES.length);
})().catch(e => { console.error(e); process.exit(1); });
