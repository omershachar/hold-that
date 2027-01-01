// The ice blade: cut at arm's length, or throw it. A thrown blade sticks in the suit it bites or in the steel, and whoever
// has no blade picks it up by touching it, either side, or takes the one on a frozen body, or in it, the same way. The Drift's claws cut the same way, without the throw.
// One in your legs stays there: they do not thaw until the suit is issued again. Two free hands stop a throw they can see coming.
//
// Both trade momentum: a cut shoves the body it lands on and shoves the cutter back just as hard; a thrown
// blade carries 5 kg at 26 m/s away from you, so you drift back the other way.
import * as THREE from 'three';
import { bladeOf, R, V3, EYE, FIGURE, BLADE, BRACE, WHIP, LINE, GUARD, TUNE, ARC, STEP, INERTIA, SPIN, clamp, swordOf, whipOf, dsin, dcos, sq, HEAVY, JETS, STAB, TOUCH, LONG } from './constants.js';
import { dacos, qFromUnit } from './dmath.js';
import { hitR } from './combat.js';
import { cutRopes, ropeNear, ropeAt, ropeOn, _share } from './line.js';
import { afterLosing, carries, gainWeapon, BARE } from './weapons.js';
import { bladeFor, swordFor, swungMass, slowness, can } from './items.js';
import { braceK } from './brace.js';
import { twoHands, bothOn, freeHanded, mainHand } from './twohand.js';
import { onBody, heldSword, segGap, near, on, meant, blow, bodyCaps, heldLen, reachOf } from './touch.js';
import { cutMines } from './mine.js';
import { hangs } from './stop.js';
import { W, emit, rand } from './ctx.js';
import { CHASE } from './chase.js';
import { rayEnv, nearestSurface, applyImpulse, anchored, capSpin } from './physics.js';
import { overEdge } from './brink.js';
import { zoneOf, zoneAlong, freezePart, eyeOf, pilotStats, guards, covers, coversCut, stops, guardStops, guardHolds, drawnQ, rayHits } from './combat.js';

const _e = V3(), _d = V3(), _p = V3(), _J = V3(), _r = V3(), _n = V3(), _qi = new THREE.Quaternion();
const MAX_STUCK = 30;
const clawPart = () => { const r = rand(); return r < 0.45 ? 'legs' : r < 0.75 ? 'arms' : r < 0.93 ? 'torso' : 'head'; };

// who a cut along `aim` would land on: the body nearest the line of the swing, within reach and inside the cone
// a whip goes further and wider, and through anyone already frozen in the way, to the one it was meant for. Claws reach as a weightless blade does, in any room: only a sword takes the room's length (swordOf), which can be tuned longer where there is gravity
export function cutTarget(s, aim, whip = false, foes = false) {
  eyeOf(s, _e); let best = null, bs = Infinity; const reach = whip ? whipOf(W) : s.zombie ? BLADE.claws : swordFor(W, s) + (W.brace ? BRACE.reach * braceK(W, s) : 0), cone = whip ? WHIP.cone : BLADE.cone; // (the brace draft: a blade in both hands reaches farther)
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
  if (TUNE.clashWindow > 0 && o.cutAim && W.tick - o.cutT <= TUNE.clashWindow && o.cutAim[0] * aim.x + o.cutAim[1] * aim.y + o.cutAim[2] * aim.z < -GUARD.cone) return true;
  if (o.sweepT >= W.tick) return o.aim.dot(aim) < -GUARD.cone; // its blade is still sweeping at the cutter (followCut): two early cuts that meet are a clash, whoever is stepped first
  if (o.slashCd > 0) return false;
  const c = cmdOf(o); if (!c.slash && !c.fire) return false;
  return c.aim[0] * aim.x + c.aim[1] * aim.y + c.aim[2] * aim.z < -GUARD.cone;
}
// the two are driven apart along the cut, as hard as a cut that lands drives them, and nobody freezes
function partBlades(s, o, aim) { _J.copy(aim).multiplyScalar(BLADE.shove * s.mass); applyImpulse(o, _J, null); if (!anchored(s)) applyImpulse(s, _J.negate(), null); }

// how the cutter comes in on o, in m/s (ARC.fly): the cutter's velocity against the body's with the part that draws the two apart (along the line between their centres) taken out. Closing and passing count; leaving does not
const _cv = V3(), _cl = V3();
const close0 = (s, o) => { _cl.subVectors(o.pos, s.pos).normalize(); return _cv.subVectors(s.vel, o.vel).dot(_cl); }; // (m/s the two come together at; less than nothing when they part)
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
  if (!s.zombie && !can(W, s, 'cut')) return null;
  s.slashCd = s.zombie ? s.clawCd : BLADE.cd * (W.brace ? 1 + (BRACE.cd - 1) * braceK(W, s) : 1); s.whip = null; s.sweepT = -1; // (the brace draft: two hands swing slower)
  if (TUNE.clashWindow > 0) { s.cutT = W.tick; s.cutAim = [aim.x, aim.y, aim.z]; }
  const ropes = s.zombie ? 0 : cutRopes(s, aim, whip ? whipOf(W) + R : swordFor(W, s) + R + (W.brace ? BRACE.reach * braceK(W, s) : 0)), o = cutTarget(s, aim, whip);
  const stopped = !!o && !whip && guards(o, aim), met = !!o && !whip && !stopped && cutsBack(o, s, aim); // a blade in the way: nothing lands
  emit('slash', { id: s.id, hit: o && !stopped && !met ? o.id : -1, ropes, claw: !!s.zombie, whip, aim: [aim.x, aim.y, aim.z] });
  // a mine in the blade's way goes off (mine.js), after the cut has landed
  if (!o) { if (!whip && !s.zombie) s.sweepT = W.tick + BLADE.sweep; if (W.mines && W.mines.length) cutMines(s, aim, s.zombie ? BLADE.claws : swordFor(W, s)); return { hit: null }; }
  const res = cutLands(s, o, aim, whip, stopped, met); if (W.mines && W.mines.length) cutMines(s, aim, s.zombie ? BLADE.claws : swordFor(W, s)); return res;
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

/* ===== the swing, the one melee cut (the long knife), in every world. A cut is a blade that sweeps an arc over time, and hits what it passes through as hard as it is moving against it ===== */
// s.arc = { t0, a, d, th, th0 }: the tick of the press, the look at the press and the way the blade sweeps across it (two unit vectors at right angles, as arrays: they span the arc's plane and do not follow the view),
// and how far round the blade is now and was a tick ago (radians from where it started). The grip rides with the body; the plane does not turn.
// ticks, ang (the whole arc, radians) and wt (the weight): the one swing's, from ARC, kept on the arc so a mirror's blade reads the same. th moves at an even pace, ang / ticks a tick, with no ease at either end. n: how many swings of this chain came before it. q: a press is remembered for the next. p: a press came early, and is good only if this swing lands.
// s.arcEnd = { t, a }: when the last swing landed with no press remembered, and that swing: for ARC.grace a press goes on from it (set by the first swing that lands: no suit starts with one)
const _g = V3(), _bd = V3(), _g2 = V3(), _bd2 = V3(), _t = V3(), _u = V3(), _c = V3(), _vr = V3(), _vo = V3(), _w = V3(), _sh = V3(), _hits = [], _sw = [], _next = [];
// the swings there are, as they cross the wire (protocol.js `arcs`): 0 the sweep, 1 the heavy one, 2 the stab, 3 the heavy one struck forward, 4 the stab right after a parry, 5 the stab with both hands, 6 that one after a parry
export const stabKind = (two, quick) => two ? quick ? 6 : 5 : quick ? 4 : 2;
// ticks drawn back before a swing of this kind leaves (the plain sweep's, ARC.wind, is startArc's to say)
// `long`: the longsword's (LONG): 7 the cut that flows on from the last, 8 the one pressed too early, and slower, wider numbers for 1 and 3
export const arcWind = (k, long = false) => k === 7 ? LONG.flow[0] : k === 8 ? LONG.drag[0] : long && !k ? LONG.fresh[0] : long && (k === 1 || k === 3) ? LONG.heavy.wind : k === 1 || k === 3 ? HEAVY.wind : k === 2 ? STAB.wind : k === 4 ? STAB.quick : k === 5 ? STAB.two[0] : k === 6 ? STAB.two[1] : 0;
export const arcShape = (k, long = false) => { if (long && (k === 1 || k === 3)) return { ticks: LONG.heavy.ticks, ang: (k === 3 ? HEAVY.long : LONG.heavy.angle) * Math.PI / 180, wt: HEAVY.weight, heavy: true, stab: false, two: false, quick: false, kind: k, long: true };
  if (long && (!k || k > 6)) return { ticks: (k === 7 ? LONG.flow : k === 8 ? LONG.drag : LONG.fresh)[1], ang: LONG.angle * Math.PI / 180, wt: 1, heavy: false, stab: false, two: false, quick: false, kind: k, long: true };
  const stab = k === 2 || k > 3, two = k > 4, A = stab ? STAB : k ? HEAVY : ARC; return { ticks: two ? STAB.two[2] : A.ticks, ang: stab ? STAB.out : (k === 3 ? HEAVY.long : A.angle) * Math.PI / 180, wt: two ? STAB.two[3] : A.weight, heavy: k === 1 || k === 3, stab, two, quick: k === 4 || k === 6, kind: k }; };
