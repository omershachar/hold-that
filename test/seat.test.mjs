// Sitting on a box that is a seat (src/sim/seat.js)
import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { playScene, step, setCommand, sanitizeCommand, emptyCommand, drainEvents, stateHash, nearestSurface, writeWorld, readWorld, seatNear, SIT, R } from '../src/sim/index.js';

// a couch of two places by the first player: a base, a cushion to sit on each, and a back. yaw: a quarter turn, the way it faces; ahead and across are from its middle
const start = (yaw = 0) => {
  const w = playScene('sharedcity'), [a, b] = w.pilots.map(p => p.soldier); w.car.pos.x += 60; for (let i = 0; i < 30; i++) step(w); drainEvents(w); const floor = a.pos.y - R, at = [a.pos.x + 6, a.pos.z], sn = Math.round(Math.sin(yaw)), cs = Math.round(Math.cos(yaw));
  const box = (x, y, z, sx, sy, sz, seat) => ({ op: 'box', add: [at[0] + cs * x + sn * z, floor + y, at[1] - sn * x + cs * z, sn ? sz : sx, sy, sn ? sx : sz], part: 'log', ...(seat && { seat: yaw }) });
  const o = { w, a, b, floor, at, sn, cs, put: (s, x, z, y = R + 0.02) => { s.pos.set(at[0] + cs * x + sn * z, floor + y, at[1] - sn * x + cs * z); s.vel.set(0, 0, 0); s.contact = null; }, rel: s => { const x = s.pos.x - at[0], z = s.pos.z - at[1]; return [cs * x - sn * z, s.pos.y - floor, sn * x + cs * z]; } };
  go(o, 2, { sbx: [box(0, 0.2, 0, 1.9, 0.26, 1), box(-0.4, 0.43, 0.1, 0.72, 0.24, 0.74, true), box(0.4, 0.43, 0.1, 0.72, 0.24, 0.74, true), box(0, 0.55, -0.48, 1.9, 0.86, 0.22)] }); assert.equal(w.seats.length, 2); return o;
};
// n ticks: A is the first player's command, B the second's; Use and the sandbox's ops only in the first of them
function go(o, n, A = {}, B = {}) { const got = []; for (let i = 0; i < n; i++) { for (const [k, c] of [A, B].entries()) setCommand(o.w, k, { ...sanitizeCommand({ ...emptyCommand(), aim: [0, 0, 1], q: [0, 0, 0, 1], ...c, ...(i && { use: false, sbx: null }) }) }); step(o.w); got.push(...drainEvents(o.w).filter(e => e.type === 'seat')); } return got; }
const inside = (w, s) => R - nearestSurface(s.pos, new THREE.Vector3(), R).d;
const seated = (yaw = 0) => { const o = start(yaw); o.put(o.a, -0.4, 1.5); go(o, 20); assert.deepEqual(go(o, 1, { use: true }).map(e => e.what), ['sit']); return o; };

test('Use in front of a seat sits you on it, facing its way whichever way you look, and there you stay', () => {
  for (const yaw of [0, Math.PI / 2, Math.PI, -Math.PI / 2]) { const o = seated(yaw), { a } = o; assert.deepEqual(go(o, 120, { aim: [1, 0, 0], q: [0, 0.7071, 0, 0.7071] }), []);
    const [x, y, z] = o.rel(a); assert.ok(Math.abs(x + 0.4) < 1e-6 && Math.abs(z - 0.1) < 1e-6 && Math.abs(y - 0.55 - SIT.up) < 1e-6, `${[x, y, z]}`); assert.ok(a.fwd.distanceTo(new THREE.Vector3(o.sn, 0, o.cs)) < 1e-6 && a.up.y > 0.9999); assert.ok(a.aim.x > 0.99, 'his head is free'); assert.equal(a.vel.length(), 0); }
});

test('not from behind it, not from too far, and not for one whose hands are full', () => {
  const o = start(), { a, w } = o; o.put(a, -0.4, -1.75); assert.equal(seatNear(w, a), null); o.put(a, -0.4, 2.2); assert.equal(seatNear(w, a), null); o.put(a, -0.4, 1.5); assert.notEqual(seatNear(w, a), null); a.carry = 1; assert.equal(seatNear(w, a), null);
});

test('Use, a step, the jump key, a shot and a rope each get you up, in front of it and out of every box, with no speed', () => {
  for (const c of [{ use: true }, { move: [0, 1] }, { move: [-0.5, 0] }, { charge: 0.4 }, { fire: true }, { line: 1 }, { slash: true }]) { const o = seated(), { a, w } = o; go(o, 5); assert.deepEqual(go(o, 1, c).map(e => e.what), ['up'], JSON.stringify(c)); assert.equal(a.sits, null); assert.ok(o.rel(a)[2] > 1.2, `${o.rel(a)}`);
    assert.ok(inside(w, a) < 0.1 && a.vel.length() < 6, `${JSON.stringify(c)} ${inside(w, a)} ${a.vel.length()}`); go(o, 40); assert.ok(a.contact && Math.abs(o.rel(a)[1] - R) < 0.1 || c.line, `${o.rel(a)}`); }
});

