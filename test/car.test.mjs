// The police's flying car, driven by a player (src/sim/car.js)
import test from 'node:test';
import assert from 'node:assert/strict';
import { playScene, SCENE } from '../src/sim/scenes.js';
import { step, setCommand, createWorld, stateHash, drainEvents, ROOFS, DRIVE, carInReach, seatOf, HANG, nearestSurface, OPEN } from '../src/sim/index.js';
import * as THREE from 'three';

const start = (seed = 11) => { const w = playScene(SCENE.rooftops, [], { seed, tick: 90 }), me = w.pilots[0].soldier; drainEvents(w); return { w, me, C: w.car }; };
// secs of one command: look, and what else is held
const drive = (w, secs, look, more = {}) => { const got = [], v = new THREE.Vector3(...look).normalize(); for (let i = 0; i < Math.round(secs * 60); i++) { setCommand(w, 0, { aim: v.toArray(), q: [0, 0, 0, 1], ...more, use: !!more.use && !i }); step(w); got.push(...drainEvents(w).filter(e => e.type === 'car')); } return got; };
const board = o => { o.me.pos.set(o.C.pos.x, ROOFS.start.at[1] + 0.02, o.C.pos.z + 2.4); o.me.vel.set(0, 0, 0); assert.ok(carInReach(o.w, o.me)); const got = drive(o.w, 0.05, [0, 0, -1], { use: true }); assert.equal(got[0].what, 'in'); assert.equal(o.C.by, o.me.id); return o; };

test('it stands on the roof you start on and stays there; from too far Use does nothing', () => {
  const { w, me, C } = start(), at = C.pos.clone(); drive(w, 3, [0, 0, -1]); assert.ok(C.pos.distanceTo(at) < 0.1, `${C.pos.distanceTo(at)}`); me.pos.set(10, ROOFS.start.at[1], 44); assert.ok(!carInReach(w, me)); drive(w, 0.1, [0, 0, -1], { use: true }); assert.equal(C.by, null);
});

test('it goes where you look, up as well, half a stick is slower, and with no key it stops and hangs there', () => {
  const o = board(start()), { w, me, C } = o; drive(w, 1.5, [0, 0.6, -1], { move: [0, 1] }); assert.ok(C.pos.y > ROOFS.start.at[1] + 6 && C.vel.z < -12, `${C.pos.toArray()} ${C.vel.toArray()}`); assert.ok(me.pos.distanceTo(C.pos) < 1);
  drive(w, 3, [0, 0, -1]); assert.ok(C.vel.length() < 0.5); const y = C.pos.y; drive(w, 1, [0, 0, -1], { charge: 0.5 }); assert.ok(C.pos.y > y + 5, 'the jump key lifts it'); drive(w, 3, [1, 0, 0]);
  drive(w, 2, [0, 0, 1], { move: [0, 0.5] }); assert.ok(C.vel.z > 9 && C.vel.z < DRIVE.speed * 0.6, `${C.vel.z}`);
});

test('walls stop it and it is never inside one, however it is driven', () => {
  const { w, C } = board(start()), n = new THREE.Vector3(); let deep = 0, bumps = 0; const looks = [[1, -0.4, 0.2], [-1, 0, -1], [0.3, -0.9, 1], [1, 0.1, -0.6], [-0.4, -0.3, 1], [-1, -0.2, 0.1]];
  for (let k = 0; k < 18; k++) { bumps += drive(w, 1.5, looks[k % 6], { move: [0, 1], sprint: k % 2 === 0 }).filter(e => e.what === 'bump').length; deep = Math.max(deep, DRIVE.r - nearestSurface(C.pos, n, DRIVE.r).d); assert.ok([C.pos.x, C.pos.z].every(v => Math.abs(v) < ROOFS.size / 2) && C.pos.y > ROOFS.floor); } assert.ok(bumps > 3 && deep < 0.35, `${bumps} ${deep}`);
});

