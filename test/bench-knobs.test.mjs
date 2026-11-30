// The workbench's tuning knobs: what a link may set, and a recording made while they were turned replays to the same battle.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createWorld, step, setCommand, stateHash, emptyCommand, LINE, GRAV, TRIM, PUSH_MAX } from '../src/sim/index.js';
import * as C from '../src/sim/constants.js';
import { makeRecorder } from '../src/sandbox/record.js';
import { KNOBS, readKnobs, knobValue, knobDefaults, setTable, knobText } from '../src/sandbox/knobs.js';
import { checkCommand } from '../tools/bench-relay.mjs';
import { replay, report } from '../tools/bench-replay.mjs';

test('a link sets only the knobs it names, each kept inside its range; anything that is not a number is left out', () => {
  const q = new URLSearchParams('g=14&reel=900&walk=fast&rope=&other=3');
  assert.deepEqual(readKnobs(k => q.get(k)), { g: 14, reel: 40 });
  assert.equal(knobValue('g', '1'), 2); assert.equal(knobValue('nothing', '3'), null);
  assert.equal(knobText({ g: 14, reel: 40 }), 'g 14 · reel 40');
});

test('every knob starts at the rules\' own number, and a table is written only where a number already is', () => {
  const d = knobDefaults(C);
  assert.deepEqual(d, { g: GRAV.g, reel: LINE.reel, rope: LINE.range, jump: PUSH_MAX, walk: GRAV.walk, air: TRIM.acc, airmax: TRIM.budget });
  for (const k of KNOBS) assert.ok(d[k.key] >= k.min && d[k.key] <= k.max, `${k.key} is inside its own range`);
  const t = { LINE: { reel: 14 }, TUNE: { swing: 0 } };
  assert.equal(setTable(t, 'LINE.reel', 20), 14); assert.equal(t.LINE.reel, 20);
  assert.equal(setTable(t, 'LINE.nothing', 1), undefined); assert.equal(setTable(t, 'TUNE.swing', 1), undefined, 'not a table a knob may write'); assert.equal(setTable(t, 'LINE.reel', 'x'), undefined);
});

test('the relay passes on "set" for a knob with a number or "default", and refuses anything else', () => {
  const items = { situations: ['forest'], screens: [] };
  assert.deepEqual(checkCommand({ cmd: 'set', params: { g: '14', reel: 'default' } }, items), { order: { t: 'set', knobs: { g: 14, reel: null } } });
  assert.match(checkCommand({ cmd: 'set', params: { speed: '3' } }, items).error, /not a knob/);
  assert.match(checkCommand({ cmd: 'set', params: { g: 'heavy' } }, items).error, /takes a number/);
  assert.match(checkCommand({ cmd: 'set', params: {} }, items).error, /set what/);
  assert.equal(checkCommand({ cmd: 'load', id: 'forest', params: { g: '14' } }, items).order.hash, 'situation=forest&g=14');
});

test('a forest recording with gravity, the reel and the walk changed while it ran replays to the same hashes, and the rules\' own numbers are back afterwards', () => {
  const was = { reel: LINE.reel, walk: GRAV.walk };
  const w = createWorld({ battle: 'duel', map: 'forest', seats: [0] }), rec = makeRecorder(w, { hash: stateHash, meta: { situation: 'forest' } }), me = w.pilots[0].soldier;
  const tick = cmd => { setCommand(w, 0, cmd); rec.before(w); step(w); rec.after(w); };
  // as the page does it: gravity is the world's own number, the others are the rules' tables
  w.gravity = 14; rec.edit([['gravity', 14]]); GRAV.walk = 9; rec.table('GRAV.walk', 9);
  try {
    for (let i = 0; i < 300; i++) {
      if (i === 120) { LINE.reel = 30; rec.table('LINE.reel', 30); }
      if (i === 200) { w.gravity = 5; rec.edit([['gravity', 5]]); }
      if (i === 130) { const v = me.vel.clone().multiplyScalar(1.5); me.vel.copy(v); rec.edit(['x', 'y', 'z'].map(a => [`soldiers.${me.id}.vel.${a}`, me.vel[a]])); } // the jump knob's own kind of edit
      tick({ ...emptyCommand(), move: [0.3, 1], push: i === 128 ? { dir: [0, 1, 0], power: 1 } : null, line: i > 150 ? 1 : 0, tuck: i > 220, aim: [0, 0.8, -0.6] });
    }
  } finally { LINE.reel = was.reel; GRAV.walk = was.walk; }
  const data = JSON.parse(JSON.stringify(rec.done())), r = replay(data);
  assert.equal(r.ok, true, `diverged at ${r.diverged}`); assert.equal(r.gravity, 5); assert.deepEqual(r.tuned, ['GRAV.walk 9', 'LINE.reel 30']);
  assert.match(report(data, r), /Tuning/);
  assert.equal(LINE.reel, was.reel); assert.equal(GRAV.walk, was.walk);
  // the same recording with the walking speed left out is not the same battle: the tables are part of what is replayed
  data.steps[0].t = []; assert.equal(replay(data).ok, false);
});
