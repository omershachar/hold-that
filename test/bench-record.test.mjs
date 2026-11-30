// The workbench's recording: a battle kept as data replays to the same hashes, staging and all, and a changed one is caught.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createWorld, step, setCommand, stateHash, emptyCommand } from '../src/sim/index.js';
import { makeRecorder, flat, diff } from '../src/sandbox/record.js';
import { replay, report } from '../tools/bench-replay.mjs';

// A duel in the dojo recorded the way the page does it: the recorder's before and after around every tick, the pilot's
// command set from outside, and a situation's staging (suits placed, a bot's orders, a style) wrapped in outside()
function record(ticks = 400) {
  const w = createWorld({ battle: 'duel', map: 'dojo', seats: [0], swing: true }), rec = makeRecorder(w, { hash: stateHash, meta: { situation: 'test-duel' } });
  const me = w.pilots[0].soldier, foe = w.soldiers.find(s => s.army.side !== me.army.side);
  const tick = cmd => { if (cmd) setCommand(w, 0, cmd); rec.before(w); step(w); rec.after(w); };
  for (let i = 0; i < 60; i++) tick(null);
  rec.outside(() => { w.arms = 'blades'; w.def = { ...w.def, scoreTo: Infinity }; me.pos.set(0, 0, 3); foe.pos.set(0, 0, -3); me.vel.set(0, 0, -2); foe.vel.set(0, 0, 0); for (const s of [me, foe]) { s.blade = true; s.stowed = false; s.hand = 'blade'; } foe.ai.think = 1e9; foe.ai.cmd.guard = true; });
  for (let i = 0; i < ticks; i++) {
    if (i === 90) rec.outside(() => { me.style = 'strong'; foe.ai.cmd.guard = false; foe.ai.cmd.slash = true; });
    if (i === 92) rec.outside(() => { foe.ai.cmd.slash = false; });
    tick({ ...emptyCommand(), move: [Math.sin(i / 20), 1], slash: i % 45 === 10, guard: i % 120 > 100, push: i === 5 ? { dir: [0, 0, -1], power: 0.7 } : null });
  }
  return JSON.parse(JSON.stringify(rec.done({ when: 'now' }))); // through JSON, as the file is
}

test('a recording of a real world, with staging written from outside the rules, replays in Node to the same hashes', () => {
  const rec = record(), r = replay(rec);
  assert.equal(rec.ticks, 460); assert.ok(rec.hashes.length >= 8, 'a hash every 60 ticks');
  assert.ok(rec.steps.some(s => s && s.p), 'the staging was kept as edits'); assert.ok(rec.steps.some(s => s && s.c), 'and the commands');
  assert.equal(r.ok, true, `diverged at ${r.diverged}`); assert.equal(r.ticks, 460); assert.equal(r.lastGood, 460);
  assert.ok(r.tally.swings > 0, 'the pilot swung his blade'); assert.ok(r.topSpeed > 0);
  assert.match(report(rec, r, { events: true }), /the same battle/);
});

test('a recording that was changed is reported as diverged, with the tick', () => {
  // the staging at tick 60 sent the pilot's suit toward the bot at 2 m/s; here it is sent the other way
  const rec = record(), edit = rec.steps[60].p.find(e => /^soldiers\.\d+\.vel\.z$/.test(e[0]) && e[1] === -2);
  edit[1] = 2;
  const r = replay(rec);
  assert.equal(r.ok, false); assert.equal(r.lastGood, 60); assert.equal(r.diverged, 120, 'caught at the first hash after the change');
  assert.match(report(rec, r), /DIVERGED at tick \d+/);
});

test('describing a world twice with nothing done between gives no edits, and a value changed is one edit', () => {
  const w = createWorld({ battle: 'tdm', seats: [0] }), a = flat(w);
  assert.equal(diff(a, flat(w)).length, 0);
  w.soldiers[2].style = 'fast'; w.soldiers[1].pos.x += 1;
  assert.deepEqual(diff(a, flat(w)).map(e => e[0]).sort(), ['soldiers.1.pos.x', 'soldiers.2.style']);
});
