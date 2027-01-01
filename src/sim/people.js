/* The people in the streets of the Open City (a world made with `people: true`): they walk about, and mind their own business until somebody runs into them.
   A brush or a slow touch, by the police's car or by a man who runs into him, and he stumbles, swears and walks on. A real hit puts him down; he gets up angry, comes after whoever it was and hits him, until he has had enough or has lost him. The car at its full speed kills him, and he stays where he lies. No blood.
   One cut or one kick makes him stumble and turns him on you; so many of them close together (blows) put him down, and they kill nobody. A car that stands, another of them, or a policeman running by does nothing to him. While the police have hold of whoever he is after, he leaves him to them
   They see the car coming, each after a moment of his own (EYES): with time enough he runs out of its way, with little he throws himself aside, and whoever is late is hit. They run from a fight too: from somebody put down, frozen or struck with a rod (scare), and from a blade swung beside them. With the car coming down their street they run aside from it, whatever it was that scared them, and wait by the wall they come to
   They are no soldiers: a person is a place, a way, a mood and a clock, so a crowd costs next to nothing and what a snapshot must carry of one is small. There are only ever people near a player (PEOPLE.near): farther off nobody is there, thinks or is drawn, and they come in where they are small in the distance.
   They walk on the ground and nowhere else: `walks` is a map of its squares with nothing on them, made once from the room's boxes. Dice of their own, so a crowd changes no other dice in the world */
import { V3, R, BLADE, LONG, mulberry, dsin, dcos, datan2 } from './constants.js';
import { W, emit } from './ctx.js';
import { bladeFor } from './items.js';
import { crime, inHands } from './chase.js';
import { OPEN, wetAt } from './opencity.js';

// most: how many of the living at once, and apart: metres from everybody else one comes in at, and room: metres he keeps from the others as he walks. near: metres round a player they come in at, [least, most]; gone: farther than this from every player and one is no more. high: metres over the ground a player may be for the streets under him to have people. a: how many squares are tried for a new one each tick
// cell: metres a square of the ground is. walk: m/s, [least, most]; pause: seconds he stands now and then. run: m/s he comes at you; tall: metres; wide: half of him
// touch, low, hard: m/s the car must meet him at (across the side of it that meets him) to make him stumble, to put him down and to kill him; graze: metres of him before its nose under which it only brushes him; bump, knock: the same of a running man, stumbling and down. reel: seconds he stumbles, sore: seconds before the next touch makes him stumble again. blows: how many cuts or kicks put him down, and heal: seconds without one after which they no longer count. down: seconds he lies; cross: seconds he is after you, lose: metres at which he gives it up; reach, every, shove, stun: his blow: from how near, how often (s), m/s it moves you and how long your hands are gone
// fall: m/s2, drag: share of his way a second one who is thrown loses. dead: how many of the dead lie there at most: the oldest goes first. cut: metres a blade or a foot reaches one, and how nearly he must be before it (the cosine). budget: ms a tick all of them together may cost, with the street full (test/people.test.mjs holds them to it)
export const PEOPLE = { most: 20, apart: 16, room: 5, near: [48, 105], gone: 125, high: 130, tries: 3, cell: 2, walk: [1, 1.7], pause: [1.5, 5], run: 5.2, tall: 1.75, wide: 0.35, touch: 1, low: 9, hard: 30, graze: 0.3, bump: 8, knock: 14, reel: 0.7, sore: 1.5, blows: 3, heal: 12, down: 2.2, cross: 16, lose: 55, reach: 1.25, every: 0.9, shove: 5, stun: 0.3, fall: 22, drag: 1.6, dead: 8, cut: [2.1, 0.45], budget: 0.1 };
// ahead: seconds before the car would reach one that he can see it, wide: metres from its line inside which it is coming at him, road: metres from it inside which he is in its street, slow: m/s under which nobody minds it, high: metres over the ground past which it flies over them. wake: seconds until he knows what he sees, [least, most].
// jump: seconds left at which he throws himself aside and no longer runs, dive: m/s aside and up, lie: seconds he lies then. run: m/s, away: seconds he runs, [least, most]. fight, blade: metres round a fight and round a swung blade that they run from
export const EYES = { ahead: 2.2, wide: 2.3, road: 9, slow: 5, high: 3.4, wake: [0.25, 1.1], jump: 0.45, dive: [6.5, 2.6], lie: 0.9, run: 5.6, away: [2.5, 5], fight: 24, blade: 6 };
export const MOOD = { walk: 0, stand: 1, down: 2, angry: 3, dead: 4, run: 5, dive: 6, stumble: 7 };
const G = OPEN.floor, HALF = OPEN.size / 2, N = OPEN.size / PEOPLE.cell, _d = V3(), WAYS = [[1, 0], [0, 1], [-1, 0], [0, -1]];
const at = (x, z) => { const i = Math.floor((x + HALF) / PEOPLE.cell), j = Math.floor((z + HALF) / PEOPLE.cell); return i < 0 || j < 0 || i >= N || j >= N ? -1 : j * N + i; };
export const mayWalk = (P, x, z) => { const k = at(x, z); return k >= 0 && P.walks[k] === 1; };

