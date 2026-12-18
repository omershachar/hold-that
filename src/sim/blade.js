// The ice blade: cut at arm's length, or throw it. A thrown blade sticks in the suit it bites or in the steel, and whoever
// has no blade picks it up by touching it, either side, or takes the one on a frozen body, or in it, the same way. The Drift's claws cut the same way, without the throw.
// One in your legs stays there: they do not thaw until the suit is issued again. Two free hands stop a throw they can see coming.
//
// Both trade momentum: a cut shoves the body it lands on and shoves the cutter back just as hard; a thrown
// blade carries 5 kg at 26 m/s away from you, so you drift back the other way.
import * as THREE from 'three';
import { R, V3, EYE, FIGURE, BLADE, BRACE, WHIP, LINE, GUARD, GRAV, GIANT, TUNE, ARC, MAGNET, STEP, STYLES, stylesOf, STRIKE, INERTIA, SPIN, clamp, swordOf, whipOf, dsin, dcos, sq } from './constants.js';
import { dacos, dasin } from './dmath.js';
import { dropGiant, cutArm, armOf, hurtGiant, napeNeed, fistSwing, giantBoxAt, stickInGiant, kneeOf, eyeHit, cutKnee, blindEye, heardBlow } from './giants.js';
import { hitR } from './combat.js';
import { setStrike, cutRopes, ropeNear, ropeAt, ropeOn, _share } from './line.js';
import { afterLosing, carries, gainWeapon, BARE } from './weapons.js';
import { braceK } from './brace.js';
import { cutMines } from './mine.js';
import { hangs } from './stop.js';
import { W, emit, rand } from './ctx.js';
import { rayEnv, raySphere, nearestSurface, applyImpulse, anchored } from './physics.js';
import { zoneOf, zoneAlong, freezePart, eyeOf, pilotStats, guards, covers, stops, guardStops, drawnQ } from './combat.js';

const _e = V3(), _d = V3(), _p = V3(), _J = V3(), _r = V3(), _n = V3(), _qi = new THREE.Quaternion();
const MAX_STUCK = 30;
const clawPart = () => { const r = rand(); return r < 0.45 ? 'legs' : r < 0.75 ? 'arms' : r < 0.93 ? 'torso' : 'head'; };

// who a cut along `aim` would land on: the body nearest the line of the swing, within reach and inside the cone
// a whip goes further and wider, and through anyone already frozen in the way, to the one it was meant for. Claws reach as a weightless blade does, in any room: only a sword takes the room's length (swordOf), which can be tuned longer where there is gravity
export function cutTarget(s, aim, whip = false, foes = false) {
  eyeOf(s, _e); let best = null, bs = Infinity; const reach = whip ? whipOf(W) : s.zombie ? BLADE.reach : swordOf(W) + (W.brace ? BRACE.reach * braceK(W, s) : 0), cone = whip ? WHIP.cone : BLADE.cone; // (the brace draft: a blade in both hands reaches farther)
  for (const o of W.soldiers) {
    if (o === s || o.dormant || (foes && (o.army.side === s.army.side || o.full)) || (o === s.hold && (o.full || o.orb || o.army.side === s.army.side)) || (s.zombie && o.army.side === s.army.side) || (whip && o.full)) continue;
    _d.subVectors(o.pos, _e); const len = _d.length(), gap = len - hitR(W, o); if (gap > reach) continue;
    const cos = len > 1e-6 ? _d.dot(aim) / len : 1; if (cos < cone && gap > 0.2) continue;
    const score = gap * (2 - cos); if (score < bs) { bs = score; best = o; }
  }
  return best;
}

// Blade on blade. Is `o` cutting back at `s` on this very tick? Its command says so before its turn comes, so who is stepped first does not decide a duel
const cmdOf = o => o.pilot != null ? W.pilots[o.pilot].cmd : o.ai.cmd;
function cutsBack(o, s, aim) {
  if (o.full || o.fr.arms || o.carry || o.guard || o.clashT === W.tick || (o.zombie ? s.zombie : !o.blade || o.hand !== 'blade')) return false;
  // the open decision (#108), both off unless TUNE says so: a cut on its way, or one made a moment ago, also counts as cutting back
  if (TUNE.cutWindup > 0 && o.windT >= 0 && o.aim.dot(aim) < -GUARD.cone) return true;
  if (TUNE.clashWindow > 0 && o.cutAim && W.tick - o.cutT <= TUNE.clashWindow && o.cutAim[0] * aim.x + o.cutAim[1] * aim.y + o.cutAim[2] * aim.z < -GUARD.cone) return true;
  if (o.sweepT >= W.tick) return o.aim.dot(aim) < -GUARD.cone; // its blade is still sweeping at the cutter (followCut): two early cuts that meet are a clash, whoever is stepped first
  if (o.slashCd > 0) return false;
  const c = cmdOf(o); if (!c.slash && !c.fire) return false;
  return c.aim[0] * aim.x + c.aim[1] * aim.y + c.aim[2] * aim.z < -GUARD.cone;
}
// the two are driven apart along the cut, as hard as a cut that lands drives them, and nobody freezes
function partBlades(s, o, aim) { _J.copy(aim).multiplyScalar(BLADE.shove * s.mass); applyImpulse(o, _J, null); if (!anchored(s)) applyImpulse(s, _J.negate(), null); }

// how the cutter comes in on o, in m/s (STRIKE.fly with gravity, ARC.fly weightless): the cutter's velocity against the body's with the part that draws the two apart (along the line between their centres) taken out. Closing and passing count; leaving does not
const _cv = V3(), _cl = V3();
function closing(s, o) { _cv.subVectors(s.vel, o.vel); const raw = _cv.length(); _cl.subVectors(o.pos, s.pos); const l = _cl.length(), along = l > 1e-9 ? _cv.dot(_cl) / l : 0; return Math.sqrt(Math.max(0, raw * raw - (along < 0 ? along * along : 0))); }
// weightless, a cut with no flight behind it (under ARC.fly: standing still in the air, nothing to drive it) freezes nothing: the body is shoved by J and reels ARC.stagger, and one already reeling is only shoved.
// A hand on the body cut is what a flight is: the arm pulls against the grip as against a wall, so a cut on the one you hold lands as one that flies in does (braced)
const braced = (s, o) => s.hold === o;
function reelOnly(s, o, J, r, at) {
  applyImpulse(o, J, r); if (!anchored(s)) applyImpulse(s, J.negate(), null); emit('glance', { id: o.id, by: s.id, at: at.toArray() }); if (o.staggerT > W.time) return;
  o.staggerT = W.time + ARC.stagger; o.slashCd = Math.max(o.slashCd, ARC.stagger); emit('stagger', { id: o.id, by: s.id, t: ARC.stagger });
}

