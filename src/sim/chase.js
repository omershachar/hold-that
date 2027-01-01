/* The chase (createWorld's chase: true, in the Playground): the police are after the one player there. It is a phase, w.chase.phase:
     'run'     they come: a few at first and more as it goes on, faster too, and after a while their flying car over him. Each has an electric rod, swung as a sword is (the real swing: it can be blocked): one that lands
               freezes nothing, it knocks the sword out of his hand (shock) and he reels. With no sword on him their hands hold him. One or two slow him and he can tear free; three hold him fast, and held for CHASE.hold seconds he is caught.
               Three policemen with the right technique can always detain a player (the owner, 2026-12-27)
     'caught'  the whole way to the cell, in stages (w.chase.stage): 'slam', he is tackled; 'pin', held on the floor, beaten, looked in the eye and cuffed; 'haul', up on his feet; 'march' to the car between three of them, hit as he goes; 'beat' against the car; 'load' and 'fly' in it to the station; 'out' of it; 'walk' through the station's door and its
               lobby to his cell; 'open' its gate; 'thrown' in. He can pull against them all the way (any key): it drags them about and slows them, and on the way to the car it may tear him loose: he runs again, in cuffs, with no rope and no weapon, and one of them is enough to bring him down again. In the station a rod answers
     'jail'    in his cell, which he shares, behind a gate the rules keep shut. The other cells have their inmates; a guard walks the corridor. A rope on the guard and he may come in and break his hands: no rope after that
     'free'    nobody has seen him for CHASE.lose seconds: they give up, and this one ends here
   In a city at peace (chase: 'calm', or any chase in a world that has games too: C.calm) it begins in 'free' and comes back to it: two of them stand by the station's door, and nobody is after him until he hits one (hitCop). Then it is all of the above, the same policemen again, and out of the cell he is in the same city
   chase: 'jail' or 'hurt' makes a world that begins in the cell (hurt: already beaten, his hands broken and he on the floor): somebody caught stays caught (the page keeps that, chaseplay.js).
   They find their way on one map of the room (ways.js) and move as he does, by commands alone (mind/cop.js), but where they have a hold of him or walk the station: there the rules move them. Nothing here touches a world without a chase */
import { R, EYE, V3, dcos, dsin, KICK, HX } from './constants.js';
import { W, emit, rand } from './ctx.js';
import { makeArmy, makeSoldier } from './world.js';
import { RIVAL_ARMY } from './battles.js';
import { BARE, issueLoadout } from './weapons.js';
import { faceBody, initOrders } from './ai.js';
import { isActive, lowerGuard } from './combat.js';
import { keepIn } from './brink.js';
import { los, rayEnv } from './physics.js';
import { releaseLine } from './line.js';
import { knockBlade } from './blade.js';
import { PLAY } from './playground.js';
import { getOut } from './car.js';
import { standUp } from './seat.js';
import { beatPlace, beatOn, onStreet, scare, PEOPLE, EYES } from './people.js';
import { waysStep, cellAt, cellPos, topAround, N } from './ways.js';

/* first, most, every: how many come at once, how many there are at most, and seconds between one more. begin: seconds before the first are there. near, far: metres over the ground from him that one comes in at, out of his sight.
   pace: the share of a sprint they run at, at the start and after `hot` seconds; tired: the same where the one they are after runs out of breath (run.js, breathe). see: metres one sees him from. lose: seconds unseen until he is free.
   reach: metres, middle to middle, inside which a hand is on him. need: how many it takes to hold him fast; fewer fill the circle to `short` and no further. hold: seconds they must hold him, slip: how fast that runs out again with no hand on him;
   held: what a hand on him leaves of his speed, a tick. reel: seconds a rod's blow takes his hands, slow: seconds it slows him, by `numb` a tick. stuck: seconds with no way made after which one comes in again elsewhere. asked: [near, far] for one a player asked for (chaseMore).
   The fight, while he has his sword in his hand (as a crowd fights in the games that do it well: a few go in, the rest wait round him, and every blow is shown before it comes).
   turns: how many go at him with the rod at one time, at the start and after `hot` seconds. turn: seconds one has for his blow at most; it also ends when his swing is over, when he reels or is cut. rest: seconds before he may have another.
   call: metres from him inside which one can be given the turn. wind: ticks a rod is drawn back before it leaves, every swing of it (a sword's is ARC.wind): what he reads and answers */
export const CHASE = { first: 3, most: 8, every: 8, begin: 1.5, near: 40, far: 85, pace: [0.86, 1], tired: [0.72, 0.86], hot: 60, see: 80, lose: 12, reach: 2.7, need: 3, short: 0.6, hold: 3, slip: 0.5, held: 0.95, reel: 0.7, slow: 0.5, numb: 0.93, stuck: 7, asked: [14, 32], turns: [2, 3], turn: 4, rest: 1.2, call: 8, wind: 24 };
/* How they take him down, before the way to the cell. slam: seconds from the tackle to lying still, dash: m/s he is thrown along the ground at. pin: seconds they have him on the floor the first time, and again: when he had got away. haul: seconds until he is on his feet.
   blow: seconds between the blows on him as they walk him, knock: what one takes off his pulling, car: seconds they beat him against the car, and every: between those.
   loose: how fast his pulling builds, a second; less by tired each time he has broken away. Full, he is out of their hands: in cuffs (no rope, no weapon), with stun seconds before those who had him are on their feet and grace seconds in which no hand holds. After that one pair of hands has him, in grab seconds. fling: metres round him in which they are thrown off, and how fast, away and up (m/s). down: seconds until they get up from the ground */
export const TAKE = { slam: 0.75, dash: 5.5, pin: 3.9, again: 2.3, haul: 0.9, blow: 1.5, knock: 0.22, car: 1.7, every: 0.5, loose: 0.75, tired: 0.8, stun: 2.2, grace: 1.2, grab: 0.25, fling: [3.2, 7, 4], down: 1.6 };
/* The way to the cell. limp: seconds held where he was caught. walk, inside: m/s they take him at, outside and in the station. side, in: metres from him to the one at each arm, outside and in; back: to the one behind.
   strain: how fast his pulling builds and fades, a second; pull: metres it drags him off their line; drag: the share of their pace it costs them; zap: seconds after the rod's answer in which he cannot pull.
   load: seconds from the car's door until it lifts; out: seconds getting out of it; open: seconds the gate takes; throw: [up, in] m/s he is thrown at; thrown: seconds until the gate shuts behind him. most: seconds from caught to the cell at most */
export const ARREST = { limp: 0.7, walk: 2.5, inside: 1.7, side: 0.95, in: 0.8, back: 1.35, strain: [0.6, 0.7], pull: 0.5, drag: 0.7, zap: 1.3, load: 1, out: 1.2, open: 0.9, throw: [2.2, 6.5], thrown: 0.8, most: 120 };
/* The flying car. at: seconds into the chase that it comes. ring: metres from him it circles at, over: metres over him and over what is under it. speed, climb, dive: m/s; haul: m/s with him in it. hover: metres over the ground its middle stays at, landed.
   away: metres from him it comes down. door: metres from its middle to where he is put in. rise: m/s it leaves at */
export const CAR = { at: 12, ring: 16, over: 13, speed: 32, haul: 40, climb: 26, dive: 24, hover: 1.1, away: 11, door: 2.3, rise: 14 };
// guard: m/s he walks the corridor at, angry: m/s he comes in at, grip: metres from him that he breaks his hands at, chance: of his coming in for a rope.
// The beating after it: gang: how many more he calls in (the last of them only films), run: m/s they come at, ring: metres from him they stand at, reach: metres inside which a rod reaches him, every: seconds between rods,
// wind: seconds a rod is drawn back before it lands, shove, lift: m/s a blow throws him along and up (the throw dies away in a fifth of a second), legs: the blow that takes his legs and puts him on the floor, all: seconds it goes on once all of them are in, most: seconds it lasts at most.
// mid: metres from the walls he is kept while they beat him (they stand round him: he is never in a corner). low: the share of a blow's throw that moves a man who is down. boot: once he is down, every which blow is a boot and not a rod.
// last: seconds the guard draws back the one that ends it. arc: the angle between two of them as he sees them (rad), over: metres further off they stand once he is down. film, round: metres from him the one who films walks at, from side to side behind them, and how fast (rad/s)
/* The way out of the cell (a world made with `rough`): he says he is sorry, SORRY.lines sentences, one a press of Use (C.sorry counts them). At the first the guard comes to the gate; after the last he agrees with him, opens, takes hold of him, walks him out the way he was brought in and throws him into the street. A free man: his weapons and his hands are his again.
   gap: seconds a sentence takes. nod: from the last one to the guard's answer, yes: from that to the gate. grip: metres from him the guard takes hold, stuck: seconds after which he does it from the gateway. pace: m/s. back: metres the guard is behind him. out: metres he flies, how high, and in how many seconds. down: seconds he lies there before he is on his feet */
