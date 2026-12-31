// The Open City's map is a model of it seen from a slant (citymap.js): the canvas over it (tacmap.js) must put its marks where the model's own camera puts the same points
import test from 'node:test'; import assert from 'node:assert/strict';
import { mapAxes, mapFrame, project, onMap } from '../src/client/tacmap.js'; import { OPEN } from '../src/sim/index.js';

const facing = a => mapAxes({ look: { x: Math.cos(a), y: 0, z: Math.sin(a) }, right: { x: -Math.sin(a), y: 0, z: Math.cos(a) }, up: { x: 0, y: 1, z: 0 }, turn: true, grav: true });
test('ahead is up on it, a roof stands over its own street, and you are the point it turns about', () => {
  const me = { x: 40, y: -69, z: -30 }, F = mapFrame({ S: 400, axes: facing(0), me, turn: true, range: 'near', half: 416, grav: true, solid: true }), at = (x, y, z) => project(F, { x, y, z });
  assert.deepEqual([at(40, -69, -30).x, at(40, -69, -30).y], [F.cx, F.cy]); assert.ok(at(60, -69, -30).y < F.cy - 5); assert.ok(at(40, -69, -10).x > F.cx + 5); const street = at(60, -69, -30), roof = at(60, -9, -30); assert.equal(roof.x, street.x); assert.ok(Math.abs(street.y - roof.y - 60 * F.cos * F.k) < 1e-9);
});
test('every game and every giant building lies inside the whole city\'s map, whichever way he looks', () => {
  for (let a = 0; a < 6.28; a += 0.2) { const F = mapFrame({ S: 1000, axes: facing(a), me: { x: 300, y: 0, z: 0 }, turn: true, range: 'room', half: OPEN.size / 2, grav: true, solid: true, big: true });
    for (const [x, y, z] of [...OPEN.spots.map(s => s.at), ...OPEN.halls.map(h => [h.at[0], OPEN.floor, h.at[1]])]) assert.ok(onMap(F, project(F, { x, y, z })), `${a.toFixed(1)}: ${x}, ${z}`); }
});
