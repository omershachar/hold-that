// The range: the lab's room for trying weapons (battles.RANGE). Targets that never fight and stand again, any loadout, the sword's length.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createWorld, setCommand, emptyCommand, sanitizeCommand, drainEvents, stateHash, dropGiant, swordOf, bind, RANGE, GRAV, EYE, R, HY, V3 } from '../src/sim/index.js';
import { run } from './helpers.mjs';

const range = (o = {}) => createWorld({ battle: 'range', seats: [0], seed: 7, ...o });
const play = (w, seconds, cmd) => run(w, seconds, (w, i) => { const c = emptyCommand(); if (cmd) cmd(c, i); setCommand(w, 0, c); });
const targets = w => w.soldiers.filter(s => s.army.side === 1);
// the pilot's look from its eye to a point `dy` metres over the middle of suit t
const aimAt = (w, t, dy = 0) => { const s = w.pilots[0].soldier, e = V3(0, EYE, 0).add(s.pos); return V3(0, dy, 0).add(t.pos).sub(e).normalize().toArray(); };
const shoot = (w, t, dy) => { play(w, 0.1, c => { c.arm = 'guns'; }); play(w, 2 / 60, (c, i) => { c.aim = aimAt(w, t, dy); c.fire = i === 0; }); };

test('the range is played in the lab, and has 16 standing targets in rows at 5, 10, 20 and 40 m, 4 moving ones and a still giant', () => {
  const w = range({ map: 'forest' }); assert.equal(w.map, 'lab'); assert.equal(w.arena, 'range');
  const t = targets(w), still = t.filter(s => !s.path), moving = t.filter(s => s.path), me = w.pilots[0].soldier;
  assert.equal(still.length, 16); assert.equal(moving.length, 4); assert.equal(w.giants.length, 1); assert.ok(w.giants[0].still);
  assert.deepEqual([...new Set(still.map(s => me.pos.z - s.pos.z))], RANGE.rows);
  const x0 = moving.map(s => s.pos.x); play(w, 3);
  assert.ok(still.every(s => s.pos.distanceTo(s.home) < 0.05), 'the standing ones stood'); assert.ok(moving.every((s, i) => Math.abs(s.pos.x - x0[i]) > 3), 'the moving ones moved');
  assert.ok(t.every(s => !s.blade && !s.hand), 'they carry nothing');
});

test('a target shot Out, or shot in the legs, stands again whole where it stood RANGE.back seconds later with a targetBack event', () => {
  for (const dy of [0, -0.85]) {
    const w = range(), t = targets(w)[1]; shoot(w, t, dy); assert.ok(dy ? t.fr.legs && !t.full : t.full, `shot at ${dy}: ${JSON.stringify(t.fr)}`);
    drainEvents(w); t.pos.x += 2; play(w, RANGE.back - 0.1); assert.ok(t.fr.legs, 'still frozen just before');
    play(w, 0.15); assert.ok(!t.full && !Object.values(t.fr).some(Boolean) && t.pos.distanceTo(t.home) < 0.05, 'whole, where it stood');
    assert.deepEqual(drainEvents(w).filter(e => e.type === 'targetBack').map(e => e.id), [t.id]); assert.deepEqual(w.score, [0, 0]);
  }
});

test('a giant cut down in the range stands again where it stood RANGE.giantBack seconds later', () => {
  const w = range(), g = w.giants[0]; bind(w); dropGiant(g, w.pilots[0].soldier, 20, g.pos.clone()); assert.ok(g.down);
  play(w, RANGE.giantBack + 0.1); assert.ok(!g.down && !g.dead && g.still); assert.deepEqual(g.pos.toArray(), g.home.toArray());
});

test('a pilot in the range can switch to a gun and back to two swords by command, and a pilot in a duel cannot', () => {
  const w = range(), s = w.pilots[0].soldier; assert.equal(s.hand, 'blade'); assert.ok(s.blade2);
  play(w, 0.1, c => { c.arm = 'guns'; }); assert.equal(s.hand, 'gun'); assert.ok(!s.blade && !w.twin);
  play(w, 0.1, c => { c.arm = 'twin'; }); assert.equal(s.hand, 'blade'); assert.ok(s.blade && s.blade2 && w.twin);
  const d = createWorld({ map: 'lab', battle: 'duel', seats: [0], seed: 7 }), p = d.pilots[0].soldier;
  play(d, 0.1, c => { c.arm = 'guns'; c.sword = 3; }); assert.equal(p.hand, 'blade'); assert.equal(d.arms, 'twin'); assert.equal(swordOf(d), GRAV.sword);
  assert.ok(drainEvents(d).some(e => e.type === 'deny'));
});

test('a gun fired in the range freezes a target 40 m off under gravity', () => {
  const w = range(), t = targets(w)[12], s = w.pilots[0].soldier; assert.equal(s.pos.z - t.pos.z, 40); s.pos.x = t.pos.x; shoot(w, t, 0); assert.ok(t.full); // (from in line with it: the nearer rows stand across the slant)
});

test('the range sword command sets the length of the room\'s swords within RANGE.sword, and a command with an unknown loadout asks for none', () => {
  const w = range(); play(w, 0.1, c => { c.sword = 4; }); assert.equal(swordOf(w), 4);
  play(w, 0.1, c => { c.sword = 99; }); assert.equal(swordOf(w), RANGE.sword[1]);
  assert.equal(sanitizeCommand({ arm: 'cannon' }).arm, null); assert.equal(sanitizeCommand({ arm: 'blades' }).arm, 'blades');
});

test('a moving target\'s path, with a pilot shooting at it, replays to the same hash', () => {
  const go = () => { const w = range(), m = targets(w).find(s => s.path); play(w, 8, (c, i) => { c.arm = i === 0 ? 'guns' : null; c.aim = aimAt(w, m); c.fire = i % 30 === 0; }); drainEvents(w); return stateHash(w); };
  assert.equal(go(), go());
});

test('a flying target keeps its height on its path and falls when it is frozen', () => {
  const w = range(), m = targets(w).find(s => s.path && s.path[1] > 0), y = -HY + R + 0.02 + m.path[1];
  play(w, 2); assert.ok(Math.abs(m.pos.y - y) < 1e-9, `at ${m.pos.y}`);
  shoot(w, m, 0); assert.ok(m.backAt != null, 'hit'); play(w, 0.5); assert.ok(m.pos.y < y - 0.3, 'falling');
});