const angOf = a => a.ang ?? ARC.angle * Math.PI / 180, ticksOf = a => a.ticks ?? ARC.ticks;
// how many ticks a swing is in the air: its sweep
export const arcTicks = a => ticksOf(a);
// the longsword in his hands, and not a policeman's rod; and ticks from the press to its blade leaving, from rest
export const swingsLong = s => !!W.longsword && !s.cop;
export const windTicks = s => { const n = swingsLong(s) ? LONG.fresh[0] : ARC.wind, k = slowness(W, s); return k === 1 ? n : Math.round(n * k); };
// ticks from the blade leaving until it is `share` of the way across the arc (0: its start, where it begins to cut; the default, its middle, along the look), on the release's ease-in: what a bot times its press by
export const lookTicks = (share = 0.5, long = false) => { if (long) { const a = arcShape(0, true); let e = 0; while (e < a.ticks && arcAngle(a, e) < share * a.ang) e += 0.25; return e; } const ang = ARC.angle, b = ARC.back; return ARC.ticks * dacos(1 - 2 * clamp((share * ang + b) / (ang + b), 0, 1)) / Math.PI; };
// The swing's whole motion as one curve, the way animated melee swings are made (anticipation, slow-in and slow-out, follow-through): the angle in the arc's plane (radians from the arc's start, the arc's middle
// lying along the look) `e` ticks after the blade leaves (t0; a fraction is fine, negative in the wind-up), with its phase:
//   wind-up (e < 0): from the rest pose (the arc's middle) it eases out and in to ARC.back degrees behind the arc's start, the blade drawn back past the shoulder on the side the swing comes from, and holds there the last ARC.hold ticks;
//   release (0 to ARC.ticks): from there to the arc's end on a cosine, still at both ends and fastest in the middle, along the look: the only phase that hits, and only once past the arc's start (arcAngle);
//   follow (ARC.followTicks): on past the end by ARC.follow degrees, slowing to a stop; recover (ARC.recover): eased back to the rest pose; rest after that
// stop, out, home: ticks a blade stands where it struck, flies back, and takes to come to rest (0.35 s in all, whatever threw it). turn: radians it is thrown back, for a sweep; stab: metres, for a stab
export const RECOIL = { stop: 2, out: 4, home: 15, turn: 0.95, stab: 0.55 };
export function swingAngle(a, e, out = null) { const ang = angOf(a), T = ticksOf(a), S = a.long ? LONG : ARC, b = a.stab ? STAB.back : S.back * Math.PI / 180, fol = a.stab ? STAB.follow : S.follow * Math.PI / 180, rest = ang / 2, sm = p => p * p * (3 - 2 * p);
  let th, ph; if (a.back && e > a.back.e) { const B = RECOIL, u = Math.max(0, e - a.back.e - B.stop), go = clamp(u / B.out, 0, 1), top = a.back.th - (a.stab ? B.stab : B.turn) * a.back.k * (1 - (1 - go) * (1 - go)), v = clamp((u - B.out) / B.home, 0, 1); th = u <= B.out ? top : top + ((a.stab ? -b : rest) - top) * sm(v); ph = u <= B.out ? 'follow' : v < 1 ? 'recover' : 'rest'; } // (only a page gives an arc `back`: a blade that struck something hard, thrown back from where it met it)
  else if (e < 0) { const wind = a.w0 != null ? a.t0 - a.w0 : ARC.wind, go = Math.max(1, wind - ARC.hold), p = clamp((e + wind + 1) / (go + 1), 0, 1); /* (already moving on the tick of the press) */ const from = a.kind > 6 ? 0 : rest; /* (a cut that follows another: from where that one ended, which is this one's start) */ th = a.stab ? -b : from + (-b - from) * sm(p); ph = 'windup'; } // (a stab is drawn back from the guard, not from out in front: the page brings the arm there)
  else if (a.long ? e < T : e <= T) { th = -b + (ang + b) * (1 - dcos(Math.PI * (a.long ? e / T * (1 - LONG.skew * (1 - e / T)) : e / T))) / 2; ph = 'release'; }
  else if (e <= T + S.followTicks) { const v = (e - T) / S.followTicks; th = ang + fol * (1 - (1 - v) * (1 - v)); ph = 'follow'; }
  else { const v = clamp((e - T - S.followTicks) / S.recover, 0, 1), top = ang + fol; th = top + (rest - top) * sm(v); ph = v < 1 ? 'recover' : 'rest'; }
  if (out) out.phase = ph; return th; }
// the arc's angle the rules cut with `e` ticks after the blade leaves: the release's, from ARC.back behind the arc's start to its end (held there before, the end after): the only part of the curve that cuts
export function arcAngle(a, e) { return swingAngle(a, clamp(e, 0, ticksOf(a))); }
// the blade's turn rate (radians a second) over this tick, and the angle of sample k of N between the last tick and this one on the swing's own curve, with the rate at that sample in _rate[0]:
// how fast the shoulder turns there, which times the distance along the blade is how fast the edge moves where it touches (bladeVel)
const rateOf = (a, dt) => Math.max(0, a.th - a.th0) / dt, _rate = [0];
function thAt(a, k, N, dt) { const e = W.tick - a.t0 - 1, t1 = arcAngle(a, e + k / N); _rate[0] = Math.max(0, t1 - arcAngle(a, e + (k - 1) / N)) * N / dt; return t1; }
// The reaction: nothing outside pushes a swinger in the air, so what the arm and knife gain in turn about the shoulder the body loses. dw: the change of the blade's turn (rad/s) along the arc's axis (a x d);
// the body gets -I dw / s.I, I the rod's (ARC.mass, the shoulder to the point: m L^2 / 3). Holding a surface or a body, or held, the hold takes it; a frozen arm swings nothing
// (the longsword: both hands and the hips take it, and he is not turned: the owner saw his man shaken from side to side by his own cuts, 2026-12-31)
function react(s, a, dw) { if (!dw || a.stab || a.long || s.full || s.orb || s.hold || s.heldBy || anchored(s)) return; const L = swordFor(W, s), k = -swungMass(W, s) * L * L / 3 * dw / (s.I || SPIN.normal);
  s.spin.x += k * (a.a[1] * a.d[2] - a.a[2] * a.d[1]); s.spin.y += k * (a.a[2] * a.d[0] - a.a[0] * a.d[2]); s.spin.z += k * (a.a[0] * a.d[1] - a.a[1] * a.d[0]); capSpin(s); }
