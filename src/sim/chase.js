/* The chase (createWorld's chase: true, in the Playground): the police are after the one player there. It is a phase, w.chase.phase:
     'run'     they come: a few at first and more as it goes on, faster too, and after a while their flying car over him. Each has an electric rod, swung as a sword is (the real swing: it can be blocked): one that lands
               freezes nothing, it knocks the sword out of his hand (shock) and he reels. With no sword on him their hands hold him. One or two slow him and he can tear free; three hold him fast, and held for CHASE.hold seconds he is caught.
               Three policemen with the right technique can always detain a player (the owner, 2026-12-27)
     'caught'  the whole way to the cell, in stages (w.chase.stage): 'hold' where he was caught; 'march' to the car between three of them; 'load' and 'fly' in it to the station; 'out' of it; 'walk' through the station's door and its
               lobby to his cell; 'open' its gate; 'thrown' in. He can pull against them all the way (any key): it drags them about and slows them, and at the most a rod answers. It changes nothing
     'jail'    in his cell, which he shares, behind a gate the rules keep shut. The other cells have their inmates; a guard walks the corridor. A rope on the guard and he may come in and break his hands: no rope after that
     'free'    nobody has seen him for CHASE.lose seconds: they give up, and this one ends here
   chase: 'jail' or 'hurt' makes a world that begins in the cell (hurt: already beaten, his hands broken and he on the floor): somebody caught stays caught (the page keeps that, chaseplay.js).
   They find their way on one map of the room (ways.js) and move as he does, by commands alone (mind/cop.js), but where they have a hold of him or walk the station: there the rules move them. Nothing here touches a world without a chase */