test('Use gets you out with the speed it has, and empty it comes down and waits', () => {
  const { w, me, C } = board(start()); drive(w, 1.2, [0, 0.5, -1], { move: [0, 1] }); const v = C.vel.length(); assert.equal(drive(w, 0.02, [0, 0, -1], { use: true })[0].what, 'out'); assert.ok(!me.drives && me.vel.length() > v * 0.6); drive(w, 12, [0, 0, -1]); assert.ok(C.vel.length() < 0.1); assert.ok(!me.full);
});

test('it throws the man it runs into and hurts nobody', () => {
  const { w, me, C } = board(start()), foe = w.soldiers[w.games.foe]; drive(w, 1, [0, 0.3, -1], { charge: 0.5 }); C.pos.set(0, ROOFS.spots[0].at[1] + 0.3, 12); C.vel.set(0, 0, 0); const got = drive(w, 1, [0, 0, -1], { move: [0, 1], sprint: true }); assert.ok(got.some(e => e.what === 'hit' && e.id === foe.id)); assert.ok(!foe.full && !me.full); assert.equal(w.games.phase, 'wait');
});

test('a world that does not ask has no car, and one that has steps to the same hash twice', () => {
  const sc = SCENE.rooftops.world; assert.equal(createWorld({ ...sc, car: false }).car, undefined); const [a, b] = [0, 1].map(() => { const { w } = board(start(4)); drive(w, 4, [0.4, 0.2, -1], { move: [0.3, 1] }); return stateHash(w); }); assert.equal(a, b);
});

// two on one machine: the scene `ride`, a car with three places
const two = (seed = 11) => { const w = playScene(SCENE.ride, [], { seed, tick: 90 }); drainEvents(w); const [a, b] = w.pilots.map(p => p.soldier); return { w, a, b, C: w.car }; };
const both = (w, secs, A = {}, B = {}) => { const got = []; for (let i = 0; i < Math.round(secs * 60); i++) { for (const [k, c] of [A, B].entries()) setCommand(w, k, { aim: [0, 0, -1], q: [0, 0, 0, 1], ...c, use: !!c.use && !i }); step(w); got.push(...drainEvents(w).filter(e => e.type === 'car')); } return got; };
const by = (o, s, x, z, y = 0) => { s.pos.set(o.C.pos.x + x, o.C.pos.y + y, o.C.pos.z + z); s.vel.set(0, 0, 0); };
// one at the wheel, the other on top, high over everything
const crew = seed => { const o = two(seed); o.C.yaw = 0; by(o, o.a, 2.2, 0.3); by(o, o.b, 0, -0.5, 2.4); both(o.w, 0.05, { use: true }); assert.equal(seatOf(o.C, o.a), 'wheel'); assert.equal(seatOf(o.C, o.b), 'top'); o.C.pos.y = 50; return o; };

test('Use gets you into the free place nearest you, and the second one into what is left', () => {
  const o = two(), { w, a, b, C } = o; C.yaw = 0; by(o, a, -2.2, 0.3); by(o, b, -2.2, 1.4); both(w, 0.05, { use: true }); assert.equal(seatOf(C, a), 'mate'); both(w, 0.05, {}, { use: true }); assert.notEqual(seatOf(C, b), null); assert.notEqual(seatOf(C, b), 'mate');
});

test('beside the driver: Jump climbs out on top, Use goes in again, and an empty wheel is taken with the forward key', () => {
  const o = two(), { w, b, C } = o; C.yaw = 0; by(o, b, -2.2, 0.3); both(w, 0.05, {}, { use: true }); assert.equal(seatOf(C, b), 'mate'); both(w, 0.1); both(w, 0.05, {}, { charge: 0.5 }); assert.equal(seatOf(C, b), 'top');
  both(w, 0.1); both(w, 0.05, {}, { use: true }); assert.equal(seatOf(C, b), 'mate'); both(w, 0.05, {}, { move: [0, 1] }); assert.equal(seatOf(C, b), 'wheel');
});