// the blade's turn (rad/s) on this tick of its curve, wind-up and release (the follow and the recovery are drawn, not ruled: the release ends still)
const turnOf = (a, dt) => { const e = W.tick - a.t0; return e > ticksOf(a) ? 0 : (swingAngle(a, e) - swingAngle(a, e - 1)) / dt; };
// the arc's pivot is the sword-hand shoulder: ARC.drop below the eye and ARC.side to the right of the body's axis (right of the arc's look, in the body's up of now; to the left for a left-hander: mainHand),
// so an up or down swing passes beside the eye line and is seen edge-on from the eye, as in Mordhau, instead of pointing straight away from it
// a stab's `th` is metres: the hand goes out along the look by it and the blade does not turn
function poseAt(s, th, grip, dir, a = s.arc) { const ph = a.stab ? 0 : th - angOf(a) / 2, co = dcos(ph), si = dsin(ph);
  _sh.set(a.a[1] * s.up.z - a.a[2] * s.up.y, a.a[2] * s.up.x - a.a[0] * s.up.z, a.a[0] * s.up.y - a.a[1] * s.up.x); if (_sh.lengthSq() < 1e-6) _sh.crossVectors(s.fwd, s.up); _sh.normalize();
  grip.copy(s.pos).addScaledVector(s.up, EYE - ARC.drop).addScaledVector(_sh, ARC.side * mainHand(s)); dir.set(co * a.a[0] + si * a.d[0], co * a.a[1] + si * a.d[1], co * a.a[2] + si * a.d[2]); if (a.stab) grip.addScaledVector(dir, th - angOf(a) / 2); else if (a.long) { const k = LONG.hip * Math.max(0, co); grip.x += a.a[0] * k; grip.y += a.a[1] * k; grip.z += a.a[2] * k; } return ph; } // (the longsword: the shoulder comes round into the cut)
// a look `m` (from the eye-line hand, EYE - ARC.drop up the body) made to start at the sword shoulder instead: moved ARC.side away from the sword's hand, so a swing along it passes where `m` pointed (a bot asks before it presses)
export function fromShoulder(s, m) { _sh.crossVectors(m, s.up); const l = _sh.length(); if (l > 1e-6) m.addScaledVector(_sh, -ARC.side * mainHand(s) / l); return m; }
// where a swinging blade is: the hand and the point, or null when `s` is not swinging. With a tick (it may be a fraction) the pose at that tick, else the one the rules last used. It reads the soldier and nothing else, so a renderer and the rules cannot disagree
// len: the blade's length, swordOf(the soldier's world), required: a soldier does not know its world, and the world last bound may be another
export function bladePose(s, len, tick = null, out = { grip: V3(), tip: V3() }) {
  if (!(len > 0)) throw new Error('bladePose: the blade\'s length (swordOf(world)) is required');
  const a = s.arc; if (!a) return null;
  poseAt(s, tick == null ? a.th : swingAngle(a, tick - a.t0), out.grip, _w); out.tip.copy(out.grip).addScaledVector(_w, len); return out;
}
// the blade at any tick of a swing, `a` given (the soldier's arc, or the last one he swung, which a page keeps once the rules have ended it): the hand, the point and the phase
// (windup, release, follow, recover, rest), all from swingAngle, so what is drawn before, during and after the cut is the curve the rules cut with
export function swingPose(s, a, len, tick, out = { grip: V3(), tip: V3(), phase: 'rest' }) {
  if (!(len > 0)) throw new Error('swingPose: the blade\'s length (swordOf(world)) is required');
  if (!a) return null; const th = swingAngle(a, tick - a.t0, out); poseAt(s, th, out.grip, _w, a); out.tip.copy(out.grip).addScaledVector(_w, len); return out;
}
// the same at an angle of the arc (radians from where it started, as arc.th), not a tick: what a renderer interpolating between two ticks' angles, or drawing the planned path, asks
export function bladePoseAt(s, len, th, out = { grip: V3(), tip: V3() }) {
  if (!(len > 0)) throw new Error('bladePoseAt: the blade\'s length (swordOf(world)) is required');
  if (!s.arc) return null; poseAt(s, th, out.grip, _w); out.tip.copy(out.grip).addScaledVector(_w, len); return out;
}
// the press: refused as a cut is today. The blade starts at one end of the arc and sweeps the way the movement keys say, in the soldier's own right and up; with none, from the sword's hand across: right to left, left to right for a left-hander.
// A press while a blade is in the air starts nothing, but it is remembered (one press, not a queue) if the chain has a swing left: in the last part of the swing whatever comes of it, earlier only if the swing lands.
// A press in the moment after a swing has landed (ARC.grace) goes on from that swing as a remembered one would.
// `prev` is the swing that just ended with a press remembered: this one follows it with no wait, and with no keys it comes back the way that one went
// `thrust`: struck forward: with both hands the heavy strike from over the head, all the way down; with one it is a cut like any other. `stab`: out of the guard, the stab (STAB)
const _tx = V3(), LONG_FLAT = 0.866;
export function startArc(s, aim, move, prev = null, thrust = false, stab = false) {
  if (s.arc && s.arc.long && !s.arc.heavy) { const a = s.arc; if (!a.q && !a.p) { if (W.tick - a.t0 >= LONG.open * arcTicks(a)) a.q = true; else a.p = true; a.nt = thrust; } return null; } // (the longsword: one press is kept, whenever it came, and when it came is what the next cut is)
  if (s.arc) { const a = s.arc; if (!a.heavy && a.n + 1 < ARC.chain) { if (W.tick - a.t0 >= ARC.chainFrom * arcTicks(a)) a.q = true; else a.p = true; a.nt = thrust; } return null; }
  if (!prev && chainOpen(s)) prev = s.arcEnd.a;
  if (s.full || s.fr.arms || (!prev && s.slashCd > 0) || W.time < s.staggerT || s.carry || !s.blade || s.hand !== 'blade') return null;
  // (an item does what it says and no more: one that only stabs stabs at every press, one that does not stab does nothing there)
  if (!stab && !can(W, s, 'cut')) { stab = true; prev = null; } if (stab && !can(W, s, 'stab')) return null;
  s.whip = null; // speed alone decides how hard it lands
  _u.copy(s.up).addScaledVector(aim, -s.up.dot(aim)); if (_u.lengthSq() < 1e-6) _u.copy(s.fwd).addScaledVector(aim, -s.fwd.dot(aim)); _u.normalize(); _t.crossVectors(aim, _u);
  let mx = move ? +move[0] || 0 : 0, my = move ? +move[1] || 0 : 0; const rx = mx, ry = my; _tx.copy(_t); if (mx * mx + my * my < ARC.dead * ARC.dead) { mx = -mainHand(s); my = 0; if (prev) { _w.set(-prev.d[0], -prev.d[1], -prev.d[2]).addScaledVector(aim, prev.d[0] * aim.x + prev.d[1] * aim.y + prev.d[2] * aim.z); if (_w.lengthSq() > 1e-6) { mx = _w.dot(_t); my = _w.dot(_u); } } } // the backswing, flattened onto the look of now
  _t.multiplyScalar(mx).addScaledVector(_u, my).normalize(); const k = Math.hypot(mx, my) || 1; mx /= k; my /= k;
  const long = !!W.longsword && !s.cop, heavy = !stab && (!prev || long) && twoHands(s), kind = stab ? stabKind(twoHands(s), W.time - s.riposteT <= STAB.riposte) : heavy ? thrust ? 3 : 1 : long && prev && prev.long && !prev.heavy ? prev.p || prev.n + 1 >= LONG.chain ? 8 : 7 : long && W.time - s.riposteT <= STAB.riposte ? 7 : 0;
  if (long && kind === 7 && !prev) s.riposteT = -1e9; // (a parry pays once)
  if (long && !stab && !heavy) { if (prev && prev.long && kind) { mx = -(prev.d[0] * _tx.x + prev.d[1] * _tx.y + prev.d[2] * _tx.z); my = -(prev.d[0] * _u.x + prev.d[1] * _u.y + prev.d[2] * _u.z); } else { const side = Math.abs(rx) > ARC.dead, up = Math.abs(ry) > ARC.dead; mx = side ? Math.sign(rx) : -mainHand(s); my = side && !up ? 0 : ry < -ARC.dead ? LONG.lean : -LONG.lean; if (my) mx *= LONG_FLAT; } const l = Math.sqrt(mx * mx + my * my); if (l < 1e-3) { mx = -mainHand(s); my = 0; } else { mx /= l; my /= l; } _t.copy(_tx).multiplyScalar(mx).addScaledVector(_u, my).normalize(); }  if (stab || (thrust && heavy)) { mx = 0; my = heavy ? -1 : 1; _t.copy(_u).multiplyScalar(my); } const n = prev && !(long && kind !== 7) ? prev.n + 1 : 0; s.arcEnd = null; // (both hands on it: the heavy strike, HEAVY)
  // the wind-up: the blade leaves ARC.wind ticks after the press (t0), held till then at the start of its arc, drawn back where the other side reads it (out: it has left)
  // (a policeman's rod is drawn back for longer, every swing of it: chase.js)
  const slow = slowness(W, s, stab), wind = Math.max(0, Math.round(slow * (s.cop && W.chase ? CHASE.wind : kind ? arcWind(kind, long) : prev && !long ? ARC.chainWind : countering(s) ? long ? LONG.counter : ARC.counterWind : long ? LONG.fresh[0] : ARC.wind) || 0));
  s.arc = { t0: W.tick + wind, a: [aim.x, aim.y, aim.z], d: [_t.x, _t.y, _t.z], th: stab ? -STAB.back : -(long ? LONG : ARC).back * Math.PI / 180, th0: stab ? -STAB.back : -(long ? LONG : ARC).back * Math.PI / 180, ...arcShape(kind, long), n, q: false, p: false, out: false, w0: W.tick, k: [mx, my] }; if (slow !== 1) s.arc.ticks = Math.max(4, Math.round(s.arc.ticks * slow));
  if (W.crouch) s.arc.l = s.arc.a; if (!stab && W.crouch) stabLine(s, s.arc);
  if (stab) { stabLine(s, s.arc); s.riposteT = -1e9; s.guardCd = Math.max(s.guardCd, W.time + (wind + arcTicks(s.arc) + ARC.followTicks + ARC.recover) * STEP); } // (his guard is open until the sword is back)
  if (wind > 0) emit('strikeWindup', { id: s.id, act: 'swing', T: wind * STEP, ...(heavy ? { heavy } : {}), ...(stab ? { stab } : {}) }); else releaseArc(s);
  return s.arc;
}
// the blade leaves the wind-up: the ropes it passes are cut and the swing is seen (slash)
// After a wind-up the swing goes along the look of the release, the way the keys at the press said, in the soldier's own right and up of now: the press commits the timing and the side,
// the look can still turn while the blade is drawn back (as Mordhau's and Chivalry 2's do), so a cut timed to a pass is aimed where the foe is when it leaves
const jets = (s, a, v) => { _u.fromArray(a.a); s.vel.addScaledVector(_u, clamp(JETS - s.vel.dot(_u), 0, v)); };
function releaseArc(s) { const a = s.arc; a.out = true;
  if (W.tick > a.w0 && a.k) { const aim = s.aim; _u.copy(s.up).addScaledVector(aim, -s.up.dot(aim)); if (_u.lengthSq() < 1e-6) _u.copy(s.fwd).addScaledVector(aim, -s.fwd.dot(aim)); _u.normalize(); _t.crossVectors(aim, _u).multiplyScalar(a.k[0]).addScaledVector(_u, a.k[1]).normalize();
    a.a = [aim.x, aim.y, aim.z]; a.d = [_t.x, _t.y, _t.z]; a.l = a.a; if (a.stab || W.crouch) stabLine(s, a); }
  if (a.heavy) { if (s.contact) { s.grab = false; s.crawl = null; s.pushCd = Math.max(s.pushCd, HEAVY.off); } if (!s.hold && !s.heldBy) jets(s, a, HEAVY.lunge); }
  if (a.stab && !s.contact && !s.hold && !s.heldBy) jets(s, a, a.two ? STAB.lungeTwo : STAB.lunge); // (the suit's jets go with the blow, and a strike made standing carries him off his feet: whatever he stood on is let go for HEAVY.off)
  if (W.crouch) _u.copy(s.aim); else _u.fromArray(a.a); // (ropes and mines are measured from the eye, so along the look: the swing's own line starts at the shoulder and leans in)
  const ropes = cutRopes(s, _u, swordFor(W, s) + R); if (W.mines && W.mines.length) cutMines(s, _u, swordFor(W, s)); // (a mine in the knife's way goes off, as it did under the press-cut)
  emit('slash', { id: s.id, hit: -1, ropes, claw: false, whip: false, aim: a.a.slice(), arc: true, sweep: a.d.slice(), ticks: arcTicks(a), angle: a.stab ? 0 : Math.round(angOf(a) * 180 / Math.PI), chain: a.n, ...(a.heavy ? { heavy: true } : {}), ...(a.stab ? { stab: true } : {}) }); }
