/* Giants, in the rooms with gravity (the forest, the wilds): figures 8, 15 or 25 m tall that hunt the pilots. A giant's body is three boxes (legs, torso, head) among the world's stars
   (part 'giant'), so it is flown into, roped, stood on and seen past exactly as a trunk is, and the boxes move with it (grid.setBox). Its arms are not boxes: each ends in a hand, a ball
   that moves, and a hand that meets a pilot is an impact at the hand's speed, or a grip. One weak spot, a small box at the back of the neck, always behind where the head looks: a blade
   through it at GRAV.giantCut kills the giant, which lies where it fell for the rest of the round, a body to stand on and tie a rope to. A cut on an arm at that speed lames the arm.
   What a giant does (every number is GIANT's):
   - it wanders slowly round where it first stood, and notices a pilot it can see (line of sight through the boxes) within `sight` m in front of its look, or one close behind it (`feel`);
   - it turns to the one it saw (the body slowly, the head faster), walks to it with heavy steps, and when it is in reach swipes (the hand sweeps through it), grabs (the hand closes on it and lifts
     it to the face: the pilot cuts free with a swing of a sword, or the giant's nape is cut, or after `hold` s the pilot is Down) or, at its feet, stomps (an impact round the foot);
   - it never comes nearer the wilds' town than its wall: the gates are open, and giants stay out of the town all the same.
   GIANT.fury above 0 makes them mad (the game's default is 1; 0 is all of the above and nothing more, to the last bit):
   - it knows roughly where the nearest pilot within `smell` is, seen or not, and goes there (to the last place it saw them, then to a guess); the loud and the fast draw it first, and giants gang up;
   - it sprints in bursts, stops dead and lunges, snaps its head, the smallest run on all fours; it leaps at a pilot up a trunk or in the air, shakes the trunk a pilot hangs from (their ropes slip),
     swipes fast and chains swipes, and a glance at its nape sends it into a mad spin. A lamed arm only dangles: it comes on all the same;
   - every blow is wound up first (giantWindup, at least windMin s before it can land), one pilot takes one blow a tick, and a pilot Down or let go has `grace` s before it strikes them again;
   - it tears down a trunk a pilot hides on or behind, or one in its way (treeFall; it lands as a log, treeLand); it follows the scent pilots leave where they touch anything;
   - when it hunts nobody it does odd things out of nowhere: sniffs the ground (giantSniff), stares at nothing or turns its head right round (giantStare), sits, rocks, laughs (giantLaugh);
   - it eats: a pilot held `hold` s is bitten, limb by limb (giantEat, soldier.torn), and a body lying on the ground is picked up and eaten, unless a living pilot draws it off (giantDrop).
   Its mind has a random stream of its own, from the world's seed (never Math.random), so a world replays to the same hash; and its trigonometry is dsin and dcos (constants.js), never Math's, so it is the same in every engine.
   world.giants[i] = { i, size, sc (its scale, from the 15 m figure), h, L (arm), hr (hand), pos (the ground under it), yaw (the body faces [cos, sin] over x, z), look (the head), face (the look, [x, z]),
   boxes, weak, down, upAt, drops, fall, hunt (0 stands, 1 wanders, 2 hunts), target (a soldier's id or -1), act ({ kind, arm, t0, T, ... } or null; t0 later than now: winding up), arms [{ hand, vel, off }],
   held (an id or -1), phase, steps,
   and for the page: mode ('walk' | 'run' | 'crawl' | 'leap' | 'grab' | 'climb' | 'down', and the odd ones: 'sniff' | 'stare' | 'sit' | 'rock' | 'turn' | 'laugh'),
   pose ({ name: the odd one or null, k: 0..1 how far into it, bow: the body bent forward, nod: the head down (up below 0), rock: a sway (rad), sit: 0..1 }), twitch (-1..1, a head snap dying away), spin (rad/s, 0 or the mad spin), low (1 standing, less crouched or on all fours), meal (eating a body) } */
import { V3, GRAV, GIANT, GROUND_START, HX, HY, R, STEP, mulberry, dsin, dcos } from './constants.js';
import { FOREST, BIG, HUNT_WOOD } from './battles.js';
import { W, emit, bind } from './ctx.js';
import { releaseLine } from './line.js';
import { pilotStats, freezePart } from './combat.js';
import { los, losPastGiants, releaseBody } from './physics.js';
import { landing } from './gravity.js';
import { gridOf, near, setBox, changeBox } from './grid.js';

const DEEP = -1000; // a weak spot that is down is this far under the ground: no blade meets it there
const _a = V3(), _b = V3(), _e = V3(), _p = V3(), _sh = V3(), _old = [V3(), V3(), V3()], _near = [];
const smooth = u => u <= 0 ? 0 : u >= 1 ? 1 : u * u * (3 - 2 * u);
const wrap = a => { while (a > Math.PI) a -= 2 * Math.PI; while (a < -Math.PI) a += 2 * Math.PI; return a; };
const groundY = (x, z) => W.groundAt ? W.groundAt(x, z) : -HY; // (the room's floor: the forest's is FOREST.floor, the lab's its own)
const soldier = id => id >= 0 ? W.soldiers[id] : null;
const live = s => s && !s.full && !s.dormant;
// one that may be struck now: alive, not in a hand, and (mad) not struck already this tick nor in their grace
const open = s => live(s) && !s.inHand && (GIANT.fury <= 0 || (s.gHitT !== W.tick && W.time >= (s.gGrace ?? -1)));
// a body to eat: Down, lying free, not eaten yet
const body = s => s && s.full && !s.dormant && !s.inHand && !s.eaten;
const mad = () => GIANT.fury > 0;
// a number of GIANT.mad at the fury now: between calm (the number of the same name), mad (1) and nightmare (2) in a straight line; by size where it is one a size
const CALM = { run: 'walk' };
export function fury(key, size = 1, at0 = GIANT.fury) {
  const e = GIANT.mad[key], f = Math.max(0, Math.min(2, at0)), i = f >= 2 ? 2 : f >= 1 ? 1 : 0, u = i === 2 ? 0 : f - i;
  const at = j => { let v = e[j]; if (v == null) v = GIANT[CALM[key] || key]; return typeof v === 'number' ? v : v[size]; };
  return u === 0 ? at(i) : at(i) + (at(i + 1) - at(i)) * u;
}
// the number at this giant's own fury (the world's, times its temper)
// a giant's own fury: the room's, times its temper, plus the rage of the kills it has heard (rageOf), and never past nightmare
const fz = (g, key) => fury(key, g.size, GIANT.fury * g.kind.temper + rageOf(g));
// the rage left from the giants cut down near it (GIANT.rage): each kill's `add` fades in a straight line over `fade` seconds. Calm giants (fury 0) have none: the title's choice holds
const rageOf = g => mad() && g.rage > 0 ? Math.max(0, g.rage - (W.time - g.rageT) * GIANT.rage.add / GIANT.rage.fade) : 0;
const FAVS = ['swipe', 'grab', 'leap', 'stomp'];

function makeGiant(w, i, x, z, k, y0, size) {
  const rng = mulberry(Math.imul((w.seed >>> 0) ^ (0x5eed1 + i * 0x9E37), 0x27d4eb2d)), m = mad(), V = GIANT.vary, u = () => m ? rng() : 0.5, pm = f => 1 + f * (2 * u() - 1);
  // mad, each is its own: a height in its size's range, arms, a build (thin to heavy), a pace, a temper (its fury, from the world's), a favourite blow, and a face for the drawing. Calm: all alike
  const kind = { height: GIANT.sizes[size] * (m ? pm(V.height) : 1), arm: m ? V.arm[0] + (V.arm[1] - V.arm[0]) * u() : fury('reach'), build: m ? V.build[0] + (V.build[1] - V.build[0]) * u() : 1,
    pace: m ? pm(V.pace) : 1, temper: m ? pm(V.temper) : 1, fav: m ? FAVS[Math.floor(u() * 4)] : null, face: m ? Math.floor(rng() * 0x7fffffff) : 0, climber: false };
  const h = kind.height, boxes = [], yaw = k * Math.PI / 2, sc = h / GIANT.height;
  for (let j = 0; j < 3; j++) { const st = { i: w.stars.length, c: V3(), h: V3(), min: V3(), max: V3(), part: 'giant', giant: i }; w.stars.push(st); boxes.push(st); }
  const g = { i, size, sc, kw: sc * kind.build, h, L: kind.arm * h, hr: GIANT.hand[0] + GIANT.hand[1] * h, pos: V3(x, y0, z), home: V3(x, y0, z), k, yaw, look: yaw, face: [Math.round(dcos(yaw)), Math.round(dsin(yaw))],
    boxes, weak: { c: V3(), h: V3(), min: V3(), max: V3() }, down: false, dead: false, upAt: 0, drops: 0, fall: [1, 0],
    hunt: 0, rage: 0, rageT: 0, waitT: 2 + w.giantRng() * 4, goal: V3(x, y0, z), target: -1, seenT: -1e9, saw: {}, lastAt: V3(), act: null, cd: 0, held: -1, phase: 0, steps: 0,
    arms: [0, 1].map(() => ({ hand: V3(), vel: V3(), off: 0 })),
    // the madness: its own stream (so a calm world draws nothing more from the giants' one), and what the page draws
    rng, kind, mode: 'walk', twitch: 0, spin: 0, low: 1, meal: false, run: false, crawl: false, climb: null,
    runT: 0, stopT: -1, lungeT: -1, spinT: -1, spinDir: 1, leapAt: 0, shakeAt: 0, screamT: -1, roughT: -1, noteT: -1e9, vy: 0,
    // the odd things it does when it hunts nobody (mad only: calm, nothing is drawn from its stream and it never starts), the trunk it shook last, and when it may fell one
    orng: m ? mulberry(Math.imul((w.seed >>> 0) ^ (0x0dd5 + i * 0x2c1b), 0x165667B1)) : null, odd: null, oddAt: Infinity, pose: { name: null, k: 0, bow: 0, nod: 0, rock: 0, sit: 0 }, shook: -1, fellAt: 0, mealAt: 0,
    // the wounds (any fury): the knees lamed [left, right], on its knees ({ t0, T } or null; knelt: low still coming back up), the eyes put out [left, right], blind (both)
    knees: [false, false], kneel: null, knelt: false, eyes: [false, false], blind: false };
  if (m) g.oddAt = GIANT.odd.gap[0] + g.orng() * (GIANT.odd.gap[1] - GIANT.odd.gap[0]); // (its own stream: the odd things draw nothing from the one its blows are chosen by)
  place(g, w.stars); for (let j = 0; j < 2; j++) restHand(g, j, g.arms[j].hand, 0);
  return g;
}
// mad: one giant in each room, where the seed says, climbs
function climbers(w) { if (!mad() || !w.giants.length) return; const g = w.giants[Math.floor(mulberry(Math.imul((w.seed >>> 0) ^ 0xc11b, 0x9E3779B1))() * w.giants.length)]; g.kind.climber = true; }
// FOREST.giants of them, from the world's seed: in the hunt in its meadows (HUNT_WOOD), elsewhere in the middle of lanes (the squares between four trunks), never within GIANT.clear of where a suit starts,
// and never on the open line between the gates. They come in pairs through the centre of the room, so neither side has more of them near it, and the odd one goes where the seed says.
// All of the middle size: a lane is 18 m wide (the wilds have all three)
export function makeGiants(w) {
  const F = FOREST, r = mulberry(Math.imul((w.seed >>> 0) ^ 0x61a17, 0x9E3779B1)), cells = [], lane = i => (i - (F.n - 2) / 2) * F.pitch, start = (GROUND_START[w.map] || [Infinity])[0];
  w.giantRng = mulberry(Math.imul((w.seed >>> 0) ^ 0x9147d, 0x85EBCA6B));
  const hunt = w.battle === 'hunt', T = HUNT_WOOD; // (the hunt's own forest (battles.js huntWoodLayout): its meadows, and the odd one in the middle)
  if (hunt) for (const [x, z] of T.meadows) cells.push([Math.round(x + (r() * 2 - 1) * T.jitter), Math.round(z + (r() * 2 - 1) * T.jitter)]);
  else for (let j = 0; j < F.n - 1; j++) for (let i = 0; i < F.n - 1; i++) { const x = lane(i), z = lane(j); if (x !== 0 && (z > 0 || (z === 0 && x > 0)) && Math.abs(z) <= start - GIANT.clear) cells.push([x, z]); }
  const spots = []; const add = (x, z, k, size) => spots.push([x, z, k, size]);
  for (let n = 0; n < Math.floor(F.giants / 2) && cells.length; n++) { const [x, z] = cells.splice(Math.floor(r() * cells.length), 1)[0], k = Math.floor(r() * 4), size = 1; add(x, z, k, size); add(-x, -z, (k + 2) % 4, size); }
  if (F.giants % 2 && hunt) add(T.middle[0], T.middle[1], Math.floor(r() * 4), 1);
  else if (F.giants % 2 && cells.length) { const [x, z] = cells.splice(Math.floor(r() * cells.length), 1)[0], sg = r() < 0.5 ? -1 : 1; add(sg * x, sg * z, Math.floor(r() * 4), 1); }
  w.giants = spots.map(([x, z, k, size], i) => makeGiant(w, i, x, z, k, FOREST.floor, size)); climbers(w);
}
// giants where a map says: [x, y of the ground under it, z, the way it faces, size] each (the wilds)
export function placeGiants(w, spots) { w.giantRng = mulberry(Math.imul((w.seed >>> 0) ^ 0x9147d, 0x85EBCA6B)); w.giants = []; for (const [x, y, z, k, size = 1] of spots) w.giants.push(makeGiant(w, w.giants.length, x, z, k, y, size)); climbers(w); }
// an ambush (createWorld's ambush: true; called once the suits stand at their starts): every giant still up waits in a ring GIANT.ambush.r m round the pilots' start (the human pilots', or every suit's where
// there are none), spread evenly from an angle the giants' stream draws and moved a little by it, each facing in and already hunting the suit nearest it. A spot that is not free (a trunk, a wall, the
// room's edge, another giant: free) is turned round the ring a `tries`th of a turn at a time, to one side and the other, until one is, and with none on that ring the ring twice as far, three times, up to `rings` (the wilds' hunters start inside the town, where no giant goes: there they wait outside its wall); with none at all it stays where the room put it, hunting all the same.
// From then on W.ambush is what the senses, free() and the leap read: a giant knows where every pilot is at any distance (knows), seen or not, and never gives them up.
// A big room's hunt (bigmaps.js) keeps its waves: the ring is the first wave only, and each later wave knows the pilots, and so comes hunting, from the moment its time comes
export function ambushGiants(w) {
  bind(w); const A = GIANT.ambush, r = w.giantRng, up = (w.giants || []).filter(g => !g.down && !(g.wave > 0)), prey = w.soldiers.filter(s => live(s) && !s.shy); let own = prey.filter(s => s.pilot != null); if (!own.length) own = prey; if (!up.length || !own.length) return;
  w.ambush = true; let cx = 0, cz = 0; for (const s of own) { cx += s.pos.x / own.length; cz += s.pos.z / own.length; }
  const a0 = r() * 2 * Math.PI, slot = 2 * Math.PI / up.length, turn = 2 * Math.PI / A.tries;
  up.forEach((g, n) => { const a = a0 + n * slot + (r() * 2 - 1) * A.jitter * slot, y0 = g.pos.y;
    for (let t = 0; t < A.tries * A.rings; t++) { const u = t % A.tries, d = A.r * (1 + Math.floor(t / A.tries)), b = a + (u % 2 ? 1 : -1) * Math.ceil(u / 2) * turn, x = cx + dcos(b) * d, z = cz + dsin(b) * d; g.pos.y = groundY(x, z); // (free measures the step up from where it stands: it is set down, not walked there)
      if (!free(g, x, z)) { g.pos.y = y0; continue; } g.pos.set(x, g.pos.y, z); g.home.copy(g.pos); g.goal.copy(g.pos); break; }
    let t = null, bd = Infinity; for (const s of prey) { const d = Math.hypot(s.pos.x - g.pos.x, s.pos.z - g.pos.z); if (d < bd) { bd = d; t = s; } }
    g.yaw = g.look = Math.atan2(t.pos.z - g.pos.z, t.pos.x - g.pos.x); g.k = ((Math.round(g.yaw / (Math.PI / 2)) % 4) + 4) % 4; g.odd = null; g.march = false;
    g.hunt = 2; g.target = t.id; g.lastAt.copy(t.pos); g.seenT = g.noteT = W.time; g.roughT = W.time + 4; g.saw[t.id] = W.time; emit('giantSee', { giant: g.i, id: t.id });
    place(g); for (let j = 0; j < 2; j++) restHand(g, j, g.arms[j].hand, 0); });
}