// returns null when the cut could not be made at all, else { hit, part, froze } (part null when it only reeled the body)
export function slash(s, aim) {
  if (s.clashT === W.tick) { s.slashCd = s.zombie ? s.clawCd : BLADE.cd; emit('slash', { id: s.id, hit: -1, ropes: 0, claw: !!s.zombie, whip: false, aim: [aim.x, aim.y, aim.z] }); return { hit: null, clash: true }; } // this tick's cut already met the other's
  const whip = !!s.whip && s.blade && !s.zombie && !s.carry;
  if (!whip && (s.full || s.fr.arms || s.slashCd > 0 || s.carry || (!s.zombie && !s.blade))) return null;
  s.slashCd = s.zombie ? s.clawCd : BLADE.cd * (W.brace ? 1 + (BRACE.cd - 1) * braceK(W, s) : 1); s.whip = null; s.sweepT = -1; // (the brace draft: two hands swing slower)
  if (TUNE.clashWindow > 0) { s.cutT = W.tick; s.cutAim = [aim.x, aim.y, aim.z]; }
  const ropes = s.zombie ? 0 : cutRopes(s, aim, whip ? whipOf(W) + R : swordOf(W) + R + (W.brace ? BRACE.reach * braceK(W, s) : 0)), o = cutTarget(s, aim, whip);
  const stopped = !!o && !whip && guards(o, aim), met = !!o && !whip && !stopped && cutsBack(o, s, aim); // a blade in the way: nothing lands
  emit('slash', { id: s.id, hit: o && !stopped && !met ? o.id : -1, ropes, claw: !!s.zombie, whip, aim: [aim.x, aim.y, aim.z] });
  // a mine in the blade's way goes off (mine.js), after the cut has landed
  if (!o) { if (!whip && !s.zombie) s.sweepT = W.tick + BLADE.sweep; if (W.mines && W.mines.length) cutMines(s, aim, s.zombie ? BLADE.reach : swordOf(W)); return { hit: null }; }
  const res = cutLands(s, o, aim, whip, stopped, met); if (W.mines && W.mines.length) cutMines(s, aim, s.zombie ? BLADE.reach : swordOf(W)); return res;
}
// the blade of a cut that met nobody is still drawn sweeping for BLADE.sweep ticks: the first enemy to come into its reach and cone in that time is cut, as he would have been on the tick of the press. Once a tick, for every suit
export function followCut(s) {
  if (!(s.sweepT >= W.tick)) return;
  if (s.full || s.fr.arms || s.guard || s.carry || !s.blade || s.hand !== 'blade' || s.staggerT > W.time || s.clashT === W.tick) { s.sweepT = -1; return; }
  const o = cutTarget(s, s.aim, false, true); if (!o) return;
  s.sweepT = -1; const stopped = guards(o, s.aim); cutLands(s, o, s.aim, false, stopped, !stopped && cutsBack(o, s, s.aim));
}
// what a cut does to the body it reached
function cutLands(s, o, aim, whip, stopped, met) {
  if (stopped || met) {
    eyeOf(s, _e); _p.copy(_e).add(o.pos).multiplyScalar(0.5); partBlades(s, o, aim);
    if (stopped) { if (guardStops(o, s, 'cut', _p)) { s.staggerT = W.time + GUARD.stagger; s.slashCd = Math.max(s.slashCd, GUARD.stagger); } return { hit: null, guarded: true }; }
    if (TUNE.cutWindup > 0 && o.windT >= 0) { o.windT = -1; o.slashCd = BLADE.cd; emit('slash', { id: o.id, hit: -1, ropes: 0, claw: false, whip: false, aim: [-aim.x, -aim.y, -aim.z] }); } // its cut was on its way: it is spent here
    o.clashT = W.tick; o.sweepT = -1; emit('clash', { a: s.id, b: o.id, at: _p.toArray() }); return { hit: null, clash: true };
  }
  // the edge lands where the swing passes closest to the body's centre, pulled onto the body
  eyeOf(s, _e); const t = Math.max(0, _p.subVectors(o.pos, _e).dot(aim)); _p.copy(_e).addScaledVector(aim, t);
  _d.subVectors(_p, o.pos); if (_d.length() > R * 0.9) _d.setLength(R * 0.9); _p.copy(o.pos).add(_d);
  if (!whip && !s.zombie && !(W.gravity > 0) && closing(s, o) < ARC.fly * (W.brace ? 1 - (1 - BRACE.fly) * braceK(W, s) : 1) && !braced(s, o)) { _J.copy(aim).multiplyScalar(BLADE.shove * s.mass); _r.subVectors(_p, o.pos); reelOnly(s, o, _J, _r, _p); return { hit: o, part: null, froze: false }; }
  // claws rake rather than aim: mostly limbs, sometimes the chest
  if (whip) o.armor = 0; // nothing absorbs it: not a plate, a limb or a knee. Only the moment's grace after a thaw is out of its reach
  const part = whip ? 'torso' : s.zombie ? clawPart() : zoneOf(o, _p), froze = freezePart(o, part, s);
  const ps = pilotStats(s); if (ps) { ps.cuts++; if (froze) ps.parts[part]++; if (whip) ps.whipCuts++; }
  // the arm drives the body it cuts; the cutter is driven back just as hard, unless it is holding the room. A whip hands over a share of the speed it arrived with
  // (on the one he holds, the push and its push back are both inside the pair, which the grip holds together: neither moves, and the grip holds)
  if (whip) _J.subVectors(s.vel, o.vel).multiplyScalar(WHIP.shove * s.mass); else _J.copy(aim).multiplyScalar(BLADE.shove * s.mass); _r.subVectors(_p, o.pos);
  if (!braced(s, o)) { applyImpulse(o, _J, _r); if (!anchored(s)) applyImpulse(s, _J.negate(), null); }
  emit('cut', { id: o.id, by: s.id, part, froze, claw: !!s.zombie, whip, at: _p.toArray() });
  return { hit: o, part, froze };
}

/* ===== the real swing, an experiment: off unless TUNE.swing is set. A cut is a blade that sweeps an arc over time, and hits what it passes through as hard as it is moving against it ===== */
// s.arc = { t0, a, d, th, th0 }: the tick of the press, the look at the press and the way the blade sweeps across it (two unit vectors at right angles, as arrays: they span the arc's plane and do not follow the view),
// and how far round the blade is now and was a tick ago (radians from where it started). The grip rides with the body; the plane does not turn.
// The swing keeps the style it started with: st (its name in STYLES), ticks, ang (the whole arc, radians) and wt (the weight), from the world's table (stylesOf: GRAV_STYLES under gravity). th moves at an even pace, ang / ticks a tick, with no ease at either end. n: how many swings of this chain came before it. q: a press is remembered for the next. p: a press came early, and is good only if this swing lands.
// s.arcEnd = { t, a }: when the last swing landed with no press remembered, and that swing: for ARC.grace a press goes on from it (set by the first swing that lands: no suit starts with one)
const _g = V3(), _bd = V3(), _g2 = V3(), _bd2 = V3(), _t = V3(), _u = V3(), _c = V3(), _vr = V3(), _vo = V3(), _w = V3(), _hits = [], _sw = [], _next = [];
// an arc with no style on it (one a mirror built) is a medium one
const styleOf = a => STYLES[a.st] || STYLES.medium, angOf = a => a.ang ?? STYLES.medium.angle * Math.PI / 180, ticksOf = a => a.ticks ?? STYLES.medium.ticks;
// how many ticks a swing is in the air: its wind-up (gravity only, none when chained) and its sweep
export const arcTicks = a => (a.w || 0) + ticksOf(a);
// ticks from a press until the blade of a fresh swing of style `st` (a row of STYLES or GRAV_STYLES) lies along the look: the wind-up and half the sweep (arcAngle crosses the arc's middle there)
export const lookTicks = st => (st.wind || 0) + st.ticks / 2;
// the arc's angle (radians from where it started) `e` ticks after the press (a fraction is fine). An arc with no peak on it (weightless rooms, STYLES) sweeps at an even pace;
// one with (GRAV_STYLES) first draws back `bk` over its `w` wind-up ticks, easing into the turn, then sweeps: out of the draw-back it gathers speed hard, crosses the look (the arc's middle) at its fastest
// exactly half its ticks in, `pk` times the second half's mean pace, and eases to rest at the end of its follow-through. So the blade is where the look is at a moment a player and a bot can learn: the wind-up and half the sweep after the press.
// Two cubic pieces (Hermite: the angle and its pace at both ends of each half), multiplications only. Ends at exactly angOf(a)
// The magnet (MAGNET) may stretch or shorten the wind-up (a.w) and move the look a little off the sweep's middle (a.m, the share of the sweep's ticks before it); the pace at the look is kept inside what keeps both pieces turning one way and fastest there
export function arcAngle(a, e) {
  const A = angOf(a), T = ticksOf(a); if (!a.pk) return A * clamp(e / T, 0, 1);
  const w = a.w || 0; if (e < w) { const u = 1 - Math.max(0, e) / w; return -a.bk * (1 - u * u); }
  const u = (e - w) / T; if (u >= 1) return A; const sh = a.m ?? 0.5, h = A / 2, d1 = sh * T, d2 = T - d1, f1 = h + a.bk;
  const lo = Math.max(1.5 * f1 / d1, 1.5 * h / d2), hi = Math.min(3 * f1 / d1, 3 * h / d2), v = lo <= hi ? clamp(a.pk * A / T, lo, hi) : (lo + hi) / 2; // v: the pace at the look, radians a tick
  if (u < sh) { const t = u / sh, t2 = t * t, t3 = t2 * t, m = v * d1; return -a.bk * (2 * t3 - 3 * t2 + 1) + h * (3 * t2 - 2 * t3) + m * (t3 - t2); }
  const t = (u - sh) / (1 - sh), t2 = t * t, t3 = t2 * t, m = v * d2; return h * (2 * t3 - 3 * t2 + 1) + m * (t3 - 2 * t2 + t) + A * (3 * t2 - 2 * t3);
}
// the blade's turn rate (radians a second) this tick: the even pace's own, or what the shaped arc turned between the last tick and this one
const rateOf = (a, dt) => a.pk ? (a.th - a.th0) / dt : a.ang / (a.ticks * dt);
// under gravity a swing is shaped so the keys read as a player expects: forward is the overhead chop (the sweep goes down) and back the rising cut. Weightless rooms keep forward as a sweep upward
export const chopSign = () => W.gravity > 0 ? -1 : 1;
function poseAt(s, th, grip, dir) { const a = s.arc, ph = a.o ? th - angOf(a) / 2 - a.o : th - angOf(a) / 2, co = dcos(ph), si = dsin(ph);
  grip.copy(s.pos).addScaledVector(s.up, EYE - ARC.drop); dir.set(co * a.a[0] + si * a.d[0], co * a.a[1] + si * a.d[1], co * a.a[2] + si * a.d[2]); return ph; }