// a stab's line, and a cut's (touch.js): from the sword's shoulder to where the look is STAB.meet (TOUCH.meet) ahead of the eye, and its `d` square to that, so the blade goes through what is under the crosshair and not beside it
function stabLine(s, a, far = a.stab ? STAB.meet : TOUCH.meet) { const x = a.a[0], y = a.a[1], z = a.a[2]; eyeOf(s, _c); _c.x += x * far; _c.y += y * far; _c.z += z * far; poseAt(s, angOf(a) / 2, _g, _bd, a); _c.sub(_g).normalize(); a.a = [_c.x, _c.y, _c.z];
  _u.fromArray(a.d).addScaledVector(_c, -(a.d[0] * _c.x + a.d[1] * _c.y + a.d[2] * _c.z)).normalize(); a.d = [_u.x, _u.y, _u.z]; }
// whether an enemy's swing is winding up at `s`, pointed his way and within its reach: a swing pressed now is a counter (ARC.counterWind)
// (his pressed on an earlier tick: two pressed together are two swings, not a counter)
function countering(s) { for (const o of W.soldiers) { const a = o.arc; if (!a || a.out || !(a.w0 < W.tick) || o === s || o.army.side === s.army.side) continue; _c.subVectors(s.pos, o.pos); const d = _c.length();
  if (d <= R + swordFor(W, o) + ARC.counterPad && _c.x * a.a[0] + _c.y * a.a[1] + _c.z * a.a[2] >= ARC.counterCone * d) return true; } return false; }
// metres from the rules' grip (the shoulder) to the hand, where the blade starts: the arm
const handOf = () => Math.max(0, swordOf(W) - bladeOf(W));
// whether a press now would go on from the swing that just landed (a bot asks before it presses)
export const chainOpen = s => !!s.arcEnd && !s.arc && W.time - s.arcEnd.t <= (s.arcEnd.a.long ? LONG.grace : ARC.grace) + 1e-9;
// the swing is over. `go`: it ran its arc or landed, so a remembered press starts the next (arcsStep does, when everything this tick has landed) and there is no wait. `hit`: it landed, so an early press counts too,
// and with none the grace opens if the chain has a swing left. Otherwise the wait is ARC.cd, longer for each swing chained before this one, or `cd` for a swing that was beaten
function endArc(s, cd = null, go = false, hit = false) { const a = s.arc; if (!a) return; s.arc = null; react(s, a, -(a.w || 0)); a.w = 0; /* a blade that met two others this tick is ended once */ if (a.long) { if (go && (a.q || a.p)) { _next.push(s, a); return; } if (go && !a.heavy) s.arcEnd = { t: W.time, a }; s.slashCd = Math.max(s.slashCd, cd ?? (a.heavy ? HEAVY.cd : LONG.cd)); return; }
  if (go && (a.q || (hit && a.p))) { _next.push(s, a); return; }
  if (go && hit && !a.heavy && a.n + 1 < ARC.chain) s.arcEnd = { t: W.time, a }; s.slashCd = Math.max(s.slashCd, cd ?? (a.heavy ? HEAVY.cd : ARC.cd + ARC.chainRec * a.n)); }