/* ---- the body ---- */
// the boxes of a standing giant from its place, its yaw and its look: each part's footprint turned with the body (a box round it, over the ground), the weak spot behind the look.
// Crouched or on all fours (low under 1) every height is that much lower
function place(g, list = W.stars) {
  const G = GIANT, k = g.kw, v = g.sc * g.low, c = snap(Math.abs(dcos(g.yaw))), s = snap(Math.abs(dsin(g.yaw)));
  [[G.legs, 0], [G.torso, G.legs[1]], [G.head, G.height - G.head[1]]].forEach(([[a, t, d], up], j) => setBox(list, g.boxes[j], g.pos.x, g.pos.y + (up + t / 2) * v, g.pos.z, (s * a + c * d) / 2 * k, t / 2 * v, (c * a + s * d) / 2 * k));
  const lc = snap(dcos(g.look)), ls = snap(dsin(g.look)), back = (G.torso[2] - G.weak[2]) / 2 * k, [a, t, d] = G.weak, wc = Math.abs(lc), ws = Math.abs(ls);
  g.face[0] = lc; g.face[1] = ls; box(g.weak, g.pos.x - lc * back, g.pos.y + (g.odd && g.odd.kind === 'sniff' ? 0.15 * G.height * g.sc : G.weakUp * v), /* (sniffing, nose to the dirt: the nape is down by the ground, as the page draws it) */ g.pos.z - ls * back, (ws * a + wc * d) / 2 * k, t / 2 * g.sc, (wc * a + ws * d) / 2 * k);
}
const snap = v => Math.abs(v) < 1e-12 ? 0 : Math.abs(Math.abs(v) - 1) < 1e-12 ? Math.sign(v) : v; // (a giant facing along an axis has the boxes it always had, to the last bit)
const box = (b, x, y, z, hx, hy, hz) => { b.c.set(x, y, z); b.h.set(hx, hy, hz); b.min.set(x - hx, y - hy, z - hz); b.max.set(x + hx, y + hy, z + hz); };
// a giant that is down lies on its face along the way it fell (the nearer of x and z to where its body faced): legs, torso and head end to end, as thick as each is deep
function lie(g) {
  const G = GIANT, k = g.sc, kw = g.kw, [dx, dz] = g.fall, y = g.pos.y;
  [[G.legs, 0], [G.torso, G.legs[1]], [G.head, G.height - G.head[1]]].forEach(([[a, t, d], at], j) => { const m = (at + t / 2) * k, al = t / 2 * k, ac = a / 2 * kw;
    setBox(W.stars, g.boxes[j], g.pos.x + dx * m, y + d / 2 * kw, g.pos.z + dz * m, dx ? al : ac, d / 2 * kw, dx ? ac : al); });
  box(g.weak, g.pos.x, DEEP, g.pos.z, 0.1, 0.1, 0.1);
}
// where a shoulder is: 0 the left, 1 the right
const side = j => j ? 1 : -1;
function shoulder(g, j, out) { const c = dcos(g.yaw), s = dsin(g.yaw), off = side(j) * GIANT.torso[0] / 2 * g.kw * 0.95; return out.set(g.pos.x - s * off, g.pos.y + GIANT.shoulder * g.h * g.low, g.pos.z + c * off); }
// a hand at rest: hanging past the knee, the arms too long, swinging a little with the walk. Mad: on all fours the hands are front feet, sprinting they trail behind, and a lamed arm dangles
function restHand(g, j, out, swing) {
  const c = dcos(g.yaw), s = dsin(g.yaw), o = side(j); shoulder(g, j, out);
  if (g.climb) { const up = (0.3 + 0.2 * o * swing) * g.L; return out.set(out.x + c * 0.3 * g.L, out.y + up, out.z + s * 0.3 * g.L); } // (hands up the trunk)
  if (g.crawl) { const fw = (0.45 + o * swing * 0.25) * g.L; return out.set(out.x + c * fw - s * o * 0.15 * g.L, g.pos.y + g.hr, out.z + s * fw + c * o * 0.15 * g.L); }
  if (mad() && g.arms[j].off > W.time) { const fw = o * swing * 0.3 * g.L; return out.set(out.x + c * fw, out.y - 0.98 * g.L, out.z + s * fw); }
  if (g.run) { const fw = -(0.4 + o * swing * 0.1) * g.L; return out.set(out.x + c * fw - s * o * 0.25 * g.L, out.y - 0.5 * g.L, out.z + s * fw + c * o * 0.25 * g.L); }
  const fw = 0.12 * g.L + o * swing * 0.18 * g.L; return out.set(out.x + c * fw - s * o * 0.1 * g.L, out.y - 0.93 * g.L, out.z + s * fw + c * o * 0.1 * g.L);
}

// every rope on the giant's boxes, or wrapped round them, comes off
function unrope(g) { for (const o of W.soldiers) for (const l of [o.line, o.line2]) { if (!l || l.body) continue; if (l.wraps && l.wraps.some(w => g.boxes.includes(w.st))) { releaseLine(o, false, l); continue; } if (g.boxes.some(b => Math.max(b.min.x - l.at.x, l.at.x - b.max.x, b.min.y - l.at.y, l.at.y - b.max.y, b.min.z - l.at.z, l.at.z - b.max.z) < 0.2)) releaseLine(o, false, l); } }

/* ---- the sandbox (sandbox.js): a giant made, moved or taken away while the battle runs ---- */
// one more giant standing on the ground at x, z, facing k quarter turns from +x, of size 0, 1 or 2 (GIANT.sizes). Its boxes go at the end of the world's stars (the grid is built again for the longer list)
export function addGiant(w, x, z, k, size) {
  bind(w); if (!w.giants) w.giants = []; if (!w.giantRng) w.giantRng = mulberry(Math.imul((w.seed >>> 0) ^ 0x9147d, 0x85EBCA6B));
  const g = makeGiant(w, w.giants.length, x, z, k, groundY(x, z), size); w.giants.push(g); return g;
}
// a standing giant set down at x, z, which is its home from then on (where the range stands it again)
export function putGiant(w, g, x, z) {
  bind(w); if (g.down) return false; unrope(g); if (g.held >= 0) letGo(g, 'drop', null); g.act = null;
  g.pos.set(x, groundY(x, z), z); g.home.copy(g.pos); g.goal.copy(g.pos); g.vy = 0; g.climb = null; place(g); for (let j = 0; j < 2; j++) restHand(g, j, g.arms[j].hand, 0); return true;
}
// a giant taken out of the room: it lets go of whoever it holds, every rope on it comes off, and its boxes go far under the ground. It counts as down and dead from then on, so nothing hunts it, cuts it or stands it again (gone)
export function removeGiant(w, g) {
  bind(w); unrope(g); if (g.held >= 0) letGo(g, 'drop', null);
  g.down = g.dead = g.gone = true; g.upAt = Infinity; g.act = null; g.hunt = 0; g.target = -1; g.meal = false; g.climb = null; g.mode = 'down';
  for (const b of g.boxes) setBox(W.stars, b, g.pos.x, DEEP, g.pos.z, 0.1, 0.1, 0.1); box(g.weak, g.pos.x, DEEP, g.pos.z, 0.1, 0.1, 0.1);
}

/* ---- going down and getting up ---- */
// the giant goes down, cut by s with a blade moving at `speed` against it: dead, for the rest of the round, a body on the ground to stand on and tie to. Ropes on it as it falls have nothing to hold; a pilot in its hand falls free
export function dropGiant(g, s, speed, at) {
  if (g.down) return;
  unrope(g);
  if (g.held >= 0) letGo(g, 'nape', s);
  const c = dcos(g.yaw), sn = dsin(g.yaw); g.fall = Math.abs(c) >= Math.abs(sn) ? [Math.sign(c), 0] : [0, Math.sign(sn)];
  if (mad()) { g.pos.y = groundY(g.pos.x, g.pos.z); g.vy = 0; g.low = 1; g.spin = 0; g.spinT = -1; g.meal = false; setRun(g, false, false); unclimb(g); }
  g.down = true; g.dead = true; g.upAt = Infinity; g.drops++; g.act = null; g.hunt = 0; g.target = -1; g.mode = 'down'; lie(g);
  const ps = pilotStats(s); if (ps) ps.giants++; if (W.arena === 'hunt' && W.score) W.score[0]++;
  emit('giantDown', { giant: g.i, by: s.id, speed, own: s.vel.length(), tick: W.tick, at: at.toArray(), fall: g.fall.slice(), size: g.size });
  rage(g, s);
}
// a giant cut down stands again whole where it first stood, facing as it did, every wound healed (the range: modes.js). Nothing else raises the dead
export function raiseGiant(w, g) {
  bind(w); g.down = g.dead = false; g.upAt = 0; g.act = null; g.held = -1; g.meal = false; g.hunt = 0; g.target = -1; g.mode = 'walk'; g.cd = 0; g.vy = 0; g.low = 1; g.spin = 0; g.spinT = -1; g.run = g.crawl = false; g.climb = null; g.odd = null;
  g.knees = [false, false]; g.kneel = null; g.knelt = false; g.eyes = [false, false]; g.blind = false; g.rage = 0;
  g.pos.copy(g.home); g.yaw = g.look = g.k * Math.PI / 2; for (const A of g.arms) { A.off = 0; A.vel.set(0, 0, 0); }
  place(g); for (let j = 0; j < 2; j++) restHand(g, j, g.arms[j].hand, 0);
}
// a giant cut down: every giant still up within GIANT.rage.r drops any meal and turns to hunt the one who cut it, and a mad one grows madder for a while (up to `most` over the room's fury); a calm one only turns to them
function rage(g, s) {
  for (const o of W.giants) { if (o === g || o.down || Math.hypot(o.pos.x - g.pos.x, o.pos.z - g.pos.z) > GIANT.rage.r) continue;
    if (mad()) { o.rage = Math.min(GIANT.rage.most, rageOf(o) + GIANT.rage.add); o.rageT = W.time; }
    if (o.meal) { const was = o.target; if (o.held >= 0) letGo(o, 'drop', null); else if (o.act && o.act.kind === 'grab') { o.act = null; o.cd = fz(o, 'cd'); } o.meal = false; o.mealAt = W.time + GIANT.mealWait; emit('giantDrop', { giant: o.i, victim: was, id: s.id }); } // (rage beats hunger: the meal is dropped, as for a pilot it has seen)
    sight(o, s); emit('giantRage', { giant: o.i, by: s.id, cause: g.i, rage: rageOf(o) }); }
}
// a scream, for the page (mad only): when it spots a pilot, and when it is hurt (not more than once each screamGap)
function scream(g, why) { if (!mad() || (why !== 'see' && W.time < g.screamT)) return; g.screamT = W.time + GIANT.screamGap; emit('giantScream', { giant: g.i, size: g.size, why }); }
// a blade met it and did not drop it (blade.js): 'nape' (a glance at the weak spot: the mad spin), 'arm' (a glance off an arm) or 'body'. Calm: nothing
export function hurtGiant(g, s, how) {
  if (!mad() || g.down) return; scream(g, how === 'body' ? 'hit' : how);
  if (how === 'nape') { g.spinT = W.time + fz(g, 'spin'); g.spinDir = g.rng() < 0.5 ? -1 : 1; if (g.act && g.act.kind !== 'hold') g.act = null; }
}

