// The end of the Open City (roomedge.js: RIM; drawn by cityrim.js): when its sunset, its mist and its rock are there
import test from 'node:test'; import assert from 'node:assert/strict';
import { RIM, rimAt, rimFollow, sideGap } from '../src/client/roomedge.js'; import { riverMouths } from '../src/client/cityrim.js'; import { OPEN } from '../src/sim/index.js';

test('nothing of the end of the world is there until one is near a side wall, and the ceiling is no end of it', () => {
  assert.deepEqual(rimAt(RIM.dusk[0]), { dusk: 0, mist: 0, rock: false, open: 0 }); assert.equal(sideGap({ x: 10, y: OPEN.floor + OPEN.tall - 1, z: 0 }, OPEN.size), OPEN.size / 2 - 10); assert.equal(rimAt(sideGap({ x: OPEN.start.at[0], z: OPEN.start.at[2] }, OPEN.size)).dusk, 0);
});
test('the rock and the stars only ever take the place of the sea behind a whole mist', () => { for (let d = 0; d <= 100; d += 0.25) { const r = rimAt(d); if (r.rock) assert.equal(r.mist, 1, `at ${d} m`); else assert.equal(r.open, 0, `at ${d} m`); if (r.mist) assert.ok(r.dusk > 0); } assert.equal(rimAt(1).open, 1); });
test('no game of the city gives the rock away: from every spot and every flag one sees an evening at most', () => { for (const s of OPEN.spots) for (const { at } of [s, ...(s.homes || [])]) assert.equal(rimAt(sideGap({ x: at[0], z: at[2] }, OPEN.size)).rock, false, s.id); });
test('one who flies at the edge at thirty metres a second still sees the mist open, for two seconds and more', () => { let g = 60, d = 60, t = 0, from = 0; while (rimAt(g).open < 1 && t < 20) { t += 1 / 60; d = Math.max(0.5, d - 0.5); g = rimFollow(g, d, 1 / 60); if (!from && rimAt(g).open > 0) from = t; } assert.ok(t - from > 1.9 && t < 8, `${(t - from).toFixed(1)} s`); });
test('on the way back at thirty metres a second the rock is gone before he is thirty metres from the wall', () => { let g = 0.5, d = 0.5; while (rimAt(g).rock) { d += 0.5; g = rimFollow(g, d, 1 / 60); } assert.ok(d < 30, `${d} m`); });
test('the river leaves the city at three places, and each is on a wall', () => { const m = riverMouths(OPEN), h = OPEN.size / 2; assert.equal(m.length, 3); for (const { x, z, wide } of m) { assert.equal(Math.max(Math.abs(x), Math.abs(z)), h); assert.ok(wide > 20); } });