// the way the blade's point `r` along it is moving, against a body moving at `vo`: the suit's own speed, plus the arc's
function bladeVel(s, ph, r, dt, vo, out, w = rateOf(s.arc, dt)) { const a = s.arc; if (a.stab) return out.set(a.a[0] * w, a.a[1] * w, a.a[2] * w).add(s.vel).sub(vo); const k = w * r, si = -dsin(ph) * k, co = dcos(ph) * k; return out.set(si * a.a[0] + co * a.d[0], si * a.a[1] + co * a.d[1], si * a.a[2] + co * a.d[2]).add(s.vel).sub(vo); }
// the nearest points of two segments (p + d1 * s, `len` long, and q + d2 * t, `len2` long, d1 and d2 unit): the gap, and how far along each in _near
const _near = [0, 0];
function bladeGap(p, d1, q, d2, len, len2) {
  _w.subVectors(p, q); const b = d1.dot(d2), c = d1.dot(_w), f = d2.dot(_w), den = 1 - b * b;
  let s = den > 1e-9 ? clamp((b * f - c) / den, 0, len) : 0, t = clamp(b * s + f, 0, len2); s = clamp(b * t - c, 0, len);
  _near[0] = s; _near[1] = t; return _w.addScaledVector(d1, s).addScaledVector(d2, -t).length();
}
// blade on blade, no dice: the faster one where they met goes on, the other's swing is over and its owner staggered. Near enough even, both are spent and the two are driven apart.
// A meeting is only noted here, with the speeds the blades had: arcsStep settles them all together
// poses tested between the last tick and this one: ARC.samples, or under gravity enough that the point moves no more than ARC.gap between two
const samplesOf = () => ARC.samples;
function arcsMeet(s, o, dt) {
  const len = bladeFor(W, s), len2 = bladeFor(W, o), hd = handOf(), N = Math.max(samplesOf(s.arc, len), samplesOf(o.arc, len2));
  for (let k = 1; k <= N; k++) {
    const ps = poseAt(s, thAt(s.arc, k, N, dt), _g, _bd), ws = _rate[0], po = poseAt(o, thAt(o.arc, k, N, dt), _g2, _bd2), wo = _rate[0];
    _g.addScaledVector(_bd, hd); _g2.addScaledVector(_bd2, hd); // (the blades, hand to point)
    if (bladeGap(_g, _bd, _g2, _bd2, len, len2) > ARC.thick) continue;
    _g.addScaledVector(_bd, -hd); const rs = _near[0] + hd, ro = _near[1] + hd, vs = bladeVel(s, ps, rs, dt, o.vel, _vr, ws).length() * s.arc.wt, vv = bladeVel(o, po, ro, dt, s.vel, _vo, wo).length() * o.arc.wt; // a heavy blade counts as a faster one
    return { s, o, won: Math.abs(vs - vv) <= ARC.even * Math.max(vs, vv) ? null : vs > vv ? s : o, at: _c.copy(_g).addScaledVector(_bd, rs).toArray() };
  }
  return null;
}
function arcsClash(m) {
  const { s, o, won } = m;
  if (!won) { endArc(s); endArc(o); _u.subVectors(o.pos, s.pos); if (_u.lengthSq() < 1e-9) _u.set(0, 1, 0); partBlades(s, o, _u.normalize()); }
  else { const lost = won === s ? o : s; endArc(lost, GUARD.stagger); lost.staggerT = W.time + GUARD.stagger; }
  if (W.crouch) { if (won !== s) thrownBack(s); if (won !== o) thrownBack(o); }
  emit('clash', { a: s.id, b: o.id, at: m.at, won: won ? won.id : -1 });
}
// what the blade went into between the last tick and this one: the first pose that is inside a body, and of those the body it enters nearest the hand.
// How hard is read here, before anything this tick has landed, off the fastest part of the blade that goes through the body: the far end of the stretch that lies inside it when the blade is deepest in. (Where it first touches, that stretch is a point, and close in a slow one)
function arcHit(s, dt) {
  const a = s.arc, len = swordFor(W, s), hd = handOf(), N = samplesOf(a, len);
  for (let k = 1; k <= N; k++) {
    const th = thAt(a, k, N, dt), w = _rate[0], ph = poseAt(s, th, _g, _bd); let best = null, bn = Infinity, bm = 0;
    for (const o of W.soldiers) {
      if (o === s || o.dormant || (o === s.hold && (o.full || o.orb || o.army.side === s.army.side))) continue;
      _w.subVectors(o.pos, _g); const m = _w.dot(_bd), h2 = sq(hitR(W, o)) - (_w.lengthSq() - m * m); if (h2 <= 0) continue;
      const h = Math.sqrt(h2), near = Math.max(0, m - h); if (m + h <= hd || near >= len) continue; // (the blade is the stretch from the hand to the point: a body nearer than the hand meets the arm, not the edge)
      if (near < bn) { bn = near; best = o; bm = m; }
    }
    if (!best || (a.stab && w * a.wt < ARC.weak && th < angOf(a) / 2)) continue; // (a stab at a body already against the point goes in once the arm has its speed, not on the first slow tick)
    _w.subVectors(best.pos, _g); _u.set(a.a[1] * a.d[2] - a.a[2] * a.d[1], a.a[2] * a.d[0] - a.a[0] * a.d[2], a.a[0] * a.d[1] - a.a[1] * a.d[0]); const off2 = Math.min(sq(hitR(W, best)), a.stab ? Math.max(0, _w.lengthSq() - bm * bm) : sq(_u.dot(_w))); // how far the body is out of the arc's plane
    const flat = Math.sqrt(Math.max(0, _w.lengthSq() - off2)), deep = Math.sqrt(sq(hitR(W, best)) - off2), far = Math.min(len, flat + deep);
    const vr = bladeVel(s, ph, far, dt, best.vel, V3(), w), at = _g.clone().addScaledVector(_bd, clamp(bm, hd, len)); // the edge lands where the blade passes closest to the body's centre
    // the whip's band reads the flight of the two suits against each other and nothing of the arc: no style's quickness or weight makes a whip, and a swing made standing never is one
    const raw = _vo.subVectors(s.vel, best.vel).length(), sp = vr.length() * a.wt;
    // how the cutter comes in (closing: ARC.fly), read here before anything this tick has landed
    const close = closing(s, best);
    // how squarely the edge leads: the cosine of the angle between the way the blade moves against the body and the way its edge faces, across the blade in the swing's plane (1 edge on; 0 sliding along its length or slapping flat)
    const ex = -dsin(ph), ey = dcos(ph), vl = vr.length(), edge = a.stab ? 1 : vl > 1e-9 ? Math.min(1, Math.abs(vr.x * (ex * a.a[0] + ey * a.d[0]) + vr.y * (ex * a.a[1] + ey * a.d[1]) + vr.z * (ex * a.a[2] + ey * a.d[2])) / vl) : 1; vr.multiplyScalar(a.wt);
    // where the guard is asked: the point where the blade goes into the body when it is deepest in, which is on the side of the body the hand is on, however the blade swept there.
    // The guard is read as it stands now, before anything lands: two blades on one guard in a tick both meet it
    _c.copy(_w).addScaledVector(_u, -_u.dot(_w)); if (flat > 1e-6) _c.multiplyScalar(Math.max(0, flat - deep) / flat); if (a.stab) _c.copy(_bd).multiplyScalar(Math.max(0, bm - deep)); _c.add(_g); const stop = coversCut(best, s, _c);
    // a heavy blow is true when it was aimed so: the body's middle by the line of the look as the blade left (HEAVY.true)
    let perfect = false; if (a.heavy) { eyeOf(s, _e); _d.subVectors(best.pos, _e); const al = _d.x * a.a[0] + _d.y * a.a[1] + _d.z * a.a[2]; perfect = al > 0 && _d.lengthSq() - al * al <= sq(HEAVY.true); }
    return { s, o: best, vr, sp, raw, close, edge, heavy: !!a.heavy, perfect, stop, keen: stop && W.time - best.guardT <= GUARD.window, sweep: a.stab ? V3().fromArray(a.a) : V3().fromArray(a.d), at, dir: _bd.clone(), look: a.kind === 3 ? V3().fromArray(a.a) : null, stab: a.stab, two: a.two, full: a.stab && a.quick }; // vr and sp carry the blade's weight, for the bite and the shove
  }
  return null;
}
// The same question in a world made as today's are (touch.js): the first thing the blade is really on, pose by pose. It notes what it finds and settles nothing: a loose sword it knocks aside on its way, then the body, the guard or the wall that ends it.
// On what it is too slow for while it is still gathering speed it only leans, and goes on; what it does is decided once it has its speed
const _beats = [], FINE = 8, _tn = V3(), _ta = V3(), _hs = V3(), _hsd = V3(), _hp = V3(), _pg = V3(), _pd = V3();
function arcTouch(s, dt) {
  const a = s.arc, len = reachOf(s), hd = handOf(), L = len - hd, ang = angOf(a);
  for (let k = 1; k <= FINE; k++) {
    const th = thAt(a, k, FINE, dt), w = _rate[0], ph = poseAt(s, th, _g, _bd), early = th < ang / 2; _hp.copy(_g).addScaledVector(_bd, hd);
    const wall = rayEnv(_g, _bd), inside = wall < len - 0.02; if (a.wet == null) a.wet = inside && !a.stab; else if (!inside) a.wet = false; // (wet: it was drawn back into a wall beside him, which stops nothing until it has come out)
    let best = null, bt = inside ? wall - hd : Infinity, guard = false, part = ''; _beats.length = 0;
    for (const o of W.soldiers) {
      if (o === s || o.dormant || (o === s.hold && (o.full || o.orb || o.army.side === s.army.side)) || o.pos.distanceToSquared(_hp) > sq((s.item || o.item ? 1.6 + L + heldLen(o) : 2.6) + 1.4 * (o.scale || 1))) continue;
      if (!o.full && heldSword(o, _hs, _hsd) && !(a.beat && a.beat.includes(o.id)) && o !== s.hold) { _ta.copy(_hs).addScaledVector(_hsd, heldLen(o)); if (segGap(_hs, _ta, _hp, _bd, L) <= TOUCH.steel && near[0] < bt) {
        if (o.guard) { best = o; bt = near[0]; guard = true; part = 'arms'; continue; }
        const r = hd + near[0], v = bladeVel(s, ph, r, dt, o.vel, V3(), w), p = blow(s, a, r, v.length()); if (p >= TOUCH.tap && o.army.side !== s.army.side) { _beats.push({ beat: true, s, o, p, v, t: near[0], at: _hp.clone().addScaledVector(_bd, near[0]) }); } } }
      const h = onBody(o, _hp, _bd, L); if (h && h.t < bt) { best = o; bt = h.t; guard = false; part = h.part; }
    }
    // (only what is nearer the hand than the thing that stops the blade is struck on the way to it, whoever is asked first)
    for (const b of _beats) if (b.t <= bt) { (a.beat || (a.beat = [])).push(b.o.id); a.left = (a.left ?? 1) * TOUCH.left; _hits.push(b); }
    if (!best) { if (!inside || (a.wet && th < 0.4 * ang)) continue;
      const v = bladeVel(s, ph, wall, dt, _still, V3(), w), at = _g.clone().addScaledVector(_bd, wall); nearestSurface(at, _tn, 0.1); const p = blow(s, a, wall, -v.dot(_tn)); // (only the speed straight into it counts: a blade leaving the floor, or sliding along a wall, strikes nothing)
      if (p < TOUCH.tap * 3) continue; _hits.push({ wall: true, s, p, v, at }); return; }
    const r = hd + bt, vr = bladeVel(s, ph, r, dt, best.vel, V3(), w), vl = vr.length(), ex = -dsin(ph), ey = dcos(ph);
    const edge = a.stab ? 1 : vl > 1e-9 ? Math.min(1, Math.abs(vr.x * (ex * a.a[0] + ey * a.d[0]) + vr.y * (ex * a.a[1] + ey * a.d[1]) + vr.z * (ex * a.a[2] + ey * a.d[2])) / vl) : 1, p = blow(s, a, r, vl * edge);
    const hard = a.long ? (vl * edge * (a.left ?? 1) + Math.max(0, close0(s, best))) * (twoHands(s) || bothOn(s) ? 1 : LONG.one) * slowness(W, s) : 0;
    if ((a.long && !a.heavy ? hard < LONG.graze : p < TOUCH.bite) && early) continue;
    _c.copy(_hp).addScaledVector(_bd, bt); const stop = guard || coversCut(best, s, _c), at = _c.clone(); if (stop && heldSword(best, _hs, _hsd)) { _ta.copy(_hs).addScaledVector(_hsd, heldLen(best)); segGap(_hs, _ta, _hp, _bd, L); at.copy(on); } /* (a guard meets the blade with his sword: they ring where the two are nearest) */ const raw = _vo.subVectors(s.vel, best.vel).length(), close = closing(s, best);
    let perfect = false; if (a.heavy) { eyeOf(s, _e); _d.subVectors(best.pos, _e); const l = a.l || a.a, al = _d.x * l[0] + _d.y * l[1] + _d.z * l[2]; perfect = al > 0 && _d.lengthSq() - al * al <= sq(HEAVY.true); }
    if (!stop) { eyeOf(s, _e); const e0 = W.tick - a.t0 - 1 + k / FINE, T = ticksOf(a); part = meant(best, _e, s.aim, use => { for (let e = e0; e <= T + 1e-6; e += 1 / FINE) { poseAt(s, arcAngle(a, e), _pg, _pd); use(_pg.addScaledVector(_pd, hd), _pd, L); } }, at); }
    vr.multiplyScalar(a.wt * (a.left ?? 1)); _hits.push({ s, o: best, vr, sp: vl * a.wt, raw, close, edge, heavy: !!a.heavy, perfect, stop, keen: stop && W.time - best.guardT <= GUARD.window, sweep: a.stab ? V3().fromArray(a.a) : V3().fromArray(a.d), at, dir: _bd.clone(), look: a.kind === 3 ? V3().fromArray(a.a) : null, stab: a.stab, two: a.two, full: a.stab && a.quick, part, p, hard, e: W.tick - a.t0 - 1 + k / FINE, long: !!a.long && !a.heavy && !a.stab });
    return;
  }
}
// thrown back: the blade was stopped, whatever stopped it, and the next strike waits TOUCH.back, always the same
const thrownBack = s => { s.slashCd = Math.max(s.slashCd, TOUCH.back); };
// a wall, a star, a gate's frame: the blade rings off it and what it carried pushes him the other way, unless he holds on or it is the ground he stands on
function wallLands(h) {
  const { s, p, at } = h, n = nearestSurface(at, _tn, 0.1), stand = s.contact && _tn.dot(s.contact.n) > 0.7; endArc(s); thrownBack(s);
  if (!stand && !anchored(s)) applyImpulse(s, _J.copy(_tn).multiplyScalar(p * (1 + TOUCH.bounce)), null);
  emit('clang', { by: s.id, id: -1, what: n.kind || 'wall', p: Math.round(p), n: _tn.toArray(), at: at.toArray() });
}
// a sword held loosely, struck: the lighter thing gives. It is knocked out of line and its owner reels; the blade that struck it goes on, slower (TOUCH.left). Struck hard enough, his own sword is driven back into him, where it is headed
function beatLands(h) {
  const { s, o, p, v, at } = h; if (o.full) return; _u.copy(v).normalize(); applyImpulse(o, _J.copy(_u).multiplyScalar(p * 0.5), null); if (!anchored(s)) applyImpulse(s, _J.negate(), null);
  emit('clang', { by: s.id, id: o.id, what: 'sword', p: Math.round(p), n: [-_u.x, -_u.y, -_u.z], at: at.toArray() });
  if (!(o.staggerT > W.time)) { o.staggerT = W.time + ARC.stagger; o.slashCd = Math.max(o.slashCd, ARC.stagger); emit('stagger', { id: o.id, by: s.id, t: ARC.stagger }); }
  if (p < TOUCH.own) return; let part = null, bt = Infinity; for (const c of bodyCaps(o)) if (segGap(c.a, c.b, at, _u, 1.2) <= c.r + TOUCH.pad && near[0] < bt) { bt = near[0]; part = c.part; } if (!part) return;
  const froze = freezePart(o, part, s), ps = pilotStats(s); if (ps) { ps.cuts++; if (froze) ps.parts[part]++; } emit('cut', { id: o.id, by: s.id, part, froze, claw: false, whip: false, own: true, speed: v.length(), angle: 0, at: _c.copy(at).addScaledVector(_u, bt).toArray() });
}
function arcLands(h) {
  if (h.wall) return wallLands(h); if (h.beat) return beatLands(h); const real = h.part != null;
  const { s, o, vr, sp, at, dir } = h, angle = dacos(h.edge) * 180 / Math.PI;
  // a point goes in where an edge has to be driven through: a stab no guard stops bites standing still and chest to chest too (it was asked for with forward held, which walks a man up against the other)
  // one rule in every room (the dojo's): the blade's speed against the body bites (ARC.weak), the flight of the two suits makes the whip's band (ARC.strong), and a bite with no flight behind it (ARC.fly) only reels
  const point = h.stab && !h.stop, weak = h.long && !h.stop ? h.hard < LONG.graze : real ? h.p < (h.stop ? TOUCH.tap : TOUCH.bite) : !h.heavy && !point && sp < (h.stop ? GUARD.touch : ARC.weak), whip = h.raw >= ARC.strong, strong = whip || h.perfect || h.full || (h.long && h.hard >= LONG.deep); // (h.full: the stab right after a parry)
  _r.subVectors(at, o.pos); if (!real) { if (_r.length() > R * 0.9) _r.setLength(R * 0.9); at.copy(o.pos).add(_r); }
  // a bite with no flight behind it (ARC.fly: standing, and not holding the foe: braced) reels the body wherever it lands
  const zone = real ? h.part : zoneOf(o, at), reel = !real && !weak && !strong && !point && !h.heavy && !h.stop && h.close < ARC.fly && !braced(s, o), stagger = ARC.stagger;
  const held = h.stop && guardHolds(o, h.sweep); if (h.long && !h.stop && !weak) { if (s.arc) s.arc.spent = true; } /* (none: two who cut each other in one tick) */ else endArc(s, null, !h.stop && !(real && weak), true); if (real && (weak || h.stop)) thrownBack(s); // a stopped blade chains nothing
  // both are shoved by a share of the speed the blade had against the body: the body the way the blade was going, the cutter back, unless it is holding the room
  _vr.copy(vr).multiplyScalar(ARC.shove * s.mass * (h.perfect ? HEAVY.trueShove : h.heavy ? HEAVY.shove : h.two ? STAB.shove : h.long ? LONG.shove / ARC.shove : 1)); if (h.look) { const l = _vr.length(); _vr.copy(h.look).multiplyScalar(l); } // (the long strike from above drives him away and you back, not him into the floor and you to the ceiling)
  if (weak) { applyImpulse(o, _vr, _r); if (!anchored(s)) applyImpulse(s, _vr.negate(), null); emit('glance', { id: o.id, by: s.id, speed: sp, angle, ...(h.long ? { hard: h.hard } : {}), at: at.toArray() }); return; } // too slow to bite, or to trouble a guard: a shove
  // a raised guard stops whatever lands inside its cover, however fast: the sword is in the way. What it costs its owner is combat.guardStops': nothing for both hands square across the cut, the guard for a second for anything less,
  // and from a flying enemy (whip) the blow's shove and a moment's reel with it
  if (h.stop) {
    _u.subVectors(o.pos, s.pos); if (_u.lengthSq() < 1e-9) _u.copy(dir); partBlades(s, o, _u.normalize()); if (whip) applyImpulse(o, _vr, null);
    guardStops(o, s, 'cut', at, h.sweep);
    if (h.keen) { const t = h.stab ? STAB.open : GUARD.stagger; s.staggerT = W.time + t; s.slashCd = Math.max(s.slashCd, t); if (h.stab) s.guardCd = Math.max(s.guardCd, W.time + t); }
    else s.slashCd = Math.max(s.slashCd, GUARD.bounce); // (it rings off: his next cut waits, so a guard knocked aside still bought its owner a step back)
    if (!h.keen && !held && whip) { o.staggerT = Math.max(o.staggerT, W.time + GUARD.reel); emit('stagger', { id: o.id, by: s.id, t: GUARD.reel }); }
    return;
  }
  if (strong) o.armor = 0; // as a whip: nothing absorbs it
  // a bite with no flight behind it reels the suit, shoved, and its blade waits ARC.stagger
  if (reel) {
    // a suit already reeling is not reeled again, only shoved: quick swings one after another would keep it reeling for good
    applyImpulse(o, _vr, _r); if (!anchored(s)) applyImpulse(s, _vr.negate(), null); const again = o.staggerT > W.time; emit('glance', { id: o.id, by: s.id, speed: sp, angle, at: at.toArray() }); if (again) return;
    o.staggerT = W.time + stagger; o.slashCd = Math.max(o.slashCd, stagger); emit('stagger', { id: o.id, by: s.id, t: stagger }); return;
  }
  const part = strong ? 'torso' : zone, froze = freezePart(o, part, s);
  const ps = pilotStats(s); if (ps) { ps.cuts++; if (froze) ps.parts[part]++; if (whip) ps.whipCuts++; }
  if (!braced(s, o)) { applyImpulse(o, _vr, _r); if (!anchored(s) && !(h.long && s.contact)) applyImpulse(s, _vr.negate(), null); } // (inside a grip: as slash; and with ground under him the ground takes what a longsword gives back)
  if (h.long && !o.full && !(o.staggerT > W.time)) { o.staggerT = W.time + LONG.reel; o.slashCd = Math.max(o.slashCd, LONG.reel); emit('stagger', { id: o.id, by: s.id, t: LONG.reel }); }
  emit('cut', { id: o.id, by: s.id, part, froze, claw: false, whip, ...(h.stab ? { stab: true, perfect: h.full } : {}), ...(h.heavy ? { heavy: true, perfect: h.perfect } : {}), ...(h.long ? { hard: h.hard, deep: h.hard >= LONG.deep, e: h.e, dir: [vr.x, vr.y, vr.z] } : {}), speed: sp, angle, at: at.toArray() });
}
const _still = V3(); // (a surface: it does not move)
// every blade in the air moves on a tick. Blades are moved first, then met against each other, then against bodies. Every meeting is found before any is settled, and every hit before any lands: who is stepped first decides nothing
// The longsword turns with the man who swings it: while it is on its way its arc goes round with his look, no faster than LONG.turn, so a cut followed onto a man who runs past still meets him
const _tq = new THREE.Quaternion(), _tl = V3(), _ta2 = V3();
function follows(s, a) {
  _tl.fromArray(a.l || a.a); _ta2.subVectors(s.aim, _tl); const l = _ta2.length(); if (l < 1e-6) return; _ta2.multiplyScalar(Math.min(1, LONG.turn / l)).add(_tl).normalize(); qFromUnit(_tq, _tl, _ta2);
  a.l = [_ta2.x, _ta2.y, _ta2.z]; _tl.fromArray(a.a).applyQuaternion(_tq).normalize(); a.a = [_tl.x, _tl.y, _tl.z]; _ta2.fromArray(a.d).applyQuaternion(_tq).addScaledVector(_tl, -_tl.dot(_ta2)).normalize(); a.d = [_ta2.x, _ta2.y, _ta2.z];
}
export function arcsStep(dt) {
  _sw.length = 0; _next.length = 0;
  for (const s of W.soldiers) { const a = s.arc; if (!a) continue;
    if (s.full || s.fr.arms || !s.blade || s.hand !== 'blade' || s.carry || s.dormant) { s.arc = null; continue; } // the blade is out of the hand: frozen, thrown, taken, stowed, swapped for the gun or dropped for the flag
    // in the wind-up a stagger calls the swing off (being hit is what stops it); the tick it ends, the blade leaves
    if (!a.out) { if (W.time < s.staggerT) { react(s, a, -(a.w || 0)); s.arc = null; emit('strikeCancel', { id: s.id, act: 'swing' }); continue; } if (W.tick >= a.t0) releaseArc(s); } else if (a.long && !a.heavy && !a.spent) follows(s, a);
    { const L = swordFor(W, s), most = 0.5 * SPIN.max * (s.I || SPIN.normal) * 3 / (swungMass(W, s) * L * L), w = clamp(turnOf(a, dt), -most, most); react(s, a, w - (a.w || 0)); a.w = w; } // (no more than turns a body as fast as it may spin: past that capSpin cut it off on the way up and not on the way down, and a slow turn was left after every swing)
    a.th0 = a.th; a.th = arcAngle(a, W.tick - a.t0); if (a.th > a.th0) _sw.push(s); }
  if (!_sw.length) return;
  _hits.length = 0; for (let i = 0; i < _sw.length; i++) for (let j = i + 1; j < _sw.length; j++) { if ((_sw[i].arc && _sw[i].arc.spent) || (_sw[j].arc && _sw[j].arc.spent)) continue; const m = arcsMeet(_sw[i], _sw[j], dt); if (m) _hits.push(m); }
  for (const m of _hits) arcsClash(m);
  _hits.length = 0; for (const s of _sw) { if (!s.arc || s.arc.spent) continue; if (W.crouch) { arcTouch(s, dt); continue; } const h = arcHit(s, dt); if (h) _hits.push(h); }
  for (const h of _hits) arcLands(h);
  for (const s of _sw) if (s.arc && s.arc.th >= s.arc.ang) endArc(s, null, true);
  // the chained swings start last, off the look and the keys of now: one that cannot start (its arms froze this tick) leaves the wait a swing leaves
  for (let i = 0; i < _next.length; i += 2) { const s = _next[i], a = _next[i + 1]; if (!startArc(s, s.aim, cmdOf(s).move, a, !!a.nt)) s.slashCd = Math.max(s.slashCd, a.long ? LONG.cd : ARC.cd + ARC.chainRec * a.n); }
}