/* ---- the senses ---- */
// every fifth of a second, the nearest pilot it can see. Seen: hunted, and the first sight of a new one is an event (the client's sting)
const eyeOf = (g, out) => { const f = GIANT.torso[2] / 2 * g.kw + 0.5; return out.set(g.pos.x + g.face[0] * f, g.pos.y + (GIANT.height - GIANT.head[1] / 2) * g.sc * g.low, g.pos.z + g.face[1] * f); }; // (in front of its own torso, so it never sees itself)
// Mad, it looks ahead and down: above its head it sees less far the higher the look, a pilot keeping still is seen at stillSee of the range, and nothing above its head is felt behind it
export function giantSees(g, s) {
  if (!live(s) || s.inHand || g.blind) return false; eyeOf(g, _e); _a.subVectors(s.pos, _e); const d = _a.length(); let far = GIANT.sight, feel = GIANT.feel;
  if (g.eyes[0] !== g.eyes[1] && (_a.z * g.face[0] - _a.x * g.face[1]) * (g.eyes[0] ? -1 : 1) > 0) far *= GIANT.eye.half; // (one eye out: on its side it sees half as far. Its right is +, its left -)
  if (mad()) { if (_a.y > 0) { far *= 1 - GIANT.upBlind * _a.y / Math.max(d, 1e-6); feel = 0; } if (!loud(s)) far *= GIANT.stillSee; } if (d > far) return false;
  const hz = Math.hypot(_a.x, _a.z); if (d > feel && hz > 1e-6 && (_a.x * g.face[0] + _a.z * g.face[1]) / hz < GIANT.fov) return false;
  return W.ambush ? losPastGiants(_e, s.pos) : los(_e, s.pos); // (an ambush: no giant hides a pilot from another, nor from itself bent over them)
}
// the speed a blade needs through the nape (blade.js): GRAV.giantCut, and mad, up to sidePass more as the suit's flight is level rather than a dive down onto it
export function napeNeed(g, s) { if (!mad()) return GRAV.giantCut; const v = s.vel.length(), dive = v > 1e-6 ? Math.max(0, Math.min(1, -s.vel.y / v)) : 0; return GRAV.giantCut * (1 + GIANT.sidePass * (1 - dive)); }
// a sword swung in a giant's fist (blade.js): calm, it cuts the fingers and the pilot falls free; mad, nothing does but the giant's death
export function fistSwing(g, s) { if (!mad()) cutArm(g, s.inHand.arm, s, 0, 'hand'); }
function sight(g, best) { if (g.target !== best.id && !(W.time - (g.saw[best.id] ?? -1e9) < 20)) { emit('giantSee', { giant: g.i, id: best.id }); scream(g, 'see'); } g.saw[best.id] = W.time; g.target = best.id; g.seenT = W.time; g.lastAt.copy(best.pos); g.hunt = 2; }
// in an ambush, does this giant know where the pilots are? All of them, but a big hunt's wave that has not come yet
const knows = g => !!W.ambush && !(W.bh && g.wave > W.bh.wave);
const nearestLive = g => { let best = null, bd = Infinity; for (const s of W.soldiers) { if (!live(s) || s.inHand || s.shy) continue; const d = s.pos.distanceToSquared(g.pos); if (d < bd) { bd = d; best = s; } } return best; };
// a soldier giants keep away from (sim/extras.js shy) is never one they hunt: one hunted already is given up
function unshy(g) { const t = soldier(g.target); if (t && t.shy && g.held !== t.id) { g.target = -1; g.hunt = 0; g.meal = false; g.waitT = W.time + 2; } }
function senses(g) {
  if (g.order) return; if (W.shy) unshy(g); // (an order from outside chooses instead: obey)
  let best = null, bd = Infinity;
  for (const s of W.soldiers) { if (!live(s) || s.shy) continue; const d = s.pos.distanceToSquared(g.pos); if (d < bd && giantSees(g, s)) { best = s; bd = d; } }
  if (best) sight(g, best);
  else if (knows(g) && (best = nearestLive(g))) { g.target = best.id; g.lastAt.copy(best.pos); g.hunt = 2; g.noteT = W.time; } // (an ambush: it knows where the nearest one is, seen or not, and never gives them up)
  else if (g.hunt === 2 && W.time - (g.blind ? Math.max(g.seenT, g.noteT) : g.seenT) > GIANT.forget) { g.hunt = 0; g.target = -1; g.waitT = W.time + 2; } // (blind: it hunts what it last heard)
}
// how loud a pilot is: its speed, a rope just fired, a sword swinging. Loud enough, or seen, and it holds a mad giant's attention over a body
const ropeFresh = s => (s.line && s.line.t < 1) || (s.line2 && s.line2.t < 1);
const noise = s => s.vel.length() * GIANT.draw[0] + (ropeFresh(s) ? GIANT.draw[1] : 0) + (s.arc ? GIANT.draw[2] : 0);
const loud = s => s.vel.length() > GIANT.quiet || ropeFresh(s) || !!s.arc;
// mad: every pilot within smell is scored (the distance, less the noise, less a share for each other giant on them, less sight), and the best is hunted, exactly if seen and roughly if not.
// With nobody seen or loud, a body near is eaten; a pilot seen or loud draws it off one
function sensesMad(g) {
  const G = GIANT; if (g.held >= 0 && !g.meal) return; // (one in its fist has all of it)
  if (g.order) return; if (W.shy) unshy(g); // (an order from outside chooses instead: obey)
  const R2 = fz(g, 'smell'); let best = null, bs = Infinity, bSeen = false;
  for (const s of W.soldiers) { if (!live(s) || s.inHand || s.shy) continue; const d = Math.hypot(s.pos.x - g.pos.x, s.pos.z - g.pos.z); const kn = knows(g); if (d > R2 && !kn) continue; // (an ambush: however far, and the still and the hidden too)
    const seen = giantSees(g, s); if (!seen && !loud(s) && !kn) continue;
    let sc = d - noise(s) - (seen ? G.draw[3] : 0); for (const h of W.giants) if (h !== g && !h.down && h.target === s.id && !h.meal) sc -= G.gang;
    if (sc < bs) { bs = sc; best = s; bSeen = seen; } }
  const hooked = best && (bSeen || loud(best) || knows(g));
  if (g.meal && hooked) { const was = g.target; if (g.held >= 0) letGo(g, 'drop', null); else if (g.act && g.act.kind === 'grab') { g.act = null; g.cd = fz(g, 'cd'); } g.meal = false; g.mealAt = W.time + G.mealWait; emit('giantDrop', { giant: g.i, victim: was, id: best.id }); }
  if (!hooked && !g.meal && W.time >= g.mealAt) { let food = null, fd = Infinity; for (const s of W.soldiers) { if (!body(s) || s.shy) continue; const d = Math.hypot(s.pos.x - g.pos.x, s.pos.z - g.pos.z); if (d < R2 && d < fd) { fd = d; food = s; } }
    if (food) { g.meal = true; g.target = food.id; g.hunt = 2; } }
  if (g.meal) { const t = soldier(g.target); if (g.held < 0 && !(t && body(t)) && !(g.act && g.act.kind === 'grab')) { g.meal = false; g.target = -1; } else if (t) g.lastAt.copy(t.pos); return; }
  if (!best) { if (g.hunt === 2 && W.time - (g.blind ? Math.max(g.seenT, g.noteT) : g.seenT) > G.forget) { g.hunt = 0; g.target = -1; g.waitT = W.time + 2; } return; }
  if (bSeen) { sight(g, best); g.roughT = W.time + 4; g.noteT = W.time; return; }
  // out of sight: to the last place it saw them, and when it gets there (or after a while) to a guess at where they are
  if (knows(g)) g.lastAt.copy(best.pos); // (an ambush: no guess, it knows)
  else if (g.target !== best.id || g.hunt !== 2 || W.time > g.roughT || Math.hypot(g.lastAt.x - g.pos.x, g.lastAt.z - g.pos.z) < 8) {
    const a = g.rng() * 2 * Math.PI, d = g.rng() * G.rough; g.lastAt.set(best.pos.x + dcos(a) * d, best.pos.y, best.pos.z + dsin(a) * d); g.roughT = W.time + 4; }
  g.target = best.id; g.hunt = 2; g.noteT = W.time;
}

/* ---- walking ---- */
// can the giant stand at x, z? Nothing upright (a trunk, a bough, a wall, a house, another giant) in the square of its torso over the ground between its knees and its head,
// a step up no higher than its knee, inside the room, never in the forest's start strips (but in an ambush, where the giants come to the pilots: W.ambush opens them for the whole battle) and never inside the wilds' town wall
let _blk = null; // the box free() last found in the way
function free(g, x, z) {
  const fr = GIANT.torso[0] / 2 * g.kw, y = groundY(x, z); _blk = null;
  if (y - g.pos.y > 0.3 * g.h) return false;
  if (Math.abs(x) > HX - fr - 2 || Math.abs(z) > (W.groundAt || W.ambush ? HX : (GROUND_START[W.map] || [HX])[0] - 14) - fr) return false;
  if (W.town && Math.hypot(x - W.town.x, z - W.town.z) < W.town.r + fr + 6) return false;
  const list = near(gridOf(W), x - fr, z - fr, x + fr, z + fr, _near);
  for (let j = 0; j < list.length; j++) { const st = W.stars[list[j]]; if (st.giant === g.i && st.part === 'giant' || st.part === 'ground' || st.part === 'bed') continue;
    if (st.max.x > x - fr && st.min.x < x + fr && st.max.z > z - fr && st.min.z < z + fr && st.max.y > y + 0.25 * g.h && st.min.y < y + g.h) { _blk = st; return false; } }
  return true;
}
function setRun(g, run, crawl) { if (g.crawl !== crawl) emit('giantCrawl', { giant: g.i, on: crawl, size: g.size }); g.run = run; g.crawl = crawl; }
// mad: sprints in bursts with a walk between (the smallest on all fours for some), and while it sprints sudden stops and lunges
function gait(g, pace, dt) {
  const G = GIANT, r = g.rng;
  if (g.hunt !== 2 || !pace || g.meal || g.held >= 0) { if (g.run || g.crawl) setRun(g, false, false); return; }
  if (W.time >= g.runT) { if (g.run) { setRun(g, false, false); g.runT = W.time + G.burst[2] + r() * (G.burst[3] - G.burst[2]); } else { setRun(g, true, g.size === 0 && r() < fz(g, 'crawl')); g.runT = W.time + G.burst[0] + r() * (G.burst[1] - G.burst[0]); } }
  if (g.run && W.time >= g.stopT && W.time >= g.lungeT && r() < fz(g, 'lunge') * dt) {
    if (r() < 0.5) g.stopT = W.time + G.stop[0] + r() * (G.stop[1] - G.stop[0]); else { g.lungeT = W.time + G.lungeFor; emit('giantLunge', { giant: g.i, size: g.size }); } }
}
// mad: the head snaps to one side now and then, and the twitch dies away (the nape goes with the look: a snap can show it)
function twitch(g, dt) {
  const G = GIANT, f = G.twitchFade * dt; g.twitch = g.twitch > 0 ? Math.max(0, g.twitch - f) : Math.min(0, g.twitch + f);
  if (g.rng() < fz(g, 'twitch') * dt) { const k = g.rng() * 2 - 1; g.twitch = k; g.look = wrap(g.yaw + Math.max(-G.neck, Math.min(G.neck, wrap(g.look + k * G.snap - g.yaw)))); }
}
// an order from outside (the sandbox's set on a giant) in place of the senses' choice: [x, z, pace] to walk to, or null to stand where it is.
// go: to a point, and stands there; strike: hunts that soldier and counts him as seen; follow: keeps d m from that soldier; stop: stands. A soldier gone, Down or kept away from: it stands
function obey(g) {
  const o = g.order; if (g.odd) endOdd(g); if (g.held < 0) g.meal = false;
  if (o.stop) { g.hunt = 0; g.target = -1; return null; }
  if (o.go) { const [x, z] = o.go; g.hunt = 1; g.target = -1; g.march = false; g.goal.set(x, 0, z); return Math.hypot(x - g.pos.x, z - g.pos.z) < 2 ? null : [x, z, 1]; }
  const f = o.follow, t = soldier(f ? f.id : o.strike); if (!live(t) || t.shy) { g.hunt = 0; g.target = -1; return null; }
  const dx = g.pos.x - t.pos.x, dz = g.pos.z - t.pos.z, d = Math.hypot(dx, dz);
  if (f) { g.hunt = 1; g.target = -1; g.march = false; if (Math.abs(d - f.d) < 1) return [t.pos.x, t.pos.z, 0]; // (at its distance: it stands and faces him)
    const x = d > 1e-6 ? t.pos.x + dx / d * f.d : t.pos.x + f.d, z = d > 1e-6 ? t.pos.z + dz / d * f.d : t.pos.z; g.goal.set(x, 0, z); return [x, z, 1]; }
  g.hunt = 2; g.target = t.id; g.lastAt.copy(t.pos); g.seenT = g.noteT = W.time; return [t.pos.x, t.pos.z, d > g.L * 0.55 ? 1 : 0];
}
// soldiers giants keep away from (W.shy: sim/extras.js shy, r m): a goal inside one's ring is moved out to its edge, and a giant inside it walks out
const _off = [0, 0];
function keepOff(g, gx, gz, pace) {
  for (const s of W.soldiers) { if (!s.shy || s.gone) continue; const r = s.shy, px = s.pos.x, pz = s.pos.z; let dx = g.pos.x - px, dz = g.pos.z - pz, d = Math.hypot(dx, dz);
    if (d < r) { if (d < 1e-6) { dx = 1; dz = 0; d = 1; } gx = px + dx / d * (r + g.L); gz = pz + dz / d * (r + g.L); pace = Math.max(pace, 1); break; }
    dx = gx - px; dz = gz - pz; const e = Math.hypot(dx, dz); if (e < r) { if (e < 1e-6) { dx = g.pos.x - px; dz = g.pos.z - pz; } const k = r / Math.hypot(dx, dz); gx = px + dx * k; gz = pz + dz * k; } }
  _off[0] = gx; _off[1] = gz; return pace;
}
// a step to x, z that would take the giant inside such a ring, or deeper into it, is not taken
const shyOk = (g, x, z) => { for (const s of W.soldiers) { if (!s.shy || s.gone) continue; const d = Math.hypot(x - s.pos.x, z - s.pos.z); if (d < s.shy && d < Math.hypot(g.pos.x - s.pos.x, g.pos.z - s.pos.z)) return false; } return true; };
function walk(g, dt) {
  const G = GIANT, m = mad(), t = soldier(g.target), busy = !!g.act; let gx = g.pos.x, gz = g.pos.z, pace = 0;
  if (m && W.time < g.spinT) { g.spin = G.spinRate * g.spinDir; g.yaw = wrap(g.yaw + g.spin * dt); g.look = g.yaw; return; } g.spin = 0;
  if (g.climb) { climbStep(g, dt); return; }
  const ord = g.order ? obey(g) : undefined; if (ord === null) return; // (an order: where to go, or stand)
  if (m && g.odd) { oddStep(g, dt); return; }
  if (m && !g.order && g.hunt !== 2 && !busy && !g.meal && g.held < 0 && !g.march && !g.kneel && W.time >= g.oddAt) { startOdd(g); if (g.odd) { oddStep(g, dt); return; } }
  if (ord) { gx = ord[0]; gz = ord[1]; pace = ord[2]; }
  else if (g.hunt === 2) { const at = t && live(t) && W.time - g.seenT < 1 ? t.pos : g.lastAt; gx = at.x; gz = at.z; if (Math.hypot(gx - g.pos.x, gz - g.pos.z) > g.L * 0.55) pace = 1; }
  else if (W.time >= g.waitT) {
    if (g.hunt !== 1 || Math.hypot(g.goal.x - g.pos.x, g.goal.z - g.pos.z) < 4) {
      if (g.march && g.hunt === 1 && Math.hypot(g.home.x - g.pos.x, g.home.z - g.pos.z) > G.roam) g.goal.copy(g.home); // (sent somewhere (bigStep), past a turn off its way: on to where it was sent)
      else { if (g.march) g.march = false; const r = W.giantRng, a = r() * 2 * Math.PI, d = r() * G.roam;
        if (g.hunt === 1) { g.hunt = 0; g.waitT = W.time + 2 + r() * 5; } else { g.hunt = 1; g.goal.set(g.home.x + dcos(a) * d, 0, g.home.z + dsin(a) * d); } } }
    gx = g.goal.x; gz = g.goal.z; pace = g.hunt === 1 ? (g.march ? BIG.pace : G.wander) : 0;
  }
  if (W.shy) { pace = keepOff(g, gx, gz, pace); gx = _off[0]; gz = _off[1]; }
  if (g.kneel) pace = 0; // (on its knees: it turns, it does not walk)
  // the body turns toward where it goes (or what it hunts), the head toward what it hunts, as far as the neck lets it
  const want = Math.atan2(gz - g.pos.z, gx - g.pos.x), dist = Math.hypot(gx - g.pos.x, gz - g.pos.z), turn = (m ? fz(g, 'turn') : G.turn[g.size]) * dt * (g.kneel ? G.knee.turn : 1);
  if (dist > 0.5) g.yaw = wrap(g.yaw + Math.max(-turn, Math.min(turn, wrap(want - g.yaw))));
  const lookAt = g.hunt === 2 && dist > 0.5 ? want : g.yaw, lw = wrap(Math.max(-G.neck, Math.min(G.neck, wrap(lookAt - g.yaw))) + g.yaw), lt = (m ? fz(g, 'look') : G.look) * dt;
  g.look = wrap(g.look + Math.max(-lt, Math.min(lt, wrap(lw - g.look))));
  if (m) { twitch(g, dt); gait(g, pace, dt); }
  if (busy || !pace) return;
  let sp0 = G.walk[g.size];
  if (m && g.hunt === 2) { if (W.time < g.stopT) return; if (g.run) sp0 = fz(g, 'run') * (g.crawl ? G.crawlFast : 1); if (W.time < g.lungeT) sp0 *= G.lungeFast; sp0 *= g.kind.pace; }
  if (g.knees[0] || g.knees[1]) sp0 *= G.knee.limp[g.knees[0] + g.knees[1]]; // (a lamed knee: it limps)
  const sp = sp0 * pace * Math.max(0, dcos(wrap(want - g.yaw))), stepLen = Math.min(sp * dt, Math.max(0, dist - (g.hunt === 2 ? g.L * 0.5 : 0))); if (stepLen <= 1e-6) return;
  const c = dcos(g.yaw), s = dsin(g.yaw); let nx = g.pos.x + c * stepLen, nz = g.pos.z + s * stepLen;
  if (!free(g, nx, nz)) { const blk = _blk; if (free(g, nx, g.pos.z)) nz = g.pos.z; else if (free(g, g.pos.x, nz)) nx = g.pos.x; else {
    if (m && g.hunt === 2 && W.time >= g.fellAt && startFell(g, blk, g.target)) return; // (mad: a trunk in the way of the hunt is torn down)
    if (g.march && g.hunt === 1) { if (!(m && W.time >= g.fellAt && startFell(g, blk, -1))) { const o = g.steps % 2 ? 1 : -1; g.goal.set(g.pos.x - s * o * 25 + c * 8, 0, g.pos.z + c * o * 25 + s * 8); } return; } // (sent somewhere: round what is in its way, or (mad) through it)
    if (g.hunt === 1) { g.hunt = 0; g.waitT = W.time + 1; } return; } }
  if (W.shy && !shyOk(g, nx, nz)) { if (shyOk(g, nx, g.pos.z) && free(g, nx, g.pos.z)) nz = g.pos.z; else if (shyOk(g, g.pos.x, nz) && free(g, g.pos.x, nz)) nx = g.pos.x; else return; }
  g.pos.set(nx, groundY(nx, nz), nz);
  // heavy steps: one each stride, an event (the sound, the dust, the shake) under the foot that lands
  const was = Math.floor(g.phase); g.phase += stepLen / (G.stride * g.h);
  if (Math.floor(g.phase) !== was) { g.steps++; const o = g.steps % 2 ? 1 : -1, off = o * G.legs[0] / 2 * g.sc; emit('giantStep', { giant: g.i, size: g.size, at: [g.pos.x - s * off, g.pos.y, g.pos.z + c * off] }); }
}

