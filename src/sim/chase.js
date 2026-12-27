/* The chase (createWorld's chase: true, in the Playground): the police are after the one player there. It is a phase, w.chase.phase:
     'run'     they come: a few at first and more as it goes on, faster too, and after a while their flying car over him. Each has an electric rod, swung as a sword is (the real swing: it can be blocked): one that lands
               freezes nothing, it knocks the sword out of his hand (shock) and he reels. With no sword on him their hands hold him, and held for CHASE.hold seconds he is caught. A cut puts one out for a while
     'caught'  he is theirs: the car comes down beside him, two of them drag him to it, it lifts off with him
     'jail'    in the cell of the station, behind its bars: this story ends here
     'free'    nobody has seen him for CHASE.lose seconds: they give up, and this one ends here
   They find their way on one map of the room (ways.js) and move as he does, by commands alone (mind/cop.js). Nothing here touches a world without a chase */
import { R, EYE, V3, dcos, dsin } from './constants.js';
import { W, emit, rand } from './ctx.js';
import { makeArmy, makeSoldier } from './world.js';
import { RIVAL_ARMY } from './battles.js';
import { BARE } from './weapons.js';
import { faceBody, initOrders } from './ai.js';
import { isActive, lowerGuard } from './combat.js';
import { los } from './physics.js';
import { releaseLine } from './line.js';
import { knockBlade } from './blade.js';
import { PLAY } from './playground.js';
import { waysStep, cellPos, topAround, N } from './ways.js';

/* first, most, every: how many come at once, how many there are at most, and seconds between one more. begin: seconds before the first are there. near, far: metres over the ground from him that one comes in at, out of his sight.
   pace: the share of a sprint they run at, at the start and after `hot` seconds. see: metres one sees him from. lose: seconds unseen until he is free.
   reach: metres, middle to middle, inside which a hand is on him. hold: seconds they must hold him, slip: how fast that runs out again with no hand on him; held: what a hand on him leaves of his speed, a tick.
   reel: seconds a rod's blow takes his hands, slow: seconds it slows him, by `numb` a tick. limp: seconds from caught until they drag him. stuck: seconds with no way made after which one comes in again elsewhere */
export const CHASE = { first: 2, most: 8, every: 8, begin: 1.5, near: 40, far: 85, pace: [0.86, 1], hot: 60, see: 80, lose: 12, reach: 2.7, hold: 3, slip: 0.5, held: 0.95, reel: 0.7, slow: 0.5, numb: 0.93, limp: 0.7, stuck: 7 };
/* The flying car. at: seconds into the chase that it comes. ring: metres from him it circles at, over: metres over him and over what is under it. speed, climb, dive: m/s. hover: metres over the ground its middle stays at, landed.
   away: metres from him it comes down. door: metres from its middle to where he is put in. drag: m/s he is dragged at. wait: seconds in it before it lifts, lift: seconds it rises with him, rise: m/s. most: seconds from caught to the cell at most */
export const CAR = { at: 12, ring: 16, over: 13, speed: 32, climb: 26, dive: 24, hover: 1.1, away: 7, door: 2.3, drag: 3.2, wait: 0.6, lift: 2.6, rise: 14, most: 16 };
export const POLICE = { ...RIVAL_ARMY, name: 'Police', short: 'Police', color: 0x2f6bff };
const _a = V3(), _b = V3(), HALF = PLAY.size / 2;

export function startChase(w) { w.chase = { phase: 'run', t0: null, hidden: 0, seen: false, met: false, grip: 0, on: 0, next: 0, shockT: -1, cops: [], n: 0, car: null, caughtT: 0, at: null, door: null, dir: null, in: null, holders: [] }; }
export const runner = w => { const p = w.pilots[0]; return p ? p.soldier : null; };
const still = s => { for (const l of [s.line, s.line2]) if (l) releaseLine(s, false, l); s.crawl = s.contact = s.absorb = s.run = s.ledge = s.kerb = s.roll = s.swing = null; s.grab = false; };
const slow = (s, k) => { s.vel.x *= k; s.vel.z *= k; };

