// The first minute's step machine: each prompt advances only on what it asks for, Skip works from every prompt, and adrift brings the player back.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createFirstMinute, FM_STEPS, FM_GLIDE, FM_STUCK, FM_LOST, FM_FAR, FM_MATCH, rookieName } from '../src/client/firstminute.js';
import { WORDS, say } from '../src/client/words.js';
import { TEAM_MIN } from '../src/client/setupscreen.js';
import { DIFF } from '../src/sim/battles.js';
import { input } from '../src/client/keys.js';
import { stripTags } from '../src/client/firstflight.js';

const base = { dt: 0.1, pushes: 0, speed: 0, touching: true, held: false, gap: 0 };
const run = (m, o, secs) => { const out = []; for (let t = 0; t < secs; t += o.dt ?? 0.1) out.push(...m.tick({ ...base, ...o })); return out; };
const types = ev => ev.map(e => e.type);

test('the prompts are push, glide, catch, in that order', () => assert.deepEqual(FM_STEPS, ['push', 'glide', 'catch']));

test('push advances only when the push count rises, not by time, speed or a star held', () => {
  const m = createFirstMinute();
  assert.deepEqual(run(m, { speed: 5, held: true, touching: false, gap: 1 }, 3), []); assert.equal(m.id, 'push');
  assert.deepEqual(types(run(m, { pushes: 1 }, 0.5)), ['advance']); assert.equal(m.id, 'glide');
});

test('a push made before the prompt had been up a moment does not count', () => {
  const m = createFirstMinute(); m.tick({ ...base });
  assert.deepEqual(m.tick({ ...base, pushes: 1, dt: 0.1 }), []); assert.equal(m.id, 'push');
});

test('glide needs real distance flown free: touching adds nothing, a push alone does not do it', () => {
  const m = createFirstMinute(); run(m, {}, 0.5); run(m, { pushes: 1 }, 0.5); assert.equal(m.id, 'glide');
  assert.deepEqual(run(m, { pushes: 2, speed: 9, touching: true }, 2), []); // on the wall: not gliding
  const secs = FM_GLIDE / 2 + 0.3;
  assert.deepEqual(types(run(m, { pushes: 2, speed: 2, touching: false, gap: 1 }, secs)), ['advance']); assert.equal(m.id, 'catch');
});

test('catch needs the star held, not just touched', () => {
  const m = createFirstMinute(); m.step = 2; m.pushes = 0;
  assert.deepEqual(run(m, { touching: true, held: false }, 2), []);
  assert.deepEqual(types(run(m, { held: true }, 0.5)), ['ready']); assert.equal(m.done, true); assert.equal(m.skipped, false); assert.equal(m.id, null);
});

test('Skip works from every prompt, once, and then the machine is quiet', () => {
  for (let step = 0; step < FM_STEPS.length; step++) {
    const m = createFirstMinute(); m.step = step;
    assert.deepEqual(m.skip(), [{ type: 'skip', step }]); assert.equal(m.done, true); assert.equal(m.skipped, true);
    assert.deepEqual(m.skip(), []); assert.deepEqual(run(m, { pushes: 5, held: true }, 2), []);
  }
});

test('drifting slowly in open space brings the player back after a few seconds; never at the first prompt', () => {
  const m = createFirstMinute(); m.step = 1; m.pushes = 0;
  const open = { touching: false, gap: FM_FAR + 1, speed: 0.2 };
  assert.deepEqual(run(m, open, FM_STUCK - 0.5), []);
  assert.deepEqual(types(run(m, open, 1)), ['return']);
  const first = createFirstMinute(); assert.deepEqual(run(first, open, 30), []);
});

test('flying fast through open space is a glide, not a loss, until it has gone on a long time', () => {
  const m = createFirstMinute(); m.step = 2; m.pushes = 0; const fast = { touching: false, gap: FM_FAR + 5, speed: 6 };
  assert.deepEqual(run(m, fast, FM_LOST - 0.5), []); assert.deepEqual(types(run(m, fast, 1)), ['return']);
});

test('anything within reach, or any touch, clears the count', () => {
  const m = createFirstMinute(); m.step = 2; m.pushes = 0; const open = { touching: false, gap: FM_FAR + 1, speed: 0.1 };
  run(m, open, FM_STUCK - 0.5); run(m, { ...open, gap: 1 }, 0.1); assert.deepEqual(run(m, open, FM_STUCK - 0.5), []);
});

test('after a restart the counters begin again and the step stays', () => {
  const m = createFirstMinute(); m.step = 1; m.pushes = 7; m.restarted(); assert.equal(m.step, 1);
  assert.deepEqual(m.tick({ ...base, pushes: 0 }), []); // the new room's own count of nothing is a baseline, not a drop
});

test('the match that follows is the smallest side, the lowest bot level, and nothing else asked for', () => {
  assert.equal(FM_MATCH.opts.team, TEAM_MIN); assert.equal(FM_MATCH.opts.diff, 0); assert.equal(DIFF[0].name, 'Recruit');
});

test('the made-up name matches the room link\'s', () => { assert.match(rookieName(() => 0.5), /^Rookie \d{3}$/); assert.equal(rookieName(() => 0), 'Rookie 100'); assert.equal(rookieName(() => 0.9999), 'Rookie 999'); });

test('every prompt has words on key, pad and touch, short, naming a control', () => {
  for (const form of ['key', 'pad', 'touch']) { input.pad = form === 'pad'; input.touch = form === 'touch';
    for (const id of FM_STEPS) { const w = WORDS.firstMinute.steps[id], s = say(w.s, {}, form); assert.ok(w.t.split(' ').length <= 4, `${id} title`); assert.ok(s && stripTags(s).length <= 60, `${id} ${form}: ${s}`); } }
  input.pad = input.touch = false;
});