/* ---- the arms ---- */
function attack(g) {
  if (g.act || g.cd > 0 || g.hunt !== 2) return; const t = soldier(g.target); if (!live(t) || t.inHand || W.time - g.seenT > 0.6 || t.shy) return;
  const G = GIANT, r = W.giantRng, c = dcos(g.yaw), s = dsin(g.yaw), dx = t.pos.x - g.pos.x, dz = t.pos.z - g.pos.z, hz = Math.hypot(dx, dz), low = t.pos.y - groundY(t.pos.x, t.pos.z) < 2.5;
  if (dx * c + dz * s < -0.2 * hz) return; // not in front yet: it turns first
  let j = -dx * s + dz * c >= 0 ? 1 : 0; if (g.arms[j].off > W.time) j = 1 - j; const arm = g.arms[j].off > W.time ? -1 : j;
  const inReach = arm >= 0 && shoulder(g, arm, _sh).distanceTo(t.pos) < g.L * 0.95, stompable = low && !g.kneel && hz < G.stompR * g.h + 2.5;
  if (stompable && (!inReach || r() < 0.5)) { g.act = { kind: 'stomp', arm: dx * -s + dz * c >= 0 ? 1 : 0, t0: W.time, T: G.stomp[g.size] }; emit('giantStomp', { giant: g.i, size: g.size, phase: 'up' }); return; }
  if (!inReach) return;
  const from = g.arms[arm].hand.clone();
  if (r() < G.grabShare) { g.act = { kind: 'grab', arm, t0: W.time, T: G.grab[g.size], from, to: t.pos.clone(), id: t.id }; emit('giantReach', { giant: g.i, arm, id: t.id }); return; }
  swipe(g, t, arm, 0);
}
// a swipe: the hand draws back to one side and sweeps through where the pilot will be, round the shoulder, at its height. w: the wind-up (s) before it (mad), 0 calm (the draw is the first `windup` of it)
function swipe(g, t, arm, w) {
  const from = g.arms[arm].hand.clone(); _p.copy(t.pos).addScaledVector(t.vel, 0.3 + w); shoulder(g, arm, _sh); const phi = Math.atan2(_p.z - _sh.z, _p.x - _sh.x), dy = Math.max(-0.95 * g.L, Math.min(0.6 * g.L, _p.y - _sh.y));
  const rh = Math.max(0.35 * g.L, Math.min(Math.hypot(_p.x - _sh.x, _p.z - _sh.z), Math.sqrt(Math.max(0, g.L * g.L - dy * dy))));
  g.act = w ? { kind: 'swipe', arm, w0: W.time, t0: W.time + w, T: fz(g, 'swipe'), from, phi, dy, rh, dir: side(arm), hit: [], mad: true }
    : { kind: 'swipe', arm, t0: W.time, T: GIANT.swipe[g.size], from, phi, dy, rh, dir: side(arm), hit: [] };
  emit('giantSwipe', { giant: g.i, arm, id: t.id, size: g.size });
}
// the wind-up every mad blow starts with: an event for the page to show and sound, and its length
function windup(g, kind, arm, id) { const w = Math.max(GIANT.windMin, fz(g, 'wind')); emit('giantWindup', { giant: g.i, kind, arm, id, T: w, size: g.size }); return w; }
// the trunk (or bough) a pilot hangs from: a hand on it, or a rope's anchor in it
const tree = st => st && (st.part === 'trunk' || st.part === 'bough');
const CLIMB = ['trunk', 'bough', 'wall', 'building', 'tower'], climbable = st => st && CLIMB.includes(st.part);
// (or, for a climber, also a wall, a house or a tower it stands on or hangs from)
function trunkOf(s, ok = tree) {
  if (s.contact && ok(s.contact.star)) return s.contact.star;
  for (const l of [s.line, s.line2]) { if (!l || l.body) continue; const list = near(gridOf(W), l.at.x - 0.5, l.at.z - 0.5, l.at.x + 0.5, l.at.z + 0.5, _near);
    for (let j = 0; j < list.length; j++) { const st = W.stars[list[j]]; if (ok(st) && inside(st, l.at, 0.3)) return st; } }
  return null;
}
// how far a giant stands off a box, over the ground
const offBox = (g, st) => Math.hypot(Math.max(st.min.x - g.pos.x, 0, g.pos.x - st.max.x), Math.max(st.min.z - g.pos.z, 0, g.pos.z - st.max.z));
/* ---- climbing (the climber: mad, one a room) ---- */
// onto the face of st nearest it, facing it along an axis (so the boxes are exact and clear of it), hands and feet on it
function startClimb(g, st) {
  const x = Math.max(st.min.x, Math.min(st.max.x, g.pos.x)), z = Math.max(st.min.z, Math.min(st.max.z, g.pos.z)), dx = g.pos.x - x, dz = g.pos.z - z, off = GIANT.torso[2] / 2 * g.kw + 0.3;
  let nx = 0, nz = 0; if (Math.abs(dx) >= Math.abs(dz)) nx = dx >= 0 ? 1 : -1; else nz = dz >= 0 ? 1 : -1;
  const cx = nx ? (nx > 0 ? st.max.x : st.min.x) + nx * off : Math.max(st.min.x, Math.min(st.max.x, g.pos.x)), cz = nz ? (nz > 0 ? st.max.z : st.min.z) + nz * off : Math.max(st.min.z, Math.min(st.max.z, g.pos.z));
  g.climb = { st, x: cx, z: cz, yaw: Math.atan2(-nz, -nx), lost: 0 }; g.vy = 0; setRun(g, false, false); emit('giantClimb', { giant: g.i, on: true, trunk: st.i, size: g.size });
}
function unclimb(g) { if (!g.climb) return; const st = g.climb.st; g.climb = null; emit('giantClimb', { giant: g.i, on: false, trunk: st.i, size: g.size }); } // (and it falls: settle)
// up or down the face, to where the one it hunts is in reach (never past the top); it lets go when they are gone a while
function climbStep(g, dt) {
  if (g.climb.st.felled || g.climb.st.part === 'gone') { unclimb(g); return; } // (the trunk torn down under it: nothing to hold, and it falls (settle))
  const c = g.climb, G = GIANT, t = soldier(g.target), gy = groundY(c.x, c.z); g.pos.x = c.x; g.pos.z = c.z; g.yaw = c.yaw;
  const there = t && live(t) && !t.inHand; c.lost = there ? 0 : c.lost + dt; if (c.lost > 2 || g.meal) { unclimb(g); return; }
  const want = there ? Math.max(gy, Math.min(c.st.max.y - 0.3 * g.h, t.pos.y - G.shoulder * g.h + 0.2 * g.L)) : g.pos.y, v = fz(g, 'climb') * g.kind.pace * dt;
  g.pos.y = g.pos.y < want ? Math.min(want, g.pos.y + v) : Math.max(want, g.pos.y - v);
  const lw = there ? Math.atan2(t.pos.z - g.pos.z, t.pos.x - g.pos.x) : g.yaw; g.look = wrap(g.yaw + Math.max(-G.neck, Math.min(G.neck, wrap(lw - g.yaw)))); twitch(g, dt);
}
const inside = (b, p, m) => Math.max(b.min.x - p.x, p.x - b.max.x, b.min.y - p.y, p.y - b.max.y, b.min.z - p.z, p.z - b.max.z) < m;
// mad: what it does with the one it hunts. In reach: a swipe (chained), a grab or a stomp; further, up a trunk or in the air: a leap; under them on their trunk: the trunk shaken. A body: picked up
function attackMad(g) {
  if (g.act || g.cd > 0 || g.hunt !== 2 || W.time < g.stopT || W.time < g.spinT) return; const t = soldier(g.target), G = GIANT, r = g.rng;
  if (g.meal) { if (!body(t)) return; let arm = -1; for (let j = 0; j < 2; j++) if (g.arms[j].off <= W.time && shoulder(g, j, _sh).distanceTo(t.pos) < g.L * 0.95) { arm = j; break; } if (arm < 0) return;
    const w = windup(g, 'grab', arm, t.id); g.act = { kind: 'grab', arm, w0: W.time, t0: W.time + w, T: fz(g, 'grab'), from: g.arms[arm].hand.clone(), to: t.pos.clone(), id: t.id, meal: true }; return; }
  // a blow, a stomp, a leap want it seen this moment; a climb or a shake only that it knows where they are (heard)
  const seen = W.time - g.seenT <= 0.6; if (!open(t) || !(seen || W.time - g.noteT <= 1) || t.shy) return;
  const c = dcos(g.yaw), s = dsin(g.yaw), dx = t.pos.x - g.pos.x, dz = t.pos.z - g.pos.z, hz = Math.hypot(dx, dz), up = t.pos.y - groundY(t.pos.x, t.pos.z);
  if (dx * c + dz * s < -0.2 * hz) return;
  let j = -dx * s + dz * c >= 0 ? 1 : 0; if (g.arms[j].off > W.time) j = 1 - j; const arm = g.arms[j].off > W.time ? -1 : j;
  const fav = g.kind.fav, inReach = arm >= 0 && shoulder(g, arm, _sh).distanceTo(t.pos) < g.L * 0.95, stompable = !g.kneel && up < 2.5 && hz < G.stompR * g.h + 2.5 + (fav === 'stomp' ? G.favStomp : 0);
  if (seen && stompable && (!inReach || r() < (fav === 'stomp' ? G.favShare : 0.5))) { windup(g, 'stomp', -1, t.id); g.act = { kind: 'stomp', arm: dx * -s + dz * c >= 0 ? 1 : 0, t0: W.time, T: Math.max(G.windMin, fz(g, 'stomp')) }; emit('giantStomp', { giant: g.i, size: g.size, phase: 'up' }); return; }
  if (seen && inReach) {
    if (r() < (fav === 'grab' ? G.favShare : fav === 'swipe' ? 1 - G.favShare : G.grabShare)) { const w = windup(g, 'grab', arm, t.id); g.act = { kind: 'grab', arm, w0: W.time, t0: W.time + w, T: fz(g, 'grab'), from: g.arms[arm].hand.clone(), to: t.pos.clone(), id: t.id }; emit('giantReach', { giant: g.i, arm, id: t.id }); return; }
    swipe(g, t, arm, windup(g, 'swipe', arm, t.id)); return; }
  // the climber goes up after one high on a trunk (a wall, a house), from beside it
  const hi = g.kind.climber && !g.climb && !g.kneel ? trunkOf(t, climbable) : null;
  if (hi && t.pos.y - (g.pos.y + G.shoulder * g.h) > 0.9 * g.L && offBox(g, hi) < g.L) { startClimb(g, hi); return; }
  const st = trunkOf(t), lr = fz(g, 'leap') * (fav === 'leap' ? G.favLeap : 1);
  if (seen && lr > 0 && !g.kneel && W.time >= g.leapAt && (up > 3 || st || W.ambush) && hz > 0.5 * g.L && hz < lr && t.pos.y < giantTop(g) && leap(g, t, arm, dx / hz, dz / hz, hz)) return;
  // under them on their trunk: shaken, and a trunk it has shaken already, with them still on it, torn down
  if (st && !g.climb && offBox(g, st) < g.L * 0.8) {
    if (g.shook === st.i && W.time >= g.fellAt && startFell(g, st, t.id)) return;
    if (W.time >= g.shakeAt) { const w = windup(g, 'shake', 0, t.id); g.act = { kind: 'shake', arm: arm < 0 ? 0 : arm, w0: W.time, t0: W.time + w, T: G.shakeT, st, done: false }; } return; }
  // heard and not seen, hiding behind a trunk within fellNear of it: the trunk torn down
  if (!seen && !st && !g.climb && W.time >= g.fellAt) { const tr = cover(g, t); if (tr && offBox(g, tr) < g.L * 0.8) startFell(g, tr, t.id); }
}
// the highest its hand reaches, a leap's lift included: its shoulder, its arm straight up, and leapOver. A pilot over this is out of its reach (the bots perch there)
export const giantTop = g => g.pos.y + GIANT.shoulder * g.h + g.L + GIANT.leapOver;
// a leap at t: from here to a little short of under them, as high as puts its shoulders near their height (to leapUp of its height), if it can land there
function leap(g, t, arm, ux, uz, hz) {
  const G = GIANT; let to = null;
  for (const k of [1, 0.75, 0.5]) { const d = Math.max(0, hz - 0.2 * g.L) * k, x = g.pos.x + ux * d, z = g.pos.z + uz * d; if (free(g, x, z) && free(g, g.pos.x + ux * d / 2, g.pos.z + uz * d / 2) && (!W.shy || shyOk(g, x, z))) { to = V3(x, groundY(x, z), z); break; } }
  if (!to) { g.leapAt = W.time + 1; return false; }
  unclimb(g); // (off the trunk: the leap holds it there through the wind-up)
  const top = Math.max(0.1 * g.h, Math.min(G.leapUp * g.h, G.leapOver, t.pos.y - g.pos.y - G.shoulder * g.h + 0.3 * g.L)), w = windup(g, 'leap', arm, t.id);
  g.act = { kind: 'leap', arm, w0: W.time, t0: W.time + w, T: G.leapT[g.size], from: g.pos.clone(), to, top, id: t.id, hit: false, flew: false }; return true;
}
// a point on a swipe's arc, u from 0 (drawn back) to 1 (through and past), round the shoulder
const arcAt = (g, a, u, out) => { shoulder(g, a.arm, out); const ph = a.phi + a.dir * 1.4 * (1 - 2 * u); return out.set(out.x + dcos(ph) * a.rh, out.y + a.dy, out.z + dsin(ph) * a.rh); };
// a pilot (or a body) in the fist. A fist beats a pilot's grip: whoever carries them drops them, and they drop whatever they carry
function seize(g, t, arm, meal) {
  for (const l of [t.line, t.line2]) if (l) releaseLine(t, false, l);
  if (t.heldBy) releaseBody(t.heldBy); if (t.hold) releaseBody(t);
  t.inHand = { giant: g.i, arm }; t.grab = false; t.crawl = null; t.contact = null; t.absorb = null; t.swing = null; t.roll = null; t.hit = null; t.gHitT = W.tick; g.held = t.id;
  g.act = { kind: 'hold', arm, t0: W.time, T: GIANT.hold, from: g.arms[arm].hand.clone(), id: t.id, meal: !!meal, bit: 0 }; emit('giantGrab', { giant: g.i, arm, id: t.id, size: g.size, meal: !!meal });
}
// the hands, this tick: where each is (and so how fast it moves), what a swipe meets, what a grip holds
function arms(g, dt) {
  const a = g.act, G = GIANT, swing = dsin(g.phase * Math.PI), m = mad();
  for (let j = 0; j < 2; j++) { const A = g.arms[j]; _old[j].copy(A.hand);
    if (a && a.arm === j && a.kind !== 'stomp') continue; restHand(g, j, _a, swing); A.hand.lerp(_a, Math.min(1, dt * (m ? 10 : 4))); A.vel.subVectors(A.hand, _old[j]).divideScalar(dt); }
  if (!a) return; const u = (W.time - a.t0) / a.T, A = g.arms[a.arm < 0 ? 0 : a.arm];
  if (a.kind === 'swipe') {
    const wd = a.mad ? 0 : G.windup, pre = a.mad ? W.time < a.t0 : u < wd;
    if (pre) A.hand.lerpVectors(a.from, arcAt(g, a, 0, _a), smooth(a.mad ? (W.time - a.w0) / (a.t0 - a.w0) : u / wd)); else arcAt(g, a, smooth((u - wd) / (1 - wd)), A.hand);
    A.vel.subVectors(A.hand, _old[a.arm]).divideScalar(dt);
    if (!pre) { const sp = A.vel.length(); if (sp > 3) for (const s of W.soldiers) { if (!open(s) || a.hit.includes(s.id)) continue;
      if (segDist(s.pos, _old[a.arm], A.hand) > g.hr + R) continue; a.hit.push(s.id); swat(g, s, A.vel, sp); } }
    if (u >= 1) { g.act = null; g.cd = G.cd;
      if (a.mad) { g.cd = fz(g, 'cd'); const t = soldier(g.target), o = 1 - a.arm; // the other hand follows at once, now and then
        if (!g.blind && open(t) && g.arms[o].off <= W.time && shoulder(g, o, _sh).distanceTo(t.pos) < g.L && g.rng() < fz(g, 'chain')) { g.cd = 0; swipe(g, t, o, windup(g, 'swipe', o, t.id)); } } }
  } else if (a.kind === 'grab') {
    const t = soldier(a.id), ok = a.meal ? body(t) : live(t) && !t.inHand; if (ok) a.to.copy(t.pos); shoulder(g, a.arm, _sh); _p.subVectors(a.to, _sh); if (_p.length() > g.L) _p.setLength(g.L); _p.add(_sh);
    A.hand.lerpVectors(a.from, _p, smooth(Math.min(1, u))); A.vel.subVectors(A.hand, _old[a.arm]).divideScalar(dt);
    if (u > 0.5 && (a.meal ? ok : open(t)) && t.pos.distanceTo(A.hand) < g.hr + R) seize(g, t, a.arm, a.meal); // caught
    else if (u >= 1.2) { g.act = null; g.cd = m ? fz(g, 'cd') : G.cd; }
  } else if (a.kind === 'hold') {
    // gone, a body come back to life, or no longer in this hand (thawed, put to sleep): it lets go, and of one still in its fist only (a thawed pilot is nobody's to fling)
    const t = soldier(a.id), mine = !!t && !!t.inHand && t.inHand.giant === g.i; if (!mine || t.dormant || (a.meal && !t.full)) { if (mine) letGo(g, 'drop', null); g.held = -1; g.act = null; g.cd = G.cd; g.meal = false; return; }
    // up to the face, held out in front of it, shaken a little
    eyeOf(g, _p); _p.x += g.face[0] * (0.2 * g.h); _p.z += g.face[1] * (0.2 * g.h); _p.y -= 0.06 * g.h;
    // (mad giants turn every way, and turned off an axis their boxes are wider: held far enough out that the pilot is never in one)
    if (m) { const out = ((G.torso[0] + G.torso[2]) / 2 * g.kw + R + 0.3) * 1.42; _p.x = g.pos.x + g.face[0] * out; _p.z = g.pos.z + g.face[1] * out; }
    const lift = smooth((W.time - a.t0) / G.lift), sh = dsin(W.time * 9) * 0.04 * g.h * lift; A.hand.lerpVectors(a.from, _p, lift); A.hand.y += sh;
    // the body has the hand's speed, but no more than anything flies (GRAV.hard): a hand that jumps metres in a tick, in a leap, handed it 150 m/s and more
    A.vel.subVectors(A.hand, _old[a.arm]).divideScalar(dt); t.pos.copy(A.hand); t.vel.copy(A.vel); if (t.vel.lengthSq() > GRAV.hard * GRAV.hard) t.vel.setLength(GRAV.hard); keepOut(g, t); if (m) { const gy = groundY(t.pos.x, t.pos.z) + R; if (t.pos.y < gy) t.pos.y = gy; } /* (mad: lifted off the ground, never through it) */ clearHeld(t.pos); // (and never left in a box: a gap narrower than a body, or a box over the ground)
    if (t.arc && !m) { cutArm(g, a.arm, t, 0, 'hand'); return; } // a swing of a sword in its fist: it lets go (calm. Mad, the grip is final: only its death frees them)
    if (m) { // eaten: `bites` bites through the hold (a body: once it is up), limbs first, the last at its end. Its nape cut before then, they drop, hurt but alive
      const from = a.meal ? G.lift : 0, T = fz(g, 'hold'); if (W.time - a.t0 >= from + T * (a.bit + 1) / G.bites) bite(g, t, a); return; }
    if (W.time - a.t0 >= G.hold) { // crushed: the pilot is Down, and dropped
      letGo(g, 'crush', null); t.byGiant = true; freezePart(t, 'torso', null); emit('giantCrush', { giant: g.i, id: t.id, at: t.pos.toArray() }); }
  } else if (a.kind === 'stomp') {
    if (u >= 1) { // the foot comes down: an impact on everyone near it on the ground
      const c = dcos(g.yaw), s = dsin(g.yaw), o = side(a.arm) * G.legs[0] / 2 * g.sc, fx = g.pos.x + c * 0.15 * g.h - s * o, footZ = g.pos.z + s * 0.15 * g.h + c * o;
      quake(g, fx, footZ); emit('giantStomp', { giant: g.i, size: g.size, phase: 'down', at: [fx, g.pos.y, footZ] }); g.act = null; g.cd = m ? fz(g, 'cd') : G.cd;
    }
  } else if (a.kind === 'leap') {
    const t = soldier(a.id);
    if (!a.flew && t && t.inHand) { g.act = null; g.cd = fz(g, 'cd'); g.low = 1; return; } // (caught by another giant before it was off the ground: it lets them be)
    if (W.time < a.t0) { g.low = 1 - 0.25 * smooth((W.time - a.w0) / (a.t0 - a.w0)); if (a.arm >= 0) { restHand(g, a.arm, _a, 0); A.hand.lerp(_a, Math.min(1, dt * 10)); A.vel.subVectors(A.hand, _old[a.arm]).divideScalar(dt); } return; }
    if (!a.flew) { a.flew = true; g.low = 1; emit('giantLeap', { giant: g.i, size: g.size, phase: 'up', id: a.id, at: a.from.toArray(), to: a.to.toArray() }); }
    const v = Math.min(1, u); g.pos.set(a.from.x + (a.to.x - a.from.x) * v, a.from.y + (a.to.y - a.from.y) * v + 4 * a.top * v * (1 - v), a.from.z + (a.to.z - a.from.z) * v);
    if (a.arm >= 0) { shoulder(g, a.arm, _sh); _p.subVectors(t ? t.pos : a.to, _sh); if (_p.length() > g.L) _p.setLength(g.L); _p.add(_sh); A.hand.lerp(_p, Math.min(1, dt * 12)); A.vel.subVectors(A.hand, _old[a.arm]).divideScalar(dt);
      if (!a.hit && u > 0.1 && open(t) && t.pos.distanceTo(A.hand) < g.hr + R + 0.5) { a.hit = true; // the hand meets them in the air: caught, or struck
        if (g.rng() < G.grabShare) { seize(g, t, a.arm, false); g.vy = 0; return; } _b.subVectors(t.pos, g.pos).setLength(G.leapHit[g.size]); swat(g, t, _b, G.leapHit[g.size]); } }
    if (u >= 1) { g.pos.copy(a.to); quake(g, a.to.x, a.to.z); emit('giantLeap', { giant: g.i, size: g.size, phase: 'land', at: a.to.toArray() }); g.act = null; g.cd = fz(g, 'cd'); g.leapAt = W.time + fz(g, 'leapCd') / (g.kind.fav === 'leap' ? G.favLeap : 1); }
  } else if (a.kind === 'shake') {
    const st = a.st; _p.set(Math.max(st.min.x, Math.min(st.max.x, g.pos.x)), g.pos.y + G.shoulder * g.h * g.low, Math.max(st.min.z, Math.min(st.max.z, g.pos.z)));
    if (W.time >= a.t0) { _p.x += dsin(W.time * 40) * 0.3; _p.z += dcos(W.time * 40) * 0.3; }
    A.hand.lerp(_p, Math.min(1, dt * 10)); A.vel.subVectors(A.hand, _old[a.arm]).divideScalar(dt);
    if (!a.done && W.time >= a.t0) { a.done = true; shakeTrunk(g, st); g.shook = st.i; }
    if (W.time >= a.t0 + a.T) { g.act = null; g.cd = fz(g, 'cd'); g.shakeAt = W.time + fz(g, 'shakeCd'); }
  } else if (a.kind === 'fell') { // both hands on the trunk, tearing at it harder and harder, then it goes
    const st = a.st, u = Math.max(0, Math.min(1, (W.time - a.w0) / Math.max(1e-6, a.t0 - a.w0))), o = side(a.arm) * 0.25 * GIANT.torso[0] * g.kw;
    _p.set(Math.max(st.min.x, Math.min(st.max.x, g.pos.x - dsin(g.yaw) * o)), g.pos.y + GIANT.shoulder * g.h * g.low * (0.7 + 0.2 * dsin(W.time * 6)), Math.max(st.min.z, Math.min(st.max.z, g.pos.z + dcos(g.yaw) * o)));
    _p.x += dsin(W.time * 31) * 0.5 * u; _p.z += dcos(W.time * 27) * 0.5 * u;
    A.hand.lerp(_p, Math.min(1, dt * 10)); A.vel.subVectors(A.hand, _old[a.arm]).divideScalar(dt);
    if (!a.done && W.time >= a.t0) { a.done = true; if (!st.felled) fellTree(g, st, a.dir); }
    if (W.time >= a.t0 + a.T) { g.act = null; g.cd = fz(g, 'cd'); }
  }
}
// the ground shakes round a foot (a stomp, a leap's landing): an impact on everyone near it on the ground
function quake(g, fx, footZ) {
  const G = GIANT, R2 = G.stompR * g.h + 1.5, sp = G.stompSpeed[g.size];
  for (const s2 of W.soldiers) { if (!open(s2)) continue; const d = Math.hypot(s2.pos.x - fx, s2.pos.z - footZ); if (d > R2 || s2.pos.y - groundY(s2.pos.x, s2.pos.z) > 3.5) continue;
    _b.set(s2.pos.x - fx, 0, s2.pos.z - footZ); if (_b.lengthSq() < 1e-6) _b.set(1, 0, 0); _b.setLength(sp * 0.5); _b.y = sp * 0.6; swat(g, s2, _b, sp * (1 - 0.4 * d / R2)); }
}
// a trunk shaken: every rope with its anchor in it slips, and whoever holds on to it is thrown off
function shakeTrunk(g, st) {
  const ids = [];
  for (const o of W.soldiers) { let off = false; for (const l of [o.line, o.line2]) if (l && !l.body && inside(st, l.at, 0.3)) { releaseLine(o, false, l); off = true; }
    if (o.contact && o.contact.star === st) { o.contact = null; o.grab = false; _b.set(o.pos.x - st.c.x, 0, o.pos.z - st.c.z); if (_b.lengthSq() < 1e-6) _b.set(1, 0, 0); o.vel.addScaledVector(_b.normalize(), GIANT.shakeOff); off = true; }
    if (off) ids.push(o.id); }
  emit('giantShake', { giant: g.i, size: g.size, trunk: st.i, ids, at: [st.c.x, g.pos.y + GIANT.shoulder * g.h, st.c.z] });
}
// a bite: torn is a mask of what is gone (1 the left arm, 2 the right, 4 the left leg, 8 the right, 16 the head and body). Two limbs, then the body: Down, and let go
export const TORN = { armL: 1, armR: 2, legL: 4, legR: 8, body: 16 };
const LIMBS = ['armL', 'armR', 'legL', 'legR'];
function bite(g, t, a) {
  a.bit++; const last = a.bit >= GIANT.bites; let part = 'body';
  if (!last) { const left = LIMBS.filter(p => !(t.torn & TORN[p])); part = left.length ? left[Math.floor(g.rng() * left.length)] : 'body'; }
  t.torn = (t.torn | 0) | TORN[part]; emit('giantEat', { giant: g.i, victim: t.id, part, torn: t.torn, at: t.pos.toArray() });
  if (!last) { if (!a.meal && !t.full) freezePart(t, part.startsWith('arm') ? 'arms' : 'legs', null); return; } // (a limb gone is a limb frozen)
  t.eaten = true;
  if (a.meal) { letGo(g, 'eaten', null); g.meal = false; g.target = -1; return; }
  letGo(g, 'crush', null); t.byGiant = true; t.shieldT = -1; t.armor = 0; freezePart(t, 'torso', null); emit('giantCrush', { giant: g.i, id: t.id, at: t.pos.toArray() }); // (no shield, no plate: eaten is Down)
}
// the nearest a point comes to the segment a to b
function segDist(p, a, b) { _e.subVectors(b, a); const l2 = _e.lengthSq(); let u = l2 > 1e-9 ? _p.subVectors(p, a).dot(_e) / l2 : 0; u = u < 0 ? 0 : u > 1 ? 1 : u; return _p.copy(a).addScaledVector(_e, u).distanceTo(p); }
// a hand (or a stomp) meets s: an impact at that speed (gravity.landing: a roll pressed in time takes a tier off it), and the body flies off with the hand
function swat(g, s, v, speed) {
  s.grab = false; s.crawl = null; s.contact = null; s.absorb = null; s.swing = null; s.byGiant = true; s.gHitT = W.tick;
  _a.copy(v).normalize(); s.vel.copy(v).multiplyScalar(0.85); s.hit = null; landing(s, _a, speed); if (s.hit) s.hit.vt.copy(s.vel);
  emit('giantSwat', { giant: g.i, id: s.id, speed, at: s.pos.toArray() });
}
// a body in a fist is put where the hand is, and a hand reaches through a house's wall: the body is put back outside every solid box it overlaps, twice for a corner: its own giant's too, since a fist that closed on a pilot against its legs lifts them through its own body.
// It stays in the fist; the hand is drawn a little off it for a moment
function keepOut(g, t) { const p = t.pos;
  for (let pass = 0; pass < 2; pass++) { const list = near(gridOf(W), p.x - R, p.z - R, p.x + R, p.z + R, _near); let moved = false;
    for (let j = 0; j < list.length; j++) { const st = W.stars[list[j]];
      const cx = Math.min(Math.max(p.x, st.min.x), st.max.x), cy = Math.min(Math.max(p.y, st.min.y), st.max.y), cz = Math.min(Math.max(p.z, st.min.z), st.max.z), dx = p.x - cx, dy = p.y - cy, dz = p.z - cz, d = Math.sqrt(dx * dx + dy * dy + dz * dz);
      if (d >= R) continue; moved = true;
      if (d > 1e-9) { const k = (R - d) / d; p.x += dx * k; p.y += dy * k; p.z += dz * k; continue; }
      const ox = st.h.x - Math.abs(p.x - st.c.x), oy = st.h.y - Math.abs(p.y - st.c.y), oz = st.h.z - Math.abs(p.z - st.c.z); // inside: out through the nearest face
      if (ox <= oy && ox <= oz) p.x += (p.x < st.c.x ? -1 : 1) * (ox + R); else if (oy <= oz) p.y += (p.y < st.c.y ? -1 : 1) * (oy + R); else p.z += (p.z < st.c.z ? -1 : 1) * (oz + R); }
    if (!moved) return; } }