function comeIn(s) {
  // somewhere on the ground, so far from him, that he cannot see: ahead of him, when he runs
  const K = W.ways, me = runner(W); if (!K || !K.ready) return false; let best = null;
  for (let i = 0; i < 90 && best == null; i++) { const c = Math.floor(rand() * N * N); cellPos(c, _a); const ax = _a.x - me.pos.x, az = _a.z - me.pos.z, d = Math.sqrt(ax * ax + az * az); if (!(d >= CHASE.near && d <= CHASE.far && K.cost[c] < 1e6) || K.h[c] > PLAY.floor + 0.1) continue;
    if (i < 40 && me.vel.x * me.vel.x + me.vel.z * me.vel.z > 64 && (_a.x - me.pos.x) * me.vel.x + (_a.z - me.pos.z) * me.vel.z < 0) continue;
    _a.y = K.h[c] + R + 0.02; _b.copy(me.pos); _b.y += EYE; if (i < 70 && los(_b, _a)) continue; best = c; }
  if (best == null) return false;
  still(s); s.pos.copy(_a); s.vel.set(0, 0, 0); s.dormant = false; s.cop = { rope: 0, side: 1, since: 0, to: V3(), top: 0, best: 1e9, bestT: W.time, wait: 0, back: s.cop ? s.cop.back : 0, drag: 0 }; faceBody(s); return true;
}
function recruit() {
  const C = W.chase; let a = W.armies.find(x => x.name === POLICE.name); if (!a) { a = makeArmy(W, POLICE, W.armies.length, 1, 'sandbox'); initOrders(a); }
  const s = makeSoldier(W, a, 0, a.soldiers.length); s.cop = null; if (!comeIn(s)) return false;
  // (the sword he is made with is his rod)
  s.home = s.pos.clone(); a.soldiers.push(s); a.toons[0].push(s); W.soldiers.push(s); C.cops.push(s); C.n++; emit('chase', { what: 'cop', id: s.id }); return true;
}
// a rod's blow (combat.freezePart sends it here): the sword out of his hand, his hands gone for a moment, a shove. It freezes nothing
export function shock(o, by) {
  const C = W.chase; if (o.full || o.cop || C.phase !== 'run') return false; _a.subVectors(o.pos, by.pos).setY(0); if (_a.lengthSq() < 1e-6) _a.set(1, 0, 0); _a.normalize();
  const had = !!o.blade; lowerGuard(o); if (had) knockBlade(o, _a);
  o.staggerT = Math.max(o.staggerT, W.time + CHASE.reel); o.slashCd = Math.max(o.slashCd, CHASE.reel); o.vel.addScaledVector(_a, 3); C.shockT = W.time + CHASE.slow;
  emit('chase', { what: 'shock', id: o.id, by: by.id, disarmed: had, at: o.pos.toArray() }); return false;
}
// (before the soldiers think)
export function chaseStep(dt) {
  const C = W.chase, me = runner(W); if (!me) return; if (C.t0 == null) { if (W.tick < 62) return; C.t0 = W.time; C.next = W.time + CHASE.begin; }
  waysStep(me.pos); if (W.ways.ready) carStep(dt, me); if (C.phase === 'caught') { taken(dt, me); return; } if (C.phase !== 'run') return;
  if (C.cops.length < CHASE.most && W.time >= C.next && recruit()) C.next = W.time + (C.cops.length < CHASE.first ? 0.3 : CHASE.every);
  let seen = false, on = 0; const free = isActive(me), bare = !me.blade;
  for (const s of C.cops) {
    if (s.respawns && s.respawns !== s.cop.back) { const n = s.respawns; if (comeIn(s)) s.cop.back = n; } // (up again after a cut: he comes in from somewhere else)
    if (!isActive(s) || s.dormant) continue;
    const d = s.pos.distanceTo(me.pos); if (d < CHASE.see) { _a.copy(s.pos); _a.y += EYE; if (los(_a, me.pos)) seen = true; }
    if (bare && d < CHASE.reach && W.time >= s.staggerT && W.tick >= s.stunT) on++;
    if (W.time - s.cop.bestT > CHASE.stuck && d > 25) comeIn(s);
  }
  if (seen) C.met = true; C.seen = seen; C.on = on; C.hidden = seen || !C.met ? 0 : C.hidden + dt; // (one has to have seen him first)
  if (W.time < C.shockT) slow(me, CHASE.numb); if (on) slow(me, CHASE.held);
  C.grip = on && free ? Math.min(1, C.grip + dt / CHASE.hold) : Math.max(0, C.grip - dt * CHASE.slip);
  if (C.grip >= 1) catchHim(me);
  else if (C.hidden >= CHASE.lose) { C.phase = 'free'; if (C.car) C.car.mode = 'gone'; emit('chase', { what: 'free' }); }
}
// where the car comes down: `away` metres from him, on his own level if it can be
function landAt(me, out) {
  const K = W.ways, feet = me.pos.y - R; let bs = Infinity;
  for (let i = 0; i < 16; i++) { const a = i * Math.PI / 8, x = me.pos.x + dcos(a) * CAR.away, z = me.pos.z + dsin(a) * CAR.away; if (Math.abs(x) > HALF - 5 || Math.abs(z) > HALF - 5) continue;
    const top = topAround(K, x, z, 1), sc = Math.abs(top - feet) + (top > feet + 0.5 ? 100 : 0); if (sc < bs) { bs = sc; out.set(x, Math.max(top, feet) + CAR.hover, z); } }
  if (bs === Infinity) out.set(me.pos.x, feet + CAR.hover + 6, me.pos.z); return out;
}
function catchHim(me) {
  const C = W.chase; C.phase = 'caught'; C.caughtT = W.time; still(me); lowerGuard(me); me.arc = null; me.vel.set(0, 0, 0); C.at = me.pos.clone();
  if (!C.car) C.car = { pos: V3(me.pos.x, me.pos.y + 45, me.pos.z), vel: V3(), mode: 'land', spot: V3() }; const car = C.car; car.mode = 'land'; landAt(me, car.spot);
  C.dir = V3(car.spot.x - C.at.x, 0, car.spot.z - C.at.z).normalize(); C.door = car.spot.clone().addScaledVector(C.dir, -CAR.door); C.door.y = Math.max(C.at.y, car.spot.y - CAR.hover + R); C.in = null;
  C.holders = C.cops.filter(s => isActive(s) && !s.dormant).sort((p, q) => p.pos.distanceToSquared(me.pos) - q.pos.distanceToSquared(me.pos)).slice(0, 2); C.holders.forEach((s, i) => { s.cop.drag = i ? -1 : 1; still(s); });
  emit('chase', { what: 'caught', spot: car.spot.toArray() });
}
// caught: held where he is, dragged to the car's door by the two who hold him, and up with it
function taken(dt, me) {
  const C = W.chase, car = C.car, t = W.time - C.caughtT; me.stunT = W.tick + 3; still(me); let going = false;
  if (C.in == null) { _a.subVectors(C.door, C.at); const d = _a.length();
    if (t > CHASE.limp && d > 0.05) { C.at.addScaledVector(_a, Math.min(d, CAR.drag * dt) / d); me.vel.copy(_a).multiplyScalar(CAR.drag / d); going = true; } else me.vel.set(0, 0, 0);
    if (d <= 0.05 && car.mode === 'wait') { C.in = W.time; emit('chase', { what: 'board' }); }
  } else { C.at.copy(car.pos); me.vel.copy(car.vel); if (W.time - C.in > CAR.wait && car.mode === 'wait') car.mode = 'lift'; if (W.time - C.in > CAR.wait + CAR.lift) return jail(me); }
  if (t > CAR.most) return jail(me);
  me.pos.copy(C.at);
  // one at each arm, half a step ahead of him
  if (C.in == null) for (const s of C.holders) { _b.set(C.dir.z, 0, -C.dir.x).multiplyScalar(s.cop.drag * 0.95).add(C.at).addScaledVector(C.dir, 0.45); _b.y = C.at.y; _a.subVectors(_b, s.pos); const d = _a.length(), st = Math.min(d, 9 * dt);
    still(s); if (d > 1e-6) s.pos.addScaledVector(_a, st / d); if (going && d < 0.3) s.vel.copy(me.vel); else if (d > 1e-6) s.vel.copy(_a).multiplyScalar(st / d / dt); else s.vel.set(0, 0, 0); }
}
// the car, a tick: over him while he runs, down to its place when he is caught, and up with him. It goes over what stands in its way, never through
function carStep(dt, me) {
  const C = W.chase, K = W.ways; let car = C.car;
  if (!car) { if (C.phase !== 'run' || W.time - C.t0 < CAR.at) return; car = C.car = { pos: V3(Math.max(-HALF, Math.min(HALF, me.pos.x + 80)), PLAY.floor + 125, Math.max(-HALF, Math.min(HALF, me.pos.z + 60))), vel: V3(), mode: 'follow', spot: V3() }; emit('chase', { what: 'car' }); }
  if (car.mode === 'gone' || car.mode === 'wait') { car.vel.set(0, 0, 0); return; }
  if (car.mode === 'lift') { car.vel.set(0, Math.min(CAR.rise, car.vel.y + 12 * dt), 0); car.pos.y += car.vel.y * dt; return; }
  let tx = car.spot.x, tz = car.spot.z; const follow = car.mode === 'follow'; if (follow) { const a = W.time * 0.25; tx = me.pos.x + dcos(a) * CAR.ring; tz = me.pos.z + dsin(a) * CAR.ring; }
  const dx = tx - car.pos.x, dz = tz - car.pos.z, d = Math.sqrt(dx * dx + dz * dz), want = Math.min(CAR.speed, d * 1.5), down = !follow && d < 1.5;
  const need = Math.max(topAround(K, car.pos.x, car.pos.z, 4), topAround(K, car.pos.x + car.vel.x * 0.8, car.pos.z + car.vel.z * 0.8, 4)) + (follow ? CAR.over : 3);
  const goal = down ? car.spot.y : Math.max(need, follow ? me.pos.y + CAR.over : car.spot.y), low = !down && car.pos.y < need - 1.5, k = Math.min(1, 3 * dt); // (low: it climbs before it goes on)
  car.vel.x += ((low || d < 1e-3 ? 0 : dx / d * want) - car.vel.x) * k; car.vel.z += ((low || d < 1e-3 ? 0 : dz / d * want) - car.vel.z) * k; car.vel.y = Math.max(-CAR.dive, Math.min(CAR.climb, (goal - car.pos.y) * 2));
  car.pos.addScaledVector(car.vel, dt); if (down && Math.abs(car.pos.y - car.spot.y) < 0.12) { car.mode = 'wait'; car.pos.copy(car.spot); }
}
const disarm = s => { (W.ownArms || (W.ownArms = {}))[s.id] = { arms: BARE, hand: null }; s.arms = BARE; s.armsT = W.time; s.blade = false; s.hand = null; s.stowed = false; s.kit = s.kitL = null; };
function jail(me) {
  const C = W.chase, J = PLAY.jail; C.phase = 'jail'; disarm(me); /* (they keep his things) */ still(me); lowerGuard(me); if (C.car) C.car.mode = 'gone';
  me.pos.set(...J.at); me.vel.set(0, 0, 0); me.arc = null;
  // they stand outside his bars
  C.cops.forEach((s, i) => { still(s); s.cop.drag = 0; s.pos.set(J.at[0] - 9, J.at[1], J.at[2] + (i - 3.5) * 2.6); s.vel.set(0, 0, 0); });
  emit('chase', { what: 'jail', at: J.at });
}
// how fast they run now, a share of a sprint
export const copPace = () => { const C = W.chase, k = Math.min(1, Math.max(0, (W.time - (C.t0 ?? W.time)) / CHASE.hot)); return CHASE.pace[0] + (CHASE.pace[1] - CHASE.pace[0]) * k; };
export const chaseMix = (w, mix) => { const C = w.chase; mix(['run', 'caught', 'jail', 'free'].indexOf(C.phase)); mix(C.grip); mix(C.hidden); mix(C.next); for (const s of C.cops) { mix(s.cop.rope); mix(s.cop.bestT); } if (C.car) { mix(C.car.pos.x); mix(C.car.pos.y); mix(C.car.pos.z); } if (C.at) { mix(C.at.x); mix(C.at.y); mix(C.at.z); } };