export const SORRY = { lines: 3, gap: 0.9, nod: 1.2, yes: 1.4, grip: 1.15, stuck: 1.5, pace: 3.4, back: 0.85, out: [5.5, 0.9, 0.7], down: 1.3 };
export const WARDEN = { pace: 1.2, angry: 3.4, grip: 1.9, chance: 0.5, gang: 3, run: 4.4, ring: 1.25, reach: 2.3, every: 0.36, wind: 0.4, shove: 3.4, lift: 1.6, legs: 4, step: [0.22, 0.3], stoop: [5, 2.1], all: 7, most: 16, mid: 2.2, low: 0.4, boot: 3, last: 0.75, film: 2.5, round: 0.9, arc: 0.85, over: 0.15 };
export const POLICE = { ...RIVAL_ARMY, name: 'Police', short: 'Police', color: 0x2f6bff }, INMATES = { ...RIVAL_ARMY, name: 'Inmates', short: 'Inmates', color: 0xff7a1a };
const _a = V3(), _b = V3(), _c = V3(), J = PLAY.jail, FOOT = PLAY.floor + R, GX = (J.gate[0] + J.gate[1]) / 2, HZ = (J.hall.z[0] + J.hall.z[1]) / 2, DZ = (J.door.z[0] + J.door.z[1]) / 2;
const STAGES = ['slam', 'pin', 'haul', 'beat', 'hold', 'march', 'load', 'fly', 'out', 'walk', 'open', 'thrown'], P3 = (x, z) => V3(x, FOOT, z), clamp01 = v => v < 0 ? 0 : v > 1 ? 1 : v;

/* Two or more players in one chase (men: one entry a pilot, null when he is alone). Each has his own circle, his own rod's blow and his own cuffs: held long enough by three he is cuffed where he stands, and the police go after whoever is left.
   A friend beside him for PAIR.cut seconds has him out of them, with a sword in his hand again and PAIR.grace seconds in which no hand is laid on him. All of them cuffed: lost ('lost'). Free: nobody has seen any of them for CHASE.lose seconds, with nobody in cuffs. There is no way to the cell
   In a city at peace (C.calm) each is wanted for what he did himself (wanted), and there is a way to the cell: the police are after the wanted ones only, the first they hold long enough (C.who) goes the whole way of one player alone, while nobody is after the others; out of it, they come for the next one who is wanted.
   A friend beside him before he is in the car, or while he runs on in his cuffs (tied), works at them just the same, and is wanted for it. Nobody shares a cell: one is taken at a time
   near: metres from him a friend works at the cuffs. keep: a policeman changes the man he is after only for one this share as near. aside: metres from the middle of the cell's gate that a friend who walks into the cell is put */
export const PAIR = { cut: 1.6, near: 2.4, grace: 3, keep: 0.7, aside: 1.2 };
export function startChase(w, mode = true, pilots = 1, games = false) { const calm = mode === 'calm'; w.chase = { calm: calm || !!games, posts: [null, null], men: pilots > 1 ? Array.from({ length: pilots }, () => ({ grip: 0, on: 0, shockT: -1, cuffed: false, cut: 0, graceT: -1, at: null, wanted: false, tied: false })) : null, who: 0, mode, phase: calm ? 'free' : 'run', stage: null, stT: 0, t0: null, hidden: 0, seen: false, met: false, grip: 0, on: 0, next: 0, shockT: -1, cops: [], inmates: [], n: 0, car: null, caughtT: 0, at: null, door: null, dir: V3(1, 0, 0), tug: V3(), strain: 0, zapT: -1, path: null, pi: 0, in: false, holders: [], gate: false, guard: null, angry: null, hands: true }; }
// the one the chase is about: the first player, or of several in a city at peace the one they have, or had last
export const runner = w => { const p = w.pilots[w.chase ? w.chase.who : 0]; return p ? p.soldier : null; };
// is this player in their hands, or in the cell?
export const inHands = s => { const C = W.chase; return !!C && (C.phase === 'caught' || C.phase === 'jail') && (!C.men || runner(W) === s); };
// two or more in a city at peace: each wanted by himself
const apart = () => { const C = W.chase; return !!C.men && C.calm; }, players = me => W.chase.men ? W.pilots.map(p => p.soldier).filter(s => s && !s.gone) : [me];
const manOf = i => { const p = W.pilots[i]; return p ? p.soldier : null; };
// the one a policeman is after: the only one there is, or of several the one pairStep gave him
export const quarry = s => { const C = W.chase; return C && C.men && s.cop && !(C.calm && C.phase !== 'run') ? manOf(s.cop.who | 0) || runner(W) : runner(W); };
// whoever the rules move has no turn of his own either: they stand him closer to another than two bodies, every tick pushes the two apart, and a push off the middle is a spin nothing took away (he turned like a top)
const still = s => { s.spin.set(0, 0, 0); for (const l of [s.line, s.line2]) if (l) releaseLine(s, false, l); s.crawl = s.contact = s.absorb = s.run = s.ledge = s.kerb = s.roll = s.swing = null; s.grab = false; };
const slow = (s, k) => { s.vel.x *= k; s.vel.z *= k; };
const disarm = s => { (W.ownArms || (W.ownArms = {}))[s.id] = { arms: BARE, hand: null }; s.arms = BARE; s.armsT = W.time; s.blade = false; s.hand = null; s.stowed = false; s.kit = s.kitL = null; };
const stage = k => { const C = W.chase; C.stage = k; C.stT = W.time; emit('chase', { what: 'stage', stage: k }); };
const gate = on => { const C = W.chase; if (C.gate !== on) { C.gate = on; emit('chase', { what: 'gate', open: on }); } };
// the rules move him: to a place at so many m/s, his speed what he was moved by (so he is drawn walking). True when he is there
function walkTo(s, to, v, dt) { _a.subVectors(to, s.pos); _a.y = 0; const d = _a.length(), st = Math.min(d, v * dt); still(s); if (d > 1e-6) s.pos.addScaledVector(_a, st / d); if (st < d) s.vel.copy(_a).multiplyScalar(v / d); else s.vel.set(0, 0, 0); /* (there, he stands: a speed left on him is where the next tick puts him, past it, and he is drawn shaking and turned about) */ s.pos.y = to.y; keepIn(s.pos, R); return d <= 0.05; }

// any square of the room; in one much wider than he can be chased across, any within 130 m of him
function anyCell(p) { if (N <= 128) return Math.floor(rand() * N * N); _a.set(p.x + (rand() * 2 - 1) * 130, 0, p.z + (rand() * 2 - 1) * 130); return cellAt(_a); }
// near: one asked for (chaseMore) comes in close, and may be seen to
function comeIn(s, near = false) {
  // somewhere on the ground, so far from him, that he cannot see: ahead of him, when he runs
  const K = W.ways, me = quarry(s); if (!K || !K.ready) return false; let best = null;
  for (let i = 0; i < 90 && best == null; i++) { const c = anyCell(me.pos); cellPos(c, _a); const ax = _a.x - me.pos.x, az = _a.z - me.pos.z, d = Math.sqrt(ax * ax + az * az); if (!(d >= (near ? CHASE.asked[0] : CHASE.near) && d <= (near ? CHASE.asked[1] : CHASE.far) && K.cost[c] < 1e6) || K.h[c] > PLAY.floor + 0.1) continue;
    if (i < 40 && me.vel.x * me.vel.x + me.vel.z * me.vel.z > 64 && (_a.x - me.pos.x) * me.vel.x + (_a.z - me.pos.z) * me.vel.z < 0) continue;
    if (!near && W.chase.men && W.pilots.some(p => { if (!p.soldier) return false; const x = p.soldier.pos.x - _a.x, z = p.soldier.pos.z - _a.z; return x * x + z * z < CHASE.near * CHASE.near; })) continue; _a.y = K.h[c] + R + 0.02; _b.copy(me.pos); _b.y += EYE; if (!near && i < 70 && los(_b, _a)) continue; best = c; }
  if (best == null) return false;
  still(s); s.pos.copy(_a); s.vel.set(0, 0, 0); s.dormant = false; s.cop = newMind(s); faceBody(s); return true;
}
const newMind = s => ({ rope: 0, side: 1, since: 0, to: V3(), top: 0, best: 1e9, bestT: W.time, wait: 0, back: s.cop ? s.cop.back : 0, who: s.cop ? s.cop.who : 0, walk: null, go: false, goT: 0, restT: 0, swung: false });
const army = def => { let a = W.armies.find(x => x.name === def.name); if (!a) { a = makeArmy(W, def, W.armies.length, 1, 'sandbox'); initOrders(a); } return a; };
const enlist = (a, s) => { s.home = s.pos.clone(); a.soldiers.push(s); a.toons[0].push(s); W.soldiers.push(s); };
function recruit(who = null) {
  const C = W.chase, a = army(POLICE), s = makeSoldier(W, a, 0, a.soldiers.length); s.cop = null; if (C.men) { const l = C.men.map((m, i) => i).filter(i => !C.men[i].cuffed && (!C.calm || C.men[i].wanted)); s.cop = { who: who ?? (l.length ? l[C.n % l.length] : 0), back: 0 }; } if (!comeIn(s, who != null)) return false;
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
  const C = W.chase, man = C.men && C.men[o.pilot]; if (o.full || o.cop || o.inmate || C.phase !== 'run' || W.games && o.pilot == null || man && (man.cuffed || W.time < man.graceT || C.calm && !man.wanted)) return false; _a.subVectors(o.pos, by.pos).setY(0); if (_a.lengthSq() < 1e-6) _a.set(1, 0, 0); _a.normalize();
  const had = !!o.blade; lowerGuard(o); if (had) knockBlade(o, _a);
  o.staggerT = Math.max(o.staggerT, W.time + CHASE.reel); o.slashCd = Math.max(o.slashCd, CHASE.reel); o.vel.addScaledVector(_a, 3); (man || C).shockT = W.time + CHASE.slow;
  if (W.people) scare(o.pos.x, o.pos.z, EYES.fight);
  emit('chase', { what: 'shock', id: o.id, by: by.id, disarmed: had, at: o.pos.toArray() }); return false;
}
/* One more, asked for by a player (police.js, the sandbox's op 'cop'): beside however many the chase sends by itself (C.extra), near him, at once, or as soon as the ways are known (C.owed). Free of them, he is after them again;
   in the cell the one more stands at his gate. Returns why not, or null */