// where a swinging blade is: the hand and the point, or null when `s` is not swinging. With a tick (it may be a fraction) the pose at that tick, else the one the rules last used. It reads the soldier and nothing else, so a renderer and the rules cannot disagree
// len: the blade's length, swordOf(the soldier's world), required: a soldier does not know its world, and the world last bound may be another
export function bladePose(s, len, tick = null, out = { grip: V3(), tip: V3() }) {
  if (!(len > 0)) throw new Error('bladePose: the blade\'s length (swordOf(world)) is required');
  const a = s.arc; if (!a) return null;
  poseAt(s, tick == null ? a.th : arcAngle(a, tick - a.t0), out.grip, _w); out.tip.copy(out.grip).addScaledVector(_w, len); return out;
}
// the same at an angle of the arc (radians from where it started, as arc.th), not a tick: what a renderer interpolating between two ticks' angles, or drawing the planned path, asks
export function bladePoseAt(s, len, th, out = { grip: V3(), tip: V3() }) {
  if (!(len > 0)) throw new Error('bladePoseAt: the blade\'s length (swordOf(world)) is required');
  if (!s.arc) return null; poseAt(s, th, out.grip, _w); out.tip.copy(out.grip).addScaledVector(_w, len); return out;
}
// the press: refused as a cut is today. The blade starts at one end of the arc and sweeps the way the movement keys say, in the soldier's own right and up; with none, right to left.
// A press while a blade is in the air starts nothing, but it is remembered (one press, not a queue) if the style has a swing left to chain: in the last part of the swing whatever comes of it, earlier only if the swing lands.
// A press in the moment after a swing has landed (ARC.grace) goes on from that swing as a remembered one would.
// `prev` is the swing that just ended with a press remembered: this one follows it with no wait, and with no keys it comes back the way that one went
// hand: with two swords, the one that swings: 1 the right (`blade`), 0 the left (`blade2`), whose sweep with no keys is the mirror of the right's. A remembered press remembers its hand
export function startArc(s, aim, move, prev = null, hand = prev && prev.qh != null ? prev.qh : 1) {
  if (hand === 0 && !s.blade2) return null;
  if (s.arc) { const a = s.arc; if (a.n + 1 < styleOf(a).chain) { a.qh = hand; if (W.tick - a.t0 >= ARC.chainFrom * arcTicks(a)) a.q = true; else a.p = true; } return null; }
  if (!prev && chainOpen(s)) prev = s.arcEnd.a;
  if (s.full || s.fr.arms || (!prev && s.slashCd > 0) || W.time < s.staggerT || s.carry || !s.blade || s.hand !== 'blade') return null;
  s.whip = null; // speed alone decides how hard it lands
  _u.copy(s.up).addScaledVector(aim, -s.up.dot(aim)); if (_u.lengthSq() < 1e-6) _u.copy(s.fwd).addScaledVector(aim, -s.fwd.dot(aim)); _u.normalize(); _t.crossVectors(aim, _u);
  let mx = move ? +move[0] || 0 : 0, my = move ? +move[1] || 0 : 0; if (mx * mx + my * my < ARC.dead * ARC.dead) { mx = hand === 0 ? 1 : -1; my = 0; if (prev) { _w.set(-prev.d[0], -prev.d[1], -prev.d[2]).addScaledVector(aim, prev.d[0] * aim.x + prev.d[1] * aim.y + prev.d[2] * aim.z); if (_w.lengthSq() > 1e-6) { mx = _w.dot(_t); my = _w.dot(_u); } } } // the backswing, flattened onto the look of now
  else my *= chopSign();
  const down = Math.max(0, -my / Math.hypot(mx, my)); _t.multiplyScalar(mx).addScaledVector(_u, my).normalize();
  const tab = stylesOf(W), name = tab[s.style] ? s.style : 'medium', st = tab[name], n = prev ? prev.n + 1 : 0; s.arcEnd = null;
  s.arc = { t0: W.tick, a: [aim.x, aim.y, aim.z], d: [_t.x, _t.y, _t.z], th: 0, th0: 0, st: name, ticks: st.ticks, ang: st.angle * Math.PI / 180, wt: st.weight, n, q: false, p: false, hand };
  if (st.peak) { const a = s.arc; a.pk = st.peak; a.w = prev ? 0 : st.wind; a.bk = prev ? 0 : st.back * Math.PI / 180; a.o = st.lift * down * Math.PI / 180; magnet(s, a); } // the shaped swing (GRAV_STYLES): a chained one flows on with no wind-up
  const ropes = s.arc.pk ? 0 : cutRopes(s, aim, swordOf(W) + R); // (a shaped swing cuts ropes as its blade sweeps them, in arcsStep: the draw-back cuts nothing)
  emit('slash', { id: s.id, hit: -1, ropes, claw: false, whip: false, aim: [aim.x, aim.y, aim.z], arc: true, sweep: [_t.x, _t.y, _t.z], ticks: arcTicks(s.arc), angle: st.angle, style: name, chain: n, ...(W.twin && { hand }) });
  return s.arc;
}
// the strike's magnet (MAGNET), at the press of a shaped swing: the giant's nape (from behind, as arcGiant cuts it) or the foe that the straight-line flight of both bodies (and gravity on whichever is in the air) brings within the blade's reach
// and inside the look's cone during this swing, or brought there up to `past` ticks ago, at the tick it lies nearest the swing's plane. The swing is timed so the blade, at its fastest, lies across it then: the wind-up stretched or shortened
// (a.w, within wind), then the look moved off the sweep's middle (a.m, within share); and the plane is turned toward it, at most `bend` degrees (a.a and a.d, the look and the sweep). a.mg: what it locked on ('nape' or 'foe'), for the tests.
// Nothing in reach: the swing is as pressed. It makes timing easier, never a blow harder: what the blade does when it gets there is arcHit's and arcGiant's, as ever
const _mg = V3(), _mr = V3(), _mn = V3(), _ma = V3(), _md = V3(), _mp = V3();
function magnet(s, a) {
  const len = swordOf(W), T = a.ticks, w0 = a.w, kmax = Math.ceil(w0 * MAGNET.wind[1] + T), g = W.gravity, cone = dcos(MAGNET.cone * Math.PI / 180), fs = s.contact ? 0 : 1;
  _ma.fromArray(a.a); _md.fromArray(a.d); _mn.crossVectors(_ma, _md); const gu = EYE - ARC.drop;
  let best = Infinity, bk = 0, bt = null, kind = null;
  const look = (k, x, y, z, reach) => { // the target at x, y, z against the grip k ticks on: in reach and in the cone, how far out of the plane
    const t = k * STEP; _mg.set(s.pos.x + s.up.x * gu + s.vel.x * t, s.pos.y + s.up.y * gu + s.vel.y * t - fs * 0.5 * g * t * t, s.pos.z + s.up.z * gu + s.vel.z * t);
    _mr.set(x - _mg.x, y - _mg.y, z - _mg.z); const l = _mr.length(); if (l < 0.5 || l > reach || _mr.dot(_ma) < cone * l) return Infinity;
    return Math.abs(_mr.dot(_mn)) / l + MAGNET.late * Math.abs(k - (w0 + T / 2)); };
  for (let k = -MAGNET.past; k <= kmax; k++) { const t = k * STEP;
    if (MAGNET.foe) for (const o of W.soldiers) { if (o === s || o.dormant || o.full || o.army.side === s.army.side) continue; const fo = o.contact ? 0 : 1;
      const sc = look(k, o.pos.x + o.vel.x * t, o.pos.y + o.vel.y * t - fo * 0.5 * g * t * t, o.pos.z + o.vel.z * t, len + hitR(W, o)); if (sc < best) { best = sc; bk = k; bt = o; kind = 'foe'; } }
    for (const gi of W.giants || []) { if (gi.down) continue; const c = gi.weak.c;
      const sc = look(k, c.x, c.y, c.z, len + MAGNET.near); if (sc === Infinity || (_mg.x - gi.pos.x) * gi.face[0] + (_mg.z - gi.pos.z) * gi.face[1] > -GIANT.napeFrom * gi.sc) continue; if (sc < best) { best = sc; bk = k; bt = gi; kind = 'nape'; } } }
  if (!bt) return;
  // where it will be then, from the grip: the plane is turned about its line in the plane toward it, at most `bend`
  const t = bk * STEP, fo = kind === 'foe' && !bt.contact ? 1 : 0, P = kind === 'foe' ? _mp.set(bt.pos.x + bt.vel.x * t, bt.pos.y + bt.vel.y * t - fo * 0.5 * g * t * t, bt.pos.z + bt.vel.z * t) : _mp.copy(bt.weak.c);
  _mg.set(s.pos.x + s.up.x * gu + s.vel.x * t, s.pos.y + s.up.y * gu + s.vel.y * t - fs * 0.5 * g * t * t, s.pos.z + s.up.z * gu + s.vel.z * t); _mr.subVectors(P, _mg).normalize();
  const off = _mr.dot(_mn), b = Math.min(Math.abs(dasin(clamp(off, -1, 1))), (kind === 'nape' ? MAGNET.bend : MAGNET.bendFoe) * Math.PI / 180);
  _mg.copy(_mr).addScaledVector(_mn, -off); if (_mg.lengthSq() > 1e-9 && b > 1e-6) { _mg.normalize(); // (Rodrigues about the in-plane line _mg, the way that brings the normal off the target)
    const co = dcos(b), si = dsin(b) * (off > 0 ? -1 : 1), rot = v => { _mp.crossVectors(_mg, v); const pv = _mg.dot(v); return v.multiplyScalar(co).addScaledVector(_mp, si).addScaledVector(_mg, pv * (1 - co)); };
    rot(_ma); rot(_md); _ma.normalize(); _md.addScaledVector(_ma, -_md.dot(_ma)).normalize(); _ma.toArray(a.a); _md.toArray(a.d); _mn.crossVectors(_ma, _md); }
  // when the blade must lie across it: the tick it is nearest the plane, less the turn from the look to it at the look's pace (and the chop's lift)
  const psi = Math.atan2(_mr.dot(_md), _mr.dot(_ma)), v = a.pk * a.ang / T, at = bk - (a.o + psi) / v;
  if (w0 > 0) a.w = clamp(at - T / 2, w0 * MAGNET.wind[0], w0 * MAGNET.wind[1]);
  a.m = clamp((at - a.w) / T, MAGNET.share[0], MAGNET.share[1]); a.mg = kind;
}
// whether a press now would go on from the swing that just landed (a bot asks before it presses)
export const chainOpen = s => !!s.arcEnd && !s.arc && W.time - s.arcEnd.t <= ARC.grace + 1e-9;
// the swing is over. `go`: it ran its arc or landed, so a remembered press starts the next (arcsStep does, when everything this tick has landed) and there is no wait. `hit`: it landed, so an early press counts too,
// and with none the grace opens if the style has a swing left. Otherwise the wait is the style's, longer for each swing chained before this one, or `cd` for a swing that was beaten
function endArc(s, cd = null, go = false, hit = false) { const a = s.arc; if (!a) return; s.arc = null; /* a blade that met two others this tick is ended once */ if (go && (a.q || (hit && a.p))) { _next.push(s, a); return; }
  if (go && hit && a.n + 1 < styleOf(a).chain) s.arcEnd = { t: W.time, a }; s.slashCd = Math.max(s.slashCd, cd ?? styleOf(a).cd + ARC.chainRec * a.n); }
