import { test } from 'node:test';
import assert from 'node:assert/strict';
import { playScene, step, setCommand, emptyCommand, drainEvents, stateHash, writeWorld, readWorld, createWorld, openLayout, OPEN, GREAT, HX, HY, R } from '../src/sim/index.js';
import { keepIn } from '../src/sim/brink.js';
import { bind } from '../src/sim/ctx.js';

const none = [0, 1, 2], walk = (w, at, move, aim, ticks, each) => { const s = w.pilots[0].soldier; if (at) { s.pos.set(...at); s.vel.set(0, 0, 0); } for (let i = 0; i < ticks; i++) { for (const k of none) setCommand(w, k, k ? emptyCommand() : { ...emptyCommand(), move, aim }); step(w); drainEvents(w); if (each) each(s, i); } return s; };
const city = () => { const w = playScene('sharedcity'); walk(w, null, [0, 0], [1, 0, 0], 70); return w; }, foot = OPEN.floor + R + 0.05;

test('the city itself is the same with the land of the Great Tree and without it, box for box, but for the wall that is open to it', () => {
  const a = openLayout(11, false, true).boxes, b = openLayout(11, false, true, true).boxes, city = l => l.filter(q => q[6] !== 'quay' && q[0] < HXof()).map(String);
  assert.deepEqual(city(b), city(a)); const most = Math.max(...a.map(q => Math.max(q[3], q[4], q[5]))); for (const q of b) assert.ok(Math.max(q[3], q[4], q[5]) <= most && q.slice(0, 6).every(Number.isFinite) && q[3] > 0 && q[4] > 0 && q[5] > 0, String(q));
  for (const q of b.filter(q => q[0] > HXof() + 1 && q[6] !== 'quay')) assert.ok(q[0] - q[3] / 2 >= GREAT.x[0] - 0.01 && q[0] + q[3] / 2 <= GREAT.x[1] + 0.01 && q[2] - q[5] / 2 >= GREAT.z[0] - 0.01 && q[2] + q[5] / 2 <= GREAT.z[1] + 0.01, `over the side of the land: ${q}`);
  const w = createWorld({ battle: 'duel', map: 'opencity', brink: true, seed: 11 }); assert.ok(!('great' in w) && w.stars.length === a.length);
});
const HXof = () => OPEN.size / 2;

test('he walks from the city on to the land of the Great Tree and back, on his feet all the way, and never out into space', () => {
  const w = city(), z = clearLine(w); let air = 0; const s = walk(w, [HXof() - 6, foot + lift(w, HXof() - 6, z), z], [0, 1], [1, 0, 0], 180, s => { if (s.adrift != null) air++; });
  assert.ok(s.pos.x > HXof() + 8, `he came to ${s.pos.x}`); assert.ok(s.pos.y < OPEN.floor + 6 && s.pos.y > OPEN.floor); walk(w, null, [0, 1], [-1, 0, 0], 240, s => { if (s.adrift != null) air++; }); assert.ok(s.pos.x < HXof() - 2, `and back to ${s.pos.x}`); assert.equal(air, 0);
});
const lift = (w, x, z) => { let t = OPEN.floor; for (const b of w.stars) if (x > b.min.x - R && x < b.max.x + R && z > b.min.z - R && z < b.max.z + R && b.max.y > t && b.max.y < OPEN.floor + 8) t = b.max.y; return t - OPEN.floor; };
// a line over the join with nothing in the way
const clearLine = w => { for (let z = GREAT.z[0] + 8; z < GREAT.z[1] - 8; z += 2) if (!w.stars.some(b => b.max.x > HXof() - 9 && b.min.x < HXof() + 14 && b.max.z > z - 2 && b.min.z < z + 2 && b.max.y > OPEN.floor + 0.2)) return z; throw new Error('no way over the join'); };

test('past the outer sides of that land is space, as past the city', () => {
  const w = city(); for (const at of [[GREAT.x[1] + 4, foot + 4, 0], [560, foot + 4, GREAT.z[1] + 4], [560, foot + 4, GREAT.z[0] - 4]]) { let gone = 0; const s = walk(w, at, [0, 0], [1, 0, 0], 20, s => { if (s.adrift != null) gone++; }); assert.ok(gone > 10, String(at)); assert.ok(s.pos.y > OPEN.floor); }
});

test('he stands on the top of the Great Tree, far over the ceiling the city had, and falls from there without being put back under it', () => {
  const w = city(), [x, z] = GREAT.tree.at, top = GREAT.floor + GREAT.tree.tall + 1; let s = walk(w, [x, top + R + 0.1, z], [0, 0], [1, 0, 0], 90); assert.ok(Math.abs(s.pos.y - top - R) < 0.6, `${s.pos.y} on ${top}`);
  // over the city, at the same height: he falls, tick by tick, and is never moved all at once
  let was = null; s = walk(w, [300, top, 60], [0, 0], [1, 0, 0], 60, s => { if (was != null) assert.ok(Math.abs(s.pos.y - was) < 2, `${was} to ${s.pos.y}`); was = s.pos.y; }); assert.ok(s.pos.y > HY + 100 && s.pos.y < top - 3);
});

test('every bough of the Great Tree can be come to with a rope of 50 m from one bough to the next, from the ground up', () => {
  const left = openLayout(11, false, true, true).boxes.filter(q => q[6] === 'greatbough'), on = left.filter(q => q[1] < OPEN.floor + 45), gap = (o, t, k) => Math.max(0, Math.abs(o[k] - t[k]) - (o[k + 3] + t[k + 3]) / 2); let rest = left.filter(q => !on.includes(q)); assert.ok(on.length);
  for (let n = 0; n < on.length; n++) rest = rest.filter(t => { if (Math.hypot(gap(on[n], t, 0), gap(on[n], t, 1), gap(on[n], t, 2)) > 50) return true; on.push(t); return false; }); assert.deepEqual(rest, []);
});

test('who is taken by the police on that land is put down on it, and not at the city\'s wall', () => { const w = city(); bind(w); const p = w.pilots[0].soldier.pos.clone().set(600, foot, 20); keepIn(p); assert.equal(p.x, 600); p.set(GREAT.x[1] + 3, foot, 20); keepIn(p); assert.ok(p.x < GREAT.x[1] && p.x > GREAT.x[1] - 3); });

test('a world with the Great Tree that is written down and read goes on the same, with somebody up in it', () => {
  const a = city(); walk(a, [GREAT.tree.at[0] + 30, GREAT.floor + 210, GREAT.tree.at[1] + 4], [0, 1], [0, 0, 1], 30); delete a.ways; const b = playScene('sharedcity'); readWorld(b, writeWorld(a)); assert.equal(stateHash(b), stateHash(a)); walk(a, null, [0, 1], [1, 0, 0], 240); walk(b, null, [0, 1], [1, 0, 0], 240); assert.equal(stateHash(b), stateHash(a));
});