// a body in a fist still in a box after keepOut (pushed out of one into another, or out of one into the ground and back up into it): moved to the nearest place clear of every box and over the ground,
// up or along x or z, GIANT.heldClear[0] m a step, as far as heldClear[1] m
const HELD_DIRS = [[0, 1, 0], [1, 0, 0], [-1, 0, 0], [0, 0, 1], [0, 0, -1]];
function clearHeld(p) { if (room(p)) return; const [st, far] = GIANT.heldClear;
  for (let d = st; d <= far + 1e-9; d += st) for (const [x, y, z] of HELD_DIRS) { _b.set(p.x + x * d, p.y + y * d, p.z + z * d); if (room(_b)) { p.copy(_b); return; } } }
// let go of whoever is in the hand: how ('cut', 'nape', 'crush', 'hand', 'drop', 'eaten')
function letGo(g, how, by) {
  const t = soldier(g.held); g.held = -1; if (g.act && g.act.kind === 'hold') { g.act = null; g.cd = GIANT.cd * 2; } if (!t) return;
  t.inHand = null; t.vel.set(g.face[0] * 3, -1, g.face[1] * 3); if (mad()) t.gGrace = W.time + GIANT.grace; emit('giantFree', { giant: g.i, id: t.id, how, by: by ? by.id : -1 });
}
// a soldier thawed or put to sleep (modes.js) while in a fist: out of it, and the giant's grip ends with it, so the next tick does not pull them back into the hand
export function outOfHand(s) {
  const h = s.inHand; s.inHand = null; const g = h && W.giants ? W.giants[h.giant] : null; if (!g || g.held !== s.id) return;
  g.held = -1; g.meal = false; if (g.act && g.act.kind === 'hold') { g.act = null; g.cd = GIANT.cd; }
}
// an arm cut at speed: it hangs useless for GIANT.armOff seconds, and lets go of what it held. Mad: it screams and comes on at once. (A stomp's `arm` is the foot's side: a cut arm does not stop it)
export function cutArm(g, j, s, speed, how = 'arm') {
  g.arms[j].off = W.time + GIANT.armOff; if (g.act && g.act.arm === j && g.act.kind !== 'stomp') { if (g.act.kind === 'hold') letGo(g, how === 'hand' ? 'cut' : 'arm', s); g.act = null; g.cd = GIANT.cd; }
  if (mad()) { g.cd = Math.min(g.cd, fz(g, 'cd')); g.meal = false; scream(g, 'arm'); unclimb(g); } // (a hand cut on a trunk: it falls)
  const ps = pilotStats(s); if (ps) ps.cuts++; emit('giantArm', { giant: g.i, arm: j, by: s.id, speed, at: g.arms[j].hand.toArray() });
}
// the arm as a segment, for a blade (blade.js): the forearm, from a third of the way down to the hand (above that a blade meets the shoulder, in the body), and how thick it is
export function armOf(g, j, a, b) { shoulder(g, j, a); b.copy(g.arms[j].hand); a.lerp(b, 0.35); return GIANT.arm[0] + GIANT.arm[1] * g.h; }

