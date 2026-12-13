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

test('a climb never goes above High, from any display rate', () => {
  const g = gfx(); assert.deepEqual(run(g, 120, 200), [1]); assert.equal(g.level, 2);
  const low = gfx(0); assert.deepEqual(run(low, 60, 40), [1, 1]); assert.equal(low.level, 2);
});

test('a single second under 55 starts the fifteen again', () => {
  const g = gfx(); run(g, 60, 14); assert.deepEqual(run(g, 54, 1), []); assert.deepEqual(run(g, 60, 14), []); assert.equal(g.level, 1);
  assert.deepEqual(run(g, 60, 1), [1]);
});

test('a slow second also starts the fifteen again', () => {
  const g = gfx(); run(g, 60, 14); run(g, 30, 1); assert.deepEqual(run(g, 60, 14), []); assert.equal(g.level, 1); assert.equal(g.stepped, false);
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

test('fps that swings between smooth and slow settles after one step down: no oscillation', () => {
  const g = gfx(); const steps = []; for (let k = 0; k < 50; k++) steps.push(...run(g, 60, 20), ...run(g, 35, 5));
  assert.deepEqual(steps, [1, -1, -1]); assert.equal(g.level, 0);
});

test('a phone capped at 30 fps steps down and stays, and Low is the floor', () => {
  const g = gfx(); assert.deepEqual(run(g, 30, 600), [-1]); assert.equal(g.level, 0);
});

test('45 to 54 fps holds where it is', () => {
  for (const fps of [42, 45, 54.9]) { const g = gfx(); assert.deepEqual(run(g, fps, 600), []); assert.equal(g.level, 1); }
});

test('seconds that are not fair never climb, but slow ones still step down', () => {
  const g = gfx(); assert.deepEqual(run(g, 60, 100, false), []); assert.equal(g.level, 1);
  run(g, 60, 14); assert.deepEqual(run(g, 60, 1, false), []); assert.deepEqual(run(g, 60, 14), []); assert.equal(g.level, 1);
  assert.deepEqual(run(g, 30, 3, false), [-1]); assert.equal(g.level, 0);
});

test('the calm title draws about 30 fps on any display, and never halves a 30 Hz cap', () => {
  const drawn = hz => { let since = Infinity, n = 0; for (let i = 0; i < hz * 10; i++) { if (drawAttract(since)) { n++; since = 0; } since += 1000 / hz; } return n / 10; };
  assert.equal(drawn(60), 30); assert.equal(drawn(120), 30); assert.equal(drawn(90), 30); assert.equal(drawn(30), 30);
});

test('on a display known to be 60 Hz, three seconds at 48 fps step down; on a 50 Hz one, or one not known, they do not', () => {
  const at = (fps, hz) => { const g = gfx(2); let n = 0; for (let i = 0; i < 3; i++) n += judgeFps(g, fps, true, hz); return n; };
  assert.equal(at(48, 60), -1); assert.equal(at(48, 144), -1); assert.equal(at(48, 50), 0); assert.equal(at(48, 0), 0); assert.equal(at(57, 60), 0);
});

test('a step that bought nothing is the last one given up for a rate over 42', () => {
  const g = gfx(2); let n = 0; for (let i = 0; i < 60; i++) n += judgeFps(g, 48, true, 60); assert.equal(n, -1); assert.equal(g.moot, true);
  n = 0; for (let i = 0; i < 3; i++) n += judgeFps(g, 30, true, 60); assert.equal(n, -1, 'a really slow rate still steps down');
});

test('resolution goes first: High gives up two steps of it before Medium, and Low is drawn as Low is', () => {
  const seen = []; let q = { level: 2, res: 1 }; for (let i = 0; i < 5; i++) { q = stepDown(q); seen.push([q.level, q.res]); }
  assert.deepEqual(seen, [[2, 0.85], [2, 0.72], [1, 0.72], [0, 1], [0, 1]]); assert.deepEqual(stepDown({ level: 1, res: 1 }), { level: 0, res: 1 });
});

test('the display\'s rate is read from three short frames in a row, not from one', () => {
  const f = displayHz(); let hz = 0; for (const g of [0.033, 0.033, 0.033, 0.004, 0.033]) hz = f(g); assert.ok(hz < 45, `${hz}`);
  for (let i = 0; i < 3; i++) hz = f(1 / 60); assert.ok(Math.abs(hz - 60) < 0.5, `${hz}`);
});
