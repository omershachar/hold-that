// Delayed actions. An action whose tuning has a `windup` (seconds) is committed at the press and happens when the wind-up ends: in between it shows on the body
// (s.windup, which the renderer draws and a snapshot carries) and nothing calls it off but what stops the arms (can, below). A windup of 0 is the action at once, as it always was.
// A slow action is a weaker one without a new rule: whoever sees it coming has the wind-up to get out of reach, guard or strike first.
// To delay another action: an entry in ACTS (its tuning, what it does, what it needs to go on) and its input sent through startAct.
import { V3, FLAG_STRIKE, BLADE, KICK, STEP, swordOf } from './constants.js';
import { W, emit, bind } from './ctx.js';
import { applyImpulse, anchored, releaseBody, sweepEnv } from './physics.js';
import { noteBump } from './formation.js';
import { guards, guardStops, zoneOf, freezePart, eyeOf, hitR } from './combat.js';
import { slash } from './blade.js';

const _e = V3(), _d = V3(), _p = V3(), _J = V3(), _r = V3(), _a = V3();

// what still lets a wind-up go on: the arms free and not reeling (a stagger or, under gravity, a stun ends it: being hit is what stops it), the suit live
const armsFree = s => !s.full && !s.fr.arms && !s.dormant && W.time >= s.staggerT && !(W.tick < s.stunT);

// the flag as a pole: from the carrier's eye along `aim`, a little further than a sword (FLAG_STRIKE.longer), the body nearest the line inside the cone, as a cut finds it.
// A frozen suit in the way is met as a cut meets it (cutTarget): it is a shield, shoved and absorbing the blow, and whoever is behind it is not reached.
// It never puts a suit Out: on the legs they freeze (and thaw on their own); anywhere else the suit reels, shoved, and its hands wait FLAG_STRIKE.stagger; a guard stops it.
// The carrier is driven back just as hard (momentum), unless he holds the room; the flag stays in his hands.
// Two halves, so blows that land on one tick do not depend on who is stepped first: planStrike only reads the world (who, where, guarded, which part), landStrike changes it
function planStrike(s, aim) {
  const T = FLAG_STRIKE; eyeOf(s, _e); const reach = swordOf(W) + T.longer; let o = null, bs = Infinity;
  for (const b of W.soldiers) {
    if (b === s || b.dormant || (b === s.hold && (b.full || b.orb || b.army.side === s.army.side))) continue;
    _d.subVectors(b.pos, _e); const len = _d.length(), gap = len - hitR(W, b); if (gap > reach) continue;
    const cos = len > 1e-6 ? _d.dot(aim) / len : 1; if (cos < T.cone && gap > 0.2) continue;
    const sc = gap * (2 - cos); if (sc < bs) { bs = sc; o = b; }
  }
  const P = { aim: [aim.x, aim.y, aim.z], o, stopped: false, at: null, part: null };
  if (!o) return P;
  P.stopped = guards(o, aim);
  // it lands where the swing passes closest to the body's centre, pulled onto the body
  const t = Math.max(0, _p.subVectors(o.pos, _e).dot(aim)); _p.copy(_e).addScaledVector(aim, t);
  _d.subVectors(_p, o.pos); if (_d.length() > 0.9 * hitR(W, o)) _d.setLength(0.9 * hitR(W, o)); _p.copy(o.pos).add(_d);
  P.at = _p.toArray(); P.part = zoneOf(o, _p); return P;
}
function landStrike(s, P) {
  const T = FLAG_STRIKE, o = P.o; s.slashCd = Math.max(s.slashCd, T.cd); _a.fromArray(P.aim);
  emit('slash', { id: s.id, hit: o && !P.stopped ? o.id : -1, ropes: 0, claw: false, whip: false, act: 'flag', aim: P.aim.slice() });
  if (!o) return { hit: null };
  _p.fromArray(P.at); _J.copy(_a).multiplyScalar(T.shove * s.mass); _r.subVectors(_p, o.pos);
  if (P.stopped) { guardStops(o, s, 'cut', _p); applyImpulse(o, _J, null); if (!anchored(s)) applyImpulse(s, _J.negate(), null); return { hit: null, guarded: true }; }
  if (s.hold !== o) { applyImpulse(o, _J, _r); if (!anchored(s)) applyImpulse(s, _J.negate(), null); }
  // a frozen suit takes it as ice takes a cut: absorbed (freezePart says so), no reel
  if (o.full) { freezePart(o, P.part, s); return { hit: o, part: null, froze: false }; }
  if (P.part === 'legs') { const froze = freezePart(o, 'legs', s); emit('cut', { id: o.id, by: s.id, part: 'legs', froze, claw: false, whip: false, act: 'flag', at: P.at.slice() }); return { hit: o, part: 'legs', froze }; }
  emit('glance', { id: o.id, by: s.id, act: 'flag', at: P.at.slice() });
  if (o.staggerT <= W.time) { o.staggerT = W.time + T.stagger; o.slashCd = Math.max(o.slashCd, T.stagger); emit('stagger', { id: o.id, by: s.id, t: T.stagger }); }
  return { hit: o, part: null, froze: false };
}
const strike = (s, aim) => landStrike(s, planStrike(s, aim));
// the strike now, in world `w`, with no wind-up (tools and tests)
// (tidy: keep flagStrike: the tests ask the rule itself)
export function flagStrike(w, s, aim) { bind(w); return strike(s, aim); }