/* ---- wounds: the knees, the eyes, and the blades left in it ---- */
// a giant's box j (0 the legs, 1 the torso, 2 the head) as the drawing has it, a box turned with the body: its middle, its three axes (forward, up, its right) and how far each reaches.
// Standing, forward is where the body faces; lying dead on its face, forward is down and up is the way it fell
const _fc = V3(), _ff = V3(), _fu = V3(), _fn = V3(), _fh = [0, 0, 0], DIMS = () => [GIANT.legs, GIANT.torso, GIANT.head];
function frameOf(g, j) {
  const [a, t, d] = DIMS()[j]; _fc.copy(g.boxes[j].c);
  if (g.down) { const [fx, fz] = g.fall; _ff.set(0, -1, 0); _fu.set(fx, 0, fz); _fn.set(-fz, 0, fx); _fh[1] = t / 2 * g.sc; }
  else { const c = dcos(g.yaw), sn = dsin(g.yaw); _ff.set(c, 0, sn); _fu.set(0, 1, 0); _fn.set(-sn, 0, c); _fh[1] = t / 2 * g.sc * g.low; }
  _fh[0] = d / 2 * g.kw; _fh[2] = a / 2 * g.kw;
}
// the box of a giant (standing or lying) that point p is on or in, as { g, j }, or null
export function giantBoxAt(p) {
  for (const g of W.giants || []) { if (Math.abs(p.x - g.pos.x) > g.h + 2 || Math.abs(p.z - g.pos.z) > g.h + 2) continue; for (let j = 0; j < 3; j++) if (inside(g.boxes[j], p, 1e-3)) return { g, j }; }
  return null;
}
// a thrown blade that bit box j of giant g stays in it where it went in (put back onto the turned box if the box round it caught it), driven in, and rides with it from then on, alive or dead:
// out of play for the rest of the round (nobody pulls it out: the sword is the giant's now, the fight's mark on it)
export function stickInGiant(b, g, j) {
  frameOf(g, j); _a.subVectors(b.pos, _fc); const k = [_ff, _fu, _fn].map((ax, i) => Math.max(-1, Math.min(1, _a.dot(ax) / Math.max(1e-6, _fh[i]))));
  b.state = 'stuck'; b.vel.set(0, 0, 0); b.giant = g.i; b.gj = j; b.gu = k; b.gd = [b.dir.dot(_ff), b.dir.dot(_fu), b.dir.dot(_fn)]; b.gt = W.tick; b.rest = false; seatInGiant(b);
  // GIANT.stuck: past a giant's share or the room's, the blade stuck longest (in this giant, then in any) is gone from play, so a long hunt does not carry an ever longer list
  const [one, all] = GIANT.stuck, oldest = mine => { let o = -1; for (let i = 0; i < W.blades.length; i++) { const x = W.blades[i]; if (x.giant != null && (!mine || x.giant === g.i) && (o < 0 || x.gt < W.blades[o].gt)) o = i; } return o; };
  const count = mine => W.blades.reduce((n, x) => n + (x.giant != null && (!mine || x.giant === g.i) ? 1 : 0), 0);
  while (count(true) > one) W.blades.splice(oldest(true), 1);
  while (count(false) > all) W.blades.splice(oldest(false), 1);
}
// where a blade in a giant is now, and how it lies (the giant's walk, its turn, its knees, its fall)
export function seatInGiant(b) {
  const g = W.giants[b.giant]; frameOf(g, b.gj); const [u, v, n] = b.gu, [p, q, r] = b.gd;
  b.dir.set(0, 0, 0).addScaledVector(_ff, p).addScaledVector(_fu, q).addScaledVector(_fn, r);
  b.pos.copy(_fc).addScaledVector(_ff, u * _fh[0]).addScaledVector(_fu, v * _fh[1]).addScaledVector(_fn, n * _fh[2]).addScaledVector(b.dir, 0.25); return b;
}
// the knee a point on the legs is at: 0 the left, 1 the right, -1 none (not at knee height). The legs' box is both legs; the side is which side of the middle
export function kneeOf(g, p) {
  if (g.down) return -1; const K = GIANT.knee, hl = GIANT.legs[1] * g.sc * g.low, y = p.y - g.pos.y;
  if (Math.abs(y - K.at * hl) > K.band * hl / 2) return -1;
  return (p.z - g.pos.z) * dcos(g.yaw) - (p.x - g.pos.x) * dsin(g.yaw) >= 0 ? 1 : 0;
}
// where eye j is (0 the left, 1 the right): on the front of the head, where it looks
export function eyeAt(g, j, out) {
  const E = GIANT.eye, v = g.sc * g.low, f = GIANT.head[2] / 2 * g.kw, o = side(j) * E.apart * g.sc;
  return out.set(g.pos.x + g.face[0] * f - g.face[1] * o, g.pos.y + (GIANT.height - GIANT.head[1] / 2 + E.up * GIANT.head[1]) * v, g.pos.z + g.face[1] * f + g.face[0] * o);
}
// the eye a blade passing from a to b goes into (not one already out), or -1
const _ey = V3();
export function eyeHit(g, a, b) {
  if (g.down) return -1; const r = GIANT.eye.r * g.sc;
  for (let j = 0; j < 2; j++) if (!g.eyes[j] && segDist(eyeAt(g, j, _ey), a, b) < r) return j;
  return -1;
}
// a blade struck it from where s is: a blind giant turns to it and goes there (it heard it)
export function heardBlow(g, s) { if (!g.blind || g.down || !s) return; g.lastAt.copy(s.pos); g.target = s.id; g.hunt = 2; g.noteT = W.time; g.roughT = W.time + 4; }
// knee j cut at speed by s: lamed. Both: down on its knees. A knee lamed already is no new wound, unless both are and it has risen: then it goes down again. Returns whether it was a wound
export function cutKnee(g, j, s, speed, at) {
  if (g.down || g.kneel || (g.knees[j] && !g.knees[1 - j])) return false;
  g.knees[j] = true; emit('giantKnee', { giant: g.i, by: s.id, side: j, speed, at: at.toArray() }); scream(g, 'knee'); heardBlow(g, s);
  if (g.knees[1 - j]) kneel(g, s); return true;
}
function kneel(g, s) {
  g.kneel = { t0: W.time, T: GIANT.knee.down }; g.knelt = true; unclimb(g); setRun(g, false, false); if (g.odd) endOdd(g);
  if (g.act && (g.act.kind === 'leap' || g.act.kind === 'stomp')) { g.act = null; g.cd = mad() ? fz(g, 'cd') : GIANT.cd; } // (a leap or a stomp is legs: it ends; what the hands do goes on)
  emit('giantKneel', { giant: g.i, by: s.id, size: g.size, T: GIANT.knee.down, at: g.pos.toArray() });
}
// eye j put out by s (a thrown blade, a swing's point). Both: blind
export function blindEye(g, j, s, at) {
  if (g.down || g.eyes[j]) return false; g.eyes[j] = true; g.blind = g.eyes[0] && g.eyes[1];
  if (g.blind && g.act && g.act.kind !== 'hold' && g.act.id >= 0) { g.act = null; g.cd = 0; } // (a blow it aimed at someone: it no longer knows where they are)
  emit('giantBlind', { giant: g.i, by: s.id, eye: j, blind: g.blind, at: at.toArray() }); scream(g, 'eye'); heardBlow(g, s); return true;
}
// blind: a swipe at nothing, round a shoulder, somewhere in front, at any height (its own stream, so a blind giant does not shift what the bots draw). It hits whoever is there; like a swipe, never past its arm
function flail(g) {
  const r = g.rng; let arm = r() < 0.5 ? 0 : 1; if (g.arms[arm].off > W.time) arm = 1 - arm; if (g.arms[arm].off > W.time) return;
  const phi = g.yaw + (r() * 2 - 1) * 1.2, dy = (r() * 1.4 - 0.9) * g.L, rh = Math.max(0.35 * g.L, Math.min((0.55 + 0.4 * r()) * g.L, Math.sqrt(Math.max(0, g.L * g.L - dy * dy)))), from = g.arms[arm].hand.clone();
  if (mad()) { const w = windup(g, 'swipe', arm, -1); g.act = { kind: 'swipe', arm, w0: W.time, t0: W.time + w, T: fz(g, 'swipe'), from, phi, dy, rh, dir: side(arm), hit: [], mad: true }; }
  else g.act = { kind: 'swipe', arm, t0: W.time, T: GIANT.swipe[g.size], from, phi, dy, rh, dir: side(arm), hit: [] };
  emit('giantSwipe', { giant: g.i, arm, id: -1, size: g.size, blind: true });
}
// the knees, a tick: it rises when its time on them is up; a calm giant (and one told to stand) eases down to them and back up here, a mad one in settle. Returns whether it moved
function kneesStep(g, dt, ease) {
  if (g.kneel && W.time >= g.kneel.t0 + g.kneel.T) { g.kneel = null; emit('giantRise', { giant: g.i, size: g.size }); }
  if (!g.knelt) return false; if (!g.kneel && g.low >= 1) { g.knelt = false; return false; } if (!ease) return false;
  const want = g.kneel ? GIANT.knee.low : 1, k = 3 * dt, was = g.low; g.low = g.low < want ? Math.min(want, g.low + k) : Math.max(want, g.low - k); return g.low !== was;
}

