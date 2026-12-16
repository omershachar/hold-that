// Auto quality's decisions: three slow seconds step down, fifteen smooth ones step up, and a step down ends the climbing for the session.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { judgeFps, drawAttract, stepDown, displayHz, SMOOTH_SECONDS, SLOW_SECONDS } from '../src/client/autoquality.js';

const gfx = (level = 1) => ({ level, lowStreak: 0, highStreak: 0, stepped: false });
// feed a run of seconds as frame() would, applying each step; returns the steps taken
const run = (g, fps, seconds, fair = true) => { const steps = []; for (let i = 0; i < seconds; i++) { const d = judgeFps(g, fps, fair); if (d) { g.level += d; steps.push(d); } } return steps; };

test('fifteen smooth seconds climb one level, and not a second sooner', () => {
  const g = gfx(); assert.equal(SMOOTH_SECONDS, 15);
  assert.deepEqual(run(g, 60, 14), []); assert.equal(g.level, 1);
  assert.deepEqual(run(g, 55, 1), [1]); assert.equal(g.level, 2);
});

test('three slow seconds step down once; two do not', () => {
  const g = gfx(2); assert.equal(SLOW_SECONDS, 3);
  assert.deepEqual(run(g, 41, 2), []); run(g, 50, 1); assert.deepEqual(run(g, 41, 2), []); assert.equal(g.level, 2);
  assert.deepEqual(run(g, 41, 1), [-1]); assert.equal(g.level, 1); assert.equal(g.stepped, true);
});

test('after a step down it never climbs again, however long it stays smooth', () => {
  const g = gfx(); assert.deepEqual(run(g, 60, 15), [1]); assert.deepEqual(run(g, 30, 3), [-1]); assert.equal(g.level, 1);
  assert.deepEqual(run(g, 60, 3600), []); assert.equal(g.level, 1);
});
