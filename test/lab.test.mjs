// The lab: a small white room with gravity and nothing in it, for trying swords (battles.LAB).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createWorld, setCommand, emptyCommand, drainEvents, stateHash, MAPS, DEV_MAPS, DEFAULT_MAP, GRAV, GIANT, LAB, PUSH_MAX, R, H, HX, HY, bind } from '../src/sim/index.js';
import { WALK_IN } from '../src/sim/constants.js';
import { run, stillBots } from './helpers.mjs';

const lab = (o = {}) => createWorld({ giants: true, map: 'lab', battle: 'duel', seats: [0], seed: 7, ...o });
// one pilot standing in the middle of the floor, the bot asleep and no giant
const alone = () => { const w = stillBots(lab({ giants: false })), s = w.pilots[0].soldier; s.pos.set(0, -HY + R, 0); s.vel.set(0, 0, 0); return { w, s }; };
const play = (w, seconds, cmd, each) => run(w, seconds, (w, i) => { const c = emptyCommand(); if (cmd) cmd(c, i); setCommand(w, 0, c); if (each) each(i); });

test('the lab is a dev room 60 x 30 x 60 m with gravity, no boxes and no gates, that holds a duel and nothing else', () => {
  assert.equal(Object.hasOwn(MAPS, 'lab'), false); assert.ok(DEV_MAPS.lab);
  const w = lab({ giants: false }); bind(w); assert.equal(w.map, 'lab'); assert.equal(w.gravity, GRAV.g); assert.deepEqual([HX * 2, HY * 2, H * 2], [60, 30, 60]);
  assert.equal(w.stars.length, 0); assert.equal(w.noGates, true); assert.equal(w.arms, 'blades');
  for (const battle of ['tdm', 'hunt', 0, 'ctf']) assert.notEqual(createWorld({ map: 'lab', battle, pilots: 0 }).map, 'lab', String(battle));
  assert.equal(createWorld({ giants: true, map: 'lab', battle: 'tdm', pilots: 0 }).map, DEFAULT_MAP);
  assert.equal(typeof LAB.color, 'number');
});

test('a pilot in the lab stands on its floor, walks at its own pace, jumps as high as GRAV.jump says and lands standing', () => {
  const { w, s } = alone(), floor = -HY + R; play(w, 0.5); assert.ok(s.contact && Math.abs(s.pos.y - floor) < 0.05, `standing at ${s.pos.y}`);
  play(w, 1, c => { c.move = [0, 1]; }); assert.ok(Math.abs(s.vel.length() - WALK_IN.lab) < 1e-6 && Math.abs(s.pos.y - floor) < 0.05, `walking at ${s.vel.length()} m/s`);
  play(w, 0.5); assert.equal(s.vel.length(), 0, 'stopped');
  let top = -Infinity; play(w, 4, (c, i) => { if (i === 0) c.push = { dir: [0, 1, 0], power: 1 }; }, () => { top = Math.max(top, s.pos.y); });
  const want = GRAV.jump * GRAV.jump / (2 * GRAV.g); assert.ok(Math.abs(top - floor - want) < 0.05 * want, `jumped ${top - floor} m, the numbers say ${want}`);
  assert.ok(Math.abs(s.pos.y - floor) < 0.05 && s.vel.length() === 0 && s.contact, 'landed standing');
});

// (aimed a little up: a rope that pulls a pilot level along the floor lands him, and landing lets a rope go, as anywhere with gravity)
test('a rope fired at a lab wall or its ceiling catches there and holds', () => {
  for (const [aim, at] of [[[1, 0.4, 0], p => Math.abs(p.x - HX) < 0.01], [[0, 0.4, -1], p => Math.abs(p.z + H) < 0.01], [[0, 1, 0], p => Math.abs(p.y - HY) < 0.01]]) {
    const { w, s } = alone(); play(w, 0.5); play(w, 0.2, c => { c.aim = aim; c.line = 1; });
    assert.ok(s.line && at(s.line.at), `aimed ${aim}: ${s.line ? s.line.at.toArray() : 'no rope'}`);
  }
});

// (it walks and leaps after the pilot here: a giant's ground was the forest's, 30 m under the lab's floor, until giants.js read the room's)
test('a giant in the lab starts standing on its floor in the middle, and in twenty seconds of hunting never goes through it', () => {
  const w = lab(); bind(w); assert.equal(w.giants.length, 1); const g = w.giants[0];
  assert.deepEqual([g.pos.x, g.pos.y, g.pos.z], [LAB.giant[0], -HY, LAB.giant[1]]); assert.ok(Math.abs(g.h / GIANT.sizes[LAB.giant[3]] - 1) <= GIANT.vary.height && g.boxes[2].max.y < HY, 'its head under the ceiling');
  for (const a of w.armies) a.inert = true; let low = Infinity, moved = 0; const x0 = g.pos.clone();
  play(w, 20, null, () => { low = Math.min(low, g.pos.y); moved = Math.max(moved, g.pos.distanceTo(x0)); }); assert.equal(low, -HY); assert.ok(moved > 2, `it moved ${moved} m`);
  assert.equal(lab({ giants: false }).giants.length, 0);
});

test('a lab duel of two bots and a giant replays to the same hash from its seed and commands', () => {
  const go = () => { const w = lab(); play(w, 10, (c, i) => { c.move = [0.4, 1]; c.slash = i % 50 === 0; if (i === 90) c.push = { dir: [0, 0.5, -1], power: 0.6 }; }); drainEvents(w); return stateHash(w); };
  assert.equal(go(), go());
});
