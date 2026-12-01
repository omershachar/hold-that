// The big rooms bring the fight to the players (bigmaps.js, giants.js bigStep, forestbot.js): a hunt's giants round the hunters and coming in waves, a fight's two sides near each other, bots that fly the town's roofs.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createWorld, step, bind, stateHash, STEP } from '../src/sim/index.js';
import { BIG } from '../src/sim/battles.js';

const hunt = (map, seed) => createWorld({ map, battle: 'hunt', pilots: 0, seed });
const flat = (a, b) => Math.hypot(a.x - b[0], a.z - b[2]);

test('a hunt in the big rooms starts its first giants 150 to 300 m round the hunters and the rest further out, each in a wave', () => {
  for (const map of ['wilds', 'deepwood']) { const w = hunt(map, 2), st = w.starts[0], first = w.giants.filter(g => g.wave === 0);
    assert.equal(first.length, BIG.first[map]);
    for (const g of first) { const d = flat(g.pos, st); assert.ok(d >= BIG.ring[0] - 1 && d <= BIG.ring[1] + 1, `${map}: a first giant ${d.toFixed(0)} m off`); }
    for (const g of w.giants.filter(g => g.wave > 0)) assert.ok(flat(g.pos, st) > BIG.ring[1], `${map}: a wave giant in the ring`); }
});

test('a giant that has heard nothing for 20 seconds walks to where the hunters were last heard, and a wave walks in when its time comes', () => {
  const w = hunt('deepwood', 3); bind(w); for (const s of w.soldiers) s.dormant = true; // (nobody to see or hear: only the quiet rule moves them)
  const P = [w.bh.x + 40, 0, w.bh.z + 40], first = w.giants.filter(g => g.wave === 0), was = first.map(g => flat(g.pos, P)); w.bh.x = P[0]; w.bh.z = P[2];
  for (let i = 0; i < Math.round((BIG.quiet + 10) / STEP); i++) step(w);
  assert.ok(first.every(g => g.home.x === P[0] && g.home.z === P[2]), 'every first giant is sent there');
  assert.ok(first.filter((g, i) => flat(g.pos, P) < was[i] - 10).length >= first.length - 1, 'and walks toward it');
  const next = w.bh.next; while (w.time < next + 1) step(w);
  assert.equal(w.bh.wave, 1); assert.ok(w.giants.filter(g => g.wave === 1).every(g => g.march && g.home.x === P[0]), 'the first wave is on its way');
});

test('a hunt in the deepwood has a giant within 60 m of a hunter in its first 30 seconds on five seeds of six', () => {
  let met = 0;
  for (let seed = 1; seed <= 6; seed++) { const w = hunt('deepwood', seed); bind(w); let near = false;
    for (let i = 0; i < 30 / STEP && !near; i++) { step(w); if (i % 15) continue; near = w.giants.some(g => !g.down && w.soldiers.some(s => !s.full && Math.hypot(s.pos.x - g.pos.x, s.pos.z - g.pos.z) < 60)); }
    if (near) met++; }
  assert.ok(met >= 5, `${met} of 6`);
});

test('a duel and a team fight in the deepwood start their two sides within 200 m of each other', () => {
  for (const battle of ['duel', 'tdm']) for (const seed of [1, 7]) { const w = createWorld({ map: 'deepwood', battle, pilots: 0, seed }), [a, b] = w.starts;
    assert.ok(Math.hypot(a[0] - b[0], a[2] - b[2]) <= BIG.near, `${battle} ${seed}`); }
});

test('bots in the wilds town fire their ropes at roofs, walls, houses and towers', () => {
  const w = createWorld({ map: 'wilds', battle: 'hunt', pilots: 0, seed: 1 }); bind(w); const town = new Set(['roof', 'wall', 'building', 'tower', 'bridge']), parts = {};
  for (let i = 0; i < 30 / STEP; i++) { step(w); for (const e of w.events) if (e.type === 'line') { const [x, y, z] = e.at; for (const st of w.stars) if (x > st.min.x - 0.6 && x < st.max.x + 0.6 && y > st.min.y - 0.6 && y < st.max.y + 0.6 && z > st.min.z - 0.6 && z < st.max.z + 0.6) { parts[st.part] = (parts[st.part] || 0) + 1; break; } } w.events.length = 0; }
  const n = Object.entries(parts).filter(([k]) => town.has(k)).reduce((a, [, v]) => a + v, 0); assert.ok(n >= 8, JSON.stringify(parts));
});

test('a hunt in the deepwood replays to the same hash', () => {
  const run = () => { const w = hunt('deepwood', 4); for (let i = 0; i < 20 / STEP; i++) step(w); return stateHash(w); };
  assert.equal(run(), run());
});