test('the keys you come with do not get you up again until they are let go', () => {
  const o = start(), { a } = o; o.put(a, -0.4, 1.5); go(o, 20); assert.deepEqual(go(o, 30, { use: true, move: [0, 1], charge: 0.5 }).map(e => e.what), ['sit']); go(o, 1); assert.deepEqual(go(o, 1, { move: [0, 1] }).map(e => e.what), ['up']);
});

test('the jump key that gets you up is no jump', () => { const o = seated(), { a } = o; go(o, 3); let top = 0; for (let i = 0; i < 40; i++) { go(o, 1, { charge: 0.5 }); top = Math.max(top, o.rel(a)[1]); } assert.equal(a.sits, null); assert.ok(top < R + 0.15, `${top}`); });

test('between a seat and the car, Use takes the nearer', () => {
  for (const near of [4, 1.2]) { const o = start(), { a, w } = o; o.put(a, -0.4, 1.5); w.car.pos.set(a.pos.x - near, a.pos.y, a.pos.z); w.car.vel.set(0, 0, 0); setCommand(w, 0, { ...emptyCommand(), use: true }); step(w); assert.equal(a.sits != null, near > 2, `${near}`); assert.equal(!!a.drives, near < 2); }
});

test('two who want one seat get one each, and a third place there is not', () => {
  const o = start(), { a, b, w } = o; o.put(a, -0.1, 1.5); o.put(b, -0.7, 1.5); const got = go(o, 1, { use: true }, { use: true }); assert.equal(got.length, 2); assert.notEqual(a.sits, b.sits); go(o, 60); assert.ok(a.sits != null && b.sits != null); const c = w.pilots[2].soldier; o.put(c, 0, 1.5); assert.equal(seatNear(w, c), null);
});

test('a hit, and the seat taken away under you, put you on your feet by it and throw you nowhere', () => {
  for (const way of ['stun', 'away', 'push']) { const o = seated(), { a, w } = o; go(o, 5); if (way === 'stun') a.stunT = w.tick + 30; if (way === 'push') a.vel.set(3, 0, 0); const got = go(o, 1, way === 'away' ? { sbx: [{ op: 'box', away: [...w.seats] }] } : {}); assert.deepEqual(got.map(e => e.what), ['up'], way); assert.ok(inside(w, a) < 0.1, way);
    let most = 0; for (let i = 0; i < 30; i++) { go(o, 1); most = Math.max(most, a.vel.length()); } assert.ok(most < 5, `${way} ${most}`); if (way === 'away') { assert.equal(w.seats.length, 0); assert.equal(seatNear(w, a), null); } }
});

test('with no room in front of it you get up on top of it', () => { const o = seated(), { a, w } = o; go(o, 2, { sbx: [{ op: 'box', add: [o.at[0], o.floor + 1, o.at[1] + 1.2, 6, 2, 0.6], part: 'wall' }] }); go(o, 1, { use: true }); assert.ok(o.rel(a)[1] > 1.5 && inside(w, a) < 0.3, `${o.rel(a)} ${inside(w, a)}`); });

test('arrested while you sit, you are on your feet for it and never back inside the couch', () => {
  const o = seated(), { a, w } = o; go(o, 2, { sbx: Array.from({ length: 5 }, () => ({ op: 'cop' })) }); let deep = 0, was = a.sits, t = 0; for (; t < 60 * 40 && w.chase.phase !== 'caught'; t++) { if (a.sits == null) { a.stunT = 0; o.put(a, -0.4, 1.5); go(o, 1, { use: true }); } was = a.sits; if (w.chase.phase !== 'caught') go(o, 1); } /* (their hands get him up: he sits down again until they have him) */ assert.equal(w.chase.phase, 'caught'); assert.notEqual(was, null, 'he sat there until they had him'); assert.equal(a.sits, null); for (let i = 0; i < 90; i++) { go(o, 1); deep = Math.max(deep, a.pos.y < o.floor + 0.75 && Math.abs(o.rel(a)[0] + 0.4) < 0.3 && Math.abs(o.rel(a)[2] - 0.1) < 0.3 ? 1 : 0); } assert.equal(deep, 0);
});

test('a world written down while somebody sits goes on the same, and he gets up in both', () => {
  const o = seated(), b = playScene('sharedcity'); go(o, 10); readWorld(b, writeWorld(o.w)); const t = { w: b }; assert.equal(stateHash(b), stateHash(o.w)); for (const c of [{}, { use: true }, { move: [0.3, 1] }]) { go(o, 60, c); go(t, 60, c); assert.equal(stateHash(b), stateHash(o.w)); } assert.equal(o.a.sits, null);
});

test('a seat is asked for with a number and nothing else, and a box without one is no seat', () => {
  const add = [0, 0, 0, 1, 1, 1], of = seat => sanitizeCommand({ sbx: { op: 'box', add, seat } }).sbx[0]; assert.equal(of(1).seat, 1); for (const bad of [NaN, '1', null, [1], undefined]) assert.ok(!('seat' in of(bad)));
  const w = playScene('sharedcity'); setCommand(w, 0, sanitizeCommand({ sbx: { op: 'box', add: [0, 50, 0, 1, 1, 1] } })); step(w); assert.equal(w.seats, undefined);
});