export function chaseMore(who = 0) {
  const C = W.chase; C.owed = (C.owed || 0) + 1; C.asker = who; if (apart() && C.men[who]) C.men[who].wanted = true;
  if (C.phase === 'free' && C.calm) rouse(); else if (C.phase === 'free') { C.phase = 'run'; C.hidden = 0; C.met = false; C.grip = 0; emit('chase', { what: 'again' }); }
  return null;
}
/* The city at peace. rouse: they are after him, from the beginning, whatever there was before. hitCop: a player hit one of them (a blade, a shot, a kick, the car) */
const POSTS = [[-1.6, 2.8], [-1.6, -2.8]], UNSEEN = 30;
function rouse() {
  const C = W.chase, K = W.ways; Object.assign(C, { phase: 'run', stage: null, t0: W.time, next: W.time + CHASE.begin, hidden: 0, seen: false, met: false, grip: 0, on: 0, shockT: -1, graceT: -1, strain: 0, breaks: 0, worn: 1, blows: 0, extra: 0, cuffed: false, holders: [], guard: null, angry: null, due: null, fling: null, posts: [null, null] }); if (C.men) for (const m of C.men) m.grip = m.cut = 0;
  if (C.car && C.car.mode !== 'follow') C.car = null; if (K && !K.lent) K.ready = K.busy = false; for (const s of C.cops) if (!s.dormant) s.cop = newMind(s); emit('chase', { what: 'again' });
}
export function hitCop(s, by) { const C = W.chase; if (C && C.calm && C.phase === 'free' && C.t0 != null && s.cop && by && by.pilot != null) { if (C.men) C.men[by.pilot].wanted = true; rouse(); } else if (C && C.t0 != null && s.cop && by && by.pilot != null && apart() && !inHands(by)) C.men[by.pilot].wanted = true; }
/* A player put somebody in the street down, or killed him (people.js hitPerson): one of them who can see the place comes for him, and the others with that one. Out of their sight, nothing.
   see: metres one sees it from, back: the cosine behind which it is behind his back, near: metres inside which he turns round for it */