import { R, EYE, V3, dcos, dsin, KICK } from './constants.js';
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
   reach: metres, middle to middle, inside which a hand is on him. need: how many it takes to hold him fast; fewer fill the circle to `short` and no further. hold: seconds they must hold him, slip: how fast that runs out again with no hand on him;
   held: what a hand on him leaves of his speed, a tick. reel: seconds a rod's blow takes his hands, slow: seconds it slows him, by `numb` a tick. stuck: seconds with no way made after which one comes in again elsewhere.
   The fight, while he has his sword in his hand (as a crowd fights in the games that do it well: a few go in, the rest wait round him, and every blow is shown before it comes).
   turns: how many go at him with the rod at one time, at the start and after `hot` seconds. turn: seconds one has for his blow at most; it also ends when his swing is over, when he reels or is cut. rest: seconds before he may have another.
   call: metres from him inside which one can be given the turn. wind: ticks a rod is drawn back before it leaves, every swing of it (a sword's is ARC.wind): what he reads and answers */
export const CHASE = { first: 3, most: 8, every: 8, begin: 1.5, near: 40, far: 85, pace: [0.86, 1], hot: 60, see: 80, lose: 12, reach: 2.7, need: 3, short: 0.6, hold: 3, slip: 0.5, held: 0.95, reel: 0.7, slow: 0.5, numb: 0.93, stuck: 7, turns: [2, 3], turn: 4, rest: 1.2, call: 8, wind: 24 };
/* The way to the cell. limp: seconds held where he was caught. walk, inside: m/s they take him at, outside and in the station. side, in: metres from him to the one at each arm, outside and in; back: to the one behind.
   strain: how fast his pulling builds and fades, a second; pull: metres it drags him off their line; drag: the share of their pace it costs them; zap: seconds after the rod's answer in which he cannot pull.
   load: seconds from the car's door until it lifts; out: seconds getting out of it; open: seconds the gate takes; throw: [up, in] m/s he is thrown at; thrown: seconds until the gate shuts behind him. most: seconds from caught to the cell at most */
export const ARREST = { limp: 0.7, walk: 2.1, inside: 1.7, side: 0.95, in: 0.8, back: 1.35, strain: [0.6, 0.7], pull: 0.5, drag: 0.7, zap: 1.3, load: 1, out: 1.2, open: 0.9, throw: [2.2, 6.5], thrown: 0.8, most: 120 };
/* The flying car. at: seconds into the chase that it comes. ring: metres from him it circles at, over: metres over him and over what is under it. speed, climb, dive: m/s; haul: m/s with him in it. hover: metres over the ground its middle stays at, landed.
   away: metres from him it comes down. door: metres from its middle to where he is put in. rise: m/s it leaves at */
export const CAR = { at: 12, ring: 16, over: 13, speed: 32, haul: 40, climb: 26, dive: 24, hover: 1.1, away: 11, door: 2.3, rise: 14 };
// guard: m/s he walks the corridor at, angry: m/s he comes in at, grip: metres from him that he breaks his hands at, chance: of his coming in for a rope.
// The beating after it: gang: how many more he calls in (the last of them only films), run: m/s they come at, ring: metres from him they stand at, reach: metres inside which a rod reaches him, every: seconds between rods,
// wind: seconds a rod is drawn back before it lands, shove, lift: m/s a blow throws him along and up (the throw dies away in a fifth of a second), legs: the blow that takes his legs and puts him on the floor, all: seconds it goes on once all of them are in, most: seconds it lasts at most.
// mid: metres from the walls he is kept while they beat him (they stand round him: he is never in a corner). low: the share of a blow's throw that moves a man who is down. boot: once he is down, every which blow is a boot and not a rod.
// last: seconds the guard draws back the one that ends it. arc: the angle between two of them as he sees them (rad), over: metres further off they stand once he is down. film, round: metres from him the one who films walks at, from side to side behind them, and how fast (rad/s)
export const WARDEN = { pace: 1.2, angry: 3.4, grip: 1.9, chance: 0.5, gang: 3, run: 4.4, ring: 1.25, reach: 2.3, every: 0.36, wind: 0.4, shove: 3.4, lift: 1.6, legs: 4, all: 7, most: 16, mid: 2.2, low: 0.4, boot: 3, last: 0.75, film: 2.5, round: 0.9, arc: 0.85, over: 0.15 };
export const POLICE = { ...RIVAL_ARMY, name: 'Police', short: 'Police', color: 0x2f6bff }, INMATES = { ...RIVAL_ARMY, name: 'Inmates', short: 'Inmates', color: 0xff7a1a };
const _a = V3(), _b = V3(), _c = V3(), HALF = PLAY.size / 2, J = PLAY.jail, FOOT = PLAY.floor + R, GX = (J.gate[0] + J.gate[1]) / 2, HZ = (J.hall.z[0] + J.hall.z[1]) / 2, DZ = (J.door.z[0] + J.door.z[1]) / 2;
const STAGES = ['hold', 'march', 'load', 'fly', 'out', 'walk', 'open', 'thrown'], P3 = (x, z) => V3(x, FOOT, z), clamp01 = v => v < 0 ? 0 : v > 1 ? 1 : v;

export function startChase(w, mode = true) { w.chase = { mode, phase: 'run', stage: null, stT: 0, t0: null, hidden: 0, seen: false, met: false, grip: 0, on: 0, next: 0, shockT: -1, cops: [], inmates: [], n: 0, car: null, caughtT: 0, at: null, door: null, dir: V3(1, 0, 0), tug: V3(), strain: 0, zapT: -1, path: null, pi: 0, in: false, holders: [], gate: false, guard: null, angry: null, hands: true }; }
export const runner = w => { const p = w.pilots[0]; return p ? p.soldier : null; };
// whoever the rules move has no turn of his own either: they stand him closer to another than two bodies, every tick pushes the two apart, and a push off the middle is a spin nothing took away (he turned like a top)
const still = s => { s.spin.set(0, 0, 0); for (const l of [s.line, s.line2]) if (l) releaseLine(s, false, l); s.crawl = s.contact = s.absorb = s.run = s.ledge = s.kerb = s.roll = s.swing = null; s.grab = false; };
const slow = (s, k) => { s.vel.x *= k; s.vel.z *= k; };
const disarm = s => { (W.ownArms || (W.ownArms = {}))[s.id] = { arms: BARE, hand: null }; s.arms = BARE; s.armsT = W.time; s.blade = false; s.hand = null; s.stowed = false; s.kit = s.kitL = null; };
const stage = k => { const C = W.chase; C.stage = k; C.stT = W.time; emit('chase', { what: 'stage', stage: k }); };
const gate = on => { const C = W.chase; if (C.gate !== on) { C.gate = on; emit('chase', { what: 'gate', open: on }); } };
// the rules move him: to a place at so many m/s, his speed what he was moved by (so he is drawn walking). True when he is there
function walkTo(s, to, v, dt) { _a.subVectors(to, s.pos); _a.y = 0; const d = _a.length(), st = Math.min(d, v * dt); still(s); if (d > 1e-6) s.pos.addScaledVector(_a, st / d); if (st < d) s.vel.copy(_a).multiplyScalar(v / d); else s.vel.set(0, 0, 0); /* (there, he stands: a speed left on him is where the next tick puts him, past it, and he is drawn shaking and turned about) */ s.pos.y = to.y; return d <= 0.05; }

function comeIn(s) {
  // somewhere on the ground, so far from him, that he cannot see: ahead of him, when he runs
  const K = W.ways, me = runner(W); if (!K || !K.ready) return false; let best = null;
  for (let i = 0; i < 90 && best == null; i++) { const c = Math.floor(rand() * N * N); cellPos(c, _a); const ax = _a.x - me.pos.x, az = _a.z - me.pos.z, d = Math.sqrt(ax * ax + az * az); if (!(d >= CHASE.near && d <= CHASE.far && K.cost[c] < 1e6) || K.h[c] > PLAY.floor + 0.1) continue;
    if (i < 40 && me.vel.x * me.vel.x + me.vel.z * me.vel.z > 64 && (_a.x - me.pos.x) * me.vel.x + (_a.z - me.pos.z) * me.vel.z < 0) continue;
    _a.y = K.h[c] + R + 0.02; _b.copy(me.pos); _b.y += EYE; if (i < 70 && los(_b, _a)) continue; best = c; }
  if (best == null) return false;
  still(s); s.pos.copy(_a); s.vel.set(0, 0, 0); s.dormant = false; s.cop = newMind(s); faceBody(s); return true;
}
const newMind = s => ({ rope: 0, side: 1, since: 0, to: V3(), top: 0, best: 1e9, bestT: W.time, wait: 0, back: s.cop ? s.cop.back : 0, walk: null, go: false, goT: 0, restT: 0, swung: false });
const army = def => { let a = W.armies.find(x => x.name === def.name); if (!a) { a = makeArmy(W, def, W.armies.length, 1, 'sandbox'); initOrders(a); } return a; };
const enlist = (a, s) => { s.home = s.pos.clone(); a.soldiers.push(s); a.toons[0].push(s); W.soldiers.push(s); };
function recruit() {
  const C = W.chase, a = army(POLICE), s = makeSoldier(W, a, 0, a.soldiers.length); s.cop = null; if (!comeIn(s)) return false;
  // (the sword he is made with is his rod)
  enlist(a, s); C.cops.push(s); C.n++; emit('chase', { what: 'cop', id: s.id }); return true;
}
// the inmates, in their cells from the first moment: none of them thinks, the rules keep each at what he does
function populate() {
  const C = W.chase, a = army(INMATES); a.inert = true;
  for (const d of J.inmates) { const s = makeSoldier(W, a, 0, a.soldiers.length); s.pos.set(d.at[0], FOOT, d.at[1]); s.vel.set(0, 0, 0); s.dormant = false; disarm(s); s.inmate = { pose: d.pose, at: P3(d.at[0], d.at[1]), face: d.face || [0, 0, 1], off: rand() * 8 }; enlist(a, s); C.inmates.push(s); }
}
const BED = 1, tri = t => { const u = t - Math.floor(t); return u < 0.5 ? u * 4 - 1 : 3 - u * 4; };
function inmatesStep(dt) {
  for (const s of W.chase.inmates) { const m = s.inmate, c = s.ai.cmd; if (s.full) continue; c.move[0] = c.move[1] = 0; c.slash = c.fire = c.guard = c.grab = false; c.line = 0;
    let fx = m.face[0], fz = m.face[2];
    // asleep: flat on his bed (the body's own lying pose), a bed's height over the floor
    if (m.pose === 'sleep') { still(s); s.pos.set(m.at.x, FOOT + BED, m.at.z); s.vel.set(0, 0, 0); s.prone = true; fx = 1; fz = 0; } else
    if (m.pose === 'pace' && W.chase.angry) slow(s, 0); /* (he stops and looks) */ else
    if (m.pose === 'pace') { const k = tri((W.time + m.off) / 9); _b.set(m.at.x + k * 1.6, FOOT, m.at.z); const was = s.pos.x; walkTo(s, _b, 1.1, dt); fx = s.pos.x >= was ? 1 : -1; fz = 0; } else { s.pos.x = m.at.x; s.pos.z = m.at.z; slow(s, 0); c.tuck = true; }
    // while they beat him the others look up from what they do: the ones in the other cells at him, the one who shares his cell at the wall
    const C = W.chase, me = C.angry && m.pose !== 'sleep' ? runner(W) : null; m.watch = !!me; if (me) { const mine = s.pos.x < J.x[1] && s.pos.z < J.z[1]; fx = (me.pos.x - s.pos.x) * (mine ? -1 : 1); fz = (me.pos.z - s.pos.z) * (mine ? -1 : 1); }
    const l = Math.sqrt(fx * fx + fz * fz) || 1, down = m.pose === 'read' && !me ? -0.55 : 0; c.aim[0] = fx / l; c.aim[1] = down; c.aim[2] = fz / l; const n = Math.sqrt(1 + down * down); c.aim[0] /= n; c.aim[1] /= n; c.aim[2] /= n;
    const cos = -fz / l, w = Math.sqrt(Math.max(0, (1 + cos) / 2)), y = Math.sqrt(Math.max(0, (1 - cos) / 2)); c.q[0] = 0; c.q[1] = fx > 0 ? -y : y; c.q[2] = 0; c.q[3] = w; }
}
// a rod's blow (combat.freezePart sends it here): the sword out of his hand, his hands gone for a moment, a shove. It freezes nothing
export function shock(o, by) {
  const C = W.chase; if (o.full || o.cop || o.inmate || C.phase !== 'run') return false; _a.subVectors(o.pos, by.pos).setY(0); if (_a.lengthSq() < 1e-6) _a.set(1, 0, 0); _a.normalize();
  const had = !!o.blade; lowerGuard(o); if (had) knockBlade(o, _a);
  o.staggerT = Math.max(o.staggerT, W.time + CHASE.reel); o.slashCd = Math.max(o.slashCd, CHASE.reel); o.vel.addScaledVector(_a, 3); C.shockT = W.time + CHASE.slow;
  emit('chase', { what: 'shock', id: o.id, by: by.id, disarmed: had, at: o.pos.toArray() }); return false;
}
// (before the soldiers think)
export function chaseStep(dt) {
  const C = W.chase, me = runner(W); if (!me) return;
  if (C.t0 == null) { if (W.tick < 62) return; C.t0 = W.time; C.next = W.time + CHASE.begin; populate(); if (C.mode !== true) { jail(me, true); if (C.mode === 'hurt') { C.hands = false; me.noHands = true; me.fr.legs = true; me.hitT = W.time; me.prone = true; } /* (as the beating left him: on the floor, his hands gone, his legs for a while yet) */ if (C.mode === 'beat') enrage(C.guard); } }
  inmatesStep(dt); if (C.phase === 'jail') { jailStep(dt, me); return; } if (C.phase === 'free') return;
  waysStep(me.pos); if (W.ways.ready) carStep(dt, me); if (C.phase === 'caught') { taken(dt, me); return; }
  if (C.cops.length < CHASE.most && W.time >= C.next && recruit()) C.next = W.time + (C.cops.length < CHASE.first ? 0.3 : CHASE.every);
  let seen = false, on = 0; const free = isActive(me), bare = !me.blade;
  for (const s of C.cops) {
    if (s.respawns && s.respawns !== s.cop.back) { const n = s.respawns; if (comeIn(s)) s.cop.back = n; } // (up again after a cut: he comes in from somewhere else)
    if (!isActive(s) || s.dormant) continue;
    const d = s.pos.distanceTo(me.pos); if (d < CHASE.see) { _a.copy(s.pos); _a.y += EYE; if (los(_a, me.pos)) seen = true; }
    if (bare && d < CHASE.reach && W.time >= s.staggerT && W.tick >= s.stunT) on++;
    if (W.time - s.cop.bestT > CHASE.stuck && d > 25) comeIn(s);
  }
  turns(me, bare);
  if (seen) C.met = true; C.seen = seen; C.on = on; C.hidden = seen || !C.met ? 0 : C.hidden + dt; // (one has to have seen him first)
  // one or two pairs of hands slow him; three hold him where he is
  const fast = on >= CHASE.need; if (W.time < C.shockT) slow(me, CHASE.numb); if (fast) { slow(me, 0); if (me.vel.y > 0) me.vel.y = 0; } else if (on) slow(me, CHASE.held);
  C.grip = on && free ? Math.min(fast ? 1 : Math.max(C.grip, CHASE.short), C.grip + dt / CHASE.hold) : Math.max(0, C.grip - dt * CHASE.slip);
  if (C.grip >= 1) catchHim(me);
  else if (C.hidden >= CHASE.lose) { C.phase = 'free'; if (C.car) C.car.mode = 'gone'; emit('chase', { what: 'free' }); }
}
// whose turn it is to go at him with the rod (cop.js: the others wait round him). A turn is over with his swing, when he reels (a parry) or is cut, or after `turn` seconds; the nearest who has rested takes the next
function turns(me, bare) {
  const C = W.chase; let n = 0;
  for (const s of C.cops) { const m = s.cop; if (!m || !m.go) continue; if (s.arc) m.swung = true;
    if (bare || !isActive(s) || s.dormant || W.time >= m.goT || W.time < s.staggerT || (m.swung && !s.arc)) { m.go = false; m.restT = W.time + CHASE.rest; } else n++; }
  if (bare) return;
  for (const most = CHASE.turns[W.time - C.t0 >= CHASE.hot ? 1 : 0]; n < most; n++) { let best = null, bd = CHASE.call;
    for (const s of C.cops) { const m = s.cop; if (!m || m.go || !isActive(s) || s.dormant || W.time < m.restT || W.time < s.staggerT) continue; const d = s.pos.distanceTo(me.pos); if (d < bd) { bd = d; best = s; } }
    if (!best) break; const m = best.cop; m.go = true; m.swung = false; m.goT = W.time + CHASE.turn; }
}
// where the car comes down: `away` metres from him, on his own level if it can be
function landAt(me, out) {
  const K = W.ways, feet = me.pos.y - R; let bs = Infinity;
  for (let i = 0; i < 16; i++) { const a = i * Math.PI / 8, x = me.pos.x + dcos(a) * CAR.away, z = me.pos.z + dsin(a) * CAR.away; if (Math.abs(x) > HALF - 5 || Math.abs(z) > HALF - 5) continue;
    const top = Math.max(topAround(K, x, z, 1), topAround(K, (x + me.pos.x) / 2, (z + me.pos.z) / 2, 1)), sc = Math.abs(top - feet) + (top > feet + 0.5 ? 100 : 0); if (sc < bs) { bs = sc; out.set(x, Math.max(top, feet) + CAR.hover, z); } }
  if (bs === Infinity) out.set(me.pos.x, feet + CAR.hover + 6, me.pos.z); return out;
}
function catchHim(me) {
  const C = W.chase; C.phase = 'caught'; C.caughtT = W.time; still(me); lowerGuard(me); me.arc = null; me.vel.set(0, 0, 0); C.at = me.pos.clone(); C.strain = 0; C.tug.set(0, 0, 0); disarm(me); for (let i = W.blades.length - 1; i >= 0; i--) if (W.blades[i].owner === me.id) W.blades.splice(i, 1); // (they keep his things, his sword where it lay too)
  if (!C.car) C.car = { pos: V3(me.pos.x, me.pos.y + 45, me.pos.z), vel: V3(), mode: 'land', spot: V3(), cap: CAR.speed }; const car = C.car; car.mode = 'land'; car.cap = CAR.speed; landAt(me, car.spot);
  C.dir.set(car.spot.x - C.at.x, 0, car.spot.z - C.at.z).normalize(); C.door = car.spot.clone().addScaledVector(C.dir, -CAR.door); C.door.y = Math.max(C.at.y, car.spot.y - CAR.hover + R); C.path = [C.door]; C.pi = 0; C.in = false;
  // the three who have him: one at each arm, one behind
  C.holders = C.cops.filter(s => isActive(s) && !s.dormant).sort((p, q) => p.pos.distanceToSquared(me.pos) - q.pos.distanceToSquared(me.pos)).slice(0, 3); for (const s of C.holders) still(s);
  emit('chase', { what: 'caught', spot: car.spot.toArray() }); stage('hold');
}
// one the rules walk looks where they say: over the ground, his body upright (the mind's own look is three times a second, and at the man he holds)
function face(s, x, z) { const l = Math.sqrt(x * x + z * z); if (l < 1e-6) return; const c = s.ai.cmd, cos = -z / l, y = Math.sqrt(Math.max(0, (1 - cos) / 2)); c.aim[0] = x / l; c.aim[1] = 0; c.aim[2] = z / l; c.q[0] = 0; c.q[1] = x > 0 ? -y : y; c.q[2] = 0; c.q[3] = Math.sqrt(Math.max(0, (1 + cos) / 2)); }
// a place on the far side of the man they hold is reached round him and round whoever is at his arm: straight through him their bodies stop each other, and he stands in front of him all the way to the car
function round(s, to) {
  const A = W.chase.at, px = s.pos.x - A.x, pz = s.pos.z - A.z, dx = to.x - s.pos.x, dz = to.z - s.pos.z, l = dx * dx + dz * dz; if (l < 0.04) return;
  const k = clamp01(-(px * dx + pz * dz) / l), x = px + dx * k, z = pz + dz * k; if (x * x + z * z >= 0.81) return;
  const d = Math.sqrt(l), side = px * dz - pz * dx < 0 ? -1 : 1; to.x = A.x + side * dz / d * 2.2; to.z = A.z - side * dx / d * 2.2;
}
// where each of the three stands: at his arms, half a step ahead, and behind him. Once they walk, they face the way they walk
function escort(dt) {
  const C = W.chase, side = C.in ? ARREST.in : ARREST.side;
  C.holders.forEach((s, i) => { if (i < 2) _b.set(C.dir.z, 0, -C.dir.x).multiplyScalar((i ? -1 : 1) * side).add(C.at).addScaledVector(C.dir, 0.4); else _b.copy(C.at).addScaledVector(C.dir, -ARREST.back); _b.addScaledVector(C.tug, 0.5); _b.y = C.at.y; round(s, _b); walkTo(s, _b, 9, dt); if (C.stage !== 'hold') face(s, C.dir.x, C.dir.z); });
}
// caught: every stage of the way to the cell. His keys pull against them and change nothing
function taken(dt, me) {
  const C = W.chase, car = C.car, A = ARREST, t = W.time - C.stT, p = W.pilots[0], c = p && p.cmd; if (C.stage !== 'thrown') { me.stunT = W.tick + 3; still(me); }
  const pulls = !!c && W.time >= C.zapT && (Math.abs(c.move[0]) + Math.abs(c.move[1]) > 0.3 || c.slash || c.charge > 0 || !!c.push || !!c.line || c.grab || c.guard);
  C.strain = W.time < C.zapT ? Math.max(0, C.strain - 3 * dt) : clamp01(C.strain + (pulls ? A.strain[0] : -A.strain[1]) * dt);
  if (C.strain >= 1 && (C.stage === 'march' || C.stage === 'walk' || C.stage === 'hold')) { C.zapT = W.time + A.zap; emit('chase', { what: 'zap', by: C.holders[2] ? C.holders[2].id : -1 }); } // (the rod, from the one behind)
  // where his pulling drags him: the way his keys go, as he looks
  if (c && pulls) { _a.set(me.aim.x, 0, me.aim.z); const l = _a.length() || 1; _a.divideScalar(l); _c.set(-_a.z, 0, _a.x); const mx = c.move[0], my = Math.abs(c.move[0]) + Math.abs(c.move[1]) > 0.3 ? c.move[1] : -1; _a.multiplyScalar(my).addScaledVector(_c, mx); if (_a.lengthSq() > 1) _a.normalize(); } else _a.set(0, 0, 0);
  C.tug.lerp(_a.multiplyScalar(A.pull * C.strain), Math.min(1, 6 * dt));
  if (W.time - C.caughtT > A.most) return jail(me, true);
  const along = v => { const to = C.path[C.pi]; _a.subVectors(to, C.at); _a.y = 0; const d = _a.length(), st = Math.min(d, v * (1 - A.drag * C.strain) * dt); if (d > 1e-6) { C.at.addScaledVector(_a, st / d); me.vel.copy(_a).multiplyScalar(st / d / dt); C.dir.lerp(_a.divideScalar(d), Math.min(1, 5 * dt)).normalize(); } C.at.y = to.y; if (d <= 0.05) { C.pi++; return C.pi >= C.path.length; } return false; };
  const k = C.stage;
  if (k === 'hold') { me.vel.set(0, 0, 0); if (t > A.limp) stage('march'); }
  else if (k === 'march') { if (C.pi >= C.path.length || along(A.walk)) { C.pi = C.path.length; me.vel.set(0, 0, 0); if (car.mode === 'wait') { for (const s of C.holders) { still(s); s.dormant = true; } emit('chase', { what: 'board' }); stage('load'); } } }
  else if (k === 'load') { C.at.copy(car.pos); C.at.y += 0.7; me.vel.set(0, 0, 0); if (t > A.load) { car.spot.set(J.pad[0], PLAY.floor + CAR.hover, J.pad[1]); car.mode = 'land'; car.cap = CAR.haul; stage('fly'); } }
  else if (k === 'fly') { C.at.copy(car.pos); C.at.y += 0.7; me.vel.copy(car.vel); if (car.mode === 'wait') {
    // out of it on the station's side, and the way in: the door, the lobby, the corridor, his gate
    C.dir.set(1, 0, 0); C.at.set(car.pos.x + CAR.door, FOOT, car.pos.z); C.path = [P3(PLAY.east.x - 2.2, DZ), P3(GX, DZ), P3(GX, HZ + 0.3)]; C.pi = 0; C.in = false;
    C.holders.forEach((s, i) => { s.dormant = false; s.pos.set(C.at.x + (i < 2 ? 0.4 : -ARREST.back), FOOT, C.at.z + (i < 2 ? (i ? 1 : -1) * A.side : 0)); s.vel.set(0, 0, 0); }); stage('out'); } }
  else if (k === 'out') { me.vel.set(0, 0, 0); if (t > A.out) stage('walk'); }
  else if (k === 'walk') { C.in = C.pi > 0; if (along(C.in ? A.inside : A.walk)) { me.vel.set(0, 0, 0); C.dir.set(0, 0, -1); gate(true); stage('open'); } }
  else if (k === 'open') { C.dir.set(0, 0, -1); me.vel.set(0, 0, 0); if (t > A.open) { me.pos.set(GX, FOOT, J.z[1] + 0.9); me.vel.set(0, A.throw[0], -A.throw[1]); me.stunT = W.tick + Math.round(A.thrown * 60); disarm(me); emit('chase', { what: 'thrown' }); stage('thrown'); } }
  else if (k === 'thrown') { if (t > A.thrown) jail(me, false); return; }
  me.pos.copy(C.at).add(C.tug); if (k === 'load' || k === 'fly') return; escort(dt);
}
// the car, a tick: over him while he runs, down to its place, and up again. It goes over what stands in its way, never through
function carStep(dt, me) {
  const C = W.chase, K = W.ways; let car = C.car;
  if (!car) { if (C.phase !== 'run' || W.time - C.t0 < CAR.at) return; car = C.car = { pos: V3(Math.max(-HALF, Math.min(HALF, me.pos.x + 80)), PLAY.floor + 125, Math.max(-HALF, Math.min(HALF, me.pos.z + 60))), vel: V3(), mode: 'follow', spot: V3(), cap: CAR.speed }; emit('chase', { what: 'car' }); }
  if (car.mode === 'gone' || car.mode === 'wait') { car.vel.set(0, 0, 0); return; }
  if (car.mode === 'lift') { car.vel.set(0, Math.min(CAR.rise, car.vel.y + 12 * dt), 0); car.pos.y += car.vel.y * dt; if (car.pos.y > PLAY.floor + 130) car.mode = 'gone'; return; }
  let tx = car.spot.x, tz = car.spot.z; const follow = car.mode === 'follow'; if (follow) { const a = W.time * 0.25; tx = me.pos.x + dcos(a) * CAR.ring; tz = me.pos.z + dsin(a) * CAR.ring; }
  const dx = tx - car.pos.x, dz = tz - car.pos.z, d = Math.sqrt(dx * dx + dz * dz), want = Math.min(car.cap, d * 1.5), down = !follow && d < 1.5;
  const need = Math.max(topAround(K, car.pos.x, car.pos.z, 4), topAround(K, car.pos.x + car.vel.x * 0.8, car.pos.z + car.vel.z * 0.8, 4)) + (follow ? CAR.over : 3);
  const goal = down ? car.spot.y : Math.max(need, follow ? me.pos.y + CAR.over : car.spot.y), low = !down && car.pos.y < need - 1.5, k = Math.min(1, 3 * dt); // (low: it climbs before it goes on)
  car.vel.x += ((low || d < 1e-3 ? 0 : dx / d * want) - car.vel.x) * k; car.vel.z += ((low || d < 1e-3 ? 0 : dz / d * want) - car.vel.z) * k; car.vel.y = Math.max(-CAR.dive, Math.min(CAR.climb, (goal - car.pos.y) * 2));
  car.pos.addScaledVector(car.vel, dt); if (down && Math.abs(car.pos.y - car.spot.y) < 0.12) { car.mode = 'wait'; car.pos.copy(car.spot); }
}
// a policeman who was not there (a world that begins in the cell)
function post(x, z) { const C = W.chase, a = army(POLICE), s = makeSoldier(W, a, 0, a.soldiers.length); s.cop = null; s.pos.set(x, FOOT, z); s.vel.set(0, 0, 0); s.dormant = false; s.cop = newMind(s); enlist(a, s); C.cops.push(s); C.n++; return s; }
// the cell. put: he is set in it (a world that begins there, or the way took too long); else he was thrown in and is there
function jail(me, put) {
  const C = W.chase; C.phase = 'jail'; C.stage = null; disarm(me); /* (they keep his things) */ lowerGuard(me); me.arc = null; gate(false); if (C.car && C.car.mode !== 'gone') C.car.mode = 'lift'; C.strain = 0; C.tug.set(0, 0, 0);
  if (put) { still(me); me.pos.set(...J.at); me.vel.set(0, 0, 0); }
  // one of them walks the corridor from now on; the two others go back to the lobby; the rest are gone
  const g = C.holders[2] || C.holders[0] || post(GX + 4, HZ); C.guard = g; g.dormant = false; if (put) g.pos.set(GX + 4, FOOT, HZ); g.cop.walk = { to: P3(J.hall.x[1] - 2.5, HZ), v: WARDEN.pace, turn: 1 };
  C.cops.forEach((s, i) => { if (s === g) return; still(s); s.vel.set(0, 0, 0); const h = C.holders.indexOf(s); if (h < 0 || put) { s.dormant = true; s.cop.walk = null; return; } s.cop.walk = { to: P3(J.lobby.x[0] + 2 + h * 2.2, J.lobby.z[1] - 2.5), via: P3(GX, DZ), v: ARREST.inside }; });
  emit('chase', { what: 'jail', at: J.at, put });
}
// the guard has had enough: the gate opens, he comes in, and he calls more of them in (the ones in the lobby, and as many again as are missing). The last of them films it
function enrage(g) {
  const C = W.chase; if (C.angry || !g) return; C.angry = 'in'; C.allIn = false; C.due = null; C.turn = 0; gate(true);
  C.gang = C.cops.filter(s => s !== g && s.cop && !s.dormant && !s.full).slice(0, WARDEN.gang); while (C.gang.length < WARDEN.gang) C.gang.push(post(J.lobby.x[0] + 2 + C.gang.length * 2.2, J.lobby.z[1] - 2.5));
  for (const s of C.gang) { s.cop.walk = { gang: true }; s.cop.leg = 0; s.cop.beat = s.cop.film = false; } C.filmer = C.gang[C.gang.length - 1];
  emit('chase', { what: 'angry', id: g.id, gang: C.gang.map(s => s.id), film: C.filmer.id });
}
// the called, a tick: through the station's door, down the corridor, in at the gate, and then round him (beat) or just inside; the one who films stands by the gate. True when every one of them is in the cell
function gangStep(dt, me, beat) {
  const C = W.chase; let n = 0;
  C.gang.forEach((s, i) => { const m = s.cop; if (m.leg < 3) { _b.set(GX + (m.leg < 2 ? (i - 1) * 0.6 : 0), FOOT, m.leg === 0 ? DZ : m.leg === 1 ? HZ : J.z[1] - 1.3); walkTo(s, _b, WARDEN.run, dt); _b.sub(s.pos); if (_b.x * _b.x + _b.z * _b.z < 0.36) m.leg++; return; } n++; /* (near enough is there: they shoulder each other at a door) */
    if (s === C.filmer) { m.film = true; if (beat) { const a = 1.5708 + WARDEN.arc * 1.3 * dsin(W.time * WARDEN.round); _b.set(Math.max(J.x[0] + 0.45, Math.min(J.x[1] - 0.45, me.pos.x + dcos(a) * WARDEN.film)), FOOT, Math.max(J.z[0] + 2, Math.min(J.z[1] - 0.45, me.pos.z + dsin(a) * WARDEN.film))); walkTo(s, _b, 1.3, dt); /* (behind the ones who beat him he walks from side to side for the better picture) */ } else walkTo(s, _b.set(GX + 0.9, FOOT, J.z[1] - 0.9), WARDEN.run, dt); } else if (beat) beatSpot(s, i + 1, me, dt); else walkTo(s, _b.set(GX - 0.9 + i * 0.9, FOOT, J.z[1] - 1.6), WARDEN.run, dt); });
  return n === C.gang.length;
}
// his place over the beaten man, inside the cell: they stand in an arc between him and the gate they came in by, the guard in the middle, and a step further off once he is on the floor at their feet
function beatSpot(s, i, me, dt) { const a = 1.5708 + (i === 1 ? -1 : i === 2 ? 1 : 0) * WARDEN.arc, r = WARDEN.ring + (me.prone ? WARDEN.over : 0); _c.set(Math.max(J.x[0] + 0.45, Math.min(J.x[1] - 0.45, me.pos.x + dcos(a) * r)), FOOT, Math.max(J.z[0] + 1.9, Math.min(J.z[1] - 0.45, me.pos.z + dsin(a) * r))); walkTo(s, _c, WARDEN.run, dt); s.cop.beat = true; } /* (clear of the beds along the back wall) */
// a rod comes down on him (how: 'rod', a 'boot' once he is down, the 'last' one): thrown along it and up, his hands and feet gone for a moment; one of them takes his legs, and he is on the floor from then on
function blow(me, by, how = 'rod') {
  const C = W.chase; _a.subVectors(me.pos, by.pos).setY(0); if (_a.lengthSq() < 1e-6) _a.set(1, 0, 0); _a.normalize(); C.blows = (C.blows || 0) + 1; const legs = C.blows === WARDEN.legs && !me.fr.legs;
  (C.fling || (C.fling = V3())).addScaledVector(_a, WARDEN.shove * (me.prone ? WARDEN.low : 1)); if (!me.prone) me.vel.y += WARDEN.lift; me.stunT = Math.max(me.stunT, W.tick + 50); me.staggerT = Math.max(me.staggerT, W.time + 1); me.hitT = W.time; if (legs) { me.fr.legs = true; me.prone = true; }
  emit('chase', { what: 'blow', by: by.id, n: C.blows, legs, how, down: !!me.prone, at: me.pos.toArray() });
}
// in the cell: the gate keeps him, the guard walks, and a rope on the guard has its answer
function jailStep(dt, me) {
  const C = W.chase, g = C.guard, most = J.z[1] - R; if (me.pos.z > most) { me.pos.z = most; if (me.vel.z > 0) me.vel.z = 0; }
  for (const s of C.cops) { const w = s.cop && s.cop.walk; if (!w || s === g || s.dormant || w.gang) continue; if (w.via) { if (walkTo(s, w.via, w.v, dt)) w.via = null; } else if (walkTo(s, w.to, w.v, dt)) s.cop.walk = { to: w.to, v: 0 }; }
  if (!g || g.full) return; const w = g.cop.walk;
  for (const l of [me.line, me.line2]) if (l && l.body && l.body.cop) { const hit = l.body; releaseLine(me, false, l); if (hit === g && !C.angry && C.hands) { if (rand() < WARDEN.chance) enrage(g); else emit('chase', { what: 'warn', id: g.id }); } }
  if (C.angry === 'in') {
    // to the gate, through it, and to him; the ones he called come running behind him
    gangStep(dt, me, false);
    const inside = g.pos.z < J.z[1] - 0.2, atGate = Math.abs(g.pos.x - GX) < 0.15; if (!inside && !atGate) walkTo(g, _b.set(GX, FOOT, HZ), WARDEN.angry, dt); else if (!inside) walkTo(g, _b.set(GX, FOOT, J.z[1] - 1.3), WARDEN.angry, dt); else { _b.copy(me.pos); _b.y = FOOT; walkTo(g, _b, WARDEN.angry, dt); }
    if (g.pos.distanceTo(me.pos) < WARDEN.grip) { C.hands = false; me.noHands = true; still(me); me.staggerT = Math.max(me.staggerT, W.time + 1.2); me.stunT = W.tick + 45; C.angry = 'beat'; C.endT = W.time + WARDEN.most; C.nextBlow = W.time + WARDEN.every; C.fin = false; g.cop.beat = true; g.cop.swing = W.tick; emit('chase', { what: 'hands', by: g.id }); }
  } else if (C.angry === 'beat') {
    // the beating: the guard and the ones he called stand round him and their rods come down by turns; one of them only films. He is thrown about the cell and cannot leave it
    const all = gangStep(dt, me, true); beatSpot(g, 0, me, dt); if (all && !C.allIn) { C.allIn = true; C.endT = Math.min(C.endT, W.time + WARDEN.all); }
    if (C.due && W.time >= C.due.t) { const d = C.due; C.due = null; blow(me, d.by, d.how); if (d.how === 'last') { C.angry = 'out'; for (const s of [g, ...C.gang]) { s.cop.beat = false; s.cop.leg = 0; } emit('chase', { what: 'left' }); return; } }
    if (!C.due && W.time >= C.nextBlow) { const l = [g, ...C.gang].filter(s => s !== C.filmer && s.pos.distanceTo(me.pos) < WARDEN.reach); if (l.length) { const b = l[C.turn++ % l.length], boot = !!me.prone && C.turn % WARDEN.boot === 0; if (boot) b.cop.boot = W.tick; else b.cop.swing = W.tick; C.due = { t: W.time + (boot ? KICK.windup[0] : WARDEN.wind), by: b, how: boot ? 'boot' : 'rod' }; } C.nextBlow = W.time + WARDEN.every; }
    /* (a stunned man on his feet stands where he is: a blow's throw is the rules' own, and dies away) */
    if (C.fling) { me.pos.x += C.fling.x * dt; me.pos.z += C.fling.z * dt; C.fling.multiplyScalar(Math.max(0, 1 - 5 * dt)); }
    me.pos.x = Math.max(J.x[0] + WARDEN.mid, Math.min(J.x[1] - WARDEN.mid, me.pos.x)); me.pos.z = Math.max(J.z[0] + WARDEN.mid + 0.4, Math.min(J.z[1] - WARDEN.mid, me.pos.z));
    /* the end of it: the guard's own, drawn back long, and they go */
    if (W.time >= C.endT && !C.fin) { C.fin = true; g.cop.swing = W.tick; C.due = { t: W.time + WARDEN.last, by: g, how: 'last' }; }
  } else if (C.angry === 'out') {
    // out again, the one who films last, and the gate shuts behind them; the called go back to the lobby
    let inside = false; [g, ...C.gang].forEach((s, i) => { if (s === C.filmer && [g, ...C.gang].some(o => o !== s && o.pos.z < J.z[1] - 0.4)) { inside = true; return; } if (!s.cop.leg) { walkTo(s, _b.set(GX, FOOT, J.z[1] - 1.3), WARDEN.angry, dt); _b.sub(s.pos); if (_b.x * _b.x + _b.z * _b.z < 0.36) s.cop.leg = 1; } else walkTo(s, _b.set(GX + i * 1.1, FOOT, HZ), WARDEN.angry, dt); if (s.pos.z < J.z[1] + 0.6) inside = true; });
    if (!inside) { C.angry = null; gate(false); C.gang.forEach((s, i) => { s.cop.film = false; s.cop.walk = { to: P3(J.lobby.x[0] + 2 + i * 2.2, J.lobby.z[1] - 2.5), via: P3(GX, DZ), v: ARREST.inside }; }); C.gang = []; C.filmer = null; }
  }
  else if (walkTo(g, w.to, w.v, dt)) { w.turn = -w.turn; w.to.x = w.turn > 0 ? J.hall.x[1] - 2.5 : J.hall.x[0] + 2; }
}
// how fast they run now, a share of a sprint
export const copPace = () => { const C = W.chase, k = Math.min(1, Math.max(0, (W.time - (C.t0 ?? W.time)) / CHASE.hot)); return CHASE.pace[0] + (CHASE.pace[1] - CHASE.pace[0]) * k; };
export const chaseMix = (w, mix) => { const C = w.chase; mix(['run', 'caught', 'jail', 'free'].indexOf(C.phase)); mix(STAGES.indexOf(C.stage)); mix(C.grip); mix(C.hidden); mix(C.next); mix(C.strain); mix(C.gate ? 1 : 0); mix(C.hands ? 1 : 0); mix(C.blows | 0); { const p = w.pilots[0], me = p && p.soldier; mix(me && me.prone ? 1 : 0); } if (C.fling) { mix(C.fling.x); mix(C.fling.z); } mix(['in', 'beat', 'out'].indexOf(C.angry)); for (const s of C.cops) { mix(s.cop.rope); mix(s.cop.bestT); mix(s.cop.go ? 1 : 0); } if (C.car) { mix(C.car.pos.x); mix(C.car.pos.y); mix(C.car.pos.z); } if (C.at) { mix(C.at.x); mix(C.at.y); mix(C.at.z); } };
