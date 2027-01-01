// The penthouse (src/sim/penthouse.js): one room, its glass and its walls, and the pieces that stand in it
import test from 'node:test';
import assert from 'node:assert/strict';
import { playScene, SCENE, createWorld, step, setCommand, emptyCommand, drainEvents, HOME, FURNITURE, penthouseLayout, MAPS, DEV_MAPS, R } from '../src/sim/index.js';

const begin = home => { const S = SCENE.penthouse, w = playScene({ ...S, world: { ...S.world, home } }), s = w.pilots[0].soldier; drainEvents(w); return { w, s }; };
const go = (w, n, c = {}) => { for (let i = 0; i < n; i++) { setCommand(w, 0, { ...emptyCommand(), aim: [0, 0, -1], ...(typeof c === 'function' ? c(i) : c) }); step(w); } };
const jump = { push: { dir: [0, 1, 0], power: 1 } };

test('he comes in alone, on his feet, with nothing in his hands and nothing to take, and the room has no clock and no end', () => {
  const { w, s } = begin([]); assert.ok(DEV_MAPS.penthouse && !MAPS.penthouse); assert.equal(w.map, 'penthouse'); assert.ok(w.gravity > 0); assert.equal(w.soldiers.filter(o => !o.gone).length, 1); assert.equal(w.seats, undefined);
  go(w, 60); assert.deepEqual(s.pos.toArray().map(v => +v.toFixed(1)), HOME.start.at.map(v => +v.toFixed(1)));
  go(w, 120, i => ({ slash: i === 5, swap: i === 20, stow: i === 30, slot: i === 40 ? 1 : 0, line: i > 60 && i < 70 ? 1 : 0 })); assert.ok(!s.hand && !s.blade && !s.line); go(w, 3600); assert.equal(w.result, null);
});

test('he cannot leave it: not through the glass, the walls, the door or the ceiling, walking, running or jumping', () => {
  for (const move of [[0, 1], [0, -1], [1, 0], [-1, 0], [1, 1], [-1, -1]]) { const { w, s } = begin([]); let top = 0;
    for (let i = 0; i < 500; i++) { go(w, 1, { move, sprint: i % 200 > 100, ...(i % 70 === 69 ? jump : {}) }); top = Math.max(top, s.pos.y); const p = s.pos; assert.ok(p.x > HOME.x[0] + 0.9 && p.x < HOME.x[1] - 0.9 && p.z > HOME.z[0] + 0.9 && p.z < HOME.z[1] - 0.9 && p.y > 0.9 && p.y < HOME.h - 0.9, `${move}: ${p.toArray()}`); }
    assert.ok(top > R + 0.5, 'he never jumped'); }
});

test('the couch stands there only where a world asks for it, he walks round it and not over it, and sits on it looking at the view', () => {
  assert.equal(penthouseLayout([]).boxes.length, 6); assert.equal(penthouseLayout(undefined).boxes.length, 6); assert.deepEqual(penthouseLayout(['couch', 'nothing', 'couch']).boxes, penthouseLayout(['couch']).boxes);
  assert.equal(createWorld({ battle: 'duel', map: 'playground', seats: [0], seed: 3, home: ['couch'] }).seats, undefined, 'another room has none of it');
  const { w, s } = begin(['couch']), at = FURNITURE.couch.at; assert.equal(w.seats.length, 3); for (const i of w.seats) assert.ok(Math.abs(w.stars[i].max.y - 0.45) < 1e-9);
  go(w, 150, { move: [0, 1] }); assert.ok(s.pos.z > at[2] + 0.8 && s.pos.y < 1.1, 'he went over its back');
  setCommand(w, 0, { ...emptyCommand(), sbx: [{ op: 'set', id: 0, at: [at[0], 1.07, -4], vel: [0, 0, 0] }] }); step(w); go(w, 90, { move: [0, -1] }); assert.ok(s.pos.z < -1.9 && s.pos.y < 1.1, 'he went up over its seat');
  go(w, 1, { use: true }); go(w, 20); assert.ok(w.seats.includes(s.sits)); assert.ok(s.fwd.z < -0.99, 'he looks at the north glass');
  go(w, 1, { use: true }); go(w, 30); assert.equal(s.sits, null); assert.ok(s.pos.z < -1.5 && Math.abs(s.pos.y - R) < 0.1, 'he stands before it');
});

test('the light in the room is dusk from the glass and lamplight from above, and darker where a thing stands over the floor', async () => {
  const { lightAt, skyAt } = await import('../src/client/homelight.js'), sum = v => v.reduce((a, b) => a + b), mid = lightAt([0, 0, 0], [0, 1, 0]); assert.ok(mid.every(v => v > 0.1 && v < 2) && mid[0] > mid[2], 'warm, and neither black nor burnt out');
  assert.ok(sum(skyAt([0.38, 0.02, -0.92])) > 3 * sum(skyAt([0, 1, 0])), 'the last light is low, where the sun went down'); const seat = [0, 0.3, 0, 2, 0.2, 1]; assert.ok(sum(lightAt([0, 0, 0], [0, 1, 0], [seat])) < 0.45 * sum(mid));
  for (let x = -8.9; x < 9; x += 0.8) for (let z = -6.9; z < 7; z += 0.8) assert.ok(lightAt([x, 0, z], [0, 1, 0]).every(v => Number.isFinite(v) && v < 2.5));
});
