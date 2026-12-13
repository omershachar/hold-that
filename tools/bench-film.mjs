#!/usr/bin/env node
// Any workbench recording (src/sandbox/record.js) filmed as a gameplay video: `mise run film <recording> [flags]`.
//   node tools/bench-film.mjs <recording.json> [--shots auto] [--follow auto|n] [--size 1280x720] [--fps 30]
//        [--from s] [--to s] [--quality low|medium|high] [--caption "text"] [--out clips/films/<name>.mp4] [--url <dev server>]
// It replays the recording in plain Node first (tools/bench-replay.mjs): a recording that does not replay bit for bit
// is refused there, with its tick, before a browser starts. That replay's events also plan the cuts (tools/film-plan.mjs).
// Then it replays it again in the real game page, on a Vite dev server of its own (port 5192, or --url): the world is
// made from the recording (src/sandbox/replay.js, the same feeding as the Node replay), handed to the game as a battle
// to watch, held (setManual) and stepped by the film's own clock, the hashes checked every 60 ticks as it goes. The
// page's clock is faked and moved one frame at a time (holdClock in tools/clip.cjs), so the film plays at true game
// speed however slowly this machine draws. The HUD is hidden; --caption adds one small line. There is no sound: the
// game's sound is made live by the browser and cannot be rendered offline cheaply.
// Writes <out>.mp4 (H.264, yuv420p, faststart), <out>-sheet.jpg (sixteen frames to read, each with its time) and <out>.txt (the shots).
// --skip-precheck skips the Node replay, to test the page's own hash check.
import fs from 'node:fs';
import path from 'node:path';
import { spawn, execFileSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { replay } from './bench-replay.mjs';
import { planCuts, parseShots } from './film-plan.mjs';

const require = createRequire(import.meta.url);
const argv = process.argv.slice(2), arg = (k, d) => { const i = argv.indexOf(k); return i >= 0 && argv[i + 1] !== undefined ? argv[i + 1] : d; };
const die = (m, code = 2) => { console.error('bench-film: ' + m); process.exit(code); };
const file = argv[0] && !argv[0].startsWith('--') ? argv[0] : null;
if (!file) die('usage: node tools/bench-film.mjs <recording.json> [--shots auto|chase,orbit,two,wide,fp,giant,face] [--follow auto|n] [--size 1280x720] [--fps 30] [--from s] [--to s] [--quality low|medium|high] [--caption text] [--out file.mp4]');
const QUAL = { low: 0, medium: 1, high: 2 }, quality = arg('--quality', 'high'); if (!(quality in QUAL)) die('--quality is low, medium or high');
const [W, H] = arg('--size', '1280x720').split('x').map(Number); if (!(W >= 160 && H >= 90 && W <= 3840 && H <= 2160)) die('--size is WIDTHxHEIGHT, like 1920x1080');
const FPS = +arg('--fps', 30); if (!(Number.isInteger(FPS) && FPS >= 1 && FPS <= 60)) die('--fps is a whole number from 1 to 60');
const followArg = arg('--follow', 'auto'), follow = followArg === 'auto' ? 'auto' : /^\d+$/.test(followArg) ? +followArg : die('--follow is auto or a soldier\'s number');
let shots; try { shots = parseShots(arg('--shots', 'auto')); } catch (e) { die(e.message); }
const caption = arg('--caption', '');
let rec; try { rec = JSON.parse(fs.readFileSync(file, 'utf8')); if (rec.verdict) rec = rec.rec; /* a test room verdict: the battle in it */ } catch (e) { die(`cannot read ${file}: ${e.message}`); }
try { execFileSync('ffmpeg', ['-version'], { stdio: 'ignore' }); } catch { die('a film needs ffmpeg on the PATH'); }

// 1. the replay in Node: is this the battle that was played, and what happens in it
let events = [];
if (!argv.includes('--skip-precheck')) {
  let r; try { r = replay(rec); } catch (e) { die(e.message); }
  if (!r.ok) die(`refused: the recording does not replay. It diverged at tick ${r.diverged} (the last equal hash is at tick ${r.lastGood}), so nothing after that tick is the battle that was played. Check it with node tools/bench-replay.mjs ${file}`, 1);
  events = r.events; console.log(`replayed in Node: ${r.checks} of ${r.checks} hashes equal, ${r.ticks} ticks (${r.seconds} s)`);
}
const HZ = 60, end = rec.steps.length, from = Math.max(0, Math.round(+arg('--from', 0) * HZ)), to = Math.min(end, Math.round(+arg('--to', end / HZ) * HZ));
if (!(to - from >= HZ / FPS)) die(`--from and --to leave nothing to film (the recording is ${(end / HZ).toFixed(1)} s)`);
const plan = planCuts(events, { from, to, follow, ...shots });
const N = Math.floor((to - from) * FPS / HZ);
const out = path.resolve(arg('--out', path.join('clips/films', path.basename(file).replace(/\.json$/, '') + '.mp4'))), base = out.replace(/\.mp4$/, ''), frames = `${path.dirname(out)}/.${path.basename(base)}-frames`;
fs.mkdirSync(path.dirname(out), { recursive: true }); fs.rmSync(frames, { recursive: true, force: true }); fs.mkdirSync(frames);
console.log(`the film: ${N} frames, ${((to - from) / HZ).toFixed(1)} s at ${FPS} fps, ${W}x${H}, quality ${quality}. Shots:\n` + plan.map(c => `  ${((c.tick - from) / HZ).toFixed(1).padStart(5)} s  ${c.shot.padEnd(5)} ${c.giant != null ? 'giant ' + c.giant + ', ' : ''}${c.who ?? 'nearest the action'}  (${c.why})`).join('\n'));
const guess = (W * H) / (1280 * 720) * [0.7, 1.2, 2][QUAL[quality]];
console.log(`no GPU here: at about ${guess.toFixed(1)} s a frame that is about ${Math.ceil(N * guess / 60)} minutes (measured as it goes)`);

// 2. a dev server of its own: the page imports the rules and the replay from /src, so a built game will not do
let server = null; const url = arg('--url', 'http://127.0.0.1:5192/');
if (/:8790(\/|$)/.test(url)) die('never on port 8790, the live game');
const stop = () => { if (server && server.exitCode === null) server.kill(); };
process.on('exit', stop); process.on('SIGINT', () => process.exit(130)); process.on('SIGTERM', () => process.exit(143));
const up = async () => { try { return (await fetch(url, { signal: AbortSignal.timeout(3000) })).ok; } catch { return false; } };
if (!argv.includes('--url')) {
  if (await up()) die(`something already answers on ${url}: give --url to film with it, or stop it`);
  // API_TARGET: the dev server proxies /api to a game server; to none here (the default is the live game)
  server = spawn(process.execPath, ['node_modules/vite/bin/vite.js', '--port', '5192', '--strictPort', '--host', '127.0.0.1'], { env: { ...process.env, API_TARGET: 'http://127.0.0.1:9' }, stdio: 'ignore' });
  for (let k = 0; !(await up()); k++) { if (k > 60 || server.exitCode !== null) die('the dev server did not start'); await new Promise(r => setTimeout(r, 1000)); }
}

// 3. the page
const { chromium } = require('playwright'), { ARGS } = require('./e2e-lib.cjs'), { holdClock } = require('./clip.cjs');
const browser = await chromium.launch({ executablePath: process.env.CHROME, args: ARGS });
process.on('exit', () => { try { browser.close(); } catch { } });
const page = await (await browser.newContext({ viewport: { width: W, height: H } })).newPage();
page.setDefaultTimeout(240000); // the first frame at top quality compiles every shader: half a minute with no GPU
page.on('pageerror', e => console.log('page error:', e.message));
await page.clock.install();
await page.goto(url); await page.waitForFunction(() => window.__holdthat && __holdthat.state.mode === 'title', null, { polling: 250, timeout: 180000 });
await page.addStyleTag({ content: 'body > :not(#c) { visibility: hidden !important; }' });
const setup = await page.evaluate(async ([rec, q, from, aspect]) => {
  const b = __holdthat, sim = await import('/src/sim/index.js'), { startReplay } = await import('/src/sandbox/replay.js'), { canopyMasses, DENT } = await import('/src/client/forest.js'), T = b.THREE;
  b.setManual(true); b.GFX.auto = false; b.applyQuality(q, 'film');
  const r = startReplay(rec, sim, n => n === 'Vector3' ? new T.Vector3() : n === 'Quaternion' ? new T.Quaternion() : {}), w = r.w;
  // the game watches it as a battle of its own with no seat on this page: given the world as an online one is, then not online, so the page steps it
  b.startBattle(rec.cfg.battle, { online: { world: w, pilot: -1, watch: true } }); b.state.online = false; b.setManual(true);
  b.tap((tw, phase) => { if (tw !== w) return; if (phase) r.check(); else r.feed(); });
  while (w.tick < from && !r.ended && r.diverged === null) b.step(1);
  // the cameras. Each sets freecam to an eye and a target; chase is the game's own watching camera
  const V = () => new T.Vector3(), Y = new T.Vector3(0, 1, 0), active = s => !s.dormant && !s.orb && !s.full && !s.disabled, D = Math.PI / 180;
  const tanV = Math.tan(25 * D), tanH = tanV * aspect; // freecam's field of view is 50 degrees high
  const foeOf = s => { let best = null, d = 1e9; for (const o of w.soldiers) if (active(o) && o.army.side !== s.army.side) { const k = o.pos.distanceTo(s.pos); if (k < d) { d = k; best = o; } } return best; };
  // nearest the action: one of the two enemies closest together
  const giants = w.giants || [], giantNear = (p, R) => { let best = null, d = R; for (const g of giants) { const k = Math.hypot(g.pos.x - p.x, g.pos.z - p.z); if (k < d) { d = k; best = g; } } return best; };
  // (a giant hunting a pilot is action too: in a hunt there is no enemy soldier at all)
  const nearest = () => { let best = null, d = 1e9; for (const s of w.soldiers) if (active(s)) { const f = foeOf(s), gn = giantNear(s.pos, 1e9); const k = Math.min(f ? f.pos.distanceTo(s.pos) : 1e8, gn && !gn.down ? 0.7 * Math.hypot(gn.pos.x - s.pos.x, gn.pos.z - s.pos.z) : 1e8); if (k < d) { d = k; best = s; } } return best || w.soldiers.find(s => !s.dormant) || w.soldiers[0]; };
  const chest = g => V().set(g.pos.x, g.pos.y + 0.62 * g.h * (g.low || 1), g.pos.z), head = g => V().set(g.pos.x + g.face[0] * 0.3 * g.sc, g.pos.y + 0.9 * g.h * (g.low || 1), g.pos.z + g.face[1] * 0.3 * g.sc);
  const st = { seg: -1, who: null, out: 0, p: null, t: null, ang: 0, aim: null, side: 1, sky: false, skyT: -9, nudge: 0, time: 0 };
  const behind = s => Math.atan2(-s.fwd.z, -s.fwd.x), flat = v => { v.y = 0; const l = v.length(); return l > 1e-6 ? v.multiplyScalar(1 / l) : v.set(1, 0, 0); };
  // the forest is dense: a camera with a trunk (or the ground) between it and what it films comes in front of it.
  // The first box of the rules' own (w.stars) the line from the target to the camera enters, as a share of that line
  const clear = (t, p) => {
    const d = p.clone().sub(t), len = d.length(); let best = 1;
    for (const b of w.stars) { if (b.part === 'giant') continue; // (a giant is filmed round by its balls below, not pulled in front of)
      let t0 = 0, t1 = best, ok = true;
      for (const ax of ['x', 'y', 'z']) {
        if (Math.abs(d[ax]) < 1e-9) { if (t[ax] < b.min[ax] || t[ax] > b.max[ax]) { ok = false; break; } continue; }
        let ta = (b.min[ax] - t[ax]) / d[ax], tb = (b.max[ax] - t[ax]) / d[ax]; if (ta > tb) [ta, tb] = [tb, ta];
        t0 = Math.max(t0, ta); t1 = Math.min(t1, tb); if (t0 > t1) { ok = false; break; }
      }
      if (ok && t0 > 0) best = t0; // (a target inside a box, t0 = 0, does not count it)
    }
    return best >= 1 ? p : t.clone().addScaledVector(d, Math.max(1.5 / len, best - 0.6 / len));
  };
  // the leaves: the page's own canopy masses (forest.js), as balls stretched by their radii. Rebuilt when a tree falls; in the
  // big maps only round the action (thousands of trunks), which is close enough to see whether leaves are in the way
  let leaves = [], leafKey = '';
  const leafSet = c => {
    const felled = w.stars.reduce((n, s) => n + (s.felled ? 1 : 0), 0), big = w.stars.length > 1500, key = felled + (big ? `:${Math.round(c.x / 40)},${Math.round(c.z / 40)}` : '');
    if (key === leafKey) return leaves; leafKey = key;
    const boxes = w.stars.filter(s => !s.felled && (s.part === 'trunk' || s.part === 'bough') && (!big || Math.hypot(s.c.x - c.x, s.c.z - c.z) < 140)).map(s => ({ x: s.c.x, y: s.c.y, z: s.c.z, hx: s.h.x, hy: s.h.y, hz: s.h.z, part: s.part }));
    const { big: B, small: S } = canopyMasses(boxes, sim.mulberry(8 + w.stars.length)); leaves = [...B, ...S].map(m => ({ c: V().set(m[0], m[1], m[2]), r: V().set(m[3], m[4], m[5]).multiplyScalar(DENT * 1.05) }));
    return leaves;
  };
  // a line through balls stretched by their radii (the leaves, the giants' bodies): one the target is inside does not count
  const throughBalls = (t, p, balls) => {
    const o = V(), d = V();
    for (const m of balls) {
      o.subVectors(t, m.c).divide(m.r); d.subVectors(p, t).divide(m.r);
      const c = o.lengthSq() - 1; if (c <= 0) continue;
      const a = d.lengthSq(), hb = o.dot(d), disc = hb * hb - a * c; if (disc < 0) continue;
      const s = (-hb - Math.sqrt(disc)) / a; if (s > 0 && s < 1) return true;
    }
    return false;
  };
  // a line through a box of the rules' own (a trunk, a bough, a roof), each grown by 0.6 m for the roots and the bark drawn round it
  const throughBoxes = (t, p) => {
    const d = p.clone().sub(t), lo = V().copy(t).min(p), hi = V().copy(t).max(p), g = 0.6;
    for (const b of w.stars) { if (b.part === 'giant') continue; // (a giant is filmed round by its balls below, not pulled in front of)
      if (b.max.x + g < lo.x || b.min.x - g > hi.x || b.max.z + g < lo.z || b.min.z - g > hi.z || b.max.y + g < lo.y || b.min.y - g > hi.y) continue;
      let t0 = 0, t1 = 1, ok = true;
      for (const ax of ['x', 'y', 'z']) {
        const mn = b.min[ax] - g, mx = b.max[ax] + g;
        if (Math.abs(d[ax]) < 1e-9) { if (t[ax] < mn || t[ax] > mx) { ok = false; break; } continue; }
        let ta = (mn - t[ax]) / d[ax], tb = (mx - t[ax]) / d[ax]; if (ta > tb) [ta, tb] = [tb, ta];
        t0 = Math.max(t0, ta); t1 = Math.min(t1, tb); if (t0 > t1) { ok = false; break; }
      }
      if (ok && t0 > 0) return true;
    }
    return false;
  };
  // (crouched or on all fours a giant is lower and wider; its arms reach out round it)
  const giantBalls = () => giants.flatMap(g => {
    const lo = g.low || 1, wide = (0.22 + 0.2 * (1 - lo)) * g.h, sh = V().set(g.pos.x, g.pos.y + 0.8 * g.h * lo, g.pos.z), ar = V().setScalar(0.09 * g.h + 0.5);
    return [{ c: V().set(g.pos.x, g.pos.y + 0.5 * g.h * lo, g.pos.z), r: V().set(wide, 0.52 * g.h * lo + 1, wide) }, // the body, and each arm as three balls from the shoulders to the hand
      ...(g.arms || []).flatMap(a => [0.4, 0.7, 1].map(k => ({ c: sh.clone().lerp(a.hand, k), r: ar })))];
  });
  // the eye itself: not in or by a giant (half as far again as its body), nor within 1.2 m of a box
  const crowded = (p, gb) => gb.some(m => { const dx = (p.x - m.c.x) / m.r.x, dy = (p.y - m.c.y) / m.r.y, dz = (p.z - m.c.z) / m.r.z; return dx * dx + dy * dy + dz * dz < 2.25; })
    || w.stars.some(b => b.part !== 'giant' && p.x > b.min.x - 1.2 && p.x < b.max.x + 1.2 && p.y > b.min.y - 1.2 && p.y < b.max.y + 1.2 && p.z > b.min.z - 1.2 && p.z < b.max.z + 1.2);
  const blocked = (pts, p) => { const gb = giantBalls(); return crowded(p, gb) || pts.some(t => throughBalls(t, p, leafSet(t)) || throughBalls(t, p, gb) || throughBoxes(t, p)); };
  // the camera nudges itself round the target until nothing is in the way of what it films (leaves first of all; trunks, giants):
  // the nudge that worked last first, so it does not flicker. pts: what must be seen (the target, and both of a two-shot)
  const NUDGES = [[0, 0, 1], [12, 0, 1], [-12, 0, 1], [0, -10, 1], [0, 12, 1], [25, 0, 1], [-25, 0, 1], [0, -20, 1], [25, -12, 1], [-25, -12, 1], [40, 0, 1], [-40, 0, 1], [0, 0, 0.6], [0, -25, 0.7], [60, 0, 0.8], [-60, 0, 0.8], [90, 0, 0.8], [-90, 0, 0.8], [0, 0, 0.35]];
  const unleaf = (t, p, pts = [t]) => {
    const rel = p.clone().sub(t), try_ = ([yaw, pitch, k]) => { const q = rel.clone().applyAxisAngle(Y, yaw * D), side = V().crossVectors(q, Y); if (side.lengthSq() > 1e-6) q.applyAxisAngle(side.normalize(), pitch * D); return t.clone().addScaledVector(q, k); };
    for (const i of [st.nudge, ...NUDGES.keys()]) { const c = try_(NUDGES[i]); if (c.y > t.y - 30 && !blocked(pts, c)) { st.nudge = i; return c; } }
    st.nudge = 0; return p;
  };
  // a two-shot: a and b both on screen with the middle of them in the middle third, from a little behind a's shoulder.
  // ext: how far the frame must reach past them (a giant is big). Returns [eye, target]
  const twoShot = (a, b, ext, fresh) => {
    const c = a.clone().add(b).multiplyScalar(0.5), ab = flat(b.clone().sub(a)), sep = Math.hypot(b.x - a.x, b.z - a.z), perp = V().set(-ab.z, 0, ab.x);
    if (fresh) st.side = st.p && st.p.clone().sub(c).dot(perp) < 0 ? -1 : 1;
    const half = sep / 2 + ext, d = Math.max(6, half / (tanH * 0.62), (Math.abs(b.y - a.y) / 2 + ext) / (tanV * 0.7));
    const dir = perp.multiplyScalar(st.side * Math.cos(25 * D)).addScaledVector(ab, -Math.sin(25 * D)).normalize();
    return [c.clone().addScaledVector(dir, d).addScaledVector(Y, 1.5 + 0.18 * d), c];
  };
  window.__film = (k, cut, dt) => {
    for (let j = 0; j < k && !r.ended && r.diverged === null; j++) b.step(1);
    if (r.diverged !== null) return { diverged: r.diverged, lastGood: r.lastGood };
    const fresh = cut.i !== st.seg; st.seg = cut.i; st.time += dt;
    let s = w.soldiers[st.who];
    if (fresh && cut.who != null && w.soldiers[cut.who]) { s = w.soldiers[cut.who]; st.out = 0; }
    st.out = s && active(s) ? 0 : st.out + dt;
    if (!s || s.dormant || (cut.auto && st.out > 2 && !s.inHand)) { s = nearest(); st.out = 0; }
    const changed = st.who !== s.id; st.who = s.id; let snap = fresh || changed, shot = cut.shot, note = '';
    const chase = () => { b.freecam(null); if (b.watch.free) b.toggleFree(); if (b.watch.following !== s.id) b.follow(s.id); st.p = null; return { tick: w.tick, note: `${note}chase ${s.id}` }; };
    if (shot === 'chase') return chase();
    if (shot === 'fp') {
      // the soldier's look, its horizon level (freecam looks with the world's up, so it never rolls) and its pitch kept off the sky and the
      // ground; a look mostly at the sky (a pilot climbing a trunk, a rope thrown up) is filmed as a chase until it comes down for a while
      st.aim = fresh || changed || !st.aim ? s.aim.clone() : st.aim.lerp(s.aim, 1 - Math.exp(-dt * 6)).normalize();
      if (!st.sky && st.aim.y > 0.6) { st.sky = true; st.skyT = st.time; } else if (st.sky && st.aim.y < 0.35 && st.time - st.skyT > 1.5) st.sky = false;
      if (st.sky || s.inHand) { note = 'fp at the sky: '; return chase(); }
      const lv = st.aim.clone(); lv.y = Math.max(-0.45, Math.min(0.3, lv.y)); lv.normalize();
      const p = s.pos.clone().addScaledVector(Y, 0.6).addScaledVector(lv, 0.35), t = p.clone().addScaledVector(lv, 10);
      b.freecam(p.toArray(), t.toArray()); st.p = null; return { tick: w.tick, note: `fp ${s.id}` };
    }
    let p, t, ease = 4, pts = null;
    const g = (shot === 'giant' || shot === 'face') ? (giants[cut.giant] || giantNear(s.pos, 1e9)) : null;
    if ((shot === 'giant' || shot === 'face') && !g) shot = 'wide';
    if (shot === 'face' && g.held < 0 && !g.meal && !(g.act && g.act.kind === 'hold')) shot = 'giant'; // nothing in its hands: the low shot
    if (shot === 'face') { // close on the face, a little below it and to the side, the fist with the meal in the frame
      const h = head(g), arm = g.act && g.act.arm >= 0 ? g.act.arm : 0, hand = g.arms[arm] ? g.arms[arm].hand : h, tgt = h.clone().lerp(hand, 0.4);
      const fwd = V().set(g.face[0], 0, g.face[1]), right = V().set(-fwd.z, 0, fwd.x);
      if (fresh) st.side = hand.clone().sub(h).dot(right) > 0 ? 1 : -1; // the side away from the arm that holds the meal, or the camera is in the arm
      const dir = fwd.clone().applyAxisAngle(Y, st.side * 40 * D), dist = Math.max(4, 0.5 * g.h);
      p = tgt.clone().addScaledVector(dir, dist).addScaledVector(Y, -0.06 * g.h); t = tgt; ease = 3;
      note = `face giant ${g.i}${g.held >= 0 ? ' holding ' + g.held : ''}`;
    } else if (shot === 'giant' && cut.fall) { // a tree felled: side-on to its fall, low, the giant at its foot and the trunk's whole arc in the frame
      const { at, dir, len, h } = cut.fall, f = V().set(dir[0], 0, dir[1]).normalize(), perp = V().set(-f.z, 0, f.x), size = Math.max(h, len);
      const c = V().set(at[0], at[1], at[2]).addScaledVector(f, len * 0.4).addScaledVector(Y, h * 0.3);
      if (fresh) st.side = st.p && st.p.clone().sub(c).dot(perp) < 0 ? -1 : 1;
      p = V().set(at[0], at[1] + 3, at[2]).addScaledVector(f, len * 0.3).addScaledVector(perp, st.side * Math.min(55, Math.max(25, 0.7 * size))); t = c; ease = 2;
      note = `tree felled by giant ${g.i}`;
    } else if (shot === 'giant') { // low on the ground looking up at it, whoever it hunts in the frame
      const prey = (cut.who != null && w.soldiers[cut.who] && active(w.soldiers[cut.who]) ? w.soldiers[cut.who] : null) || (g.target >= 0 && w.soldiers[g.target] && active(w.soldiers[g.target]) ? w.soldiers[g.target] : null);
      const near = prey && Math.hypot(prey.pos.x - g.pos.x, prey.pos.z - g.pos.z) < 70 ? prey : null;
      const line = near ? flat(near.pos.clone().sub(g.pos)) : V().set(g.face[0], 0, g.face[1]);
      if (fresh) st.side = Math.sin(g.i * 3.7 + w.tick * 0.013) < 0 ? -1 : 1;
      const dir = line.clone().applyAxisAngle(Y, st.side * 40 * D), sep = near ? Math.hypot(near.pos.x - g.pos.x, near.pos.z - g.pos.z) : 0, dist = 0.95 * g.h + Math.min(sep * 0.5, 15);
      p = V().set(g.pos.x, g.pos.y + 1.6 + (near ? Math.min(6, Math.max(0, near.pos.y - g.pos.y)) * 0.3 : 0), g.pos.z).addScaledVector(dir, dist);
      t = chest(g); if (near) { t.lerp(near.pos, 0.2); t.y = Math.min(t.y, chest(g).y + 3); } ease = 3; // (a pilot high on a rope must not tilt the giant out of the bottom)
      note = `giant ${g.i}${near ? ' on ' + near.id : ''}`;
    } else {
      // who else matters: the one named, else the nearest enemy near, else a giant near
      const w2 = cut.with != null && w.soldiers[cut.with] && !w.soldiers[cut.with].dormant && w.soldiers[cut.with].pos.distanceTo(s.pos) < 40 ? w.soldiers[cut.with] : null;
      const f = foeOf(s), other = w2 || (f && f.pos.distanceTo(s.pos) < (shot === 'two' ? 45 : 30) ? f : null), gn = !other ? giantNear(s.pos, 25) : null; // (a two-shot keeps a duel's other half in the frame further off than a giant)
      if (shot === 'two' && (other || gn)) {
        [p, t] = other ? twoShot(s.pos, other.pos, 2.5, fresh) : twoShot(s.pos, chest(gn), 0.4 * gn.h, fresh); pts = [s.pos, other ? other.pos : chest(gn)];
        note = `two ${s.id} and ${other ? other.id : 'giant ' + gn.i}`;
      } else if (shot === 'wide') { // low and back, 25-40 m off and 10-20 m up, everyone fighting near the followed one in the frame
        const grp = w.soldiers.filter(o => !o.dormant && o.pos.distanceTo(s.pos) < 30), c = V(); grp.forEach(o => c.add(o.pos)); c.multiplyScalar(1 / grp.length);
        const rad = Math.max(4, ...grp.map(o => o.pos.distanceTo(c))) + 3, dist = Math.min(40, Math.max(25, rad / tanV * 1.15)), hgt = Math.min(20, Math.max(10, dist * 0.4)), hd = Math.sqrt(dist * dist - hgt * hgt);
        if (fresh) st.ang = behind(s) + 0.5; st.ang += dt * 0.05;
        p = c.clone().add(V().set(Math.cos(st.ang) * hd, hgt, Math.sin(st.ang) * hd)); t = c; ease = 1.5;
        note = `wide ${s.id}`;
      } else { // orbit (and a two-shot with no one else near): a slow circle round the followed one and whoever it fights
        const c = other ? s.pos.clone().add(other.pos).multiplyScalar(0.5) : s.pos.clone(), sep = other ? other.pos.distanceTo(s.pos) : 0, R = Math.min(22, 6 + sep * 0.7);
        if (fresh) st.ang = behind(s); st.ang += dt * 0.35;
        p = c.clone().add(V().set(Math.cos(st.ang) * R, 2 + R * 0.25, Math.sin(st.ang) * R)); t = c;
        note = `orbit ${s.id}${other ? ' and ' + other.id : ''}`;
      }
    }
    // the leaves first, where it should be; then eased after it, except across a cut; and in front of any trunk between, at once
    p = unleaf(t, p, pts || [t]);
    const e = 1 - Math.exp(-dt * ease);
    if (snap || !st.p) { st.p = p.clone(); st.t = t.clone(); } else { st.p.lerp(p, e); st.t.lerp(t, Math.min(1, e * 1.6)); }
    if (crowded(st.p, giantBalls())) st.p.copy(p); // easing through a giant or a trunk: go straight to the clear place instead
    st.p = clear(st.t, st.p);
    b.freecam(st.p.toArray(), st.t.toArray()); return { tick: w.tick, note: note + (st.nudge ? ' (leaves: nudged)' : '') };
  };
  return { tick: w.tick, diverged: r.diverged, lastGood: r.lastGood, soldiers: w.soldiers.length, map: w.map, battle: w.battle, quality: b.QUALITY[b.GFX.level].name };
}, [rec, QUAL[quality], from, W / H]);
if (setup.diverged !== null) die(`the replay in the page diverged at tick ${setup.diverged} (the last equal hash is at tick ${setup.lastGood}): stopped, nothing after that tick is the battle that was played`, 1);
console.log(`in the page: ${setup.battle} in the ${setup.map}, ${setup.soldiers} soldiers, quality ${setup.quality}, at tick ${setup.tick}`);
await holdClock(page, FPS);

// 4. frame by frame: the world moves 60/fps ticks, the camera follows the plan, the page draws one frame of its clock
const t0 = Date.now(), notes = []; let ci = 0;
for (let i = 0; i < N; i++) {
  const k = Math.floor((i + 1) * HZ / FPS) - Math.floor(i * HZ / FPS), tick = from + Math.floor((i + 1) * HZ / FPS);
  while (plan[ci + 1] && plan[ci + 1].tick <= tick - k) ci++;
  const res = await page.evaluate(([k, cut, dt]) => window.__film(k, cut, dt), [k, { ...plan[ci], i: ci, auto: follow === 'auto' }, 1 / FPS]);
  if (res.diverged != null) die(`the replay in the page diverged at tick ${res.diverged} (the last equal hash is at tick ${res.lastGood}): stopped after ${i} frames, nothing after that tick is the battle that was played`, 1);
  await page.clock.runFor(1000 / FPS);
  await page.screenshot({ path: path.join(frames, `f${String(i).padStart(5, '0')}.jpg`), type: 'jpeg', quality: 92 });
  if (!notes.length || notes[notes.length - 1].slice(9) !== res.note) notes.push(`${((res.tick - from) / HZ).toFixed(1).padStart(5)} s  ${res.note}`);
  if ((i + 1) % 30 === 0 || i === N - 1) { const el = (Date.now() - t0) / 1000, per = el / (i + 1); console.log(`${String(i + 1).padStart(5)}/${N}  ${res.note.padEnd(16)} ${per.toFixed(1)} s a frame, ${Math.round(el)} s so far, about ${Math.ceil((N - i - 1) * per / 60)} min to go`); }
}
const took = Math.round((Date.now() - t0) / 1000);
await browser.close(); stop();

// 5. the video, and a sheet of sixteen frames to read
const ff = a => execFileSync('ffmpeg', ['-v', 'error', '-y', ...a]), src = path.join(frames, 'f%05d.jpg');
const BOLD = '/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf', font = fs.existsSync(BOLD) ? `fontfile=${BOLD}:` : '';
let vf = 'null';
if (caption) { fs.writeFileSync(`${frames}/caption.txt`, caption); vf = `drawtext=${font}textfile=${frames}/caption.txt:fontsize=${Math.round(H / 32)}:fontcolor=white:x=${Math.round(H / 24)}:y=h-${Math.round(H / 12)}:box=1:boxcolor=black@0.45:boxborderw=${Math.round(H / 80)}`; }
ff(['-framerate', String(FPS), '-i', src, '-vf', vf, '-c:v', 'libx264', '-preset', 'slow', '-crf', '18', '-pix_fmt', 'yuv420p', '-r', String(FPS), '-movflags', '+faststart', out]);
ff(['-framerate', String(FPS), '-i', src, '-vf', `drawtext=${font}text='%{pts\\:hms}':fontsize=${Math.round(H / 20)}:fontcolor=white:x=12:y=12:box=1:boxcolor=black@0.5,select='not(mod(n\\,${Math.max(1, Math.ceil(N / 16))}))',scale=480:-1,tile=4x4`, '-frames:v', '1', '-q:v', '4', `${base}-sheet.jpg`]);
fs.writeFileSync(`${base}.txt`, `${path.basename(file)}: ${setup.battle} in the ${setup.map}, ${(N / FPS).toFixed(1)} s from ${(from / HZ).toFixed(1)} s, ${W}x${H} at ${FPS} fps, quality ${setup.quality}, no sound. Drawn in ${took} s.\nShots as filmed:\n${notes.join('\n')}\n`);
fs.rmSync(frames, { recursive: true, force: true });
console.log(`\n${out}  (${(N / FPS).toFixed(1)} s, no sound; drawn in ${Math.round(took / 60)} min)\nframes to read: ${base}-sheet.jpg\nthe shots: ${base}.txt`);
process.exit(0);
