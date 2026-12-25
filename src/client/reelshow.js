// The title's showreel, played: for the first three minutes of a visit the battle behind the menu is a few clips of a recorded one, filmed by a director (reel.js).
// This file runs the clips in the page (their worlds, the cuts, the camera); what a good shot is, with no renderer, is reel.js. The page's frame (main.js) calls it.
import { V3, clamp } from '../sim/index.js';
import { SET, store } from './settings.js';
import { SHOWREEL } from '../sim/index.js';
import { makeDirector, reelClips, reelPicked, clipWorld, catchUp, makeRig, rigStep, reelLens, reelFirst, REEL_SECONDS } from './reel.js';
import { renderer, camera, addBeam, RIFLE_BEAM, setStarMark, warmScene, warmAhead, emit } from './render.js';
import { isTouch } from './page.js';
import { state, startBattle, last, startTitle, WATCH_LINK, reelFits, world, attractCamera, colorOfArmy, setLast } from './main.js'; // (live, and only once the game runs: main.js loads after this file)

/* ================= the title's showreel: for the first three minutes of a visit the battle behind the menu is a few clips of a recorded one, filmed by a director (reel.js) ================= */
// clips: what is played, in turn. dirs: a director a clip, made when it is first shown. on: a clip's world is the one on screen; i: which clip; start: the tick it was shown from; done: ticks of reel
// shown before it. next: { i, world, ready }: the clip after it, a world of its own stepped toward its first tick a slice a frame and never drawn before the cut. shot: the director's shot this
// frame; rig: the camera (reel.js rigStep), which may film that shot another way (rig.kind, rig.why)
// times: where the milliseconds go, for whoever films it (__holdthat.reel.times): at the page's opening, making the first clip's world, stepping it to the clip, starting its battle, the
// first picture drawn (every material is built in it) and the second, and when the menu came up since the page began; at each cut, starting the battle and drawing its first picture
export const REEL = { clips: reelPicked(reelClips(SHOWREEL)), dirs: [], on: false, i: -1, start: 0, done: 0, next: null, shot: null, rig: makeRig(), hold: null, trailW: null, timing: null, times: { boot: {}, cuts: [] } };
// REEL_BOOT: milliseconds the first clip may be stepped toward its start in one go when the page opens (not there by then: it is made ready behind the ordinary battle). REEL_SLICE: ticks a
// frame the next clip is stepped, and REEL_MS the milliseconds a slice may take; a frame over 20 ms gets a quarter of the ticks. Each [desktop, phone]
export const REEL_BOOT = [250, 150], REEL_SLICE = [600, 120], REEL_MS = [6, 3], REDUCED = matchMedia('(prefers-reduced-motion: reduce)');
const reelCalm = () => !SET.motion || REDUCED.matches; // reduced motion (the system's, or Settings' own): no cuts, the ordinary battle and its slow orbit
// clip n's world, already at the clip's first tick, becomes the battle behind the menu: the cut between two clips. The screen stays what it was
/* The new clip's room may need materials the last one never built (another battle lights other lamps, and the renderer builds every lit material again for a new number of them: 42
   programs at one cut, a frame of 259 ms). Only the room itself says what it needs, so it is set up, and then its materials are built in the background (render.js warmScene) while the
   last picture of the clip before stays on the screen: nothing is drawn or stepped until they are ready (REEL.hold; REEL_HOLD ms at most). The frames keep coming all the while.
   A cut's times: startMs (the room set up), programs before the room, [0], after its materials were asked for, [1], and after its first picture, [2] (the same as [1] when the building
   was all done ahead), warmSync (ms the asking itself took, on the main thread), warmMs (until they were ready), held (frames not drawn meanwhile), drawMs (the first picture) */
