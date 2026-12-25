// A recording made while the rules' numbers were turned replays to the same battle.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createWorld, step, setCommand, stateHash, emptyCommand, GRAV } from '../src/sim/index.js';
import { makeRecorder } from '../src/sandbox/record.js';
import { replay, report } from '../tools/bench-replay.mjs';
import { stillBots } from './helpers.mjs';

test('a forest recording with gravity, the walk, and three of the new numbers (pull, gas, hurt) changed while it ran replays to the same hashes, and the rules\' own numbers are back afterwards', () => {
  const was = { ...GRAV };
  const w = createWorld({ battle: 'duel', map: 'forest', seats: [0] }), rec = makeRecorder(w, { hash: stateHash, meta: { situation: 'forest' } }), me = w.pilots[0].soldier;
  const tick = cmd => { setCommand(w, 0, cmd); rec.before(w); step(w); rec.after(w); };
  rec.outside(() => stillBots(w)); // the bot stands still: this is the pilot's flight
  // as the page does it: gravity is the world's own number, the others are the rules' tables
  w.gravity = 14; rec.edit([['gravity', 14]]); GRAV.walk = 9; rec.table('GRAV.walk', 9);
  try {
    for (let i = 0; i < 300; i++) {
      if (i === 120) { GRAV.pull = 70; rec.table('GRAV.pull', 70); }
      if (i === 160) { GRAV.gas = 2; rec.table('GRAV.gas', 2); }
      if (i === 180) { GRAV.hurt = 6; rec.table('GRAV.hurt', 6); }
      if (i === 200) { w.gravity = 5; rec.edit([['gravity', 5]]); }
      if (i === 130) { const v = me.vel.clone().multiplyScalar(1.5); me.vel.copy(v); rec.edit(['x', 'y', 'z'].map(a => [`soldiers.${me.id}.vel.${a}`, me.vel[a]])); } // the jump knob's own kind of edit
      tick({ ...emptyCommand(), move: [0.3, 1], push: i === 128 ? { dir: [0, 1, 0], power: 1 } : null, line: i > 150 ? 1 : 0, tuck: i > 220, aim: [0, 0.8, -0.6] });
    }
  } finally { Object.assign(GRAV, was); }
  const data = JSON.parse(JSON.stringify(rec.done())), r = replay(data);
  assert.equal(r.ok, true, `diverged at ${r.diverged}`); assert.equal(r.gravity, 5); assert.deepEqual(r.tuned, ['GRAV.walk 9', 'GRAV.pull 70', 'GRAV.gas 2', 'GRAV.hurt 6']);
  assert.match(report(data, r), /Tuning/);
  assert.deepEqual({ ...GRAV }, was);
  // the same recording with the walking speed left out is not the same battle: the tables are part of what is replayed
  data.steps[0].t = []; assert.equal(replay(data).ok, false);
});