// the way the blade's point `r` along it is moving, against a body moving at `vo`: the suit's own speed, plus the arc's
function bladeVel(s, ph, r, dt, vo, out) { const a = s.arc, k = rateOf(a, dt) * r, si = -dsin(ph) * k, co = dcos(ph) * k; return out.set(si * a.a[0] + co * a.d[0], si * a.a[1] + co * a.d[1], si * a.a[2] + co * a.d[2]).add(s.vel).sub(vo); }
// the nearest points of two segments (p + d1 * s, q + d2 * t, each `len` long, d1 and d2 unit): the gap, and how far along each in _near
const _near = [0, 0];
function bladeGap(p, d1, q, d2, len) {
  _w.subVectors(p, q); const b = d1.dot(d2), c = d1.dot(_w), f = d2.dot(_w), den = 1 - b * b;
  let s = den > 1e-9 ? clamp((b * f - c) / den, 0, len) : 0, t = clamp(b * s + f, 0, len); s = clamp(b * t - c, 0, len);
  _near[0] = s; _near[1] = t; return _w.addScaledVector(d1, s).addScaledVector(d2, -t).length();
}
// blade on blade, no dice: the faster one where they met goes on, the other's swing is over and its owner staggered. Near enough even, both are spent and the two are driven apart.
// A meeting is only noted here, with the speeds the blades had: arcsStep settles them all together
// poses tested between the last tick and this one: ARC.samples, or under gravity enough that the point moves no more than ARC.gap between two
const samplesOf = (a, len) => a.pk ? Math.max(ARC.samples, Math.ceil((a.th - a.th0) * len / ARC.gap)) : ARC.samples;
function arcsMeet(s, o, dt) {
  const len = swordOf(W), N = Math.max(samplesOf(s.arc, len), samplesOf(o.arc, len));
  for (let k = 1; k <= N; k++) {
    const ps = poseAt(s, s.arc.th0 + (s.arc.th - s.arc.th0) * k / N, _g, _bd), po = poseAt(o, o.arc.th0 + (o.arc.th - o.arc.th0) * k / N, _g2, _bd2);
    if (bladeGap(_g, _bd, _g2, _bd2, len) > ARC.thick) continue;
    const rs = _near[0], ro = _near[1], vs = bladeVel(s, ps, rs, dt, o.vel, _vr).length() * s.arc.wt, vv = bladeVel(o, po, ro, dt, s.vel, _vo).length() * o.arc.wt; // a heavy blade counts as a faster one
    return { s, o, won: Math.abs(vs - vv) <= ARC.even * Math.max(vs, vv) ? null : vs > vv ? s : o, at: _c.copy(_g).addScaledVector(_bd, rs).toArray() };
  }
  return null;
}
function arcsClash(m) {
  const { s, o, won } = m;
  if (!won) { endArc(s); endArc(o); _u.subVectors(o.pos, s.pos); if (_u.lengthSq() < 1e-9) _u.set(0, 1, 0); partBlades(s, o, _u.normalize()); }
  else { const lost = won === s ? o : s; endArc(lost, GUARD.stagger); lost.staggerT = W.time + GUARD.stagger; }
  emit('clash', { a: s.id, b: o.id, at: m.at, won: won ? won.id : -1 });
}
// what the blade went into between the last tick and this one: the first pose that is inside a body, and of those the body it enters nearest the hand.
// How hard is read here, before anything this tick has landed, off the fastest part of the blade that goes through the body: the far end of the stretch that lies inside it when the blade is deepest in. (Where it first touches, that stretch is a point, and close in a slow one)
function arcHit(s, dt) {
  const a = s.arc, len = swordOf(W), N = samplesOf(a, len);
  for (let k = 1; k <= N; k++) {
    const th = a.th0 + (a.th - a.th0) * k / N, ph = poseAt(s, th, _g, _bd); let best = null, bn = Infinity, bm = 0;
    for (const o of W.soldiers) {
      if (o === s || o.dormant || (o === s.hold && (o.full || o.orb || o.army.side === s.army.side))) continue;
      _w.subVectors(o.pos, _g); const m = _w.dot(_bd), h2 = sq(hitR(W, o)) - (_w.lengthSq() - m * m); if (h2 <= 0) continue;
      const h = Math.sqrt(h2), near = Math.max(0, m - h); if (m + h <= 0 || near >= len) continue;
      if (near < bn) { bn = near; best = o; bm = m; }
    }
    if (!best) continue;
    _w.subVectors(best.pos, _g); _u.set(a.a[1] * a.d[2] - a.a[2] * a.d[1], a.a[2] * a.d[0] - a.a[0] * a.d[2], a.a[0] * a.d[1] - a.a[1] * a.d[0]); const off2 = Math.min(sq(hitR(W, best)), sq(_u.dot(_w))); // how far the body is out of the arc's plane
    const flat = Math.sqrt(Math.max(0, _w.lengthSq() - off2)), deep = Math.sqrt(sq(hitR(W, best)) - off2), far = Math.min(len, flat + deep);
    const vr = bladeVel(s, ph, far, dt, best.vel, V3()), at = _g.clone().addScaledVector(_bd, clamp(bm, 0, len)); // the edge lands where the blade passes closest to the body's centre
    // the whip's band reads the flight of the two suits against each other and nothing of the arc: no style's quickness or weight makes a whip, and a swing made standing never is one
    const raw = _vo.subVectors(s.vel, best.vel).length(), sp = vr.length() * a.wt;
    // how the cutter comes in (closing: STRIKE.fly with gravity, ARC.fly weightless), read here before anything this tick has landed
    const close = closing(s, best);
    // how squarely the edge leads: the cosine of the angle between the way the blade moves against the body and the way its edge faces, across the blade in the swing's plane (1 edge on; 0 sliding along its length or slapping flat)
    const ex = -dsin(ph), ey = dcos(ph), vl = vr.length(), edge = vl > 1e-9 ? Math.min(1, Math.abs(vr.x * (ex * a.a[0] + ey * a.d[0]) + vr.y * (ex * a.a[1] + ey * a.d[1]) + vr.z * (ex * a.a[2] + ey * a.d[2])) / vl) : 1; vr.multiplyScalar(a.wt);
    // where the guard is asked: the point where the blade goes into the body when it is deepest in, which is on the side of the body the hand is on, however the blade swept there.
    // The guard is read as it stands now, before anything lands: two blades on one guard in a tick both meet it
    _c.copy(_w).addScaledVector(_u, -_u.dot(_w)); if (flat > 1e-6) _c.multiplyScalar(Math.max(0, flat - deep) / flat); _c.add(_g); const stop = covers(best, _c);
    return { s, o: best, vr, sp, raw, close, edge, brk: styleOf(a).break, stop, keen: stop && W.time - best.guardT <= GUARD.window, at, dir: _bd.clone() }; // vr and sp carry the blade's weight, for the bite and the shove
  }
  return null;
}
// on their feet: touching something that can be stood on (GRAV.footing), walking, rolling or still. Two suits on their feet never decide a fight, however fast they close (a walk is 12.5 m/s)
const onFeet = b => !!b.contact && b.contact.n.y >= GRAV.footing;
function arcLands(h) {
  const { s, o, vr, sp, at, dir } = h, angle = dacos(h.edge) * 180 / Math.PI;
  // with gravity the strike is graded (STRIKE): the bite is the blade's speed times how squarely its edge leads, and only a bite with a flight behind it decides, and never between two suits both on their feet. Weightless, the blade's speed bites and the flight of the two suits makes the whip's band
  const grav = W.gravity > 0, bite = grav ? sp * h.edge : sp, weak = bite < (grav ? STRIKE.limb : ARC.weak), strong = grav ? bite >= STRIKE.decide && h.close >= STRIKE.fly && !(onFeet(s) && onFeet(o)) : h.raw >= ARC.strong;
  _r.subVectors(at, o.pos); if (_r.length() > R * 0.9) _r.setLength(R * 0.9); at.copy(o.pos).add(_r);
  // with gravity, a bite short of deciding that lands above the legs reels the body (below, the legs freeze). Weightless, a bite with no flight behind it (ARC.fly: standing, and not holding the foe: braced) reels it wherever it lands
  const zone = zoneOf(o, at), reel = !weak && !strong && !h.stop && (grav ? zone !== 'legs' : h.close < ARC.fly && !braced(s, o)), stagger = grav ? STRIKE.stagger : ARC.stagger;
  endArc(s, null, weak || strong || !h.stop || (!h.keen && !(h.brk > 0)), true); // a parry chains nothing, and a guard broken neither; a plain block is a blade that landed
  // both are shoved by a share of the speed the blade had against the body: the body the way the blade was going, the cutter back, unless it is holding the room
  _vr.copy(vr).multiplyScalar(ARC.shove * s.mass);
  if (weak) { applyImpulse(o, _vr, _r); if (!anchored(s)) applyImpulse(s, _vr.negate(), null); emit('glance', { id: o.id, by: s.id, speed: sp, angle, at: at.toArray() }); return; } // too slow to bite, or to trouble a guard: a shove
  // a raised guard stops it as it stops a cut today, whether the blade is travelling into the guard or lying across it; only the hardest goes through
  if (!strong && h.stop) {
    _u.subVectors(o.pos, s.pos); if (_u.lengthSq() < 1e-9) _u.copy(dir); partBlades(s, o, _u.normalize());
    guardStops(o, s, 'cut', at, !(h.brk > 0)); if (h.keen) { /* (a light swing leaves a held guard up: it goes on working against a chain) */ s.staggerT = W.time + GUARD.stagger; s.slashCd = Math.max(s.slashCd, GUARD.stagger); }
    else if (h.brk > 0) { o.staggerT = W.time + h.brk; o.slashCd = Math.max(o.slashCd, h.brk); emit('stagger', { id: o.id, by: s.id, t: h.brk }); } // a heavy blade on a plain guard: the guard is down and its holder reels
    return;
  }
  if (strong) o.armor = 0; // as a whip: nothing absorbs it
  // with gravity a bite short of deciding never puts a suit Out (frozen arms would: combat.freezePart). On the legs they freeze, which slows a suit and thaws on its own; anywhere else it reels, shoved, and its blade waits STRIKE.stagger (weightless, ARC.stagger)
  if (reel) {
    // a suit already reeling is not reeled again, only shoved: quick swings one after another would keep it reeling for good
    applyImpulse(o, _vr, _r); if (!anchored(s)) applyImpulse(s, _vr.negate(), null); const again = o.staggerT > W.time; emit('glance', { id: o.id, by: s.id, speed: sp, angle, at: at.toArray() }); if (again) return;
    o.staggerT = W.time + stagger; o.slashCd = Math.max(o.slashCd, stagger); emit('stagger', { id: o.id, by: s.id, t: stagger }); return;
  }
  const part = strong ? 'torso' : zone, froze = freezePart(o, part, s);
  const ps = pilotStats(s); if (ps) { ps.cuts++; if (froze) ps.parts[part]++; if (strong) ps.whipCuts++; }
  if (!braced(s, o)) { applyImpulse(o, _vr, _r); if (!anchored(s)) applyImpulse(s, _vr.negate(), null); } // (inside a grip: as slash)
  emit('cut', { id: o.id, by: s.id, part, froze, claw: false, whip: strong, speed: sp, angle, at: at.toArray() });
}
// a blade and a box: the stretch of the ray from o along unit d that lies inside it, in _in, or false
const _in = [0, 0];
function inBox(o, d, b) { let t0 = 0, t1 = Infinity; for (let k = 0; k < 3; k++) { const dk = d.getComponent(k), ok = o.getComponent(k), mn = b.min.getComponent(k), mx = b.max.getComponent(k); if (Math.abs(dk) < 1e-9) { if (ok < mn || ok > mx) return false; continue; } let ta = (mn - ok) / dk, tb = (mx - ok) / dk; if (ta > tb) { const q = ta; ta = tb; tb = q; } if (ta > t0) t0 = ta; if (tb < t1) t1 = tb; if (t0 > t1) return false; } _in[0] = t0; _in[1] = t1; return t0 <= swordOf(W); }
// a blade and a giant (giants.js), between the last tick and this one. Through the weak spot at the back of its neck it is a cut if the blade is fast enough against it (the fastest part of the blade inside the spot, the suit's own
// speed and the arc's, no style's weight) and a glance if not, when the hand is behind the middle of its body (GIANT.napeFrom). A blade that meets the head, the torso or the legs is a blow to the body (giantHit, once a swing) and goes on: the swing that clips the head on its way to the nape still reaches it. The weak spot is asked first: a blade that reaches it this tick has reached it
// A pilot in a giant's fist who swings a sword cuts its fingers and falls free. An arm (the shoulder to the hand) met by the blade at GRAV.giantCut is laid useless for a while; slower, a glance
const _still = V3(), _s0 = V3(), _s1 = V3(), _bp = V3();
function arcGiant(s, dt) {
  const a = s.arc, N = samplesOf(a, swordOf(W));
  if (s.inHand) { const g = W.giants[s.inHand.giant]; endArc(s); fistSwing(g, s); return; }
  for (const weak of [true, false]) for (let k = 1; k <= N; k++) {
    const ph = poseAt(s, a.th0 + (a.th - a.th0) * k / N, _g, _bd);
    for (const g of W.giants) { const far = g.h * 0.7 + 4; if (g.down || Math.abs(g.pos.x - _g.x) > far || Math.abs(g.pos.z - _g.z) > far) continue;
      // the point into an eye, from in front of it, at giantCut: put out, and the blade stops there
      if (!weak && (_g.x - g.pos.x) * g.face[0] + (_g.z - g.pos.z) * g.face[1] > 0) { const sw = swordOf(W); _s0.copy(_g).addScaledVector(_bd, sw * 0.8); _s1.copy(_g).addScaledVector(_bd, sw); const e = eyeHit(g, _s0, _s1);
        if (e >= 0) { const sp = bladeVel(s, ph, sw, dt, _still, _vr).length(); if (sp >= GRAV.giantCut) { endArc(s, null, true, true); blindEye(g, e, s, _s1); return; } } }
      if (!weak) for (let j = 0; j < 2; j++) { if (g.arms[j].off > W.time) continue; const th = armOf(g, j, _s0, _s1), sw = swordOf(W);
        for (let m = 1; m <= 4; m++) { const r = sw * m / 4; _bp.copy(_g).addScaledVector(_bd, r); if (segDist3(_bp, _s0, _s1) > th + 0.15) continue;
          const sp = bladeVel(s, ph, r, dt, g.arms[j].vel, _vr).length(); endArc(s, null, true, true);
          if (sp >= GRAV.giantCut) cutArm(g, j, s, sp); else { emit('glance', { id: -1, giant: g.i, arm: j, by: s.id, speed: sp, at: _bp.toArray() }); hurtGiant(g, s, 'arm'); }
          heardBlow(g, s); return; } }
      if (weak) { if ((_g.x - g.pos.x) * g.face[0] + (_g.z - g.pos.z) * g.face[1] > -GIANT.napeFrom * g.sc || !inBox(_g, _bd, g.weak)) continue;
        const far = Math.min(swordOf(W), _in[1]), sp = bladeVel(s, ph, far, dt, _still, _vr).length(), at = _g.clone().addScaledVector(_bd, (_in[0] + far) / 2);
        endArc(s, null, true, true);
        if (sp >= napeNeed(g, s)) dropGiant(g, s, sp, at); else { emit('glance', { id: -1, giant: g.i, by: s.id, speed: sp, at: at.toArray() }); hurtGiant(g, s, 'nape'); } // (mad: a glance at the nape is a mad spin)
        return; }
      if (a.gh !== g.i) for (const b of g.boxes) if (inBox(_g, _bd, b)) {
        if (b === g.boxes[0]) { const far = Math.min(swordOf(W), _in[1]); _bp.copy(_g).addScaledVector(_bd, (_in[0] + far) / 2); const kn = kneeOf(g, _bp); // (through a knee at giantCut: lamed, and the blade stops in it)
          if (kn >= 0) { const sp = bladeVel(s, ph, far, dt, _still, _vr).length(); if (sp >= GRAV.giantCut && cutKnee(g, kn, s, sp, _bp)) { endArc(s, null, true, true); return; } } }
        a.gh = g.i; emit('giantHit', { giant: g.i, by: s.id, weak: false, at: _g.clone().addScaledVector(_bd, _in[0]).toArray() }); hurtGiant(g, s, 'body'); heardBlow(g, s); break; } // (a.gh: the giant this swing has already struck)
    }
  }
}
const _sd = V3(), _sq = V3();
function segDist3(p, a, b) { _sd.subVectors(b, a); const l2 = _sd.lengthSq(); let u = l2 > 1e-9 ? _sq.subVectors(p, a).dot(_sd) / l2 : 0; u = u < 0 ? 0 : u > 1 ? 1 : u; return _sq.copy(a).addScaledVector(_sd, u).distanceTo(p); }
// every blade in the air moves on a tick. Blades are moved first, then met against each other, then against bodies. Every meeting is found before any is settled, and every hit before any lands: who is stepped first decides nothing
export function arcsStep(dt) {
  _sw.length = 0; _next.length = 0;
  for (const s of W.soldiers) { const a = s.arc; if (!a) continue;
    if (!(W.swing || TUNE.swing > 0) || s.full || s.fr.arms || !s.blade || s.hand !== 'blade' || s.carry || s.dormant || (a.hand === 0 && !s.blade2)) { s.arc = null; continue; } // the blade is out of the hand: frozen, thrown, taken, stowed, swapped for the gun or dropped for the flag
    a.th0 = a.th; a.th = a.pk ? arcAngle(a, W.tick - a.t0) : a.ang * Math.min(1, (W.tick - a.t0) / a.ticks); if (a.th > a.th0) _sw.push(s); } // (a blade drawing back is not live: only one turning the sweep's way cuts)
  if (!_sw.length) return;
  // a shaped swing's blade cuts the ropes it sweeps through, along its own plane (the magnet's turn included), from the first tick it turns the sweep's way
  for (const s of _sw) { const a = s.arc; if (!a.pk) continue; const len = swordOf(W), N = samplesOf(a, len); for (let k = 1; k <= N; k++) { poseAt(s, a.th0 + (a.th - a.th0) * k / N, _g, _bd); cutRopes(s, _bd, len + R); } }
  _hits.length = 0; for (let i = 0; i < _sw.length; i++) for (let j = i + 1; j < _sw.length; j++) { const m = arcsMeet(_sw[i], _sw[j], dt); if (m) _hits.push(m); }
  for (const m of _hits) arcsClash(m);
  _hits.length = 0; for (const s of _sw) { const h = s.arc && arcHit(s, dt); if (h) _hits.push(h); }
  for (const h of _hits) arcLands(h);
  if (W.giants) for (const s of _sw) if (s.arc) arcGiant(s, dt);
  for (const s of _sw) if (s.arc && s.arc.th >= s.arc.ang) endArc(s, null, true);
  // the chained swings start last, off the look and the keys of now: one that cannot start (its arms froze this tick) leaves the wait a swing leaves
  for (let i = 0; i < _next.length; i += 2) { const s = _next[i], a = _next[i + 1]; if (!startArc(s, s.aim, cmdOf(s).move, a)) s.slashCd = Math.max(s.slashCd, styleOf(a).cd + ARC.chainRec * a.n); }
}