// the squares of the ground a person can stand on: dry, with nothing over them lower than his head
function squares(boxes) {
  const m = new Uint8Array(N * N); for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) if (!wetAt(-HALF + (i + 0.5) * PEOPLE.cell, -HALF + (j + 0.5) * PEOPLE.cell) && i > 1 && j > 1 && i < N - 2 && j < N - 2) m[j * N + i] = 1;
  for (const [x, y, z, sx, sy, sz] of boxes) { if (x > HALF + 1) continue; /* (the land of the Great Tree: nobody walks there) */ if (y - sy / 2 > G + PEOPLE.tall + 0.2 || y + sy / 2 < G + 0.35) continue; const e = PEOPLE.wide, i0 = Math.max(0, Math.floor((x - sx / 2 - e + HALF) / PEOPLE.cell)), i1 = Math.min(N - 1, Math.floor((x + sx / 2 + e + HALF) / PEOPLE.cell)), j0 = Math.max(0, Math.floor((z - sz / 2 - e + HALF) / PEOPLE.cell)), j1 = Math.min(N - 1, Math.floor((z + sz / 2 + e + HALF) / PEOPLE.cell)); for (let j = j0; j <= j1; j++) m.fill(0, j * N + i0, j * N + i1 + 1); }
  return m;
}
// w.people: list, each { id, x, y, z (his feet), yaw, mood, t (seconds left of it), way, v (thrown), who (he is after), look (which of the figures he is) }
export function startPeople(w, boxes) { w.people = { list: [], next: 0, rng: mulberry((w.seed ^ 0x50454f) >>> 0), walks: squares(boxes), most: PEOPLE.most, kicks: [] }; }
const heads = () => W.pilots.map(p => p.soldier).filter(s => s && !s.gone);
const flat2 = (p, s) => { const x = s.pos.x - p.x, z = s.pos.z - p.z; return x * x + z * z; };
function turn(P, p) { const f = 0 | (P.rng() * 4), c = PEOPLE.cell; for (let k = 0; k < 4; k++) { const n = (f + k) % 4; if (k < 3 && n === (p.way + 2) % 4) continue; const [a, b] = WAYS[n]; if (mayWalk(P, p.x + a * c, p.z + b * c) && mayWalk(P, p.x + a * c * 2, p.z + b * c * 2)) { p.way = n; p.yaw = n === 0 ? Math.PI / 2 : n === 1 ? 0 : n === 2 ? -Math.PI / 2 : Math.PI; p.t = 6 + P.rng() * 16; return; } } p.way = (p.way + 2) % 4; p.mood = MOOD.stand; p.t = 1; }
// a policeman on his beat walks the same squares (chase.js, beat). A place for one: in the distance, where people come in; null when none was found this time. b: { way, t }, his way and the seconds left of it. Where he goes next, a step ahead of him
export function beatPlace(all, out) { const P = W.people, s = all[0], [lo, hi] = PEOPLE.near; if (!s || s.pos.y - G > PEOPLE.high) return null; for (let k = 0; k < PEOPLE.tries; k++) { const a = P.rng() * Math.PI * 2, d = lo + P.rng() * (hi - lo), x = s.pos.x + dsin(a) * d, z = s.pos.z + dcos(a) * d; if (mayWalk(P, x, z)) return out.set(x, G + R, z); } return null; }
export const onStreet = pos => pos.y < G + R + 0.4 && mayWalk(W.people, pos.x, pos.z);
export function beatOn(b, pos, dt, out) { const P = W.people, c = PEOPLE.cell; b.x = pos.x; b.z = pos.z; b.t -= dt; for (let k = 0; k < 2; k++) { const [i, j] = WAYS[b.way]; if (b.t > 0 && mayWalk(P, pos.x + i * c, pos.z + j * c)) return out.set(pos.x + i * c, G + R, pos.z + j * c); turn(P, b); } return out.copy(pos); }
function comeIn(P, all) {
  const near = all.filter(s => s.pos.y - G < PEOPLE.high); if (!near.length) return; const s = near[0 | (P.rng() * near.length)], [lo, hi] = PEOPLE.near, first = !P.full;
  for (let k = 0; k < PEOPLE.tries; k++) {
    const a = P.rng() * Math.PI * 2, d = first ? 8 + P.rng() * (hi - 8) : lo + P.rng() * (hi - lo), x = s.pos.x + dsin(a) * d, z = s.pos.z + dcos(a) * d; if (!mayWalk(P, x, z)) continue; if (!first && all.some(o => flat2({ x, z }, o) < lo * lo * 0.8)) continue; if (P.list.some(o => { const i = o.x - x, j = o.z - z; return i * i + j * j < PEOPLE.apart * PEOPLE.apart; })) continue;
    const p = { id: P.next++, x, y: G, z, yaw: 0, mood: MOOD.walk, t: 0, way: 0 | (P.rng() * 4), v: null, who: null, look: 0 | (P.rng() * 1e6), pace: PEOPLE.walk[0] + P.rng() * (PEOPLE.walk[1] - PEOPLE.walk[0]) }; turn(P, p); P.list.push(p); return;
  }
}
// put down (or killed) by who (a soldier's id), thrown at v
export function hitPerson(p, who, v, dead) {
  if (p.mood === MOOD.dead) return false; scare(p.x, p.z, EYES.fight, p); p.mood = dead ? MOOD.dead : MOOD.down; p.t = PEOPLE.down; p.who = who; p.v = { x: v.x, y: dead ? 3 + Math.min(6, Math.sqrt(v.x * v.x + v.z * v.z) * 0.2) : 1.5, z: v.z }; emit('person', { what: dead ? 'dead' : 'down', id: p.id, by: who, pos: [p.x, p.y, p.z] }); if (W.chase && who != null) crime(p, who); return true;
}
// touched, or struck once: v is what pushes him. mad: he turns on who did it; else he walks on, swearing
function stumble(p, who, v, mad) { if (mad) { p.who = who; p.mad = true; } p.mood = MOOD.stumble; p.t = PEOPLE.reel; p.sore = W.time + PEOPLE.sore; p.v = { x: v.x, y: 0, z: v.z }; emit('person', { what: 'stumble', id: p.id, by: who, pos: [p.x, p.y, p.z] }); }
// a cut or a kick: he stumbles, and the last of so many puts him down
function blow(p, who, v) { p.blows = W.time - (p.blowT ?? -1e9) < PEOPLE.heal ? p.blows + 1 : 1; p.blowT = W.time; if (p.blows >= PEOPLE.blows) { p.blows = 0; hitPerson(p, who, v, false); return; } scare(p.x, p.z, EYES.fight, p); stumble(p, who, v, true); if (W.chase) crime(p, who); }
// the nearest of them along a shot, nearer than `most` metres: { p, t } or null. One lying down is under it, but for the pellets of the blast that put him there (blast: who it met)
export function personAlong(o, d, most, blast = null) {
  let best = null; for (const p of W.people.list) {
    if ((p.mood === MOOD.dead || p.mood === MOOD.down) && !(blast && blast.has('p' + p.id))) continue; const x = o.x - p.x, z = o.z - p.z, a = d.x * d.x + d.z * d.z, b = x * d.x + z * d.z, c = x * x + z * z - PEOPLE.wide * PEOPLE.wide, k = b * b - a * c; if (a < 1e-9 || k < 0) continue;
    const t = (-b - Math.sqrt(k)) / a, y = o.y + d.y * t - p.y; if (t < 0 || t >= most || y < 0 || y > PEOPLE.tall) continue; if (!best || t < best.t) best = { p, t };
  }
  return best;
}
// a shot is a hard hit: it puts him down, and he gets up angry
export function shootPerson(p, who, d, blast = null) { if (blast) { if (blast.has('p' + p.id)) return; blast.set('p' + p.id, 'took'); } hitPerson(p, who, { x: d.x * 4, z: d.z * 4 }, false); }
const calm = p => p.mood === MOOD.walk || p.mood === MOOD.stand;
// he runs, that way; and on, for a while of his own
const runs = (p, x, z) => { p.wall = false; const l = Math.sqrt(x * x + z * z) || 1, [a, b] = EYES.away; p.mood = MOOD.run; p.t = a + W.people.rng() * (b - a); p.rx = x / l; p.rz = z / l; p.seen = 0; emit('person', { what: 'run', id: p.id, pos: [p.x, p.y, p.z] }); };
// a fight at a place: whoever is about there and minds his own business runs from it
export function scare(x, z, r, but = null) { const P = W.people; if (!P) return; for (const p of P.list) { if (p === but || !calm(p)) continue; const a = p.x - x, b = p.z - z; if (a * a + b * b < r * r) { const o = aside(P, p); if (o) { runs(p, o[0], o[1]); p.wall = true; } else runs(p, a || 0.1, b); } } }
// off the line of a car that comes down his street, to the side of it he is on already, or where that is a wall, the other; null when none comes
function aside(P, p) {
  const C = W.car, v = C && C.vel, sp = C ? Math.sqrt(v.x * v.x + v.z * v.z) : 0; if (!C || sp < EYES.slow || C.pos.y - G > EYES.high) return null; const x = p.x - C.pos.x, z = p.z - C.pos.z, off = (x * v.z - z * v.x) / sp; if (x * v.x + z * v.z < 0 || Math.abs(off) > EYES.road) return null;
  const s = off >= 0 ? 1 : -1, ax = v.z / sp * s, az = -v.x / sp * s; return Math.abs(off) > EYES.wide || mayWalk(P, p.x + ax * 2, p.z + az * 2) ? [ax, az] : [-ax, -az];
}
// the car: is it coming at him, and does he see it in time
function sees(P, p, dt) {
  const C = W.car, v = C && C.vel, sp = C ? Math.sqrt(v.x * v.x + v.z * v.z) : 0; if (!C || sp < EYES.slow || C.pos.y - G > EYES.high) { p.seen = 0; return; }
  const x = p.x - C.pos.x, z = p.z - C.pos.z, along = (x * v.x + z * v.z) / sp - 2.9, off = (x * v.z - z * v.x) / sp, t = along / sp; if (along < -1 || t > EYES.ahead || Math.abs(off) > EYES.wide) { if (p.mood !== MOOD.run) p.seen = 0; return; }
  if (!p.wake) p.wake = EYES.wake[0] + P.rng() * (EYES.wake[1] - EYES.wake[0]); p.seen = (p.seen || 0) + dt; if (p.seen < p.wake && p.mood !== MOOD.run) return; // (who runs already is awake)
  // (aside, to the side of its line he is on already; where that is a wall, the other)
  const o = aside(P, p); if (!o) return; const [ax, az] = o;
  if (t < EYES.jump) { p.mood = MOOD.dive; p.t = EYES.lie; p.yaw = datan2(ax, az); p.v = { x: ax * EYES.dive[0], y: EYES.dive[1], z: az * EYES.dive[0] }; p.rx = ax; p.rz = az; p.seen = 0; emit('person', { what: 'dive', id: p.id, pos: [p.x, p.y, p.z] }); } else if (p.mood !== MOOD.run || p.rx * ax + p.rz * az < 0.5) { runs(p, ax, az); p.wall = true; }
}
// away, along the walls where there are any
function running(P, p, dt) { p.t -= dt; const k = EYES.run * dt; p.yaw = datan2(p.rx, p.rz); if (p.wall && !mayWalk(P, p.x + p.rx * 0.6, p.z + p.rz * 0.6)) { p.mood = MOOD.stand; return; } if (!step2(P, p, p.x + p.rx * k, p.z + p.rz * k)) { const [a, b] = WAYS[0 | (P.rng() * 4)]; if (a * p.rx + b * p.rz > -0.5) { p.rx = a; p.rz = b; } } if (p.t <= 0) { p.mood = MOOD.walk; turn(P, p); } }
const step2 = (P, p, x, z) => { if (mayWalk(P, x, z)) { p.x = x; p.z = z; return true; } if (mayWalk(P, x, p.z)) { p.x = x; return true; } if (mayWalk(P, p.x, z)) { p.z = z; return true; } return false; };
function angry(P, p, dt) {
  const s = W.soldiers[p.who]; p.t -= dt; const d2 = s && !s.gone && !s.full && !inHands(s) ? flat2(p, s) : Infinity; if (p.t <= 0 || d2 > PEOPLE.lose * PEOPLE.lose) { p.mood = MOOD.walk; p.who = null; turn(P, p); emit('person', { what: 'calm', id: p.id, pos: [p.x, p.y, p.z] }); return; }
  const d = Math.sqrt(d2), dx = (s.pos.x - p.x) / (d || 1), dz = (s.pos.z - p.z) / (d || 1); p.yaw = datan2(dx, dz); const inCar = s.drives, there = inCar ? W.tick - (p.onCar ?? -9) < 3 : d <= PEOPLE.reach * 0.85; /* (at the car, wherever he meets it) */ p.wait = Math.max(0, (p.wait || 0) - dt);
  if (!there) { const k = PEOPLE.run * dt; step2(P, p, p.x + dx * k, p.z + dz * k); return; } const up = s.pos.y - R - p.y; if (Math.abs(up) > 1.6 || p.wait > 0) return; p.wait = PEOPLE.every;
  if (!inCar) { s.vel.x += dx * PEOPLE.shove; s.vel.z += dz * PEOPLE.shove; s.vel.y += 1; s.stunT = Math.max(s.stunT, W.tick + Math.round(PEOPLE.stun * 60)); } emit('person', { what: inCar ? 'bang' : 'blow', id: p.id, on: s.id, pos: [p.x, p.y, p.z] });
}
// the car, or a man at a run, against them. box: half its width and length for the car
function struck(P, p, all) {
  const C = W.car; if (C) { const x = p.x - C.pos.x, z = p.z - C.pos.z, y = C.pos.y - G; if (y < PEOPLE.tall + 0.6 && x * x + z * z < 14) { const s = dsin(C.yaw), c = dcos(C.yaw), sx = x * c - z * s, sz = x * s + z * c, sp = Math.sqrt(C.vel.x * C.vel.x + C.vel.z * C.vel.z); if (Math.abs(sx) < 1.15 + PEOPLE.wide && Math.abs(sz) < 2.9 + PEOPLE.wide) {
    // (the side of it that meets him, and how fast that side comes at him: along its doors it only brushes by)
    const ox = 1.15 + PEOPLE.wide - Math.abs(sx), oz = 2.9 + PEOPLE.wide - Math.abs(sz), side = ox < Math.max(oz, PEOPLE.graze), m = Math.sign((side ? sx : sz) || 1), nx = side ? c * m : s * m, nz = side ? -s * m : c * m, into = C.vel.x * nx + C.vel.z * nz, who = C.by ?? C.top ?? C.mate, up = p.mood !== MOOD.down && p.mood !== MOOD.dead;
    if (up && into > PEOPLE.low) hitPerson(p, who, _d.copy(C.vel).multiplyScalar(into > PEOPLE.hard ? 0.8 : 1), into > PEOPLE.hard);
    else if (up && p.mood !== MOOD.dive) { p.onCar = W.tick; const o = Math.min(ox, oz) + 0.01; if (!step2(P, p, p.x + nx * o, p.z + nz * o)) step2(P, p, p.x + c * Math.sign(sx || 1) * ox, p.z - s * Math.sign(sx || 1) * ox); if ((side ? sp : into) > PEOPLE.touch && W.time > (p.sore ?? -1) && p.mood !== MOOD.stumble) { const a = Math.sign(sx || 1) * 2.5; stumble(p, who, _d.set(nx * Math.max(0, into) + c * a, 0, nz * Math.max(0, into) - s * a), p.mood === MOOD.angry); } } } } }
  if (p.mood === MOOD.down || p.mood === MOOD.dead || p.mood === MOOD.dive) return;
  for (const s of all) { if (s.drives && !s.arc || !(s.arc && W.tick >= s.arc.t0 && s.arc.th > (s.arc.long ? 0.3 * s.arc.ang : -0.4)) && !W.people.kicks[s.id]) continue; const x = p.x - s.pos.x, z = p.z - s.pos.z, d = Math.sqrt(x * x + z * z) || 0.01, l = Math.sqrt(s.aim.x * s.aim.x + s.aim.z * s.aim.z) || 1; if (d > PEOPLE.cut[0] + (s.arc && s.arc.long ? LONG.hip : 0) + (s.arc && !s.cop ? bladeFor(W, s) - BLADE.len : 0) || Math.abs(s.pos.y - R - p.y) > 1.6 || (x * s.aim.x + z * s.aim.z) / (d * l) < PEOPLE.cut[1]) continue; const key = W.people.kicks[s.id] ? s.kickT : s.arc.t0; if (p.hitBy === key) continue; p.hitBy = key; /* (one swing is one cut) */ blow(p, s.id, _d.set(x / d * 3, 0, z / d * 3)); return; }
  for (const s of all) { if (s.drives || s.full) continue; const x = p.x - s.pos.x, z = p.z - s.pos.z, r = R * 0.6 + PEOPLE.wide, d2 = x * x + z * z; if (d2 > r * r || Math.abs(s.pos.y - R - p.y) > 1.5) continue; const d = Math.sqrt(d2) || 0.01, nx = x / d, nz = z / d, into = s.vel.x * nx + s.vel.z * nz; const mad = p.mood === MOOD.angry; if (into > PEOPLE.knock && !mad) hitPerson(p, s.id, _d.set(nx * into * 0.6, 0, nz * into * 0.6), false); else { const o = r - d; step2(P, p, p.x + nx * o, p.z + nz * o); if (into > PEOPLE.bump && !mad && p.mood !== MOOD.stumble && W.time > (p.sore ?? -1)) stumble(p, s.id, _d.set(nx * 3, 0, nz * 3), false); } }
}
// too near another of them, and nearer with every step: he takes the way that leads off
function spread(P, p) {
  const c = PEOPLE.cell, [i, j] = WAYS[p.way]; let ax = 0, az = 0; for (const o of P.list) { if (o === p || o.mood === MOOD.dead) continue; const x = p.x - o.x, z = p.z - o.z, d = x * x + z * z; if (d < PEOPLE.room * PEOPLE.room) { ax += x || 0.1; az += z; } }
  if (!ax && !az || i * ax + j * az > 0) return; let best = -1, most = 0; for (let n = 0; n < 4; n++) { const [a, b] = WAYS[n], k = a * ax + b * az; if (k > most && mayWalk(P, p.x + a * c, p.z + b * c) && mayWalk(P, p.x + a * c * 2, p.z + b * c * 2)) { most = k; best = n; } } if (best >= 0) { p.way = best; p.yaw = datan2(WAYS[best][0], WAYS[best][1]); p.t = Math.max(p.t, 4); }
}
export function peopleStep(dt) {
  const P = W.people, all = heads(), far = PEOPLE.gone * PEOPLE.gone; let living = 0; for (const p of P.list) if (p.mood !== MOOD.dead) living++; if (living < P.most) comeIn(P, all); else P.full = true; let dead = 0;
  for (const s of all) if (s.arc && (s.arc.out || !s.arc.long)) scare(s.pos.x, s.pos.z, EYES.blade);
  for (const s of all) { P.kicks[s.id] = P.was !== undefined && s.kickT > (P.was[s.id] ?? -1); } P.was = []; for (const s of all) P.was[s.id] = s.kickT ?? -1;
  for (let i = P.list.length - 1; i >= 0; i--) {
    const p = P.list[i]; if (!all.some(s => flat2(p, s) < far) || p.mood === MOOD.dead && ++dead > PEOPLE.dead) { P.list.splice(i, 1); continue; }
    if (calm(p) || p.mood === MOOD.run) sees(P, p, dt); struck(P, p, all);
    if (p.v) { const v = p.v; v.y -= PEOPLE.fall * dt; p.y = Math.max(G, p.y + v.y * dt); const k = Math.max(0, 1 - PEOPLE.drag * dt * (p.y > G ? 0.3 : 3)); if (!step2(P, p, p.x + v.x * dt, p.z + v.z * dt)) v.x = v.z = 0; v.x *= k; v.z *= k; if (p.y <= G && v.y < 0) { v.y = 0; if (v.x * v.x + v.z * v.z < 0.05) p.v = null; } }
    if (p.mood === MOOD.walk && (W.tick + p.id) % 30 === 0) spread(P, p);
    if (p.mood === MOOD.walk) { const [a, b] = WAYS[p.way], k = p.pace * dt, c = PEOPLE.cell; p.t -= dt; if (p.t <= 0) { if (P.rng() < 0.3) { p.mood = MOOD.stand; p.t = PEOPLE.pause[0] + P.rng() * (PEOPLE.pause[1] - PEOPLE.pause[0]); } else turn(P, p); } else if (mayWalk(P, p.x + a * c, p.z + b * c)) { p.x += a * k; p.z += b * k; } else turn(P, p); }
    else if (p.mood === MOOD.stand) { p.t -= dt; if (p.t <= 0) { p.mood = MOOD.walk; turn(P, p); } }
    else if (p.mood === MOOD.stumble) { p.t -= dt; if (p.t <= 0) { p.v = null; if (p.mad) { p.mad = false; p.mood = MOOD.angry; p.t = PEOPLE.cross; p.wait = 0.3; emit('person', { what: 'angry', id: p.id, at: p.who, pos: [p.x, p.y, p.z] }); } else { p.mood = MOOD.walk; turn(P, p); } } }
    else if (p.mood === MOOD.down) { p.t -= dt; if (p.t <= 0 && !p.v) { if (p.who != null) { p.mood = MOOD.angry; p.t = PEOPLE.cross; p.wait = 0.3; emit('person', { what: 'angry', id: p.id, at: p.who, pos: [p.x, p.y, p.z] }); } else { p.mood = MOOD.walk; turn(P, p); } } }
    else if (p.mood === MOOD.run) running(P, p, dt);
    else if (p.mood === MOOD.dive) { if (!p.v || p.y <= G) p.t -= dt; if (p.t <= 0 && !p.v) runs(p, p.rx, p.rz); }
    else if (p.mood === MOOD.angry) angry(P, p, dt);
  }
}
export function peopleMix(w, mix) { mix(-31); mix(w.people.list.length); for (const p of w.people.list) { mix(p.id); mix(p.x); mix(p.y); mix(p.z); mix(p.mood); mix(p.t); } }