test('on top he holds on through ordinary flying, and a hard turn at full speed throws him', () => {
  const o = crew(), { w, b, C } = o; both(w, 1.5, { move: [0, 1] }); both(w, 1.5, { move: [0, 1], aim: [0.6, 0, -0.8] }); both(w, 2, {}); assert.equal(seatOf(C, b), 'top');
  both(w, 2, { move: [0, 1], sprint: true }); const got = both(w, 0.6, { move: [0, 1], sprint: true, aim: [1, 0, 0] }); assert.ok(got.some(e => e.what === 'thrown' && e.id === b.id)); assert.ok(b.vel.z < -8 && !b.drives, `${b.vel.toArray()}`);
});

test('with a hand on his weapon he holds less: the turn he stood before now throws him', () => {
  const turn = more => { const { w, b, C } = crew(); both(w, 2, { move: [0, 1] }, more); let most = 0; for (let i = 0; i < 40; i++) { both(w, 1 / 60, { move: [0, 1], aim: [1, 0, 0] }, more); most = Math.max(most, seatOf(C, b) ? C.hang : 1); } return most; }; const free = turn({}), busy = turn({ guard: true }); assert.ok(free < 0.95 && busy === 1, `${free} ${busy}`);
});

test('he jumps off with the speed of the car, and a crash throws him on the way it went', () => {
  const o = crew(), { w, b, C } = o; both(w, 1.5, { move: [0, 1] }); both(w, 0.05, { move: [0, 1] }, { charge: 0.5 }); assert.equal(seatOf(C, b), null); assert.ok(b.vel.z < -20 && b.vel.y > HANG.jump * 0.6, `${b.vel.toArray()}`);
  const q = crew(), T = q.w.stars.reduce((m, s) => s.max.y > m.max.y && s.h.x > 6 ? s : m); q.C.pos.set(T.c.x, T.max.y - 4, T.max.z + 20); q.C.vel.set(0, 0, -38); /* (into the tallest tower: past the city's edge there is no wall) */ const got = both(q.w, 1, { move: [0, 1], sprint: true }); assert.ok(got.some(e => e.what === 'thrown'), JSON.stringify(got));
});

test('whoever comes down on its roof has hold of it, and one who is put Out has not', () => {
  const o = two(), { w, b, C } = o; b.pos.set(C.pos.x, C.pos.y + 6, C.pos.z); b.vel.set(0, 0, 0); both(w, 1.5); assert.equal(seatOf(C, b), 'top'); b.full = true; both(w, 0.05); assert.equal(C.top, null); assert.ok(!b.drives);
});

test('a bot at the wheel flies one who hangs on top round the whole city without losing him, and comes back when he lets go', () => {
  const { w, a, C } = two(); setCommand(w, 0, { aim: [0, 0, -1], q: [0, 0, 0, 1], sbx: [{ op: 'wheel' }] }); step(w); assert.notEqual(C.by, null); a.pos.set(C.pos.x, C.pos.y + 2.4, C.pos.z); a.vel.set(0, 0, 0); let round = false, last = 0;
  for (let k = 0; k < 90 && !round; k++) { const got = both(w, 1); assert.ok(!got.some(e => e.what === 'thrown' || e.what === 'bump'), JSON.stringify(got)); round = C.lap === 0 && last > 0; last = C.lap; } assert.ok(round); assert.equal(seatOf(C, a), 'top');
  both(w, 0.05, { charge: 0.5 }); both(w, 25); assert.ok(a.drives || Math.hypot(C.pos.x - a.pos.x, C.pos.z - a.pos.z) < 9, `${a.pos.toArray()} ${C.pos.toArray()}`);
});

