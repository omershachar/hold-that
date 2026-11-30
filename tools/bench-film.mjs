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
if (!file) die('usage: node tools/bench-film.mjs <recording.json> [--shots auto|chase,orbit,wide,fp] [--follow auto|n] [--size 1280x720] [--fps 30] [--from s] [--to s] [--quality low|medium|high] [--caption text] [--out file.mp4]');
const QUAL = { low: 0, medium: 1, high: 2 }, quality = arg('--quality', 'high'); if (!(quality in QUAL)) die('--quality is low, medium or high');
const [W, H] = arg('--size', '1280x720').split('x').map(Number); if (!(W >= 160 && H >= 90 && W <= 3840 && H <= 2160)) die('--size is WIDTHxHEIGHT, like 1920x1080');
const FPS = +arg('--fps', 30); if (!(Number.isInteger(FPS) && FPS >= 1 && FPS <= 60)) die('--fps is a whole number from 1 to 60');
const followArg = arg('--follow', 'auto'), follow = followArg === 'auto' ? 'auto' : /^\d+$/.test(followArg) ? +followArg : die('--follow is auto or a soldier\'s number');
let shots; try { shots = parseShots(arg('--shots', 'auto')); } catch (e) { die(e.message); }
const caption = arg('--caption', '');
let rec; try { rec = JSON.parse(fs.readFileSync(file, 'utf8')); } catch (e) { die(`cannot read ${file}: ${e.message}`); }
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
console.log(`the film: ${N} frames, ${((to - from) / HZ).toFixed(1)} s at ${FPS} fps, ${W}x${H}, quality ${quality}. Shots:\n` + plan.map(c => `  ${((c.tick - from) / HZ).toFixed(1).padStart(5)} s  ${c.shot.padEnd(5)} ${c.who ?? 'nearest the action'}  (${c.why})`).join('\n'));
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
await page.goto(url); await page.waitForFunction(() => window.__battleroom && __battleroom.state.mode === 'title', null, { polling: 250, timeout: 180000 });
await page.addStyleTag({ content: 'body > :not(#c) { visibility: hidden !important; }' });
const setup = await page.evaluate(async ([rec, q, from]) => {
  const b = __battleroom, sim = await import('/src/sim/index.js'), { startReplay } = await import('/src/sandbox/replay.js'), T = b.THREE;
  b.setManual(true); b.GFX.auto = false; b.applyQuality(q, 'film');
  const r = startReplay(rec, sim, n => n === 'Vector3' ? new T.Vector3() : n === 'Quaternion' ? new T.Quaternion() : {}), w = r.w;
  // the game watches it as a battle of its own with no seat on this page: given the world as an online one is, then not online, so the page steps it
  b.startBattle(rec.cfg.battle, { online: { world: w, pilot: -1, watch: true } }); b.state.online = false; b.setManual(true);
  b.tap((tw, phase) => { if (tw !== w) return; if (phase) r.check(); else r.feed(); });
  while (w.tick < from && !r.ended && r.diverged === null) b.step(1);
  // the cameras. Each returns [eye, target] for freecam; chase is the game's own watching camera
  const V = () => new T.Vector3(), up = new T.Vector3(0, 1, 0), active = s => !s.dormant && !s.orb && !s.full && !s.disabled;
  const foeOf = s => { let best = null, d = 1e9; for (const o of w.soldiers) if (active(o) && o.army.side !== s.army.side) { const k = o.pos.distanceTo(s.pos); if (k < d) { d = k; best = o; } } return best; };
  // nearest the action: one of the two enemies closest together
  const nearest = () => { let best = null, d = 1e9; for (const s of w.soldiers) if (active(s)) { const f = foeOf(s); const k = f ? f.pos.distanceTo(s.pos) : 1e8; if (k < d) { d = k; best = s; } } return best || w.soldiers.find(s => !s.dormant) || w.soldiers[0]; };
  const st = { seg: -1, who: null, out: 0, p: null, t: null, ang: 0, aim: null };
  const behind = s => Math.atan2(-s.fwd.z, -s.fwd.x);
  // the forest is dense: a camera with a trunk (or the ground) between it and what it films comes in front of it.
  // The first box of the rules' own (w.stars) the line from the target to the camera enters, as a share of that line
  const clear = (t, p) => {
    const d = p.clone().sub(t), len = d.length(); let best = 1;
    for (const b of w.stars) {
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
  window.__film = (k, cut, dt) => {
    for (let j = 0; j < k && !r.ended && r.diverged === null; j++) b.step(1);
    if (r.diverged !== null) return { diverged: r.diverged, lastGood: r.lastGood };
    const fresh = cut.i !== st.seg; st.seg = cut.i;
    let s = w.soldiers[st.who];
    if (fresh && cut.who != null && w.soldiers[cut.who]) { s = w.soldiers[cut.who]; st.out = 0; }
    st.out = s && active(s) ? 0 : st.out + dt;
    if (!s || s.dormant || (cut.auto && st.out > 2)) { s = nearest(); st.out = 0; }
    const changed = st.who !== s.id; st.who = s.id; const snap = fresh || changed;
    let p, t;
    if (cut.shot === 'chase') { b.freecam(null); if (b.watch.free) b.toggleFree(); if (b.watch.following !== s.id) b.follow(s.id); st.p = null; return { tick: w.tick, note: `chase ${s.id}` }; }
    if (cut.shot === 'fp') {
      st.aim = snap || !st.aim ? s.aim.clone() : st.aim.lerp(s.aim, 1 - Math.exp(-dt * 15)).normalize();
      p = s.pos.clone().addScaledVector(s.up, 0.6).addScaledVector(st.aim, 0.35); t = p.clone().addScaledVector(st.aim, 10);
      b.freecam(p.toArray(), t.toArray()); st.p = null; return { tick: w.tick, note: `fp ${s.id}` };
    }
    const f = foeOf(s), near = f && f.pos.distanceTo(s.pos) < 30 ? f : null;
    if (cut.shot === 'orbit') {
      const c = near ? s.pos.clone().add(near.pos).multiplyScalar(0.5) : s.pos.clone(), sep = near ? near.pos.distanceTo(s.pos) : 0, R = Math.min(22, 6 + sep * 0.7);
      if (fresh) st.ang = behind(s); st.ang += dt * 0.35;
      p = c.clone().add(new T.Vector3(Math.cos(st.ang) * R, 2 + R * 0.25, Math.sin(st.ang) * R)); t = c;
    } else { // wide: high and back, everyone fighting near the followed one in the frame
      const g = w.soldiers.filter(o => !o.dormant && o.pos.distanceTo(s.pos) < 30), c = V(); g.forEach(o => c.add(o.pos)); c.multiplyScalar(1 / g.length);
      const rad = Math.max(4, ...g.map(o => o.pos.distanceTo(c))) + 3, d = Math.max(16, rad / Math.tan(25 * Math.PI / 180) * 1.15);
      if (fresh) st.ang = behind(s); st.ang += dt * 0.05;
      p = c.clone().add(new T.Vector3(Math.cos(st.ang), 1.2, Math.sin(st.ang)).normalize().multiplyScalar(d)); t = c;
    }
    // eased after where it should be, except across a cut; and in front of whatever comes between, at once
    const e = 1 - Math.exp(-dt * (cut.shot === 'wide' ? 2 : 5));
    if (snap || !st.p) { st.p = p.clone(); st.t = t.clone(); } else { st.p.lerp(p, e); st.t.lerp(t, e); }
    st.p = clear(st.t, st.p);
    b.freecam(st.p.toArray(), st.t.toArray()); return { tick: w.tick, note: `${cut.shot} ${s.id}${near ? ' and ' + near.id : ''}` };
  };
  return { tick: w.tick, diverged: r.diverged, lastGood: r.lastGood, soldiers: w.soldiers.length, map: w.map, battle: w.battle, quality: b.QUALITY[b.GFX.level].name };
}, [rec, QUAL[quality], from]);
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
