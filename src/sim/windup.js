// Delayed actions. An action whose tuning has a `windup` (seconds) is committed at the press and happens when the wind-up ends: in between it shows on the body
// (s.windup, which the renderer draws and a snapshot carries) and nothing calls it off but what stops the arms (can, below). A windup of 0 is the action at once, as it always was.
// A slow action is a weaker one without a new rule: whoever sees it coming has the wind-up to get out of reach, guard or strike first.
// To delay another action: an entry in ACTS (its tuning, what it does, what it needs to go on) and its input sent through startAct.
import { V3, FLAG_STRIKE, BLADE, STEP, swordOf } from './constants.js';
import { W, emit } from './ctx.js';
import { applyImpulse, anchored } from './physics.js';
import { guards, guardStops, zoneOf, freezePart, eyeOf, hitR } from './combat.js';
import { slash } from './blade.js';

const _e = V3(), _d = V3(), _p = V3(), _J = V3(), _r = V3(), _a = V3();

// what still lets a wind-up go on: the arms free and not reeling (a stagger or, under gravity, a stun ends it: being hit is what stops it), the suit live
const armsFree = s => !s.full && !s.fr.arms && !s.dormant && W.time >= s.staggerT && !(W.tick < s.stunT);

// the flag as a pole: from the carrier's eye along `aim`, a little further than a sword (FLAG_STRIKE.longer), the body nearest the line inside the cone, as a cut finds it.
// It never puts a suit Out: on the legs they freeze (and thaw on their own); anywhere else the suit reels, shoved, and its hands wait FLAG_STRIKE.stagger; a guard stops it.
// The carrier is driven back just as hard (momentum), unless he holds the room; the flag stays in his hands
export function flagStrike(s, aim) {
  const T = FLAG_STRIKE; s.slashCd = Math.max(s.slashCd, T.cd);
  eyeOf(s, _e); const reach = swordOf(W) + T.longer; let o = null, bs = Infinity;
  for (const b of W.soldiers) {
    if (b === s || b.dormant || b.full) continue;
    _d.subVectors(b.pos, _e); const len = _d.length(), gap = len - hitR(W, b); if (gap > reach) continue;
    const cos = len > 1e-6 ? _d.dot(aim) / len : 1; if (cos < T.cone && gap > 0.2) continue;
    const sc = gap * (2 - cos); if (sc < bs) { bs = sc; o = b; }
  }
  const stopped = !!o && guards(o, aim);
  emit('slash', { id: s.id, hit: o && !stopped ? o.id : -1, ropes: 0, claw: false, whip: false, act: 'flag', aim: [aim.x, aim.y, aim.z] });
  if (!o) return { hit: null };
  // it lands where the swing passes closest to the body's centre, pulled onto the body
  const t = Math.max(0, _p.subVectors(o.pos, _e).dot(aim)); _p.copy(_e).addScaledVector(aim, t);
  _d.subVectors(_p, o.pos); if (_d.length() > 0.9 * hitR(W, o)) _d.setLength(0.9 * hitR(W, o)); _p.copy(o.pos).add(_d);
  _J.copy(aim).multiplyScalar(T.shove * s.mass); _r.subVectors(_p, o.pos);
  if (stopped) { guardStops(o, s, 'cut', _p); applyImpulse(o, _J, null); if (!anchored(s)) applyImpulse(s, _J.negate(), null); return { hit: null, guarded: true }; }
  if (s.hold !== o) { applyImpulse(o, _J, _r); if (!anchored(s)) applyImpulse(s, _J.negate(), null); }
  if (zoneOf(o, _p) === 'legs') { const froze = freezePart(o, 'legs', s); emit('cut', { id: o.id, by: s.id, part: 'legs', froze, claw: false, whip: false, act: 'flag', at: _p.toArray() }); return { hit: o, part: 'legs', froze }; }
  emit('glance', { id: o.id, by: s.id, act: 'flag', at: _p.toArray() });
  if (o.staggerT <= W.time) { o.staggerT = W.time + T.stagger; o.slashCd = Math.max(o.slashCd, T.stagger); emit('stagger', { id: o.id, by: s.id, t: T.stagger }); }
  return { hit: o, part: null, froze: false };
}

// the actions that may be delayed. tune: the table whose `windup` (seconds) says how long (read at the press, so a tuned table counts at once); fire(s, aim): the action itself, along the look when it lands (the press commits the action, not
// the aim: a hit is reliable once in position); can(s): what it needs to go on through the wind-up. The cut's windup is 0: it is slash() at once, as before
export const ACTS = {
  cut: { tune: () => BLADE, fire: slash, can: s => armsFree(s) && !s.carry && (s.zombie || s.blade) },
  flag: { tune: () => FLAG_STRIKE, fire: flagStrike, can: s => armsFree(s) && !!s.carry },
};
export const ACT_NAMES = Object.keys(ACTS); // an action's number on the wire and in the hash

// the press: with no wind-up the action happens now and its result is returned; with one it starts (the event strikeWindup: who, which action, how long) and { windup: true } is returned.
// A press while one is winding up starts nothing ({ windup: true }: it is on its way)
export function startAct(s, act, aim) {
  const A = ACTS[act], T = A.tune().windup || 0; if (!(T > 0)) return A.fire(s, aim);
  if (s.windup) return { windup: true }; if (!A.can(s)) return null;
  s.windup = { act, t0: W.tick, t: W.tick + Math.max(1, Math.round(T / STEP)), dir: [aim.x, aim.y, aim.z] };
  emit('strikeWindup', { id: s.id, act, T }); return { windup: true };
}
export function cancelWindup(s) { const u = s.windup; if (!u) return; s.windup = null; emit('strikeCancel', { id: s.id, act: u.act }); }
// once a tick, after the commands: a wind-up whose suit can no longer go on is called off (strikeCancel); one whose time has come happens, along the look of now
export function windupsStep() {
  for (const s of W.soldiers) { const u = s.windup; if (!u) continue; const A = ACTS[u.act];
    if (!A.can(s)) { cancelWindup(s); continue; }
    if (W.tick >= u.t) { s.windup = null; A.fire(s, _a.copy(s.aim)); } }
}