// The kick (KICK), one foot (n 0) or both (n 1). One rule for every body, frozen or live: momentum. He gets the impulse along your look at the point your look meets him, so a kick off his middle turns him;
// you get the same the other way, unless a surface is behind you to take it. It tears a hand off whatever it holds. With nobody in reach your feet find the surface in front of you, and you bounce off it
const legsFree = s => !s.full && !s.fr.legs && !s.dormant && !s.block && s.mount == null && W.time >= (s.staggerT ?? -1);
function planKick(s, aim, n) {
  let o = null, bs = Infinity;
  for (const b of W.soldiers) { if (b === s || b.dormant || b.inHand) continue; _d.subVectors(b.pos, s.pos); const len = _d.length(); if (len > KICK.reach[n]) continue;
    const cos = len > 1e-6 ? _d.dot(aim) / len : 1; if (cos < KICK.cone && b !== s.hold) continue; const sc = len * (2 - cos); if (sc < bs) { bs = sc; o = b; } }
  const P = { n, o, aim: [aim.x, aim.y, aim.z], at: null, wall: 0 };
  if (o) { eyeOf(s, _e); _p.copy(_e).addScaledVector(aim, Math.max(0, _d.subVectors(o.pos, _e).dot(aim))).sub(o.pos); if (_p.length() > 0.45) _p.setLength(0.45); P.at = _p.toArray(); }
  else { const d = sweepEnv(s.pos, aim, 0.05); if (d <= KICK.wall) P.wall = d || 1e-3; }
  return P;
}
function landKick(s, P) {
  const { n, o } = P, v = KICK.speed[n]; _a.fromArray(P.aim); s.kickT = W.time + KICK.cd[n]; let speed = 0;
  if (o) {
    if (s.hold) releaseBody(s); if (o.heldBy) releaseBody(o.heldBy); if (o.hold === s) releaseBody(o); o.grab = false; o.crawl = null; o.absorb = null; o.run = null; o.swing = null;
    const firm = anchored(s) || (s.contact && s.contact.n.dot(_a) > 0.3), m = firm ? o.mass : s.mass * o.mass / (s.mass + o.mass); _J.copy(_a).multiplyScalar(v * m); speed = v * m / o.mass;
    applyImpulse(o, _J, _r.fromArray(P.at)); if (!firm) { s.grab = false; s.crawl = null; s.swing = null; s.absorb = null; s.run = null; applyImpulse(s, _J.negate(), null); }
    if (!o.full && !o.orb) { o.staggerT = Math.max(o.staggerT ?? 0, W.time + KICK.stagger[n]); emit('stagger', { id: o.id, by: s.id, t: KICK.stagger[n] }); } noteBump(o);
  } else if (P.wall && !anchored(s)) { const back = -s.vel.dot(_a); speed = KICK.bounce[n]; if (back < speed) s.vel.addScaledVector(_a, back - speed); s.crawl = null; s.absorb = null; s.run = null; s.swing = null; }
  const ps = s.pilot != null ? W.pilots[s.pilot] : null; if (ps && (o || P.wall)) ps.stats.kicks++;
  emit('kick', { id: s.id, feet: n + 1, off: o ? o.id : -1, wall: !!P.wall, speed, dir: P.aim.slice() }); return { hit: o };
}
const kickAct = n => ({ tune: () => ({ windup: KICK.windup[n] }), fire: (s, aim) => landKick(s, planKick(s, aim, n)), plan: (s, aim) => planKick(s, aim, n), land: landKick, can: legsFree });
// a press of the kick. both: the second foot comes up too; one already on its way with one foot becomes it, timed from its own start
export function startKick(s, both) {
  const u = s.windup; if (u && u.act === 'kick' && both) { u.act = 'kick2'; u.t = Math.max(W.tick + 1, u.t0 + Math.round(KICK.windup[1] / STEP)); emit('strikeWindup', { id: s.id, act: 'kick2', T: KICK.windup[1] }); return true; }
  if (u || W.time < (s.kickT ?? -1)) return false; return !!startAct(s, both ? 'kick2' : 'kick', s.aim);
}

// the actions that may be delayed. tune: the table whose `windup` (seconds) says how long (read at the press, so a tuned table counts at once); fire(s, aim): the action itself, along the look when it lands (the press commits the action, not
// the aim: a hit is reliable once in position); can(s): what it needs to go on through the wind-up. plan(s, aim) and land(s, plan), where an action has them: fire in two halves,
// the first reading the world and the second changing it, so every blow due on a tick is planned before any lands (windupsStep). The cut has none: with a wind-up tuned in, cuts due on one tick land in soldier order. The cut's windup is 0: it is slash() at once, as before
export const ACTS = {
  cut: { tune: () => BLADE, fire: slash, can: s => armsFree(s) && !s.carry && (s.zombie || s.blade) },
  flag: { tune: () => FLAG_STRIKE, fire: strike, plan: planStrike, land: landStrike, can: s => armsFree(s) && !!s.carry },
  kick: kickAct(0), kick2: kickAct(1),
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
// once a tick, after the commands: a wind-up whose suit can no longer go on is called off (strikeCancel); those whose time has come happen, along the look of now.
// Every wind-up is judged, and every blow due is planned, before any lands: two carriers striking each other on one tick both land, whoever has the lower id
const _due = [];
export function windupsStep() {
  _due.length = 0;
  for (const s of W.soldiers) { const u = s.windup; if (!u) continue; const A = ACTS[u.act];
    if (!A.can(s)) { cancelWindup(s); continue; }
    if (W.tick >= u.t) { s.windup = null; _a.copy(s.aim); _due.push(s, A, A.plan ? A.plan(s, _a) : null); } }
  for (let i = 0; i < _due.length; i += 3) { const s = _due[i], A = _due[i + 1]; if (A.land) A.land(s, _due[i + 2]); else A.fire(s, _a.copy(s.aim)); }
  _due.length = 0;
}