const REEL_HOLD = 1000;
function reelShow(n, w) {
  const m = state.mode, t0 = performance.now(), p0 = (renderer.info.programs ? renderer.info.programs.length : 0); startBattle(0, { attract: true, world: w, reel: n }); state.mode = m;
  const cut = { clip: n, startMs: +(performance.now() - t0).toFixed(1), drawMs: null, programs: [p0, null, null], warmSync: null, warmMs: null, held: 0 }; REEL.times.cuts.push(cut); if (REEL.times.cuts.length > 24) REEL.times.cuts.shift(); REEL.timing = cut;
  const t1 = performance.now(), go = () => { if (REEL.hold !== cut) return; REEL.hold = null; cut.warmMs = +(performance.now() - t1).toFixed(1); setLast(performance.now()); };
  REEL.hold = cut; const p = warmScene(camera, !!w.flags); cut.warmSync = +(performance.now() - t1).toFixed(1); cut.programs[1] = (renderer.info.programs ? renderer.info.programs.length : 0); p.then(go, go); setTimeout(go, REEL_HOLD);
}
function reelEnd() { startTitle(); }
// the first title of a visit: the first clip at once when its start is near enough to step to, else the ordinary battle while the clip is made ready behind it
export function reelBegin() {
  // (the clip it opens on is one whose start is soon stepped to, so the first picture anybody sees is the reel's: the best clip may start 45 s into its battle, a second of black away)
  // (hold-that.reel stored as false: no reel on this browser. The browser checks open their pages so, and name the one page that is to play it)
  const n = REEL.clips.length && !reelCalm() && !WATCH_LINK && store.get('reel', true) ? reelFirst(REEL.clips) : -1, c = reelFits() && REEL.clips[n]; if (!c) { startTitle(); return; }
  const B = REEL.times.boot, t0 = performance.now(), w = clipWorld(c), t1 = performance.now(); REEL.done = 0; B.clip = n; B.at = +t0.toFixed(0); B.worldMs = +(t1 - t0).toFixed(1);
  const there = catchUp(w, c.from, { ms: REEL_BOOT[isTouch ? 1 : 0], now: () => performance.now() }), t2 = performance.now(); B.stepMs = +(t2 - t1).toFixed(1); B.stepped = w.tick; B.there = there;
  if (there) { startBattle(0, { attract: true, world: w, reel: n }); B.startMs = +(performance.now() - t2).toFixed(1); } else { startTitle(); REEL.next = { i: n, world: w, ready: false }; }
}
// a clip of its own, at once, for a tool that films each (the page stops while its world is stepped there)
export function reelJump(n) { const c = REEL.clips[n]; if (!c || !state.attract) return false; const w = clipWorld(c); catchUp(w, c.from); REEL.done = 0; reelShow(n, w); return true; }
// each frame of a title: the next clip's world a slice nearer its start, and the cut to it when this clip is over. A clip whose successor is not ready is held (its battle goes on, on its last shot)
export function reelAhead(gap) {
  const R = REEL; if (!state.attract || (!R.on && !R.next)) return;
  if (reelCalm()) { R.next = null; if (R.on) reelEnd(); return; }
  const c = R.on ? R.clips[R.i] : null, over = !R.on || world.tick >= c.to;
  if (!R.next) {
    if (R.done + (c.to - R.start) >= REEL_SECONDS * 60) { if (over) reelEnd(); return; } // the clip that is on when the three minutes pass plays out, and the ordinary battle follows it
    // (made in this frame, stepped from the next; a room with flags where this one has none, or the other way, has its materials built now, in the background, not at the cut)
    const i = (R.i + 1) % R.clips.length; R.next = { i, world: clipWorld(R.clips[i]), ready: false }; if (!!R.next.world.flags !== !!world.flags) { const t0 = performance.now(), n = renderer.info.programs ? renderer.info.programs.length : 0; const nx = R.next; warmAhead(camera, !!nx.world.flags, () => R.next === nx).then(() => { R.times.warm = { clip: i, ms: +(performance.now() - t0).toFixed(0), programs: [n, renderer.info.programs ? renderer.info.programs.length : 0] }; }); } return;
  }
  const n = R.next, k = isTouch ? 1 : 0; if (!n.ready) n.ready = catchUp(n.world, R.clips[n.i].from, { ticks: gap > 0.02 ? REEL_SLICE[k] / 4 : REEL_SLICE[k], ms: REEL_MS[k], now: () => performance.now() });
  if (over && n.ready) { R.done += R.on ? world.tick - R.start : 0; reelShow(n.i, n.world); }
}
// the reel's camera looks down the middle of the part of the screen the menu leaves free, not of the screen: its lens is shifted (a view offset). Every other camera has it straight
export function reelLensOff() { if (camera.view && camera.view.enabled) camera.clearViewOffset(); setStarMark(null); }
// In the reel the rifle's shot is the heavy one: a beam thicker than the flash gun's that stays over a second, and a small puff of sparks at the muzzle. Only there: a battle you play keeps the thin one
const _rb = V3(), _rt = V3();
// (the beam is a long box, 0.4 m across: within a few metres of the camera it was a flat cream slab over the picture, at the shoulder and beside the enemy alike. It is laid in pieces,
// short ones toward each end, and a piece is as thick as it is far from the camera: a hairline at 2 m, whole from 14)
const REEL_BEAM = [0, 1.5, 3, 5, 8, 12], _rc = V3(), _rd = V3(), _rm = V3();
export function reelRifleBeam(a, b) {
  _rb.subVectors(b, a); const len = _rb.length() || 1; _rb.divideScalar(len);
  const at = [...REEL_BEAM.filter(d => d < len / 2), ...REEL_BEAM.filter(d => d < len / 2).map(d => len - d).reverse()];
  for (let n = 0; n < at.length - 1; n++) { _rc.copy(a).addScaledVector(_rb, at[n]); _rd.copy(a).addScaledVector(_rb, at[n + 1]); const d = _rm.addVectors(_rc, _rd).multiplyScalar(0.5).distanceTo(camera.position); addBeam(_rc, _rd, RIFLE_BEAM, 1.1, 1.5 * clamp((d - 1) / 13, 0.1, 1)); }
  emit(a, _rb.multiplyScalar(2), RIFLE_BEAM, 0.25, 0.06, 8, 0.6);
}
export function reelCamera(dt) {
  const R = REEL, c = R.clips[R.i], D = R.dirs[R.i] || (R.dirs[R.i] = makeDirector(c)), sh = D.at(world.tick); R.shot = sh;
  if (!sh || !world.soldiers[c.star]) { R.shot = null; reelLensOff(); attractCamera(performance.now()); return; }
  const w = innerWidth, h = innerHeight, g = rigStep(R.rig, world, sh, c.star, dt, { w, h, touch: isTouch }), s = g.safe;
  camera.position.copy(g.eye); camera.quaternion.copy(g.quat); camera.fov = reelLens(g, h);
  // (it works the projection out again, with the new field of view)
  camera.setViewOffset(w, h, w / 2 - (s.x + s.w / 2), h / 2 - (s.y + s.h / 2), w, h);
  // the star wears its mark, in its army's colour: the one suit of the reel a watcher is to follow
  const me = world.soldiers[c.star], col = colorOfArmy(world.armies.indexOf(me.army)); setStarMark(me, col, camera, dt, world);
  // in a leap, where the camera stands and the star flies toward it and past, the flight leaves a line of light behind it that lasts most of a second
  const mp = me.rpos || me.pos; if (g.kind === 'leap' && R.trailW === world && !g.cut && _rt.distanceToSquared(mp) < 9 && _rt.distanceToSquared(mp) > 0.0004) addBeam(_rt, mp, col, 0.8, 0.35); _rt.copy(mp); R.trailW = world;
}