// a suit that was frozen on the way in still arrives, blade first
const _s = V3();
setStrike(s => { if (!s.blade || s.carry) return; _s.copy(s.vel).normalize(); const o = cutTarget(s, _s, true); if (o && o.army.side !== s.army.side) slash(s, _s); });

export function throwBlade(s, aim) {
  if (s.full || s.fr.arms || !s.blade || s.zombie || s.carry) return null;
  // with two swords it is the left hand's that goes, and the fight goes on with the other
  if (s.blade2) { s.blade2 = false; if (s.arc && s.arc.hand === 0) s.arc = null; s.slashCd = Math.max(s.slashCd, 0.2); } else { s.blade = false; s.slashCd = 0.4; afterLosing(s); }
  eyeOf(s, _e);
  const b = { id: W.bladeSeq++, owner: s.id, army: s.army.id, state: 'fly', t: W.time,
    pos: _e.clone().addScaledVector(aim, 0.6).addScaledVector(s.up, -0.25), vel: s.vel.clone().addScaledVector(aim, BLADE.speed), dir: aim.clone() };
  W.blades.push(b);
  if (!anchored(s)) s.vel.addScaledVector(aim, -BLADE.speed * BLADE.mass / s.mass); // recoil
  const ps = pilotStats(s); if (ps) ps.throws++;
  emit('throw', { id: s.id, b: b.id });
  return b;
}