// a suit that was frozen on the way in still arrives, blade first
const _s = V3();

export function throwBlade(s, aim) {
  if (s.full || s.fr.arms || !s.blade || s.zombie || s.carry) return null;
  s.blade = false; s.slashCd = 0.4; afterLosing(s);
  eyeOf(s, _e);
  const b = { id: W.bladeSeq++, owner: s.id, army: s.army.id, state: 'fly', t: W.time,
    pos: _e.clone().addScaledVector(aim, 0.6).addScaledVector(s.up, -0.25), vel: s.vel.clone().addScaledVector(aim, BLADE.speed), dir: aim.clone(), ...(s.item && { item: s.item }) };
  W.blades.push(b);
  if (!anchored(s)) s.vel.addScaledVector(aim, -BLADE.speed * BLADE.mass / s.mass); // recoil
  const ps = pilotStats(s); if (ps) ps.throws++;
  emit('throw', { id: s.id, b: b.id });
  return b;
}

// a blow knocks the sword out of his hand (a chase's electric rod, chase.js): it flies off along dir and lies where it lands, his to take again by touching it
// the way of `dir` over the ground, or the nearest to it with KNOCK.room metres free: he stands with his back to a wall, and it would come straight back to him. None has that much: the one with the most
const KNOCK = { room: 7 }, TURNS = [[1, 0], [Math.SQRT1_2, Math.SQRT1_2], [Math.SQRT1_2, -Math.SQRT1_2], [0, 1], [0, -1], [-Math.SQRT1_2, Math.SQRT1_2], [-Math.SQRT1_2, -Math.SQRT1_2], [-1, 0]], _k = V3(), _kb = V3();
function roomFor(s, dir) { let best = -1; for (const [c, n] of TURNS) { _k.set(dir.x * c - dir.z * n, dir.y, dir.x * n + dir.z * c); const l = rayEnv(s.pos, _k); if (l > best) { best = l; _kb.copy(_k); } if (l >= KNOCK.room) break; } return _kb; }
export function knockBlade(s, dir) {
  if (!s.blade || s.zombie) return null; if (W.rough) dir = roomFor(s, dir); s.blade = false; s.arc = null; s.slashCd = 0.4; afterLosing(s); eyeOf(s, _e);
  const b = { id: W.bladeSeq++, owner: s.id, army: s.army.id, state: 'loose', t: W.time, pos: _e.clone().addScaledVector(s.up, -0.25), vel: s.vel.clone().addScaledVector(dir, 9).setY(5), dir: dir.clone(), ...(s.item && { item: s.item }) };
  W.blades.push(b); emit('throw', { id: s.id, b: b.id }); return b;
}

