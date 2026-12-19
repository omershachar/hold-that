// A soldier's optional `scale` also sizes its hit shape: bigger is easier to hit, smaller harder, and a soldier without one is as ever.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createWorld, bind, hitR, zoneOf, zoneAlong, setExtra, stateHash, step, V3 } from '../src/sim/index.js';

const world = () => { const w = createWorld({ battle: 'tdm', pilots: 1, seed: 11 }); bind(w); return w; };

test('the hit ball follows scale, and is as it was with none', () => {
  const w = world(), s = w.soldiers[0], r0 = hitR(w, s);
  setExtra(w, 0, { scale: 2 }); assert.equal(hitR(w, s), r0 * 2); setExtra(w, 0, { scale: 0.5 }); assert.equal(hitR(w, s), r0 * 0.5); setExtra(w, 0, { scale: null }); assert.equal(hitR(w, s), r0);
});

test('the part a point lands on is read at the figure\'s own size', () => {
  const w = world(), s = w.soldiers[0]; s.q.set(0, 0, 0, 1); s.tq = null; delete s.tucked; const at = y => s.pos.clone().add(V3(0, y, 0));
  assert.equal(zoneOf(s, at(0.7)), 'head'); setExtra(w, 0, { scale: 2 }); assert.equal(zoneOf(s, at(0.7)), 'torso', 'the same height is lower on a figure twice as big'); assert.equal(zoneOf(s, at(1.2)), 'head');
  const d = V3(0, -1, 0); assert.equal(zoneAlong(s, at(2), d), 'head');
});

test('a world with no scale set plays on exactly as before', () => {
  const a = world(), b = world(); for (let i = 0; i < 120; i++) { step(a); step(b); } assert.equal(stateHash(a), stateHash(b));
  setExtra(b, 0, { scale: 1 }); assert.equal(b.soldiers[0].scale, undefined); // (1 is the same as none)
});
