// A gravity room with no giants: createWorld's `giants: false` (the title's "no giants").
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createWorld, step, drainEvents, stateHash } from '../src/sim/index.js';
import { configOf } from '../src/sandbox/record.js';

const run = (w, sec) => { const seen = new Set(); for (let i = 0; i < 60 * sec; i++) { step(w); for (const e of drainEvents(w)) seen.add(e.type); } return seen; };

test('a forest duel made with giants: false has no giants and runs a minute with no error and no giant events', () => {
  const w = createWorld({ map: 'forest', battle: 'duel', seats: [0], seed: 7, giants: false });
  assert.deepEqual(w.giants, []); assert.ok(!w.stars.some(st => st.part === 'giant'), 'no giant boxes in the room');
  assert.ok(![...run(w, 60)].some(t => t.startsWith('giant')));
});

test('a forest team fight of bots made with giants: false has no giants and runs a minute with no error', () => {
  const w = createWorld({ map: 'forest', battle: 'tdm', pilots: 0, seed: 3, giants: false });
  assert.equal(w.giants.length, 0); run(w, 60); assert.ok(w.time >= 59);
});

test('the wilds and the deepwood empty of giants with giants: false too', () => {
  for (const map of ['wilds', 'deepwood']) { const w = createWorld({ map, battle: 'duel', pilots: 0, seed: 5, giants: false }); assert.equal(w.giants.length, 0, map); run(w, 5); }
});

test('the hunt ignores giants: false, because a hunt is the giants', () => {
  assert.ok(createWorld({ map: 'forest', battle: 'hunt', pilots: 0, giants: false }).giants.length > 0);
});

test('a forest duel with no giants option hashes as one with giants: true, giants and all, after a minute', () => {
  const a = createWorld({ map: 'forest', battle: 'duel', pilots: 0, seed: 11 }), b = createWorld({ map: 'forest', battle: 'duel', pilots: 0, seed: 11, giants: true });
  assert.ok(a.giants.length > 0); run(a, 60); run(b, 60); assert.equal(stateHash(a), stateHash(b));
});

test('a world made with giants: false keeps w.cfgGiants false, and one rebuilt from a config read back off it hashes the same after 600 ticks', () => {
  const a = createWorld({ map: 'forest', battle: 'duel', pilots: 0, seed: 4, giants: false }), back = { ...configOf(a), ...(a.cfgGiants === false ? { giants: false } : {}) }, b = createWorld(back);
  assert.equal(a.cfgGiants, false); assert.equal(createWorld({ map: 'forest', battle: 'duel' }).cfgGiants, undefined, 'nothing kept without the option');
  for (let i = 0; i < 600; i++) { step(a); step(b); } assert.equal(stateHash(a), stateHash(b));
});