/* ---- felling (mad) ---- */
// a trunk that can be torn down: standing, not one already falling or fallen
export const fellable = st => !!st && st.part === 'trunk' && !st.felled;
// the trunk a pilot hides behind: within fellNear of them, nearer the giant than they are (so it stands between), the nearest to them
function cover(g, t) {
  const R0 = GIANT.fellNear, list = near(gridOf(W), t.pos.x - R0, t.pos.z - R0, t.pos.x + R0, t.pos.z + R0, _near), dt = Math.hypot(t.pos.x - g.pos.x, t.pos.z - g.pos.z); let best = null, bd = Infinity;
  for (let j = 0; j < list.length; j++) { const st = W.stars[list[j]]; if (!fellable(st)) continue; const d = Math.hypot(Math.max(st.min.x - t.pos.x, 0, t.pos.x - st.max.x), Math.max(st.min.z - t.pos.z, 0, t.pos.z - st.max.z));
    if (d < R0 && d < bd && Math.hypot(st.c.x - g.pos.x, st.c.z - g.pos.z) < dt) { bd = d; best = st; } }
  return best;
}
// both hands on it, a wind-up as long as the trunk is thick, then it falls away from the giant (along x or z, the nearer to the line from it to the trunk). id: whom it is after
function startFell(g, st, id) {
  if (!fellable(st) || g.act) return false; const G = GIANT, th = Math.max(st.max.x - st.min.x, st.max.z - st.min.z), w = Math.max(G.windMin, G.fell[0] + G.fell[1] * th);
  const dx = st.c.x - g.pos.x, dz = st.c.z - g.pos.z, dir = Math.abs(dx) >= Math.abs(dz) ? [dx < 0 ? -1 : 1, 0] : [0, dz < 0 ? -1 : 1];
  let arm = g.arms[0].off > W.time ? 1 : 0; if (g.arms[arm].off > W.time) arm = 0;
  emit('giantWindup', { giant: g.i, kind: 'fell', arm, id, T: w, size: g.size, trunk: st.i });
  g.act = { kind: 'fell', arm, w0: W.time, t0: W.time + w, T: 0.5, st, dir, done: false }; g.fellAt = W.time + w + G.fellCd; return true;
}
// the boxes that go with a trunk: its boughs (touching it)
export function boughsOf(st) { const out = [], list = near(gridOf(W), st.min.x - 1, st.min.z - 1, st.max.x + 1, st.max.z + 1, _near);
  for (let j = 0; j < list.length; j++) { const b = W.stars[list[j]]; if (b.part === 'bough' && b.min.x <= st.max.x + 0.5 && b.max.x >= st.min.x - 0.5 && b.min.z <= st.max.z + 0.5 && b.max.z >= st.min.z - 0.5) out.push(b); } return out; }
// every rope on box b, or bent round it, breaks; whoever stands on it or holds it lets go
export function letFall(b) {
  for (const o of W.soldiers) { for (const l of [o.line, o.line2]) { if (!l || l.body) continue; if ((l.wraps && l.wraps.some(w => w.st === b)) || inside(b, l.at, 0.3)) { const side = l.side; releaseLine(o, false, l); emit('ropebreak', { id: o.id, side, g: 0, tree: b.i }); } }
    if (o.contact && o.contact.star === b) { o.contact = null; o.grab = false; o.crawl = null; o.absorb = null; o.swing = null; } }
}
// the trunk breaks: a stump where it stood, its boughs gone, and the rest falling (it lands as a log: landTree). W.felled: every tree felled this round, in order.
// g: the giant that tore it down, or null for a sandbox op (sandbox.js fell): by -1, and the sound of a middle-sized giant's
const NOT_IN_WAY = { ground: 1, bed: 1, giant: 1, gone: 1, bough: 1 };
export function fellTree(g, st, dir) {
  const G = GIANT, y0 = st.min.y, tall = st.max.y - y0, th = Math.max(st.max.x - st.min.x, st.max.z - st.min.z), ax = dir[0] ? 'x' : 'z', o = ax === 'x' ? 'z' : 'x', sg = dir[0] || dir[1], c = st.c[ax];
  letFall(st); const gone = boughsOf(st); for (const b of gone) { letFall(b); b.part = 'gone'; changeBox(W.stars, b, b.c.x, DEEP, b.c.z, 0.05, 0.05, 0.05); }
  // as long as the trunk was, short of the room's wall and of the first thing in its way (another trunk, a wall, a house: it lies against it)
  let len = Math.min(tall, sg > 0 ? HX - 1 - c : c + HX - 1); const a0 = c + sg * th / 2, a1 = c + sg * len;
  const list = near(gridOf(W), ax === 'x' ? Math.min(a0, a1) : st.min.x, ax === 'x' ? st.min.z : Math.min(a0, a1), ax === 'x' ? Math.max(a0, a1) : st.max.x, ax === 'x' ? st.max.z : Math.max(a0, a1), _near);
  for (let j = 0; j < list.length; j++) { const b = W.stars[list[j]]; if (b === st || NOT_IN_WAY[b.part] || b.max.y <= y0 + 0.5 || b.min.y >= y0 + th) continue;
    if (b.max[o] <= st.min[o] || b.min[o] >= st.max[o]) continue; const face = sg > 0 ? b.min[ax] - c : c - b.max[ax]; if (face > th / 2 && face < len) len = face; }
  len = Math.max(th, len); const T = G.fallK * Math.sqrt(tall / GRAV.g);
  const rec = { star: st.i, dir: dir.slice(), by: g ? g.i : -1, t0: W.time, T, h: tall, th, len, x: st.c.x, z: st.c.z, y0, boughs: gone.map(b => b.i), landed: false };
  st.felled = rec; (W.felled || (W.felled = [])).push(rec); for (const h of W.giants || []) if (h.climb && (h.climb.st === st || gone.includes(h.climb.st))) unclimb(h); // (a giant on it lets go this tick)
  changeBox(W.stars, st, st.c.x, y0 + G.stump / 2, st.c.z, st.h.x, G.stump / 2, st.h.z); // the stump
  emit('treeFall', { star: st.i, dir: dir.slice(), by: g ? g.i : -1, at: [st.c.x, y0, st.c.z], h: tall, len, T, size: g ? g.size : 1 });
}
// it lands: the stump is a log along the ground the way it fell, solid and anchorable. Whoever is under it takes an impact at the speed of the log there, and is put on top of it
const _up = V3(0, 1, 0);
function landTree(rec) {
  const st = W.stars[rec.star], sg = rec.dir[0] || rec.dir[1], h2 = rec.th / 2, hl = (rec.len + h2) / 2, mid = sg * (rec.len - h2) / 2, cy = rec.y0 + h2;
  st.part = 'log'; rec.landed = true;
  if (rec.dir[0]) changeBox(W.stars, st, rec.x + mid, cy, rec.z, hl, h2, h2); else changeBox(W.stars, st, rec.x, cy, rec.z + mid, h2, h2, hl);
  const vTop = Math.sqrt(3 * GRAV.g * rec.h), hits = [];
  for (const s of W.soldiers) { if (s.dormant || s.inHand) continue; const p = s.pos;
    if (p.x < st.min.x - R || p.x > st.max.x + R || p.z < st.min.z - R || p.z > st.max.z + R || p.y > st.max.y + R || p.y < st.min.y - R) continue;
    const d = Math.abs(rec.dir[0] ? p.x - rec.x : p.z - rec.z), speed = vTop * Math.max(0, Math.min(1, d / rec.h));
    for (const l of [s.line, s.line2]) if (l) releaseLine(s, false, l);
    p.y = st.max.y + R + 0.02; s.vel.set(0, 0, 0); s.contact = null; s.grab = false; s.crawl = null; s.absorb = null; s.swing = null; s.roll = null;
    if (!s.full && speed >= GRAV.rest) { s.hit = null; landing(s, _up, speed); if (s.hit) s.hit.vt.set(0, 0, 0); s.byTree = true; }
    hits.push(s.id); emit('treeHit', { star: st.i, id: s.id, speed, at: p.toArray() }); }
  emit('treeLand', { star: st.i, dir: rec.dir.slice(), at: [st.c.x, rec.y0, st.c.z], len: rec.len, th: rec.th, hits });
}
// mad: a body lying where a giant has just come down or stepped (a leap, a crouch) is pushed out of its boxes, to the nearest side, so nobody is ever inside one
function shove(g) {
  // one held by another giant that this one has come into is knocked out of that hand
  // (and is put out of this one's boxes as a body lying there would be: dropped where the fist was, it would be inside this giant until the next tick's clearBodies flung it out)
  for (const h of W.giants) { if (h === g || h.held < 0) continue; const t = soldier(h.held); if (t && g.boxes.some(b => inside(b, t.pos, R))) { letGo(h, 'drop', null); h.meal = false; putOut(g, t); } }
  for (const s of W.soldiers) { if (!s.full || s.dormant || s.inHand) continue; if (Math.abs(s.pos.x - g.pos.x) > g.h || Math.abs(s.pos.z - g.pos.z) > g.h) continue; putOut(g, s); }
}
// a body inside any of giant g's boxes goes out of it to the nearest side clear of every box (never into a bank of the ground), or on top if none is
function putOut(g, s) { const p = s.pos;
  for (const b of g.boxes) { if (!inside(b, p, R)) continue; const o = [b.min.x - R - 0.01 - p.x, b.max.x + R + 0.01 - p.x, b.min.z - R - 0.01 - p.z, b.max.z + R + 0.01 - p.z], order = [0, 1, 2, 3].sort((i, j) => Math.abs(o[i]) - Math.abs(o[j]) || i - j);
    let done = false; for (const k of order) { _b.copy(p); if (k < 2) _b.x += o[k]; else _b.z += o[k]; if (clear(_b)) { p.copy(_b); done = true; break; } }
    if (!done) p.y = b.max.y + R + 0.01; s.vel.set(0, s.vel.y, 0); s.contact = null; } }
// is a body at p clear of every box (none within R)?
function clear(p) { const list = near(gridOf(W), p.x - R, p.z - R, p.x + R, p.z + R, _near); for (let j = 0; j < list.length; j++) if (inside(W.stars[list[j]], p, R)) return false; return true; }
// ops: only the trees a sandbox op felled (by -1), which fall in a calm room too and in one where no giant steps (world.step's fallStep); a giant's fall only while the room is mad, as always
function treesStep(ops = false) { for (const rec of W.felled) if (!rec.landed && (!ops || rec.by < 0) && W.time >= rec.t0 + rec.T) landTree(rec); }

/* ---- the scent, and the odd things a mad giant does when it hunts nobody ---- */
// a pilot touching anything leaves a drop of scent every trailGap s; a drop lasts `trail` s. W.scent: the drops, oldest first
function scentStep() {
  const G = GIANT, sc = W.scent || (W.scent = []); let n = 0; while (n < sc.length && sc[n].t < W.time - G.trail) n++; if (n) sc.splice(0, n);
  for (const s of W.soldiers) if (live(s) && s.contact && !s.inHand && W.time - (s.scentT ?? -1e9) >= G.trailGap) { s.scentT = W.time; sc.push({ x: s.pos.x, y: s.pos.y, z: s.pos.z, t: W.time, id: s.id }); }
}
// the drop to go to: the nearest within r of x, z (anyone's), or along a trail the oldest of that pilot's newer than `after` within r
function scentAt(x, z, r, id, after) { let best = null, bk = Infinity; for (const d of W.scent || []) { if (id >= 0 && (d.id !== id || d.t <= after)) continue; const dd = Math.hypot(d.x - x, d.z - z); if (dd > r) continue;
  const k = id >= 0 ? d.t : dd; if (k < bk) { bk = k; best = d; } } return best; }