export const WITNESS = { see: 60, back: -0.1, near: 8 };
export function crime(p, id) {
  const C = W.chase, by = W.soldiers[id]; if (!C || !C.calm || C.phase !== 'free' && !(C.men && C.phase === 'run') || C.t0 == null || !by || by.pilot == null || C.men && C.men[by.pilot].wanted) return; _a.set(p.x, p.y + 1.2, p.z);
  for (const s of C.cops) { if (s.dormant || !isActive(s)) continue; _b.copy(s.pos); _b.y += EYE; _c.subVectors(_a, _b); const d = _c.length(); if (d > WITNESS.see) continue; if (d > WITNESS.near) { const v = s.cop.beatWalk ? s.vel : s.aim, l = Math.sqrt(v.x * v.x + v.z * v.z) || 1, f = Math.sqrt(_c.x * _c.x + _c.z * _c.z) || 1; if ((v.x * _c.x + v.z * _c.z) / (l * f) < WITNESS.back) continue; } if (!los(_b, _a)) continue; if (C.men) C.men[by.pilot].wanted = true; if (C.phase === 'free') rouse(); emit('chase', { what: 'saw', id: s.id }); return; }
}
const unseen = (s, me) => { const d = s.pos.distanceTo(me.pos); if (d < UNSEEN) return false; _a.copy(me.pos); _a.y += EYE; return d > CHASE.see || !los(_a, s.pos); };
/* On his beat (a city with people in its streets): BEAT.most of them walk about near him, as people do, at BEAT.walk m/s; those who lost him go on from where they are. Out of his way far enough, one is taken off and comes in again somewhere else */
export const BEAT = { most: 4, walk: 1.4 };
function beat(dt, me) {
  const C = W.chase, all = players(me), on = C.cops.filter(s => !s.dormant && s.cop.beatWalk && isActive(s)); let n = on.length;
  for (const s of on) { if (all.every(o => s.pos.distanceTo(o.pos) > PEOPLE.gone && unseen(s, o))) { still(s); s.vel.set(0, 0, 0); s.dormant = true; s.cop.beatWalk = null; n--; continue; } beatOn(s.cop.beatWalk, s.pos, dt, _c); walkTo(s, _c, BEAT.walk, dt); s.pos.addScaledVector(s.vel, -dt); /* (his speed is what moves him: walkTo has done it already) */ }
  for (const s of C.cops) if (n < BEAT.most && !s.dormant && !s.cop.beatWalk && isActive(s) && !C.posts.includes(s) && s !== C.guard && onStreet(s.pos)) { s.cop.beatWalk = { way: 0, t: 0 }; n++; }
  if (n >= BEAT.most || !beatPlace([all[W.tick % all.length]], _c)) return; if (all.some(o => _c.distanceTo(o.pos) < UNSEEN)) return; let s = C.cops.find(o => o.dormant && isActive(o) && !C.posts.includes(o)); if (!s) { if (C.cops.length >= CHASE.most) return; s = post(_c.x, _c.z); } still(s); s.pos.copy(_c); s.vel.set(0, 0, 0); s.dormant = false; s.cop = newMind(s); s.cop.beatWalk = { way: 0, t: 0 };
}
// two at the station's door; the others stay where they lost him until he does not see them, and are gone
function peaceStep(dt, me) {
  const C = W.chase, all = players(me); for (const s of C.cops) { if (s.dormant || s.cop.beatWalk || C.posts.includes(s)) continue; const i = isActive(s) ? C.posts.indexOf(null) : -1; if (i >= 0 && s === C.guard) C.posts[i] = s; else if (isActive(s) && all.every(o => unseen(s, o))) { still(s); s.vel.set(0, 0, 0); s.dormant = true; } }
  C.posts.forEach((s, i) => { _c.set(PLAY.east.x + POSTS[i][0], FOOT, DZ + POSTS[i][1]);
    if (s && isActive(s) && !s.dormant) { _b.subVectors(s.pos, _c).setY(0); if (_b.lengthSq() > 0.04) walkTo(s, _c, ARREST.walk, dt); return; }
    if (s) C.posts[i] = null; if (C.shown && !all.every(o => unseen({ pos: _c }, o))) return; s = C.cops.find(o => o.dormant && isActive(o) && !C.posts.includes(o)); if (s) { still(s); s.pos.copy(_c); s.vel.set(0, 0, 0); s.dormant = false; s.cop = newMind(s); } else if (C.cops.length < CHASE.most) s = post(_c.x, _c.z); else return; s.cop.walk = null; C.posts[i] = s; });
  C.shown = true; if (W.people) beat(dt, me);
}
function owed() {
  const C = W.chase; if (!C.owed || C.t0 == null) return;
  if (C.phase === 'jail') { const n = C.extra || 0, s = post(GX - 2.4 + (n % 5) * 1.2, HZ - 0.5 + (Math.floor(n / 5) % 3) * 0.7); s.cop.walk = null; emit('chase', { what: 'cop', id: s.id }); }
  else if (!W.ways || !W.ways.ready || !recruit(C.asker)) return;
  C.owed--; C.extra = (C.extra || 0) + 1;
}
// (before the soldiers think)
export function chaseStep(dt) {
  const C = W.chase, me = runner(W); if (!me) return;
  if (C.t0 == null) { if (W.tick < 62) return; C.t0 = W.time; C.next = W.time + CHASE.begin; populate(); if (C.mode !== true && C.mode !== 'calm') { jail(me, true); if (C.mode === 'hurt') { C.hands = false; me.noHands = true; me.fr.legs = true; me.hitT = W.time; me.prone = true; } /* (as the beating left him: on the floor, his hands gone, his legs for a while yet) */ if (C.mode === 'beat') enrage(C.guard); } }
  inmatesStep(dt); owed(); if (C.phase === 'jail') { if (C.calm && C.car && C.car.mode === 'lift') carStep(dt, me); /* (it leaves: he comes out where it stood) */ jailStep(dt, me); return; } if (C.phase === 'free' && C.calm) { if (C.men && C.men.some(m => m.wanted)) rouse(); /* (one is out of the cell, and another did something too) */ else { peaceStep(dt, me); return; } } if (C.phase === 'free' || C.phase === 'lost') return;
  if (C.men && !(C.calm && C.phase === 'caught')) { pairStep(dt); return; } if (C.men && friend(dt, C.who)) return;
  waysStep(me.pos); if (W.ways.ready) carStep(dt, me); if (C.phase === 'caught') { taken(dt, me); return; }
  { const n = C.calm ? C.cops.reduce((k, s) => k + (s.dormant ? 0 : 1), 0) : C.cops.length; if (n - (C.extra || 0) < CHASE.most && W.time >= C.next && (C.calm && C.cops.some(s => s.dormant) ? comeIn(C.cops.find(s => s.dormant)) : recruit())) C.next = W.time + (n + (C.calm ? 1 : 0) < CHASE.first ? 0.3 : CHASE.every); }
  let seen = false, on = 0; const flies = me.drives && W.car.vel.lengthSq() > 9; /* (no hand reaches into the car while it goes) */ const free = isActive(me), bare = !me.blade;
  for (const s of C.cops) if (s.cop.downT) { s.prone = W.time < s.cop.downT && isActive(s) && !!s.contact; const c = s.ai.cmd; c.move[0] = c.move[1] = 0; c.sprint = c.grab = false; c.push = null; c.line = 0; if (W.time >= s.cop.downT) s.cop.downT = 0; } // (thrown off him: on the ground, until they are up)
  for (const s of C.cops) {
    if (s.respawns && s.respawns !== s.cop.back) { const n = s.respawns; if (comeIn(s)) s.cop.back = n; } // (up again after a cut: he comes in from somewhere else)
    if (!isActive(s) || s.dormant) continue;
    const d = s.pos.distanceTo(me.pos); if (d < CHASE.see) { _a.copy(s.pos); _a.y += EYE; if (los(_a, me.pos)) seen = true; }
    if (bare && !flies && d < CHASE.reach && me.adrift == null && !(W.time < C.graceT) && W.time >= s.staggerT && W.tick >= s.stunT) on++;
    if (W.time - s.cop.bestT > CHASE.stuck && d > 25) comeIn(s);
  }
  turns();
  if (seen) C.met = true; C.seen = seen; C.on = on; C.hidden = seen || !C.met ? 0 : C.hidden + dt; // (one has to have seen him first)
  // one or two pairs of hands slow him; three hold him where he is
  const fast = on >= (C.cuffed ? 1 : CHASE.need); /* (in cuffs one is enough) */ if (W.time < C.shockT) slow(me, CHASE.numb); if (fast) { slow(me, 0); if (me.vel.y > 0) me.vel.y = 0; } else if (on) slow(me, CHASE.held);
  C.grip = on && free ? Math.min(fast ? 1 : Math.max(C.grip, CHASE.short), C.grip + dt / (C.cuffed ? TAKE.grab : CHASE.hold)) : Math.max(0, C.grip - dt * CHASE.slip);
  if (C.grip >= 1) catchHim(me);
  else if (C.hidden >= CHASE.lose) { C.phase = 'free'; if (C.cuffed) { C.cuffed = false; me.noHands = false; } if (C.car) C.car.mode = 'gone'; emit('chase', { what: 'free' }); }
}
// the run with more than one player: every policeman after the nearest who is not in cuffs, every man with his own circle
function pairStep(dt) {
  const C = W.chase, men = C.men, loose = []; men.forEach((m, i) => { const s = manOf(i); if (s && !m.cuffed && isActive(s) && (!C.calm || m.wanted)) loose.push(i); });
  const tag = W.wanted == null ? -1 : W.soldiers[W.wanted].pilot, after = loose.includes(tag) ? [tag] : loose.length ? loose : [C.calm ? Math.max(0, men.findIndex(m => m.wanted)) : 0]; /* (tagged: they are all after that one, police.js) */ waysStep(after.map(i => manOf(i).pos)); if (W.ways.ready) carStep(dt, manOf(after[0]));
  if (C.calm) { // (as for one alone: those thrown off lie where they fell, and the ones who were gone come first)
    for (const s of C.cops) if (s.cop.downT) { s.prone = W.time < s.cop.downT && isActive(s) && !!s.contact; const c = s.ai.cmd; c.move[0] = c.move[1] = 0; c.sprint = c.grab = false; c.push = null; c.line = 0; if (W.time >= s.cop.downT) s.cop.downT = 0; }
    const n = C.cops.reduce((k, s) => k + (s.dormant ? 0 : 1), 0), o = C.cops.find(s => s.dormant); if (o) o.cop.who = after[n % after.length]; if (n - (C.extra || 0) < CHASE.most && W.time >= C.next && (o ? comeIn(o) : recruit())) C.next = W.time + (n + 1 < CHASE.first ? 0.3 : CHASE.every);
  } else if (C.cops.length - (C.extra || 0) < CHASE.most && W.time >= C.next && recruit()) C.next = W.time + (C.cops.length < CHASE.first ? 0.3 : CHASE.every);
  let seen = false; for (const m of men) m.on = 0;
  for (const s of C.cops) {
    if (s.respawns && s.respawns !== s.cop.back) { const n = s.respawns; if (comeIn(s)) s.cop.back = n; }
    if (!isActive(s) || s.dormant) continue; const c = s.cop; let bi = -1, bd = Infinity;
    for (const i of after) { const d = s.pos.distanceTo(manOf(i).pos) * (i === c.who ? PAIR.keep : 1); if (d < bd) { bd = d; bi = i; } } if (bi !== c.who) { c.who = bi; c.best = 1e9; c.bestT = W.time; c.go = false; }
    const me = manOf(bi), m = men[bi], d = s.pos.distanceTo(me.pos);
    if (!seen) { _a.copy(s.pos); _a.y += EYE; for (const i of loose) { const o = manOf(i); if (s.pos.distanceTo(o.pos) < CHASE.see && los(_a, o.pos)) { seen = true; break; } } }
    if (!me.blade && !m.cuffed && !(me.drives && W.car.vel.lengthSq() > 9) && W.time >= m.graceT && d < CHASE.reach && me.adrift == null && W.time >= s.staggerT && W.tick >= s.stunT) m.on++;
    if (W.time - c.bestT > CHASE.stuck && d > 25) comeIn(s);
  }
  turns(); if (seen) C.met = true; C.seen = seen;
  men.forEach((m, i) => { const me = manOf(i); if (!me || C.phase !== 'run') return; // (one is caught: the rest of it is his)
    if (m.cuffed) {
      // he stays where they left him, and falls if there is nothing under him; whoever is free and beside him works at the cuffs
      for (const l of [me.line, me.line2]) if (l) releaseLine(me, false, l); me.grab = false; me.crawl = me.run = me.roll = me.swing = null; me.vel.x = me.vel.z = 0; me.pos.x = m.at[0]; me.pos.z = m.at[1]; me.stunT = W.tick + 3;
      const by = loose.find(k => manOf(k).pos.distanceTo(me.pos) < PAIR.near); m.cut = by == null ? Math.max(0, m.cut - dt) : m.cut + dt / PAIR.cut;
      if (m.cut >= 1) { m.cuffed = false; m.cut = m.grip = 0; m.graceT = W.time + PAIR.grace; me.noHands = false; me.stunT = W.tick; for (let k = W.blades.length - 1; k >= 0; k--) if (W.blades[k].owner === me.id) W.blades.splice(k, 1); me.blade = true; me.stowed = false; me.hand = 'blade'; emit('chase', { what: 'loose', id: me.id, by: manOf(by).id }); }
      return; }
    if (C.calm && friend(dt, i)) return; const fast = m.on >= (m.tied ? 1 : CHASE.need); if (W.time < m.shockT) slow(me, CHASE.numb); if (fast) { slow(me, 0); if (me.vel.y > 0) me.vel.y = 0; } else if (m.on) slow(me, CHASE.held);
    m.grip = m.on && isActive(me) ? Math.min(fast ? 1 : Math.max(m.grip, CHASE.short), m.grip + dt / (m.tied ? TAKE.grab : CHASE.hold)) : Math.max(0, m.grip - dt * CHASE.slip);
    if (C.calm) { if (m.grip >= 1 && C.phase === 'run') { C.who = i; C.cuffed = m.tied; m.tied = false; for (const o of men) o.grip = o.cut = 0; m.cuffed = true; catchHim(me); } return; }
    if (m.grip >= 1) { if (me.sits != null) standUp(me); m.cuffed = true; m.at = [me.pos.x, me.pos.z]; m.grip = m.cut = 0; lowerGuard(me); me.arc = null; me.noHands = true; emit('chase', { what: 'cuffed', id: me.id }); } });
  if (C.phase !== 'run') return; const held = men.filter(m => m.cuffed).length; C.hidden = seen || held || !C.met ? 0 : C.hidden + dt;
  if (held === men.length) { C.phase = 'lost'; if (C.car) C.car.mode = 'gone'; emit('chase', { what: 'lost' }); }
  else if (C.hidden >= CHASE.lose) { C.phase = 'free'; if (C.car) C.car.mode = 'gone'; if (C.calm) men.forEach((m, i) => { m.wanted = false; if (m.tied) { m.tied = false; manOf(i).noHands = false; } }); emit('chase', { what: 'free' }); }
}
// a city at peace, more than one player: a friend beside the one they have, before the car, or beside one who runs in his cuffs, has him out of them. So does cutting down all who hold him, but for the cuffs. True: he is loose this tick
function friend(dt, i) {
  const C = W.chase, m = C.men[i], me = manOf(i), held = C.phase === 'caught'; if (!me || held && !['slam', 'pin', 'haul', 'march', 'beat'].includes(C.stage) || !held && !m.tied) return false;
  const k = C.men.findIndex((o, j) => { const s = j === i || o.tied ? null : manOf(j); return !!s && !s.gone && isActive(s) && !s.drives && s.pos.distanceTo(me.pos) < PAIR.near; }); m.cut = k < 0 ? Math.max(0, m.cut - dt) : m.cut + dt / PAIR.cut;
  if (held) { C.holders = C.holders.filter(s => isActive(s)); if (m.cut < 1 && C.holders.length) return false; breakFree(me); } if (m.cut < 1) return held;
  m.tied = false; m.cut = m.grip = 0; m.graceT = W.time + PAIR.grace; me.noHands = false; me.stunT = W.tick; if (W.ownArms) delete W.ownArms[me.id]; issueLoadout(me, W); C.men[k].wanted = true; emit('chase', { what: 'loose', id: me.id, by: manOf(k).id }); return true;
}
// whose turn it is to go at him with the rod (cop.js: the others wait round him). A turn is over with his swing, when he reels (a parry) or is cut, or after `turn` seconds; the nearest who has rested takes the next
function turns() {
  const C = W.chase, bare = s => !quarry(s).blade; let n = 0;
  for (const s of C.cops) { const m = s.cop; if (!m || !m.go) continue; if (s.arc) m.swung = true;
    if (bare(s) || !isActive(s) || s.dormant || W.time >= m.goT || W.time < s.staggerT || (m.swung && !s.arc)) { m.go = false; m.restT = W.time + CHASE.rest; } else n++; }
  for (const most = CHASE.turns[W.time - C.t0 >= CHASE.hot ? 1 : 0]; n < most; n++) { let best = null, bd = CHASE.call;
    for (const s of C.cops) { const m = s.cop; if (!m || m.go || !isActive(s) || s.dormant || W.time < m.restT || W.time < s.staggerT || bare(s)) continue; const d = s.pos.distanceTo(quarry(s).pos); if (d < bd) { bd = d; best = s; } }
    if (!best) break; const m = best.cop; m.go = true; m.swung = false; m.goT = W.time + CHASE.turn; }
}
// where the car comes down: `away` metres from him, on his own level if it can be
function landAt(me, out) {
  const K = W.ways, feet = me.pos.y - R; let bs = Infinity;
  for (let i = 0; i < 16; i++) { const a = i * Math.PI / 8, x = me.pos.x + dcos(a) * CAR.away, z = me.pos.z + dsin(a) * CAR.away; if (Math.abs(x) > HX - 5 || Math.abs(z) > HX - 5) continue;
    const top = Math.max(topAround(K, x, z, 1), topAround(K, (x + me.pos.x) / 2, (z + me.pos.z) / 2, 1)), sc = Math.abs(top - feet) + (top > feet + 0.5 ? 100 : 0); if (sc < bs) { bs = sc; out.set(x, Math.max(top, feet) + CAR.hover, z); } }
  if (bs === Infinity) out.set(me.pos.x, feet + CAR.hover + 6, me.pos.z); return out;
}
function catchHim(me) {
  const C = W.chase; if (me.drives) getOut(W, me); if (me.sits != null) standUp(me); C.phase = 'caught'; C.caughtT = W.time; still(me); lowerGuard(me); me.arc = null; me.vel.set(0, 0, 0); C.at = keepIn(me.pos).clone(); C.strain = 0; C.tug.set(0, 0, 0); disarm(me); for (let i = W.blades.length - 1; i >= 0; i--) if (W.blades[i].owner === me.id) W.blades.splice(i, 1); // (they keep his things, his sword where it lay too)
  if (!C.car) C.car = { pos: V3(me.pos.x, me.pos.y + 45, me.pos.z), vel: V3(), mode: 'land', spot: V3(), cap: CAR.speed }; const car = C.car; car.mode = 'land'; car.cap = CAR.speed; landAt(me, car.spot);
  C.dir.set(car.spot.x - C.at.x, 0, car.spot.z - C.at.z).normalize(); C.door = car.spot.clone().addScaledVector(C.dir, -CAR.door); C.door.y = Math.max(C.at.y, car.spot.y - CAR.hover + R); C.path = [C.door]; C.pi = 0; C.in = false;
  // the three who have him: one at each arm, one behind
  C.holders = C.cops.filter(s => isActive(s) && !s.dormant).sort((p, q) => p.pos.distanceToSquared(me.pos) - q.pos.distanceToSquared(me.pos)).slice(0, 3); for (const s of C.holders) { still(s); s.arc = null; } for (const s of C.cops) if (s.cop.downT) { s.cop.downT = 0; s.prone = false; }
  // the nearest goes into him: he is thrown down away from that one, and lies looking the way he fell, if there is room before him for the one who will look him in the eye
  const by = C.holders[0]; _a.subVectors(me.pos, by ? by.pos : C.at).setY(0); if (_a.lengthSq() < 1e-6) _a.set(me.aim.x, 0, me.aim.z); if (_a.lengthSq() < 1e-6) _a.set(1, 0, 0); _a.normalize(); C.fall = _a.clone(); C.face = _a.clone(); let room = 0;
  for (const [x, z] of [[_a.x, _a.z], [_a.z, -_a.x], [-_a.z, _a.x], [-_a.x, -_a.z]]) { const l = rayEnv(C.at, _c.set(x, 0, z)); if (l > room + 0.5 && room < 2) { room = l; C.face.set(x, 0, z); } }
  C.told = 0; C.due = null; C.nextBlow = W.time + 1.2; C.turn = 0;
  emit('chase', { what: 'caught', spot: car.spot.toArray() }); emit('chase', { what: 'tackle', by: by ? by.id : -1, again: C.breaks | 0 }); if (W.rough) { pinRoom(); pinPlaces(); } stage('slam');
}
// out of their hands, his own still in the cuffs: the ones who had him go down, and he runs
function breakFree(me) {
  const C = W.chase; C.breaks = (C.breaks | 0) + 1; C.worn = (C.worn ?? 1) * TAKE.tired; C.phase = 'run'; C.stage = null; C.grip = 0; C.hidden = 0; C.strain = 0; C.due = null; C.graceT = W.time + TAKE.grace; C.tug.set(0, 0, 0); if (C.car) { C.car.mode = 'follow'; C.car.cap = CAR.speed; }
  // (thrown off a step they stood round him all the same, and he ran on the spot against them until they had him again. In a world made with `rough` they fly, whoever stands by too)
  for (const s of W.rough ? C.cops.filter(s => C.holders.includes(s) || isActive(s) && !s.dormant && s.pos.distanceTo(me.pos) < TAKE.fling[0]) : C.holders) { _a.subVectors(s.pos, me.pos).setY(0); if (_a.lengthSq() < 1e-6) _a.set(1, 0, 0); s.vel.copy(_a.normalize()).multiplyScalar(W.rough ? TAKE.fling[1] : 5); s.vel.y = W.rough ? TAKE.fling[2] : 1.5; if (W.rough) { s.cop.downT = W.time + TAKE.down; s.contact = s.crawl = s.run = s.absorb = null; s.grab = false; } s.stunT = W.tick + Math.round(TAKE.stun * 60); s.staggerT = W.time + TAKE.stun; s.cop.beat = s.cop.kneel = false; s.cop.best = 1e9; s.cop.bestT = W.time; }
  me.prone = false; me.stunT = W.tick; me.vel.copy(C.dir).multiplyScalar(6); emit('chase', { what: 'broke', id: me.id, n: C.breaks }); C.holders = [];
  if (C.men) { const m = C.men[C.who]; m.cuffed = false; m.tied = C.cuffed; C.cuffed = false; m.graceT = C.graceT; }
}
// one of them hits him: shown before it lands (C.due), and his pulling is the less for it
function beatHim(me, l, every, dt) {
  const C = W.chase; if (C.due && W.time >= C.due.t) { const d = C.due; C.due = null; _a.subVectors(me.pos, d.by.pos).setY(0); if (_a.lengthSq() < 1e-6) _a.set(1, 0, 0); C.tug.addScaledVector(_a.normalize(), me.prone ? 0.1 : 0.4); C.strain = Math.max(0, C.strain - TAKE.knock); C.hits = (C.hits | 0) + 1; emit('chase', { what: 'blow', by: d.by.id, n: C.hits, legs: false, how: d.how, down: !!me.prone, at: me.pos.toArray() }); }
  if (!C.due && W.time >= C.nextBlow && l.length) { const b = l[C.turn++ % l.length], boot = !!me.prone && C.turn % 2 === 0; if (boot) b.cop.boot = W.tick; else b.cop.swing = W.tick; C.due = { t: W.time + (boot ? KICK.windup[0] : WARDEN.wind), by: b, how: boot ? 'boot' : 'rod' }; C.nextBlow = W.time + every; }
}
// who takes which arm and who walks behind: the shortest way for the three of them together, for two whose ways cross stand in each other's way
function places() {
  const C = W.chase, L = C.holders; if (L.length < 3) return; const A = ARREST, D = C.dir, at = [[0.4, A.side], [0.4, -A.side], [-A.back, 0]], far = (s, [f, l]) => { const x = s.pos.x - C.at.x - D.x * f - D.z * l, z = s.pos.z - C.at.z - D.z * f + D.x * l; return Math.sqrt(x * x + z * z); }; let best = null, bd = Infinity;
  for (const o of [[0, 1, 2], [0, 2, 1], [1, 0, 2], [1, 2, 0], [2, 0, 1], [2, 1, 0]]) { const d = far(L[o[0]], at[0]) + far(L[o[1]], at[1]) + far(L[o[2]], at[2]); if (d < bd - 1e-9) { bd = d; best = o; } } C.holders = best.map(i => L[i]);
}
const tell = (k, by) => emit('chase', { what: 'say', k, by: by ? by.id : -1, n: W.chase.breaks | 0 });
// (a world made with `rough`) the places round a man on the floor for the two who kneel on him: at his sides, and where a wall is in the way at his legs, or behind the one who has the free side. A place inside a wall sends its man
// round to the front, where he pushes away the one who looks him in the eye. ahead, side: metres; the last two are for a corner
const PIN_AT = [[0, 0.75], [0, -0.75], [-1.05, 0], [-0.8, 0.75], [-0.8, -0.75], [0, 2.1], [0, -2.1]], PIN_EYE = [1.15, 0], pinAt = [PIN_AT[0], PIN_AT[1], PIN_EYE];
function pinRoom() {
  const C = W.chase, F = C.face; let n = 0;
  // (thrown along the ground up to a wall there is no room before him any more: he lies the way there is)
  if (C.stage !== 'pin' && rayEnv(C.at, F) < PIN_EYE[0] + 0.7) { const x = F.x, z = F.z; let room = 0; for (const [a, b] of [[z, -x], [-z, x], [-x, -z]]) { const l = rayEnv(C.at, _c.set(a, 0, b)); if (l > room + 0.5) { room = l; F.set(a, 0, b); } } } pinAt[0] = pinAt[1] = null;
  for (const p of PIN_AT) { if (n > 1) break; const [f, l] = p, d = Math.sqrt(f * f + l * l); _c.set((F.x * f + F.z * l) / d, 0, (F.z * f - F.x * l) / d); if (n && f === 0 && pinAt[0][1] * l > 1) continue; if (rayEnv(C.at, _c) > Math.max(1.06, d) + 0.6) pinAt[n++] = p; }
  while (n < 2) pinAt[n++] = PIN_AT[2];
}
// each of the three to the place nearest him, all three together: the last of them is the one before his face
function pinPlaces() {
  const C = W.chase, L = C.holders, F = C.face; if (L.length < 3) return; const far = (s, [f, l]) => { const a = s.pos.x - C.at.x - F.x * f - F.z * l, b = s.pos.z - C.at.z - F.z * f + F.x * l; return Math.sqrt(a * a + b * b); }; let best = null, bd = Infinity;
  for (const o of [[0, 1, 2], [0, 2, 1], [1, 0, 2], [1, 2, 0], [2, 0, 1], [2, 1, 0]]) { const d = far(L[o[0]], pinAt[0]) + far(L[o[1]], pinAt[1]) + 3 * far(L[o[2]], pinAt[2]); /* (the one before his face first of all: he comes from where nobody is in his way) */ if (d < bd - 1e-9) { bd = d; best = o; } } C.holders = best.map(i => L[i]);
}
// (the same world) whoever does not hold him gives the three room
function standBack(dt) { const C = W.chase; for (const s of C.cops) { if (C.holders.includes(s) || !isActive(s) || s.dormant) continue; _b.subVectors(s.pos, C.at).setY(0); const d = _b.length(); if (d > 2.6 || Math.abs(s.pos.y - C.at.y) > 1.5) continue; if (d < 1e-3) _b.copy(C.face).negate(); else _b.divideScalar(d); _b.multiplyScalar(2.8).add(C.at); _b.y = s.pos.y; walkTo(s, _b, 3, dt); } }
// on the floor: one at each side with his knee on him, and the third down before his face, looking him in the eye
function pinned(me, dt) {
  const C = W.chase, F = C.face, n = C.holders.length; C.holders.forEach((s, i) => { const eye = i === (n > 2 ? 2 : n - 1), m = s.cop; if (eye) _b.copy(C.at).addScaledVector(F, 1.15); else if (W.rough) { const [f, l] = pinAt[i]; _b.set(F.x * f + F.z * l, 0, F.z * f - F.x * l).add(C.at); } else _b.set(F.z, 0, -F.x).multiplyScalar(i ? -0.75 : 0.75).add(C.at); _b.y = C.at.y; round(s, _b); walkTo(s, _b, 9, dt); m.beat = true; m.kneel = eye || W.tick - Math.max(m.swing || -99, m.boot || -99) > 45; m.eye = eye; }); me.prone = true;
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
  const C = W.chase, car = C.car, A = ARREST, t = W.time - C.stT, p = W.pilots[C.who], c = p && p.cmd; if (C.stage !== 'thrown') { me.stunT = W.tick + 3; still(me); }
  const pulls = !!c && W.time >= C.zapT && (Math.abs(c.move[0]) + Math.abs(c.move[1]) > 0.3 || c.slash || c.charge > 0 || !!c.push || !!c.line || c.grab || c.guard);
  C.strain = W.time < C.zapT ? Math.max(0, C.strain - 3 * dt) : clamp01(C.strain + (C.stage === 'slam' || C.stage === 'pin' || C.stage === 'haul' ? -1 : pulls ? C.stage === 'march' ? TAKE.loose * (C.worn ?? 1) : A.strain[0] : -A.strain[1]) * dt);
  if (C.strain >= 1 && (C.stage === 'march' || C.stage === 'walk' || C.stage === 'hold')) { C.zapT = W.time + A.zap; if (C.stage === 'march') return breakFree(me); emit('chase', { what: 'zap', by: C.holders[2] ? C.holders[2].id : -1 }); } // (the rod, from the one behind)
  // where his pulling drags him: the way his keys go, as he looks
  if (c && pulls) { _a.set(me.aim.x, 0, me.aim.z); const l = _a.length() || 1; _a.divideScalar(l); _c.set(-_a.z, 0, _a.x); const mx = c.move[0], my = Math.abs(c.move[0]) + Math.abs(c.move[1]) > 0.3 ? c.move[1] : -1; _a.multiplyScalar(my).addScaledVector(_c, mx); if (_a.lengthSq() > 1) _a.normalize(); } else _a.set(0, 0, 0);
  C.tug.lerp(_a.multiplyScalar(A.pull * C.strain), Math.min(1, 6 * dt));
  if (W.time - C.caughtT > A.most) return jail(me, true);
  const along = v => { const to = C.path[C.pi]; _a.subVectors(to, C.at); _a.y = 0; const d = _a.length(), st = Math.min(d, v * (1 - A.drag * C.strain) * dt); if (d > 1e-6) { C.at.addScaledVector(_a, st / d); me.vel.copy(_a).multiplyScalar(st / d / dt); C.dir.lerp(_a.divideScalar(d), Math.min(1, 5 * dt)).normalize(); } C.at.y = to.y; if (d <= 0.05) { C.pi++; return C.pi >= C.path.length; } return false; };
  const k = C.stage;
  if (k === 'slam' || k === 'pin') {
    if (W.rough) { pinRoom(); if (k === 'slam') pinPlaces(); standBack(dt); }
    const last = C.breaks ? TAKE.again : TAKE.pin, eye = C.holders[C.holders.length > 2 ? 2 : C.holders.length - 1]; me.vel.set(0, 0, 0);
    if (k === 'slam') { const v = TAKE.dash * Math.max(0, 1 - t / 0.5), K = W.ways, feet = C.at.y - R; keepIn(_c.copy(C.at).addScaledVector(C.fall, v * dt)); if (v > 0 && rayEnv(C.at, C.fall) > R + 0.5 && Math.abs(K.h[cellAt(_c)] - feet) < 0.6) C.at.copy(_c); if (t > TAKE.slam) { tell('look', eye); stage('pin'); } }
    else { if (!C.told && t > last * 0.42) { C.told = 1; tell('threat', eye); } if (t < last - 0.5) beatHim(me, C.holders.filter(s => s !== eye), 1.1, dt); if (t > last) { C.due = null; if (!C.cuffed) emit('chase', { what: 'cuffs', id: me.id }); C.cuffed = true; me.noHands = true; tell('up', eye); places(); stage('haul'); } }
    C.tug.multiplyScalar(Math.max(0, 1 - 6 * dt)); me.pos.copy(C.at).add(C.tug); pinned(me, dt); return;
  }
  if (k === 'haul') { me.prone = false; me.vel.set(0, 0, 0); for (const s of C.holders) s.cop.beat = s.cop.kneel = s.cop.eye = false; if (t > TAKE.haul) { C.nextBlow = W.time + 0.6; stage('march'); } }
  else if (k === 'hold') { me.vel.set(0, 0, 0); if (t > A.limp) stage('march'); }
  else if (k === 'march') { if (C.pi >= C.path.length || along(A.walk)) { C.pi = C.path.length; me.vel.set(0, 0, 0); if (car.mode === 'wait') { C.due = null; C.nextBlow = W.time + 0.1; tell('car', C.holders[0]); stage('beat'); } } if (k === C.stage) beatHim(me, C.holders.slice(-1), TAKE.blow, dt); const b = C.holders[C.holders.length - 1]; if (b) b.cop.beat = C.stage === 'march' && W.tick - (b.cop.swing || -99) < 45; }
  // against the car before he goes in
  else if (k === 'beat') { me.vel.set(0, 0, 0); beatHim(me, C.holders, TAKE.every, dt); for (const s of C.holders) s.cop.beat = true; if (t > TAKE.car) { C.due = null; for (const s of C.holders) { still(s); s.dormant = true; s.cop.beat = false; } emit('chase', { what: 'board' }); stage('load'); } }
  else if (k === 'load') { C.at.copy(car.pos); C.at.y += 0.7; me.vel.set(0, 0, 0); if (t > A.load) { car.spot.set(J.pad[0], PLAY.floor + CAR.hover, J.pad[1]); car.mode = 'land'; car.cap = CAR.haul; stage('fly'); } }
  else if (k === 'fly') { C.at.copy(car.pos); C.at.y += 0.7; me.vel.copy(car.vel); if (car.mode === 'wait') {
    // out of it on the station's side, and the way in: the door, the lobby, the corridor, his gate
    C.dir.set(1, 0, 0); C.at.set(car.pos.x + CAR.door, FOOT, car.pos.z); C.path = [P3(PLAY.east.x - 2.2, DZ), P3(GX, DZ), P3(GX, HZ + 0.3)]; C.pi = 0; C.in = false;
    C.holders.forEach((s, i) => { s.dormant = false; s.pos.set(C.at.x + (i < 2 ? 0.4 : -ARREST.back), FOOT, C.at.z + (i < 2 ? (i ? 1 : -1) * A.side : 0)); s.vel.set(0, 0, 0); }); stage('out'); } }
  else if (k === 'out') { me.vel.set(0, 0, 0); if (t > A.out) stage('walk'); }
  else if (k === 'walk') { beatHim(me, C.holders.slice(-1), TAKE.blow * 1.5, dt); { const b = C.holders[C.holders.length - 1]; if (b) b.cop.beat = W.tick - (b.cop.swing || -99) < 45; } C.in = C.pi > 0; if (along(C.in ? A.inside : A.walk)) { me.vel.set(0, 0, 0); C.dir.set(0, 0, -1); gate(true); stage('open'); } }
  else if (k === 'open') { C.dir.set(0, 0, -1); me.vel.set(0, 0, 0); if (t > A.open) { me.pos.set(GX, FOOT, J.z[1] + 0.9); me.vel.set(0, A.throw[0], -A.throw[1]); me.stunT = W.tick + Math.round(A.thrown * 60); disarm(me); C.due = null; for (const s of C.holders) s.cop.beat = false; C.cuffed = false; me.noHands = false; /* (they take the cuffs back) */ emit('chase', { what: 'thrown' }); stage('thrown'); } }
  else if (k === 'thrown') { if (t > A.thrown) jail(me, false); return; }
  me.pos.copy(C.at).add(C.tug); if (k === 'load' || k === 'fly') return; escort(dt);
}
// the car, a tick: over him while he runs, down to its place, and up again. It goes over what stands in its way, never through
function carStep(dt, me) {
  const C = W.chase, K = W.ways; let car = C.car;
  if (!car) { if (C.phase !== 'run' || W.time - C.t0 < CAR.at) return; car = C.car = { pos: V3(Math.max(-HX, Math.min(HX, me.pos.x + 80)), PLAY.floor + 125, Math.max(-HX, Math.min(HX, me.pos.z + 60))), vel: V3(), mode: 'follow', spot: V3(), cap: CAR.speed }; emit('chase', { what: 'car' }); }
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
  const C = W.chase; C.phase = 'jail'; C.stage = null; C.due = null; if (C.men) C.men[C.who].cuffed = false; if (C.cuffed) { C.cuffed = false; me.noHands = false; } me.prone = false; disarm(me); /* (they keep his things) */ lowerGuard(me); me.arc = null; gate(false); if (C.car && C.car.mode !== 'gone') C.car.mode = 'lift'; C.strain = 0; C.tug.set(0, 0, 0);
  if (put) { still(me); me.pos.set(...J.at); me.vel.set(0, 0, 0); }
  // one of them walks the corridor from now on; the two others go back to the lobby; the rest are gone
  const g = C.holders[2] || C.holders[0] || post(GX + 4, HZ); C.guard = g; g.dormant = false; if (put) g.pos.set(GX + 4, FOOT, HZ); g.cop.walk = { to: P3(J.hall.x[1] - 2.5, HZ), v: WARDEN.pace, turn: 1 };
  C.cops.forEach((s, i) => { if (s === g) return; still(s); s.vel.set(0, 0, 0); const h = C.holders.indexOf(s); if (h < 0 || put) { s.dormant = true; s.cop.walk = null; return; } s.cop.walk = { to: P3(J.lobby.x[0] + 2 + h * 2.2, J.lobby.z[1] - 2.5), via: P3(GX, DZ), v: ARREST.inside }; });
  emit('chase', { what: 'jail', at: J.at, put });
}
/* Brought to them by somebody else (gorilla.js), and put in the cell at once: false, they will not have him now (nothing has begun, or they are busy with another). here: the players who are there, by number, null for all; a cell kept for one who has left the game is given to him.
   One of those they have already is the guard, and three more of them wait in the lobby for his call (enrage): without that each of these would post new men */
