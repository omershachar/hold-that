// The ambush: createWorld's `ambush: true`, in a room with giants. They wait in a ring round the pilots, facing in, hunting them from the first tick.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as sim from '../src/sim/index.js';
import { createWorld, step, setCommand, emptyCommand, drainEvents, stateHash, GIANT } from '../src/sim/index.js';
import { moveGiant } from '../src/sim/giants.js';
import { configOf } from '../src/sandbox/record.js';

const hunt = (o = {}) => createWorld({ map: 'forest', battle: 'hunt', seats: [0], team: 1, seed: 5, ...o });
const run = (w, n) => { for (let i = 0; i < n; i++) step(w); return stateHash(w); };
const atFury = (f, fn) => { const was = GIANT.fury; GIANT.fury = f; try { return fn(); } finally { GIANT.fury = was; } };
const flat = (g, s) => Math.hypot(g.pos.x - s.pos.x, g.pos.z - s.pos.z);

test('a hunt with no ambush option and one with ambush: false are the same world, to the hash, after 600 ticks', () => {
  const a = hunt(), b = hunt({ ambush: false }); assert.equal(a.ambush, undefined); assert.equal(b.ambush, undefined);
  assert.equal(stateHash(a), stateHash(b)); assert.equal(run(a, 600), run(b, 600));
});

test('ambush: true changes nothing in a room with no giants: the forest emptied of them, and the weightless arena', () => {
  for (const o of [{ map: 'forest', battle: 'duel', pilots: 0, seed: 4, giants: false }, { battle: 'duel', pilots: 0, seed: 4 }]) {
    const a = createWorld(o), b = createWorld({ ...o, ambush: true }); assert.equal(b.ambush, undefined); assert.equal(run(a, 300), run(b, 300)); }
});

test('in an ambush every giant stands GIANT.ambush.r m from the pilot, clear of every trunk, facing the pilot and hunting them before the first tick', () => {
  for (const seed of [1, 2, 3]) { const w = hunt({ seed, ambush: true }), p = w.pilots[0].soldier; assert.equal(w.ambush, true); assert.ok(w.giants.length > 0);
    for (const g of w.giants) {
      assert.ok(Math.abs(flat(g, p) - GIANT.ambush.r) < 0.01, `giant ${g.i} is ${flat(g, p)} m off`);
      assert.equal(g.hunt, 2); assert.equal(g.target, p.id);
      assert.ok(Math.abs(g.yaw - Math.atan2(p.pos.z - g.pos.z, p.pos.x - g.pos.x)) < 1e-9, 'it faces the pilot');
      for (const st of w.stars) { if (st.part !== 'trunk' && !(st.part === 'giant' && st.giant !== g.i)) continue;
        assert.ok(!g.boxes.some(b => b.min.x < st.max.x && b.max.x > st.min.x && b.min.y < st.max.y && b.max.y > st.min.y && b.min.z < st.max.z && b.max.z > st.min.z), `giant ${g.i} is in a ${st.part}`); } }
    assert.equal(drainEvents(w).filter(e => e.type === 'giantSee').length, w.giants.length, 'each is told as a sighting'); }
});

test('at fury 2 a pilot who does nothing in an ambush is struck or seized within 10 s and Out within 30 s, by a giant that leapt', () => atFury(2, () => {
  for (const seed of [1, 2, 3]) { const w = hunt({ seed, ambush: true }), p = w.pilots[0].soldier; let hit = null, out = null, leaps = 0;
    for (let i = 0; i < 60 * 30 && out == null; i++) { setCommand(w, 0, emptyCommand()); step(w);
      for (const e of drainEvents(w)) { if (e.type === 'giantLeap' && e.phase === 'up') leaps++; if (hit == null && (e.type === 'giantSwat' || e.type === 'giantGrab') && e.id === p.id) hit = w.time; if (e.type === 'out' && e.id === p.id) out = w.time; } }
    assert.ok(hit != null && hit > 1 && hit <= 10, `seed ${seed}: first blow at ${hit} s`); assert.ok(out != null, `seed ${seed}: not Out in 30 s`); assert.ok(leaps > 0, `seed ${seed}: no giant leapt`); assert.deepEqual(w.score, [0, 1]); }
}));

test('calm giants (fury 0) in an ambush walk in on a pilot who keeps still, and never give them up', () => atFury(0, () => {
  const w = hunt({ seed: 2, ambush: true }), p = w.pilots[0].soldier, d0 = Math.min(...w.giants.map(g => flat(g, p)));
  for (let i = 0; i < 60 * 12; i++) { setCommand(w, 0, emptyCommand()); step(w); }
  assert.ok(Math.min(...w.giants.map(g => flat(g, p))) < d0 - 20); assert.ok(w.giants.every(g => g.down || g.hunt === 2));
}));