const ODD = ['sniff', 'stare', 'sit', 'rock', 'turn', 'laugh'];
// out of nowhere (its own stream says when, and what)
function startOdd(g) {
  const O = GIANT.odd, r = g.orng; let u = r() * ODD.reduce((a, k) => a + O.odds[k], 0), kind = ODD[ODD.length - 1];
  for (const k of ODD) { if (u < O.odds[k]) { kind = k; break; } u -= O.odds[k]; }
  const [lo, hi] = O[kind], o = g.odd = { kind, t0: W.time, T: lo + r() * (hi - lo), low: O.low[kind] ?? 1, look: g.look, dir: r() < 0.5 ? -1 : 1, trail: -1, gx: 0, gz: 0, gt: 0, yaw: g.yaw };
  g.hunt = 0; if (g.run || g.crawl) setRun(g, false, false); const at = [g.pos.x, g.pos.y, g.pos.z];
  if (kind === 'sniff') { const d = scentAt(g.pos.x, g.pos.z, GIANT.trailFind, -1, 0); if (d) { o.trail = d.id; o.gx = d.x; o.gz = d.z; o.gt = d.t; o.T = 90; } emit('giantSniff', { giant: g.i, size: g.size, phase: 'down', trail: o.trail >= 0, at }); }
  else if (kind === 'stare' || kind === 'turn') { o.look = wrap(g.yaw + (r() * 2 - 1) * GIANT.neck); emit('giantStare', { giant: g.i, size: g.size, turn: kind === 'turn', T: o.T, at }); }
  else if (kind === 'laugh') emit('giantLaugh', { giant: g.i, size: g.size, at });
}
function endOdd(g) { const O = GIANT.odd; g.odd = null; g.oddAt = W.time + O.gap[0] + g.orng() * (O.gap[1] - O.gap[0]); g.waitT = W.time + 1; }
// the head snaps toward a pilot (the one whose trail it followed, or the nearest), and it goes that way, slowly: it knows about where they are
function snapTo(g, id) {
  let t = id >= 0 ? soldier(id) : null; if (!live(t)) { t = null; let bd = GIANT.snapFar; for (const s of W.soldiers) { if (!live(s) || s.inHand) continue; const d = Math.hypot(s.pos.x - g.pos.x, s.pos.z - g.pos.z); if (d < bd) { bd = d; t = s; } } }
  if (!t) { emit('giantSniff', { giant: g.i, size: g.size, phase: 'snap', id: -1 }); return; }
  const want = Math.atan2(t.pos.z - g.pos.z, t.pos.x - g.pos.x), rel = Math.max(-GIANT.neck, Math.min(GIANT.neck, wrap(want - g.yaw))); g.look = wrap(g.yaw + rel); g.twitch = rel < 0 ? -1 : 1;
  const a = g.orng() * 2 * Math.PI, d = g.orng() * GIANT.rough; g.hunt = 1; g.goal.set(t.pos.x + dcos(a) * d, 0, t.pos.z + dsin(a) * d); g.waitT = W.time;
  emit('giantSniff', { giant: g.i, size: g.size, phase: 'snap', id: t.id, dir: [dcos(want), dsin(want)] });
}
// a tick of it. Sniffing a trail it moves along it bent low, drop by drop; everything else stands where it is
function oddStep(g, dt) {
  const o = g.odd, el = W.time - o.t0, G = GIANT; g.spin = 0;
  if (o.kind === 'sniff') {
    if (o.trail >= 0) { const dx = o.gx - g.pos.x, dz = o.gz - g.pos.z, dist = Math.hypot(dx, dz);
      if (dist < 1.5 + 0.1 * g.h) { const nx = scentAt(o.gx, o.gz, G.trailStep, o.trail, o.gt); if (nx) { o.gx = nx.x; o.gz = nx.z; o.gt = nx.t; } else { snapTo(g, o.trail); endOdd(g); return; } }
      else { const want = Math.atan2(dz, dx), turn = fz(g, 'turn') * 0.5 * dt; g.yaw = wrap(g.yaw + Math.max(-turn, Math.min(turn, wrap(want - g.yaw)))); g.look = g.yaw;
        const step = Math.min(dist, G.trailSpeed * g.kind.pace * dt) * Math.max(0, dcos(wrap(want - g.yaw))); if (step > 1e-6) { const nx = g.pos.x + dcos(g.yaw) * step, nz = g.pos.z + dsin(g.yaw) * step;
          if (free(g, nx, nz) && (!W.shy || shyOk(g, nx, nz))) { g.pos.set(nx, groundY(nx, nz), nz); g.phase += step / (G.stride * g.h); } else { snapTo(g, o.trail); endOdd(g); return; } } }
      if (el >= o.T) { snapTo(g, o.trail); endOdd(g); } return; }
    g.look = g.yaw; if (el >= o.T) { snapTo(g, -1); endOdd(g); } return;
  }
  const lt = 0.6 * dt; // (slow: a stare finds its nothing, a turn goes right round)
  const lw = o.kind === 'turn' ? wrap(o.yaw + o.dir * G.odd.turnBy * smooth(Math.min(1, el / (0.7 * o.T)))) : o.kind === 'stare' ? o.look : g.yaw;
  g.look = o.kind === 'turn' ? lw : wrap(g.look + Math.max(-lt, Math.min(lt, wrap(lw - g.look))));
  if (el >= o.T) endOdd(g);
}
// for the page (giantpose.js): what the body does, as a pose name and its amounts, eased in and out. [bow, nod, -, sit]
const POSES = { sniff: [1, 0.9, 0, 0], stare: [0, -0.15, 0, 0], sit: [0.25, 0.2, 0, 1], rock: [0.3, 0.3, 0, 0.8], turn: [0.05, 0, 0, 0], laugh: [-0.35, -0.7, 0, 0] };
function poseStep(g, dt) {
  const p = g.pose, o = g.odd; if (o) { if (p.name !== o.kind) { p.name = o.kind; p.k = Math.min(p.k, 0.3); } p.k = Math.min(1, p.k + 2.5 * dt); } else { p.k = Math.max(0, p.k - 2 * dt); if (!p.k) p.name = null; }
  const v = p.name ? POSES[p.name] : null, el = o ? W.time - o.t0 : 0; p.bow = v ? v[0] : 0; p.nod = v ? v[1] : 0; p.sit = v ? v[3] : 0;
  p.rock = p.name === 'rock' ? 0.22 * dsin(el * 3.4) : p.name === 'laugh' ? 0.06 * dsin(el * 26) : p.name === 'sniff' ? 0.05 * dsin(el * 9) : 0;
}

/* ---- the hunt in the big rooms (bigmaps.js) ---- */
// where the hunters were last heard (a loud pilot), the waves walking in from further out when their time comes, and a giant that has heard nothing for BIG.quiet s sent to where the hunters were
// last heard. Only a world bigmaps.startHunt made has W.bh: everywhere else nothing of this runs
function bigStep() {
  const B = W.bh; for (const s of W.soldiers) if (live(s) && !s.inHand && s.army.side === 0 && loud(s)) { B.x = s.pos.x; B.z = s.pos.z; B.t = W.time; }
  if (W.time >= B.next) { B.wave++; B.next = W.time + BIG.every[0] + B.rng() * (BIG.every[1] - BIG.every[0]); for (const g of W.giants) if (g.wave === B.wave && !g.down && g.hunt !== 2) send(g); }
  for (const g of W.giants) if (!g.down && !g.still && g.wave <= B.wave && g.hunt !== 2 && !g.act && g.held < 0 && !g.meal && !g.climb && W.time - Math.max(g.seenT, g.noteT, g.callT) > BIG.quiet) send(g);
}
function send(g) { const B = W.bh, a = B.rng() * 2 * Math.PI, d = B.rng() * GIANT.rough; if (g.odd) endOdd(g); g.callT = W.time; g.home.set(B.x, 0, B.z); g.goal.set(B.x + dcos(a) * d, 0, B.z + dsin(a) * d); g.hunt = 1; g.march = true; g.waitT = W.time; }

/* ---- the tick ---- */
// ropes on a giant go with it: an anchor on one of its boxes, and a bend round one, move as the box moves
function carry(g) {
  for (const o of W.soldiers) for (const l of [o.line, o.line2]) { if (!l || l.body) continue;
    if (l.wraps) for (const w of l.wraps) { const j = g.boxes.indexOf(w.st); if (j >= 0) w.at.add(_a.subVectors(g.boxes[j].c, _old[j])); }
    for (let j = 0; j < 3; j++) { const b = g.boxes[j], h = _b.copy(b.h).addScalar(0.25); _a.subVectors(l.at, _old[j]); if (Math.abs(_a.x) <= h.x && Math.abs(_a.y) <= h.y && Math.abs(_a.z) <= h.z) { l.at.add(_e.subVectors(b.c, _old[j])); break; } } }
}
// after its move (the suits have moved this tick already, so one left inside would stay inside until the next): any suit a box has moved onto, holding on to it or not, is put outside it the way the box moved, and given at least the box's speed that way. Out of a box's middle it leaves along the box's motion, not by the nearest face:
// the nearest face of a box that has moved most of the way over a suit is the far one
const _u = V3(), _n = V3();
// the giant has moved (its place, yaw, look or crouch): its boxes follow, and what is on them or in their way
function moved(g, dt) { for (let j = 0; j < 3; j++) _old[j].copy(g.boxes[j].c); place(g); carry(g); clearBodies(g, dt); }
// a giant set down at x, y, z over one tick, as its walk, a crouch or a leap would (the tests)
// (tidy: keep moveGiant: the tests put a giant in its place with it)
export function moveGiant(w, g, x, z, dt = STEP, y = g.pos.y) { bind(w); for (const b of W.blades) if (b.giant === g.i) b.rest = false; g.pos.x = x; g.pos.y = y; g.pos.z = z; moved(g, dt); }
// how much madder than the room's fury giant `g` of world `w` is now, from the kills it heard (GIANT.rage)
export function giantRage(w, g) { bind(w); return rageOf(g); }
function clearBodies(g, dt) {
  for (const s of W.soldiers) { if (s.dormant || s.inHand) continue; const p = s.pos; if (Math.abs(p.x - g.pos.x) > g.h || Math.abs(p.z - g.pos.z) > g.h) continue;
    for (let j = 0; j < 3; j++) { const b = g.boxes[j]; _u.subVectors(b.c, _old[j]); const q = _q.copy(p), E = R;
      const cx = Math.max(b.min.x, Math.min(p.x, b.max.x)), cy = Math.max(b.min.y, Math.min(p.y, b.max.y)), cz = Math.max(b.min.z, Math.min(p.z, b.max.z)), d = Math.hypot(p.x - cx, p.y - cy, p.z - cz);
      if (d >= R) continue;
      if (d > 1e-6) { _n.set(p.x - cx, p.y - cy, p.z - cz).divideScalar(d); q.set(cx, cy, cz).addScaledVector(_n, E); }
      else { const ul = _u.length(); let t = Infinity;
        if (ul > 1e-9) { _n.copy(_u).divideScalar(ul); for (let k = 0; k < 3; k++) { const uk = _n.getComponent(k), pk = p.getComponent(k); if (uk > 1e-9) t = Math.min(t, (b.max.getComponent(k) + E - pk) / uk); else if (uk < -1e-9) t = Math.min(t, (b.min.getComponent(k) - E - pk) / uk); } q.addScaledVector(_n, t); }
        else { const ox = b.h.x - Math.abs(p.x - b.c.x), oy = b.h.y - Math.abs(p.y - b.c.y), oz = b.h.z - Math.abs(p.z - b.c.z); _n.set(0, 0, 0); if (ox <= oy && ox <= oz) _n.x = Math.sign(p.x - b.c.x) || 1; else if (oy <= oz) _n.y = Math.sign(p.y - b.c.y) || 1; else _n.z = Math.sign(p.z - b.c.z) || 1; q.addScaledVector(_n, (_n.x ? ox : _n.y ? oy : oz) + E); } }
      // as shove does: never into the ground, a trunk or another box. If the way the box moved is shut, the nearest side that is clear, and if none, on top
      if (!room(q)) { const o = [b.min.x - E - p.x, b.max.x + E - p.x, b.min.z - E - p.z, b.max.z + E - p.z], order = [0, 1, 2, 3].sort((a, c) => Math.abs(o[a]) - Math.abs(o[c]) || a - c); let done = false;
        for (const k of order) { q.copy(p); if (k < 2) q.x += o[k]; else q.z += o[k]; if (room(q)) { done = true; break; } }
        if (!done) { q.copy(p); q.y = b.max.y + E; } _n.subVectors(q, p); const l = _n.length(); if (l > 1e-9) _n.divideScalar(l); else _n.set(0, 1, 0); }
      p.copy(q); const vb = _u.dot(_n) / dt, vn = s.vel.dot(_n); if (vn < vb) s.vel.addScaledVector(_n, vb - vn); }
  }
}
// room for a body at q: clear of every box (clear) and over the ground
// (measured to each box's nearest point, so a body put out round an edge or a corner is clear)
const _q = V3(), room = q => { if (q.y < groundY(q.x, q.z) + R - 1e-6) return false; const list = near(gridOf(W), q.x - R, q.z - R, q.x + R, q.z + R, _near);
  for (let j = 0; j < list.length; j++) { const b = W.stars[list[j]], dx = q.x - Math.max(b.min.x, Math.min(q.x, b.max.x)), dy = q.y - Math.max(b.min.y, Math.min(q.y, b.max.y)), dz = q.z - Math.max(b.min.z, Math.min(q.z, b.max.z)); if (dx * dx + dy * dy + dz * dz < R * R) return false; } return true; };
// mad, after its move: in the air not leaping (it caught someone mid-leap) it falls; it eases down on all fours, or to a body to pick up, and back up
function settle(g, dt) {
  const G = GIANT, a = g.act;
  if (!(a && a.kind === 'leap') && !g.climb) { const gy = groundY(g.pos.x, g.pos.z); if (g.pos.y > gy) { g.vy -= GRAV.g * dt; g.pos.y = Math.max(gy, g.pos.y + g.vy * dt); if (g.pos.y === gy) g.vy = 0; } } // (a fall is no blow: it lands on nobody)
  if (a && a.kind === 'leap' && W.time < a.t0) return;
  const t = g.hunt === 2 ? soldier(g.target) : null, stoop = t && g.held < 0 && !g.climb && (g.meal || t.pos.y - g.pos.y < g.h / 3) && Math.hypot(t.pos.x - g.pos.x, t.pos.z - g.pos.z) < g.L * 1.2; // (down to a body, or one low near it)
  const want = Math.min(g.kneel ? G.knee.low : 1, g.held >= 0 ? 1 : g.odd ? g.odd.low : g.crawl || stoop ? G.crawlLow : 1), k = 3 * dt; if (g.low !== want) g.low = g.low < want ? Math.min(want, g.low + k) : Math.max(want, g.low - k);
}
export function fallStep() { if (W.felled) treesStep(true); }
export function giantsStep(dt = STEP) {
  const m = mad();
  // (a pilot Down has the grace while Down and for `grace` s after; one back up whole again, every limb working, has its limbs back: a pilot dropped after a bite stays torn until then)
  if (m) for (const s of W.soldiers) { if (s.full || s.dormant) s.gGrace = W.time + GIANT.grace; if (s.torn === undefined) s.torn = 0; if (!s.full && !s.inHand && !s.fr.arms && !s.fr.legs && (s.torn || s.eaten)) { s.torn = 0; s.eaten = false; } }
  if (m) { scentStep(); if (W.felled) treesStep(); } else if (W.felled) treesStep(true);
  if (W.bh) bigStep();
  for (const g of W.giants) {
    if (g.down) continue; // (dead: a body until the round ends)
    if (g.still) { if (kneesStep(g, dt, true)) moved(g, dt); continue; } // (a giant told to stand: it senses nothing and does nothing, and can still be cut, and go down on its knees. The tests and the sandbox)
    kneesStep(g, dt, false);
    if (g.cd > 0) g.cd -= dt;
    if ((W.tick + g.i * 3) % (m ? Math.max(1, Math.round(fz(g, 'sense'))) : 12) === 0) (m ? sensesMad : senses)(g);
    const px = g.pos.x, pz = g.pos.z, py = g.pos.y, yaw = g.yaw, look = g.look, low = g.low;
    if (g.odd && (g.hunt === 2 || g.act || g.held >= 0 || g.meal || g.climb)) endOdd(g); // (whatever it was doing, the hunt comes first)
    walk(g, dt); (m ? attackMad : attack)(g); if (g.blind && !g.act && g.cd <= 0 && g.held < 0 && !g.meal && g.rng() < GIANT.eye.flail * dt) flail(g); arms(g, dt); if (g.down) continue;
    if (m) settle(g, dt); else kneesStep(g, dt, true);
    if (g.pos.x !== px || g.pos.z !== pz || g.pos.y !== py || g.yaw !== yaw || g.look !== look || g.low !== low) moved(g, dt);
    if (m) shove(g);
    const k = g.act && g.act.kind; g.mode = k === 'grab' || k === 'hold' ? 'grab' : g.kneel ? 'kneel' : k === 'leap' ? 'leap' : g.climb ? 'climb' : g.odd ? g.odd.kind : g.crawl ? 'crawl' : g.run ? 'run' : 'walk';
    if (m) poseStep(g, dt);
  }
  // the blades left in giants go with them, this tick's move included (a dead giant lies still: a blade seated in it once it lay down stays where it is)
  for (const b of W.blades) if (b.giant != null && !(b.rest && W.giants[b.giant].down)) { seatInGiant(b); b.rest = W.giants[b.giant].down; }
}
