// A recording made while the swords of a room with gravity were tuned (STRIKE, the tuning panel's Swords sliders) replays with them:
// the replay writes every table a recording can carry, the panel's own list and STRIKE, not a hand-kept few.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createWorld, step, stateHash, STRIKE } from '../src/sim/index.js';
import { makeRecorder, configOf } from '../src/sandbox/record.js';
import { REPLAY_TABLES, replayTables } from '../src/sandbox/replay.js';
import { TABLES } from '../src/client/tune.js';
import { replay } from '../tools/bench-replay.mjs';

// four bots a side fight in the forest (a duel's two swing too seldom to show it); at tick 30 STRIKE numbers are changed as the panel changes them: in the rules, and kept on their tick
function record(ticks = 3000) {
  const was = { ...STRIKE }, w = createWorld({ battle: 'tdm', map: 'forest', seats: [], team: 4, arms: 'twin' }), rec = makeRecorder(w, { hash: stateHash, meta: { situation: 'test-strike' } });
  try {
    for (let i = 0; i < ticks; i++) { if (i === 30) { STRIKE.limb = 2; STRIKE.decide = 6; STRIKE.fly = 1; rec.table('STRIKE.limb', 2); rec.table('STRIKE.decide', 6); rec.table('STRIKE.fly', 1); } rec.before(w); step(w); rec.after(w); }
    return JSON.parse(JSON.stringify(rec.done({ when: 'now' })));
  } finally { Object.assign(STRIKE, was); }
}

test('a recording of a forest duel made with no giants keeps that, and replays to the same hashes with none; one with giants says nothing of them', () => {
  const w = createWorld({ battle: 'duel', map: 'forest', seats: [], giants: false }), rec = makeRecorder(w, { hash: stateHash });
  for (let i = 0; i < 600; i++) { rec.before(w); step(w); rec.after(w); }
  const data = JSON.parse(JSON.stringify(rec.done())), r = replay(data);
  assert.equal(data.cfg.giants, false); assert.equal(r.ok, true, `diverged at ${r.diverged}`); assert.equal(r.lastGood, 600);
  assert.equal('giants' in configOf(createWorld({ battle: 'duel', map: 'forest', seats: [] })), false);
});

test('every table the tuning panel writes, and STRIKE, is one the replay can write', () => {
  for (const n of TABLES) assert.ok(REPLAY_TABLES.includes(n), n);
  assert.ok(REPLAY_TABLES.includes('STRIKE')); assert.ok(TABLES.includes('TUCK') && REPLAY_TABLES.includes('TUCK'), 'the tuck shield is tuned and replayed like the rest');
  const t = replayTables({}); for (const n of REPLAY_TABLES) assert.equal(typeof t[n], 'object', n);
});

// (6000 ticks: since a grip came to slip, the battle's first cut that the changed numbers decide differently comes after 4500)
test('a recording with changed STRIKE numbers replays to the same hashes, and the rules\' own numbers are back after it', () => {
  const was = { ...STRIKE }, rec = record(6000), r = replay(rec);
  assert.equal(r.ok, true, `diverged at ${r.diverged}`); assert.equal(r.lastGood, rec.ticks); assert.deepEqual({ ...STRIKE }, was);
  // the change mattered: the same recording with the change taken out does not replay
  const cut = JSON.parse(JSON.stringify(rec)); for (const s of cut.steps) if (s) delete s.t;
  assert.equal(replay(cut).ok, false, 'the STRIKE change made no difference to the battle, so this test proves nothing');
});

test('a forest duel with the tuning panel\'s giant count at 0 is the same world, tick for tick, as one made with giants: false', async () => {
  const { FOREST } = await import('../src/sim/index.js'), was = FOREST.giants, run = w => { for (let i = 0; i < 900; i++) step(w); return stateHash(w); };
  const none = run(createWorld({ map: 'forest', battle: 'duel', pilots: 0, seed: 7, giants: false }));
  FOREST.giants = 0; let zero; try { zero = run(createWorld({ map: 'forest', battle: 'duel', pilots: 0, seed: 7 })); } finally { FOREST.giants = was; }
  assert.equal(zero, none);
});