// thrown blades fly dead straight (nothing pulls in here) until a suit or the steel stops them
// anyone who can use a blade and has none takes one by touching it (the one who just threw it gets a moment's grace)
// (where suits carry two swords, a suit with one can take another)
const armed = o => o.blade && (!W.twin || o.blade2), give = o => { if (o.arms === BARE) gainWeapon(o, 'blade'); else if (o.blade) o.blade2 = true; else { o.blade = true; if (!o.hand && !o.stowed) o.hand = 'blade'; } }, lose = d => { if (d.blade2) d.blade2 = false; else { d.blade = false; afterLosing(d); } };
// (in a mixed battle a soldier whose own loadout has no blade takes none. One who lost his weapons and has his hands back takes any, as he does a gun: loose.js)
const usesBlade = (w, o) => o.arms === BARE || carries(w, 'blade', o);
const canTake = o => !(o.orb || armed(o) || o.zombie || o.full || o.dormant || o.fr.arms || o.carry || (o.arms && !usesBlade(W, o)));
function pickUp(b) {
  for (const o of W.soldiers) {
    if (!canTake(o) || (o.id === b.owner && W.time - b.t < 0.5)) continue;
    if (o.pos.distanceToSquared(b.pos) > BLADE.pickup * BLADE.pickup) continue;
    give(o); const ps = pilotStats(o); if (ps) ps.pickups++;
    emit('pickup', { id: o.id, b: b.id, at: b.pos.toArray() }); return true;
  }
  return false;
}
// the nearest frozen body within `range` whose blade `s` could take; `w` so the client can ask a mirror
export function armedBody(s, range, w = W) {
  if (s.orb || !canTake(s) || !usesBlade(w, s)) return null;
  let best = null, bd = range * range;
  for (const o of w.soldiers) { if (!o.full || !o.blade || o.dormant) continue; const d = o.pos.distanceToSquared(s.pos); if (d <= bd) { bd = d; best = o; } }
  return best;
}
// a frozen suit keeps its blade until someone with none touches it; a respawn issues a new one, a revive in place does not
function lootBodies() {
  for (const o of W.soldiers) {
    const d = armedBody(o, BLADE.pickup); if (!d) continue;
    lose(d); give(o); const ps = pilotStats(o); if (ps) ps.pickups++;
    emit('pickup', { id: o.id, from: d.id, at: d.pos.toArray() });
  }
}
// a stray blade that a rope touches catches on it, and rides at that point on the rope: wherever the rope swings it, it goes. It is on the rope from then on: how far off it was is no speed
function snag(b) {
  for (const o of W.soldiers) for (const l of [o.line, o.line2]) { if (!l || (o.id === b.owner && W.time - b.t < 0.5)) continue;
    if (ropeNear(b.pos, o, l) > LINE.snag) continue;
    b.state = 'rope'; b.on = o; b.side = l.side; b.u = _share.u; b.owner = o.id; b.t = W.time; ropeAt(o, l, b.u, b.pos); b.vel.set(0, 0, 0); const ps = pilotStats(o); if (ps) ps.snags++;
    emit('snag', { b: b.id, id: o.id, at: b.pos.toArray() }); return true; }
  return false;
}
// a blade on a rope is swung by it. What it meets at the right speed and angle it cuts: the speed that counts is the closing speed, straight at them. Off the rope it flies on, or just drifts if it was hardly moving
function onRope(b, i, dt) {
  const o = b.on, l = ropeOn(o, b.side); if (!l) { b.on = null; b.t = W.time; if (b.vel.length() >= LINE.flail) { b.state = 'fly'; b.dir.copy(b.vel).normalize(); } else b.state = 'loose'; return; }
  ropeAt(o, l, b.u, _p); b.vel.subVectors(_p, b.pos).divideScalar(dt); b.pos.copy(_p); let sp = b.vel.length(); if (sp > LINE.top) { b.vel.multiplyScalar(LINE.top / sp); sp = LINE.top; } if (sp > 1e-3) b.dir.copy(b.vel).divideScalar(sp); // (what the rope hangs from may have jumped: that is no speed either)
  for (const t of W.soldiers) {
    if (t === o || t.dormant || t === l.body) continue; _d.subVectors(t.pos, b.pos); const d = _d.length(); if (d > R || d < 1e-6) continue;
    _d.divideScalar(d); _J.subVectors(b.vel, t.vel); if (_J.dot(_d) < LINE.flail || t.full) continue;
    const part = zoneOf(t, b.pos), froze = freezePart(t, part, o), ps = pilotStats(o); if (ps) { ps.bladeHits++; if (froze) ps.parts[part]++; }
    _J.multiplyScalar(BLADE.mass); applyImpulse(t, _J, _r.subVectors(b.pos, t.pos)); emit('bladehit', { b: b.id, id: t.id, by: o.id, part, froze, at: b.pos.toArray() });
    b.on = null; b.vel.multiplyScalar(-0.08).add(t.vel); b.state = 'loose'; b.t = W.time; return;
  }
  if (pickUp(b)) W.blades.splice(i, 1);
}
// a blade in a suit rides with it: where it went in and how it lies are kept in the frame of the body as it is drawn, tumble and all. `seatBlade` is the mirror's too
export function seatBlade(b) { const h = b.in; drawnQ(h, _qi); b.pos.copy(b.off).applyQuaternion(_qi).add(h.pos); b.dir.copy(b.ldir).applyQuaternion(_qi); b.vel.copy(h.vel); return b; }
// driven through: along its own line to where it is nearest the body's middle, kept within the figure (FIGURE), and then BLADE.deep further, so the point comes out of the other side
function stickIn(b, h, part) {
  drawnQ(h, _qi).invert(); _d.subVectors(b.pos, h.pos).applyQuaternion(_qi); _r.copy(b.dir).applyQuaternion(_qi); const on = -_d.dot(_r); if (on > 0) _d.addScaledVector(_r, on);
  _d.set(clampTo(_d.x, FIGURE.wide / 2), Math.max(FIGURE.lo + 0.15, Math.min(FIGURE.hi - 0.1, _d.y)), clampTo(_d.z, FIGURE.deep / 2)).addScaledVector(_r, BLADE.deep);
  b.state = 'in'; b.in = h; b.part = part; b.life = h.lives || 0; b.t = W.time; b.off = _d.clone(); b.ldir = _r.clone(); b.hitT = -1e9; seatBlade(b);
}
const clampTo = (v, m) => Math.max(-m, Math.min(m, v));
// the hilt standing out of a body is part of it: what it meets, a wall, a star or another suit, stops it there, and the blow turns and shoves the body it is in (b.vel is the body's)
function heft(b, h) {
  const at = d => { _p.copy(b.pos).addScaledVector(b.dir, -d); _r.subVectors(_p, h.pos); _J.crossVectors(h.spin, _r).add(h.vel); }; let v = 0, o = null; at(BLADE.out);
  if (nearestSurface(_p, _n, 0).d < 0.06) v = -_J.dot(_n);
  else { at(BLADE.hilt); for (const t of W.soldiers) { if (t === h || t.dormant || t === h.hold || t === h.heldBy || t.pos.distanceToSquared(_p) > FIGURE.wide * FIGURE.wide) continue; _n.subVectors(_p, t.pos); if (_n.lengthSq() < 1e-6) continue; _n.normalize(); v = -(_J.dot(_n) - t.vel.dot(_n)); o = t; break; } }
  if (v < 0.3) return;
  // (at the end of its lever the body gives way by turning as much as by moving: the less it weighs there, the smaller the blow)
  const turn = _J.crossVectors(_r, _n).lengthSq() * (h.full ? 1 / (h.mass * INERTIA) : SPIN.torque / h.I);
  _J.copy(_n).multiplyScalar(v * (1 + BLADE.bounce) / (1 / h.mass + turn + (o ? 1 / o.mass : 0))); applyImpulse(h, _J, _r); if (o) applyImpulse(o, _J.negate(), null);
  if (v > 1.5 && W.time - b.hitT > 0.2) { b.hitT = W.time; emit('bump', { id: h.id, speed: v, blade: true }); }
}
// it leaves the suit where the suit was, with the speed it had there, sliding out the way it came: a respawn issues a new suit somewhere else, and the Drift's shatter
const dropOut = b => { b.in = null; b.state = 'loose'; b.vel.addScaledVector(b.dir, -0.6); b.t = W.time; };
// in a living suit it is that suit's problem; in a frozen one it is anyone's who has none, by touching the body
function inBody(b, i) {
  const h = b.in; if (h.dormant || (h.lives || 0) !== b.life) return dropOut(b);
  seatBlade(b); if (b.part === 'legs' && !h.full) h.spiked = true;
  heft(b, h);
  if (!h.full) return;
  for (const o of W.soldiers) {
    if (o === h || !canTake(o) || o.pos.distanceToSquared(h.pos) > BLADE.pickup * BLADE.pickup) continue;
    give(o); const ps = pilotStats(o); if (ps) ps.pickups++;
    emit('pickup', { id: o.id, b: b.id, from: h.id, stuck: true, at: b.pos.toArray() }); W.blades.splice(i, 1); return;
  }
}
// two free hands and a throw coming from in front: it is stopped. With no blade of their own they keep it; with one, it is knocked aside
const canCatch = (o, dir) => o.stowed && !o.full && !o.fr.arms && !o.zombie && !o.orb && !o.carry && !o.hold && o.fwd.dot(dir) < -BLADE.catchCone;
export function bladesStep(dt) {
  lootBodies();
  for (const s of W.soldiers) s.spiked = false;
  for (let i = W.blades.length - 1; i >= 0; i--) {
    const b = W.blades[i];
    if (b.giant != null) continue; // (in a giant: it goes with it, giants.js seatInGiant, and is nobody's)
    if (b.state === 'in') { inBody(b, i); continue; }
    if (b.state === 'rope') { onRope(b, i, dt); continue; }
    if (W.still && b.state === 'fly' && hangs(b.owner)) { b.t += dt; continue; }
    if (snag(b)) continue;
    if (W.gravity && (b.state === 'loose' || b.state === 'fly')) b.vel.y -= W.gravity * dt; // a blade in the air falls as a body does
    if (b.state === 'loose') { b.pos.addScaledVector(b.vel, dt); if (nearestSurface(b.pos, _n, 0).d < 0.25) { b.state = 'stuck'; b.vel.set(0, 0, 0); b.dir.copy(_n).negate(); } }
    if (b.state !== 'fly') { if (pickUp(b)) W.blades.splice(i, 1); continue; }
    const sp = b.vel.length(); if (sp < 1e-3) { b.state = 'stuck'; continue; }
    const reach = sp * dt; _d.copy(b.vel).divideScalar(sp); b.dir.copy(_d);
    let t = rayEnv(b.pos, _d), hit = null;
    for (const o of W.soldiers) {
      if (o.dormant || (o.id === b.owner && W.time - b.t < 0.25)) continue;
      const ts = raySphere(b.pos, _d, o.pos, hitR(W, o)); if (ts >= 0 && ts < t) { t = ts; hit = o; }
    }
    if (t > reach) { b.pos.addScaledVector(b.vel, dt); if (W.time - b.t > BLADE.life) W.blades.splice(i, 1); continue; }
    b.pos.addScaledVector(_d, t);
    if (hit && hit.id !== b.owner && canCatch(hit, _d)) {
      const keep = !armed(hit), ps = pilotStats(hit); if (ps) ps.catches++;
      emit('catch', { id: hit.id, b: b.id, by: b.owner, keep, at: b.pos.toArray() });
      if (keep) { give(hit); W.blades.splice(i, 1); } else { b.vel.copy(hit.vel).addScaledVector(hit.up, 2); b.state = 'loose'; b.t = W.time; b.owner = hit.id; }
    } else if (hit && hit.id !== b.owner && stops(hit, _d, b.pos)) {
      // a guard knocks it aside and takes its push; it drifts off for anyone to take
      _J.subVectors(b.vel, hit.vel).multiplyScalar(BLADE.mass); applyImpulse(hit, _J, null); guardStops(hit, W.soldiers[b.owner], 'blade', b.pos);
      b.vel.copy(hit.vel).addScaledVector(hit.up, 2); b.state = 'loose'; b.t = W.time; b.owner = hit.id;
    } else if (hit) {
      const owner = W.soldiers[b.owner], part = zoneAlong(hit, b.pos, _d), froze = freezePart(hit, part, owner);
      const ps = pilotStats(owner); if (ps) { ps.bladeHits++; if (froze) ps.parts[part]++; }
      _J.subVectors(b.vel, hit.vel).multiplyScalar(BLADE.mass); applyImpulse(hit, _J, _r.subVectors(b.pos, hit.pos));
      emit('bladehit', { b: b.id, id: hit.id, by: b.owner, part, froze, stuck: froze || hit.full, at: b.pos.toArray() });
      // where it bit, or in a suit already frozen through, it stays in. Off a plate, a frozen limb or a moment's grace it glances and drifts, for anyone to take
      if (froze || hit.full) stickIn(b, hit, part);
      else { _d.copy(b.vel).multiplyScalar(-0.08).add(hit.vel); b.vel.copy(_d); b.state = 'loose'; b.t = W.time; }
    } else if (W.giants && W.giants.length && (_gb = giantBoxAt(b.pos))) biteGiant(b, _gb.g, _gb.j, sp, t);
    else {
      b.state = 'stuck'; b.vel.set(0, 0, 0); nearestSurface(b.pos, _n, 0); b.pos.addScaledVector(_d, 0.25); // driven in
      emit('stick', { b: b.id, at: b.pos.toArray(), dir: _d.toArray() });
    }
  }
  // the oldest blades stuck in the walls melt away so the room does not fill with ice (the ones in giants stay)
  let stuck = 0; for (let i = W.blades.length - 1; i >= 0; i--) if (W.blades[i].state === 'stuck' && W.blades[i].giant == null && ++stuck > MAX_STUCK) W.blades.splice(i, 1);
}
// a thrown blade bites a giant (b.pos is where it met box j, having come t m this tick at sp m/s): into an eye it puts it out; through a knee at giantCut it lames it; anywhere else it is a blow.
// Whatever it did, it stays in the giant (giants.js stickInGiant), alive or dead
let _gb = null;
function biteGiant(b, g, j, sp, t) {
  const by = W.soldiers[b.owner]; _p.copy(b.pos).addScaledVector(b.dir, -Math.max(t, 0.5)); const e = eyeHit(g, _p, b.pos), kn = j === 0 && sp >= GRAV.giantCut ? kneeOf(g, b.pos) : -1;
  if (!g.down && !(e >= 0 && blindEye(g, e, by, b.pos)) && !(kn >= 0 && cutKnee(g, kn, by, sp, b.pos))) { emit('giantHit', { giant: g.i, by: by.id, weak: false, thrown: true, at: b.pos.toArray() }); hurtGiant(g, by, 'body'); heardBlow(g, by); }
  emit('stick', { b: b.id, at: b.pos.toArray(), dir: b.dir.toArray(), giant: g.i }); stickInGiant(b, g, j);
}