// thrown blades fly dead straight (nothing pulls in here) until a suit or the steel stops them
// anyone who can use a blade and has none takes one by touching it (the one who just threw it gets a moment's grace)
// (`item`: which sword it is, where the world has items)
const armed = o => o.blade, give = (o, item) => { if (o.arms === BARE) gainWeapon(o, 'blade'); else { o.blade = true; if (!o.hand && !o.stowed) o.hand = 'blade'; } if (W.items) o.item = item || null; }, lose = d => { d.blade = false; afterLosing(d); };
// (in a mixed battle a soldier whose own loadout has no blade takes none. One who lost his weapons and has his hands back takes any, as he does a gun: loose.js)
const usesBlade = (w, o) => o.arms === BARE || carries(w, 'blade', o);
const canTake = o => !(o.orb || armed(o) || o.zombie || o.full || o.dormant || o.fr.arms || o.carry || (o.arms && !usesBlade(W, o)));
function pickUp(b) {
  for (const o of W.soldiers) {
    if (!canTake(o) || (o.id === b.owner && W.time - b.t < 0.5)) continue;
    if (o.pos.distanceToSquared(b.pos) > BLADE.pickup * BLADE.pickup) continue;
    give(o, b.item); const ps = pilotStats(o); if (ps) ps.pickups++;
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
    lose(d); give(o, d.item); const ps = pilotStats(o); if (ps) ps.pickups++;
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
    give(o, b.item); const ps = pilotStats(o); if (ps) ps.pickups++;
    emit('pickup', { id: o.id, b: b.id, from: h.id, stuck: true, at: b.pos.toArray() }); W.blades.splice(i, 1); return;
  }
}
// two free hands and a throw coming from in front: it is stopped. With no blade of their own they keep it; with one, it is knocked aside
const canCatch = (o, dir) => freeHanded(o) && !o.full && !o.fr.arms && !o.zombie && !o.orb && !o.carry && !o.hold && o.fwd.dot(dir) < -BLADE.catchCone;
export function bladesStep(dt) {
  lootBodies();
  for (const s of W.soldiers) s.spiked = false;
  for (let i = W.blades.length - 1; i >= 0; i--) {
    const b = W.blades[i];
    if (b.state === 'in') { inBody(b, i); continue; }
    if (b.state === 'rope') { onRope(b, i, dt); continue; }
    if (W.still && b.state === 'fly' && hangs(b.owner)) { b.t += dt; continue; }
    if (snag(b)) continue;
    if (W.gravity && (b.state === 'loose' || b.state === 'fly') && !overEdge(b.pos)) b.vel.y -= W.gravity * dt; // a blade in the air falls as a body does
    if (b.state === 'loose') { b.pos.addScaledVector(b.vel, dt); if (nearestSurface(b.pos, _n, 0).d < 0.25) { b.state = 'stuck'; b.vel.set(0, 0, 0); b.dir.copy(_n).negate(); } }
    if (b.state !== 'fly') { if (pickUp(b)) W.blades.splice(i, 1); continue; }
    const sp = b.vel.length(); if (sp < 1e-3) { b.state = 'stuck'; continue; }
    const reach = sp * dt; _d.copy(b.vel).divideScalar(sp); b.dir.copy(_d);
    let t = rayEnv(b.pos, _d), hit = null;
    for (const o of W.soldiers) {
      if (o.dormant || (o.id === b.owner && W.time - b.t < 0.25)) continue;
      const ts = rayHits(b.pos, _d, o); if (ts >= 0 && ts < t) { t = ts; hit = o; }
    }
    if (t > reach) { b.pos.addScaledVector(b.vel, dt); if (W.time - b.t > BLADE.life) W.blades.splice(i, 1); continue; }
    b.pos.addScaledVector(_d, t);
    if (hit && hit.id !== b.owner && canCatch(hit, _d)) {
      const keep = !armed(hit), ps = pilotStats(hit); if (ps) ps.catches++;
      emit('catch', { id: hit.id, b: b.id, by: b.owner, keep, at: b.pos.toArray() });
      if (keep) { give(hit, b.item); W.blades.splice(i, 1); } else { b.vel.copy(hit.vel).addScaledVector(hit.up, 2); b.state = 'loose'; b.t = W.time; b.owner = hit.id; }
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
    } else {
      b.state = 'stuck'; b.vel.set(0, 0, 0); nearestSurface(b.pos, _n, 0); b.pos.addScaledVector(_d, 0.25); // driven in
      emit('stick', { b: b.id, at: b.pos.toArray(), dir: _d.toArray() });
    }
  }
  // the oldest blades stuck in the walls melt away so the room does not fill with ice
  let stuck = 0; for (let i = W.blades.length - 1; i >= 0; i--) if (W.blades[i].state === 'stuck' && ++stuck > MAX_STUCK) W.blades.splice(i, 1);
}