test('two ambushes from one seed are the same world after 600 ticks, and another seed puts the ring elsewhere', () => {
  const a = hunt({ ambush: true }), b = hunt({ ambush: true }), c = hunt({ ambush: true, seed: 6 });
  assert.notEqual(a.giants[0].yaw, c.giants[0].yaw); assert.equal(run(a, 600), run(b, 600));
});

test('a recording keeps the ambush: a world rebuilt from the config read back off it hashes the same after 600 ticks, and a world without it has no such key', () => {
  const a = hunt({ ambush: true }), cfg = configOf(a), b = createWorld(cfg);
  assert.equal(cfg.ambush, true); assert.ok(!('ambush' in configOf(hunt()))); assert.equal(run(a, 600), run(b, 600));
});

test('an ambush in every room with giants, and with a pilot on each side, keeps every giant inside the room, out of the town and out of every trunk, at the start and after 600 ticks', () => {
  const rooms = [{ map: 'forest', battle: 'duel', seats: [0] }, { map: 'forest', battle: 'tdm', pilots: 0 }, { map: 'wilds', battle: 'hunt', seats: [0] }, { map: 'deepwood', battle: 'hunt', seats: [0] }, { map: 'lab', battle: 'duel', seats: [0] }, { map: 'forest', battle: 'duel', seats: [0, 1] }];
  for (const o of rooms) { const w = createWorld({ giants: true, ...o, seed: 9, ambush: true }), name = o.map + ' ' + o.battle; assert.equal(w.ambush, true, name);
    const ok = when => { for (const g of w.giants) { const at = `${name}, ${when}: giant ${g.i} at ${g.pos.x.toFixed(1)}, ${g.pos.z.toFixed(1)}`;
      assert.ok(Math.abs(g.pos.x) <= sim.HX && Math.abs(g.pos.z) <= sim.HX && Number.isFinite(g.pos.y), at + ' is out of the room');
      if (w.town) assert.ok(Math.hypot(g.pos.x - w.town.x, g.pos.z - w.town.z) > w.town.r, at + ' is in the town');
      assert.ok(!w.stars.some(st => st.part === 'trunk' && g.pos.x > st.min.x && g.pos.x < st.max.x && g.pos.z > st.min.z && g.pos.z < st.max.z), at + ' is in a trunk'); } };
    ok('at the start'); run(w, 600); ok('after 600 ticks'); }
});

test('in a big room an ambush keeps the hunt\'s waves, only the first is in the ring, and a giant of it set down 450 m from a pilot who keeps still (past its smell) is hunting them and far nearer after 20 s', () => atFury(2, () => {
  const w = createWorld({ map: 'deepwood', battle: 'hunt', seats: [0], team: 1, seed: 9, ambush: true }), p = w.pilots[0].soldier, first = w.giants.filter(g => g.wave === 0), late = w.giants.filter(g => g.wave > 0);
  assert.ok(first.length > 0 && late.length > 0); assert.ok(first.every(g => g.hunt === 2 && Math.abs(flat(g, p) - GIANT.ambush.r) < 0.01)); assert.ok(late.every(g => g.hunt !== 2 && flat(g, p) > 200), 'the later waves wait where the hunt put them');
  const far = (g, c) => p.pos[c] + (g.pos[c] - p.pos[c]) * 450 / flat(g, p), g = first.find(g => Math.abs(far(g, 'x')) < sim.HX - 100 && Math.abs(far(g, 'z')) < sim.HX - 100); assert.ok(450 > sim.fury('smell', g.size, 2)); for (const o of w.giants) o.still = o !== g; // (the rest stand: the pilot lives, and only this one is read)
  { const x = far(g, 'x'), z = far(g, 'z'); moveGiant(w, g, x, z, undefined, w.groundAt(x, z)); }
  for (let i = 0; i < 60 * 20; i++) { setCommand(w, 0, emptyCommand()); step(w); }
  assert.equal(g.hunt, 2); assert.equal(g.target, p.id); assert.ok(flat(g, p) < 420, `it is still ${flat(g, p).toFixed(0)} m off`);
}));

test('in an ambush a pilot put Out comes back at the place of the start strips furthest from the giants, not beside the one that got them', () => atFury(2, () => {
  for (const seed of [1, 2, 3]) { const w = hunt({ seed, ambush: true }), p = w.pilots[0].soldier; let back = null;
    for (let i = 0; i < 60 * 60 && back == null; i++) { setCommand(w, 0, emptyCommand()); step(w); for (const e of drainEvents(w)) if (e.type === 'respawn' && e.id === p.id) back = Math.min(...w.giants.filter(g => !g.down).map(g => flat(g, p))); }
    assert.ok(back != null, `seed ${seed}: never came back`); assert.ok(back > GIANT.ambush.r, `seed ${seed}: back ${back.toFixed(0)} m from a giant`); }
}));
