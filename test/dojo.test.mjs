// The dojo: a small bare cube for trying a fight in. A dev room: createWorld takes it, nothing a player can reach offers it.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createWorld, bind, step, stateHash, setCommand, emptyCommand, MAPS, DEV_MAPS, DEFAULT_MAP, DOJO_STARS, DUEL_START, GATE_HALF, R, H, GATE_Z, V3 } from '../src/sim/index.js';
import { run } from './helpers.mjs';

const dojo = (o = {}) => createWorld({ map: 'dojo', battle: 'duel', pilots: 0, seed: 7, ...o });
const inside = (p, r) => Math.max(Math.abs(p.x), Math.abs(p.y), Math.abs(p.z)) <= 14 - r + 1e-9;

test('the dojo is a dev room: the list of rooms a player is offered does not contain it', () => {
  assert.equal(Object.hasOwn(MAPS, 'dojo'), false); assert.equal(DEV_MAPS.dojo, 'The Dojo');
});

test('a duel in the dojo starts with the two suits within 20 m of each other, in the open and facing', () => {
  for (const w of [dojo(), dojo({ pilots: undefined, seats: [0] })]) {
    const [a, b] = w.soldiers, to = V3().subVectors(b.pos, a.pos), d = to.length(); to.normalize();
    assert.ok(d < 20 && d > 5, `${d} m apart`);
    assert.ok(V3().fromArray(a.ai.cmd.aim).dot(to) > 0.99 && V3().fromArray(b.ai.cmd.aim).dot(to) < -0.99, 'each looks at the other');
    assert.equal(Math.abs(a.pos.z), DUEL_START.dojo[0]);
  }
});

test('every star and every soldier of a dojo duel and a dojo team battle is inside the walls, and no star is within 5 m of the centre', () => {
  assert.ok(DOJO_STARS.length >= 4 && DOJO_STARS.length <= 6);
  for (const battle of ['duel', 'tdm']) {
    const w = dojo({ battle }); assert.equal(w.map, 'dojo'); assert.equal(w.round, false); assert.equal(w.stars.length, DOJO_STARS.length);
    for (const st of w.stars) { assert.ok(inside(st.max, 0) && inside(st.min, 0)); assert.ok(st.c.length() - st.h.length() > 5); assert.ok(w.stars.some(o => o.c.clone().negate().equals(st.c)), 'mirrored through the centre'); }
    for (const s of w.soldiers) assert.ok(inside(s.pos, R), `soldier ${s.id} at ${s.pos.toArray()}`);
    // (a centimetre of give: suits pushed against a wall go into it for a tick, under the old rules as under these. Every sample past 1 mm over the same seeds: 2285 before SPIN.settle, the worst 0.205 m; 1826 with it, the worst 0.107 m)
    run(w, 20); for (const s of w.soldiers) assert.ok(inside(s.pos, R - 0.01) || Math.abs(s.pos.x) < GATE_HALF && Math.abs(s.pos.y) < GATE_HALF, `soldier ${s.id} left the room: ${s.pos.toArray()}`);
  }
});

test('a suit shoved against a wall by another suit ends the tick inside the room, not in the wall', () => {
  const w = dojo(); bind(w); w.stars = []; const [a, b] = w.soldiers;
  for (const s of [a, b]) { s.ai.think = 9e9; s.army.inert = true; s.grab = false; s.contact = null; s.crawl = null; s.vel.set(0, 0, 0); }
  a.pos.set(0, 6, -(14 - R)); b.pos.set(0, 6, -(14 - R) + 0.6); b.vel.set(0, 0, -4); step(w);
  assert.ok(inside(a.pos, R), `the shoved suit at z ${a.pos.z.toFixed(3)}, the wall's limit ${-(14 - R)}`);
});

test('a suit frozen in a dojo duel comes back on its own gate wall, 14 m from the centre', () => {
  const w = dojo(); let at = null; // latched the tick it happens: the suit pushes off again at once
  run(w, 90, () => { const e = !at && w.events.find(e => e.type === 'respawn'); if (e) { const s = w.soldiers[e.id]; at = { z: s.pos.z, gate: GATE_Z[s.army.side] }; } });
  assert.ok(at, 'somebody came back'); assert.ok(Math.abs(at.z - at.gate) < R + 0.5, `came back at z ${at.z}, its gate at ${at.gate}`);
});

test('a world made in the dojo and then a world made in the sphere each have their own room size', () => {
  const d = dojo(); assert.equal(H, 14); assert.deepEqual(GATE_Z, [14, -14]);
  const s = createWorld({ map: 'sphere', battle: 'duel', pilots: 0 }); assert.equal(H, 60); assert.deepEqual(GATE_Z, [60, -60]);
  bind(d); assert.equal(H, 14); bind(s); assert.equal(H, 60);
});

test('a bot duel in the dojo freezes somebody within 60 seconds', () => {
  const w = dojo(); run(w, 60);
  assert.ok(w.score[0] + w.score[1] > 0, `score ${w.score}`);
});

test('a dojo duel replays to the same state from the same seed and commands', () => {
  const play = () => run(dojo({ pilots: undefined, seats: [0] }), 15, (w, i) => { const c = emptyCommand(); c.fire = i % 40 === 0; c.push = i === 30; setCommand(w, 0, c); });
  assert.equal(stateHash(play()), stateHash(play()));
});

test('a battle the dojo does not hold is played in the default room', () => {
  for (const battle of [0, 'train', 'versus', 'ctf', 'survival']) assert.equal(createWorld({ map: 'dojo', battle, pilots: 0 }).map, DEFAULT_MAP);
});
