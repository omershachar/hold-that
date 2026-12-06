// The Hull's plan: the Ropes setting as the world takes it, and the ship's lamps, which must sit on the pieces the sim made.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ropesOf, hullLamps, HULL_LOOK, hullPaint } from '../src/client/hullplan.js';
import { createWorld } from '../src/sim/index.js';

test('the Ropes setting gives the world true, false or endless', () => {
  assert.equal(ropesOf('on'), true); assert.equal(ropesOf(undefined), true); assert.equal(ropesOf('off'), false); assert.equal(ropesOf('endless'), 'endless');
  assert.equal(createWorld({ map: 'hull', lines: ropesOf('endless') }).lines, 'endless');
});

test('every part the Hull is made of has a look and a paint', () => {
  const pieces = createWorld({ map: 'hull' }).stars.filter(s => !s.s); assert.ok(pieces.length >= 20);
  for (const p of pieces) { assert.ok(HULL_LOOK[p.part], `no look for ${p.part}`); const c = hullPaint(p.part, 1); assert.equal(c.length, 3); assert.ok(c.every(v => v > 0.3), 'nothing dark on dark'); }
});

test('every lamp of the ship sits on a piece, within a hand of its surface, and the two halves carry the same lamps', () => {
  const pieces = createWorld({ map: 'hull' }).stars.filter(s => !s.s), lamps = hullLamps(pieces); assert.ok(lamps.length > 60 && lamps.length < 400, `${lamps.length} lamps`);
  for (const [x, y, z, kind] of lamps) {
    assert.ok(['run', 'line', 'mark', 'beacon'].includes(kind));
    assert.ok(pieces.some(({ c, h }) => Math.abs(x - c.x) <= h.x + 0.2 && Math.abs(y - c.y) <= h.y + 0.2 && Math.abs(z - c.z) <= h.z + 0.2), `a lamp in the air at ${x}, ${y}, ${z}`);
  }
  const key = l => `${Math.round(l[0] * 10)},${Math.round(l[1] * 10)},${Math.round(l[2] * 10)},${l[3]}`, set = new Set(lamps.map(key));
  for (const [x, y, z, kind] of lamps) assert.ok(set.has(key([-x, y, -z, kind])), 'a lamp with no twin half a turn round');
});
