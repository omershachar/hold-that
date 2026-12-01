// The hunt's own forest (battles.js huntWoodLayout): meadows the giants cross in the open, groves and lone trees to perch on over their reach, deadfall on the ground.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createWorld, forestLayout, giantTop, GIANT, LINE, R } from '../src/sim/index.js';

const world = (battle, seed) => createWorld({ map: 'forest', battle, pilots: 0, seed });
const boxes = (w, parts) => w.stars.filter(st => parts.includes(st.part));
const apart = (st, x, z) => Math.hypot(Math.max(st.min.x - x, 0, x - st.max.x), Math.max(st.min.z - z, 0, z - st.max.z));
const withFury = (f, fn) => { const was = GIANT.fury; GIANT.fury = f; try { fn(); } finally { GIANT.fury = was; } };

test('the hunt is played in a forest of its own, with deadfall in it and no more boxes than the duel\'s, and the duel\'s forest is the one it always was', () => {
  for (const seed of [1, 2, 3]) { const duel = world('duel', seed), hunt = world('hunt', seed), own = forestLayout(duel.seed);
    assert.deepEqual(boxes(duel, ['trunk', 'bough', 'log']).map(st => [st.c.x, st.c.z, st.part]), own.map(b => [b[0], b[2], b[6]]));
    assert.ok(boxes(hunt, ['log']).length > 0); assert.ok(boxes(hunt, ['trunk', 'bough', 'log']).length <= own.length); }
});

test('in the hunt every giant starts in the open, 8 m or more from any trunk or log, and the hunters start within a rope of a trunk', () => {
  for (let seed = 1; seed <= 12; seed++) { const w = world('hunt', seed), all = boxes(w, ['trunk', 'log']);
    for (const g of w.giants) assert.ok(all.every(st => apart(st, g.pos.x, g.pos.z) >= 8), `seed ${seed}: a giant starts by a tree`);
    for (const s of w.soldiers) assert.ok(boxes(w, ['trunk']).some(st => apart(st, s.pos.x, s.pos.z) < LINE.range - 10), `seed ${seed}: a hunter starts out of a rope's reach`); }
});

test('every lone tree\'s bough and the top of every trunk in the hunt\'s forest is over the reach of every giant in it, calm or mad', () => {
  for (const fury of [0, 1, 2]) withFury(fury, () => { for (let seed = 1; seed <= 8; seed++) { const w = world('hunt', seed), reach = Math.max(...w.giants.map(giantTop));
    for (const st of boxes(w, ['bough', 'trunk'])) assert.ok(st.min.y * (st.part === 'bough') + st.max.y * (st.part === 'trunk') > reach + R, `fury ${fury} seed ${seed}: a ${st.part} under a giant's reach`); } });
});