test('the bot at the wheel shakes who rides on top: a hand kept on the weapon and he is thrown, let go when he slips and he stays', () => {
  const ride = heeds => { const { w, a, C } = two(); setCommand(w, 0, { aim: [0, 0, -1], q: [0, 0, 0, 1], sbx: [{ op: 'wheel' }] }); step(w); let thrown = 0, warned = 0, rest = 0;
    for (let i = 0; i < 60 * 90; i++) { if (!a.drives && i % 60 === 0) { a.pos.set(C.pos.x, C.pos.y + 2.4, C.pos.z); a.vel.copy(C.vel); a.carT = -1; } warned = C.hang > 0.3 ? warned + 1 : 0; if (warned >= 30) rest = i + 45; thrown += both(w, 1 / 60, { guard: !heeds || i > rest }).filter(e => e.what === 'thrown').length; } return thrown; };
  assert.ok(ride(false) >= 3); assert.equal(ride(true), 0);
});

test('two in it step to the same hash twice', () => {
  const [p, q] = [0, 1].map(() => { const o = crew(4); both(o.w, 3, { move: [0.3, 1], aim: [0.5, 0.1, -0.8] }); return stateHash(o.w); }); assert.equal(p, q);
});

test('from before its nose, where its turning puts whoever stands by it, he still gets in', () => {
  const { w, a, b, C } = two(); both(w, 0.05, { use: true }); assert.ok(a.drives); both(w, 1); assert.ok(!b.drives); both(w, 0.05, {}, { use: true }); assert.ok(b.drives, `${b.pos.distanceTo(C.pos)}`);
});

test('left empty over the river it waits on the water with whoever is on it or in it dry, and one left under the water brings them up', () => {
  const Q = OPEN.river[0], X = (Q[0] + Q[1]) / 2, Z = (Q[2] + Q[3]) / 2, top = OPEN.floor - OPEN.water;
  for (const seat of ['top', 'mate']) for (const up of [12, 1.2, -2]) { const o = two(5, SCENE.ride), { w, a, C } = o; C.by = null; C[seat] = a.id; a.drives = true; C.pos.set(X, top + up, Z); C.vel.set(0, 0, 0); both(w, 4, {}); assert.equal(seatOf(C, a), seat); assert.ok(C.pos.y > top + 0.8 && C.pos.y < top + 1.6, `${seat} ${up}: ${(C.pos.y - top).toFixed(2)} m over the water`); assert.ok(a.pos.y > top + 1, 'dry'); assert.ok(C.vel.length() < 0.1, 'still'); }
});

test('from the roof, standing still or flying, a blast of the shotgun leaves by the look, and the one who fired it stays on', () => {
  for (const flying of [false, true]) {
    const w = playScene({ ...SCENE.opencity, world: { ...SCENE.opencity.world, arms: 'all', car: 'shared' } }, [], { seed: 11, tick: 60 }), me = w.pilots[0].soldier, C = w.car, go = (secs, more = {}) => { const got = []; for (let i = 0; i < Math.round(secs * 60); i++) { setCommand(w, 0, { aim: [1, 0, 0], q: [0, 0, 0, 1], ...more }); step(w); got.push(...drainEvents(w)); } return got; };
    if (flying) go(1 / 60, { sbx: [{ op: 'wheel' }] }); me.pos.set(C.pos.x, C.pos.y + 2.4, C.pos.z); me.vel.set(0, 0, 0); go(flying ? 4 : 1, { slot: 6 }); assert.equal(seatOf(C, me), 'top'); assert.equal(me.hand, 'shotgun'); if (flying) assert.ok(C.vel.length() > 3, `${C.vel.length()}`);
    const n = me.am.shotgun.in, got = [...go(1 / 60, { fire: true }), ...go(0.5)], shots = got.filter(e => e.type === 'shot' && e.id === me.id); assert.equal(shots.length, 9); const mid = new THREE.Vector3(); for (const s of shots) { const d = new THREE.Vector3(...s.to).sub(new THREE.Vector3(...s.from)); assert.ok(d.length() > 4, `past the car: ${s.from} ${s.to}`); mid.add(d.normalize()); } assert.ok(mid.normalize().x > 0.97, `${mid.toArray()}`); assert.equal(me.am.shotgun.in, n - 1); assert.equal(seatOf(C, me), 'top');
  }
});
