// The Slab in the left hand: the command's `slab`, where the hand is free for it, and that a world where nobody holds one is hashed as before.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createWorld, step, drainEvents, setCommand, emptyCommand, stateHash } from '../src/sim/index.js';
import { encodeSnapshot, createMirror, applySnapshot, worldConfig } from '../src/net/protocol.js';

test('the Slab is up while it is held and the hand is free, others see it over the wire, and a world without one hashes as it did', () => {
  const w = createWorld({ battle: 'duel', map: 'steel', seed: 3, own: true }), s = w.pilots[0].soldier, go = on => { const c = emptyCommand(); if (on !== undefined) c.slab = on; setCommand(w, 0, c); step(w); drainEvents(w); };
  go(); assert.ok(!s.slab); const h = stateHash(w); s.slab = false; assert.equal(stateHash(w), h);
  go(true); assert.equal(s.slab, true); const i = w.soldiers.indexOf(s), m = createMirror(worldConfig(w)); applySnapshot(m, encodeSnapshot(w, 0), 0); assert.equal(m.soldiers[i].slab, true); assert.equal(m.soldiers[i].hand, s.hand);
  s.fr.arms = true; go(true); assert.equal(s.slab, false, 'frozen arms hold nothing'); s.fr.arms = false; go(true); assert.equal(s.slab, true); go(false); assert.equal(s.slab, false);
});