export function bringIn(me, here = null) {
  const C = W.chase; if (!C || C.t0 == null || me.pilot == null || me.gone || me.full || !C.men && runner(W) !== me) return false;
  if (C.phase === 'caught') return false; if (C.phase === 'jail') { if (!here || here.includes(C.who) || C.who === me.pilot) return false; letOut(runner(W)); }
  if (C.men) { C.men[C.who].cuffed = false; C.who = me.pilot; } if (me.drives) getOut(W, me); if (me.sits != null) standUp(me); still(me); me.vel.set(0, 0, 0);
  Object.assign(C, { out: null, angry: null, sorry: 0, says: false, landed: false, due: null, fling: null, hands: true, breaks: 0, grip: 0 }); C.gang = []; C.filmer = null;
  C.holders = C.cops.filter(s => !s.full && !s.gone).sort((p, q) => p.dormant - q.dormant || p.id - q.id).slice(0, 3); for (const s of C.cops) if (s.cop.downT) { s.cop.downT = 0; s.prone = false; }
  if (C.men) { const m = C.men[me.pilot]; m.tied = m.cuffed = false; m.grip = m.cut = 0; } C.cuffed = false; C.blows = 0; me.noHands = false;
  jail(me, true); C.cops.filter(s => s !== C.guard && !s.full && !s.gone).slice(0, WARDEN.gang).forEach((s, i) => { s.dormant = false; s.pos.set(J.lobby.x[0] + 2 + i * 2.2, FOOT, J.lobby.z[1] - 2.5); s.cop.walk = { to: P3(s.pos.x, s.pos.z), v: 0 }; }); return true;
}
// he who had the cell is not there any more: out of it, before the station's door, with his own things, and nobody is after him
function letOut(me) {
  const C = W.chase; still(me); me.pos.set(PLAY.east.x - 3, FOOT, DZ); me.vel.set(0, 0, 0); me.prone = me.noHands = false; me.stunT = W.tick; if (W.ownArms) delete W.ownArms[me.id]; issueLoadout(me, W); gate(false); C.phase = 'free'; if (C.men) C.men[C.who].wanted = false;
}
// the guard has had enough: the gate opens, he comes in, and he calls more of them in (the ones in the lobby, and as many again as are missing). The last of them films it
function enrage(g) {
  const C = W.chase; if (C.angry || C.out || !g) return; C.angry = 'in'; C.sorry = 0; C.allIn = false; C.due = null; C.turn = 0; gate(true);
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
// (a world made with `rough`: they do not stand like posts round a man on the floor. He whose blow it is steps in for it, step[0] m, and away again after it, step[1]; and the guard, from stoop[0] to stoop[1] seconds before the end, goes down before his face, wherever he looks)
function beatSpot(s, i, me, dt) {
  const C = W.chase, low = W.rough && me.prone, left = C.endT - W.time, m = s.cop; m.kneel = m.eye = false;
  if (low && i === 0 && C.allIn && left < WARDEN.stoop[0] && left > WARDEN.stoop[1]) { _a.set(me.aim.x, 0, me.aim.z); if (_a.lengthSq() < 1e-4) _a.set(0, 0, 1); _a.normalize(); _c.copy(me.pos).addScaledVector(_a, PIN_EYE[0]); if (_c.x > J.x[0] + 0.45 && _c.x < J.x[1] - 0.45 && _c.z > J.z[0] + 1.9 && _c.z < J.z[1] - 0.45) { _c.y = FOOT; walkTo(s, _c, WARDEN.run, dt); m.beat = m.kneel = m.eye = true; return; } }
  const at = Math.max(m.swing || -99, m.boot || -99), age = (W.tick - at) / 60, move = !low ? 0 : age < 0.55 ? -WARDEN.step[0] : age < 1.3 ? WARDEN.step[1] : 0.06 * dsin(W.time * 2.1 + i * 2.4);
  const a = 1.5708 + (i === 1 ? -1 : i === 2 ? 1 : 0) * WARDEN.arc + (low ? 0.12 * dsin(W.time * 1.3 + i * 2) : 0), r = WARDEN.ring + (me.prone ? WARDEN.over : 0) + move; _c.set(Math.max(J.x[0] + 0.45, Math.min(J.x[1] - 0.45, me.pos.x + dcos(a) * r)), FOOT, Math.max(J.z[0] + 1.9, Math.min(J.z[1] - 0.45, me.pos.z + dsin(a) * r))); walkTo(s, _c, low ? 2.4 : WARDEN.run, dt); m.beat = true; /* (clear of the beds along the back wall) */
}
// a rod comes down on him (how: 'rod', a 'boot' once he is down, the 'last' one): thrown along it and up, his hands and feet gone for a moment; one of them takes his legs, and he is on the floor from then on
function blow(me, by, how = 'rod') {
  const C = W.chase; _a.subVectors(me.pos, by.pos).setY(0); if (_a.lengthSq() < 1e-6) _a.set(1, 0, 0); _a.normalize(); C.blows = (C.blows || 0) + 1; const legs = C.blows === WARDEN.legs && !me.fr.legs;
  (C.fling || (C.fling = V3())).addScaledVector(_a, WARDEN.shove * (me.prone ? WARDEN.low : 1)); if (!me.prone) me.vel.y += WARDEN.lift; me.stunT = Math.max(me.stunT, W.tick + 50); me.staggerT = Math.max(me.staggerT, W.time + 1); me.hitT = W.time; if (legs) { me.fr.legs = true; me.prone = true; }
  emit('chase', { what: 'blow', by: by.id, n: C.blows, legs, how, down: !!me.prone, at: me.pos.toArray() });
}
// he is sorry: what he has said so far, and once it is all said, the way out. True while the guard is busy with it
function sorryStep(dt, me) {
  const C = W.chase, S = SORRY, g = C.guard, soon = W.time < C.sorryT + S.gap, says = C.says && !soon; if (!soon || C.out) C.says = false; /* (pressed while he is still speaking: it is said next) */ if (!W.rough || C.men && !C.calm || C.angry || !g || g.full) { C.says = false; return false; }
  const go = k => { C.out = k; C.outT = W.time; };
  if (!C.out && says) { C.sorry = (C.sorry | 0) + 1; C.sorryT = W.time; emit('chase', { what: 'sorry', n: C.sorry }); if (C.sorry >= S.lines) go('hear'); }
  if (!C.sorry) return false; const t = W.time - C.outT;
  if (!C.out || C.out === 'hear' || C.out === 'yes') { const there = walkTo(g, _b.set(GX, FOOT, HZ), WARDEN.angry, dt); if (there) { _b.subVectors(me.pos, g.pos); face(g, _b.x, _b.z); }
    if (C.out === 'hear' && there && t > S.nod) { emit('chase', { what: 'agreed', id: g.id }); go('yes'); } else if (C.out === 'yes' && t > S.yes) { gate(true); go('in'); } return true; }
  if (C.out === 'in') { const inside = g.pos.z < J.z[1] - 0.2; _b.copy(me.pos); _b.y = FOOT; if (!inside) _b.set(GX, FOOT, J.z[1] - 0.6); walkTo(g, _b, WARDEN.angry, dt); _b.sub(g.pos);
    if ((inside || t > S.stuck) && g.pos.distanceTo(me.pos) < S.grip) { /* (stuck: he stands in the gateway itself, and the guard comes no further in) */ me.prone = false; me.fr.legs = false; C.fling = null; C.at = me.pos.clone(); C.at.y = FOOT; C.path = [P3(GX, J.z[1] - 0.8), P3(GX, HZ), P3(GX, DZ), P3(PLAY.east.x - 0.9, DZ)]; C.pi = 0; C.dir.set(0, 0, 1); emit('chase', { what: 'taken', by: g.id }); go('drag'); } return true; }
  // by the collar, all the way to the station's door
  const to = C.path[C.pi]; _a.subVectors(to, C.at).setY(0); const d = _a.length(), st = Math.min(d, S.pace * dt); if (d > 1e-6) { C.at.addScaledVector(_a, st / d); me.vel.copy(_a).multiplyScalar(st / d / dt); C.dir.lerp(_a.divideScalar(d), Math.min(1, 6 * dt)).normalize(); } if (d <= 0.05) C.pi++;
  still(me); me.stunT = W.tick + 3; me.pos.copy(C.at); walkTo(g, _b.copy(C.at).addScaledVector(C.dir, -S.back), 9, dt); face(g, C.dir.x, C.dir.z);
  if (C.pi >= C.path.length) { g.cop.boot = W.tick; me.prone = true; me.hitT = W.time; emit('chase', { what: 'released', id: me.id }); go('throw'); } // (a boot behind him, and he flies)
  return true;
}
// through the door and down on his face in the street; then he is a free man
function thrownOut(me) {
  const C = W.chase, S = SORRY, g = C.guard, t = W.time - C.outT, k = Math.min(1, t / S.out[2]), was = me.pos.x; still(g); g.vel.set(0, 0, 0); me.stunT = W.tick + 3;
  if (!C.landed) { still(me); me.pos.set(C.at.x - S.out[0] * k, FOOT + S.out[1] * 4 * k * (1 - k), C.at.z); me.vel.set((me.pos.x - was) * 60, 0, 0); } /* (down, the ground has him: he slides to a stop on it) */ if (k === 1 && !C.landed) { C.landed = true; me.hitT = W.time; emit('chase', { what: 'landed', id: me.id }); }
  if (t < S.out[2] + S.down) return; me.vel.set(0, 0, 0); me.prone = me.noHands = false; C.hands = true; if (W.ownArms) delete W.ownArms[me.id]; issueLoadout(me, W); gate(false); C.phase = 'free'; C.out = null; C.sorry = 0; C.landed = C.met = false; if (C.men) C.men[C.who].wanted = false; if (C.calm) C.car = null; if (C.calm) for (const s of C.cops) if (s !== g && isActive(s)) { still(s); s.dormant = true; } emit('chase', { what: 'out', id: me.id });
}
// in the cell: the gate keeps him, the guard walks, and a rope on the guard has its answer
function jailStep(dt, me) {
  if (W.chase.men) { const C = W.chase, g = C.guard; // (a friend may walk in and out of the station but not into the cell, and a guard he cut down is back in the corridor, not at the city's edge)
    for (const s of players(me)) if (s !== me && s.pos.x > J.x[0] && s.pos.x < J.x[1] && s.pos.z > J.z[0] && s.pos.z < J.z[1] + R && s.pos.y < FOOT + 3) { s.pos.set(GX + PAIR.aside, Math.max(FOOT, s.pos.y), J.z[1] + 0.9); s.vel.set(0, 0, 0); } // (beside the gate, not in it: there he is in the guard's way, and the guard never gets by)
    if (g && isActive(g) && (g.respawns | 0) !== (g.cop.back | 0)) { g.cop.back = g.respawns; still(g); g.vel.set(0, 0, 0); g.pos.set(GX + 4, FOOT, HZ); faceBody(g); } }
  if (W.chase.out === 'throw') { thrownOut(me); return; } if (W.chase.out === 'drag') { sorryStep(dt, me); return; }
  const C = W.chase, g = C.guard, most = J.z[1] - R; if (me.pos.z > most) { me.pos.z = most; if (me.vel.z > 0) me.vel.z = 0; }
  for (const s of C.cops) { const w = s.cop && s.cop.walk; if (!w || s === g || s.dormant || w.gang) continue; if (w.via) { if (walkTo(s, w.via, w.v, dt)) w.via = null; } else if (walkTo(s, w.to, w.v, dt)) s.cop.walk = { to: w.to, v: 0 }; }
  if (!g || g.full) return; const w = g.cop.walk; if (sorryStep(dt, me)) return;
  for (const l of [me.line, me.line2]) if (l && l.body && l.body.cop) { const hit = l.body; releaseLine(me, false, l); if (hit === g && !C.angry && C.hands) { if (rand() < WARDEN.chance) enrage(g); else emit('chase', { what: 'warn', id: g.id }); } }
  if (C.angry === 'in') {
    // to the gate, through it, and to him; the ones he called come running behind him
    gangStep(dt, me, false);
    const inside = g.pos.z < J.z[1] - 0.2, atGate = Math.abs(g.pos.x - GX) < 0.15; if (!inside && !atGate) walkTo(g, _b.set(GX, FOOT, HZ), WARDEN.angry, dt); else if (!inside) walkTo(g, _b.set(GX, FOOT, J.z[1] - 1.3), WARDEN.angry, dt); else { _b.copy(me.pos); _b.y = FOOT; walkTo(g, _b, WARDEN.angry, dt); }
    if (g.pos.distanceTo(me.pos) < WARDEN.grip) { C.hands = false; me.noHands = true; still(me); me.staggerT = Math.max(me.staggerT, W.time + 1.2); me.stunT = W.tick + 45; C.angry = 'beat'; C.endT = W.time + WARDEN.most; C.nextBlow = W.time + WARDEN.every; C.fin = false; g.cop.beat = true; g.cop.swing = W.tick; emit('chase', { what: 'hands', by: g.id }); }
  } else if (C.angry === 'beat') {
    // the beating: the guard and the ones he called stand round him and their rods come down by turns; one of them only films. He is thrown about the cell and cannot leave it
    const all = gangStep(dt, me, true); beatSpot(g, 0, me, dt); if (all && !C.allIn) { C.allIn = true; C.endT = Math.min(C.endT, W.time + WARDEN.all); }
    if (C.due && W.time >= C.due.t) { const d = C.due; C.due = null; blow(me, d.by, d.how); if (d.how === 'last') { C.angry = 'out'; for (const s of [g, ...C.gang]) { s.cop.beat = s.cop.kneel = s.cop.eye = false; s.cop.leg = 0; } emit('chase', { what: 'left' }); return; } }
    if (!C.due && W.time >= C.nextBlow) { const l = [g, ...C.gang].filter(s => s !== C.filmer && !s.cop.kneel && s.pos.distanceTo(me.pos) < WARDEN.reach); if (l.length) { const b = l[C.turn++ % l.length], boot = !!me.prone && C.turn % WARDEN.boot === 0; if (boot) b.cop.boot = W.tick; else b.cop.swing = W.tick; C.due = { t: W.time + (boot ? KICK.windup[0] : WARDEN.wind), by: b, how: boot ? 'boot' : 'rod' }; } C.nextBlow = W.time + WARDEN.every; }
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
export const copPace = () => { const C = W.chase, k = Math.min(1, Math.max(0, (W.time - (C.t0 ?? W.time)) / CHASE.hot)); const P = W.wind ? CHASE.tired : CHASE.pace; return P[0] + (P[1] - P[0]) * k; };
export const chaseMix = (w, mix) => { const C = w.chase; if (C.men) for (const m of C.men) { mix(m.grip); mix(m.cut); mix(m.cuffed ? 1 : 0); mix(m.shockT); mix(m.graceT); } mix(['run', 'caught', 'jail', 'free'].indexOf(C.phase)); mix(STAGES.indexOf(C.stage)); mix(C.grip); mix(C.hidden); mix(C.next); mix(C.strain); mix(C.gate ? 1 : 0); mix(C.hands ? 1 : 0); mix(C.cuffed ? 1 : 0); mix(C.breaks | 0); mix(C.blows | 0); if (C.men && C.calm) { mix(C.who); for (const m of C.men) { mix(m.wanted ? 1 : 0); mix(m.tied ? 1 : 0); } } { const p = w.pilots[C.who], me = p && p.soldier; mix(me && me.prone ? 1 : 0); } if (C.fling) { mix(C.fling.x); mix(C.fling.z); } mix(['in', 'beat', 'out'].indexOf(C.angry)); if (C.sorry) { mix(C.sorry); mix(C.says ? 1 : 0); mix(['hear', 'yes', 'in', 'drag', 'throw'].indexOf(C.out)); } for (const s of C.cops) { mix(s.cop.rope); mix(s.cop.bestT); mix(s.cop.go ? 1 : 0); } if (C.car) { mix(C.car.pos.x); mix(C.car.pos.y); mix(C.car.pos.z); } if (C.at) { mix(C.at.x); mix(C.at.y); mix(C.at.z); } };
