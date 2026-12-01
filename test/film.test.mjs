import { test } from 'node:test';
import assert from 'node:assert/strict';
import { planCuts, parseShots } from '../tools/film-plan.mjs';

const to = 20 * 60;
const gaps = plan => plan.map((c, i) => (plan[i + 1] ? plan[i + 1].tick : to) - c.tick);

test('a film cuts just before a cut, a giant falling and a big impact, to the shot each reads best in, following who did it', () => {
  const events = [{ tick: 300, type: 'cut', id: 1, by: 0 }, { tick: 700, type: 'giantDown', by: 1, giant: 0 }, { tick: 1000, type: 'impact', id: 0, tier: 'full' }];
  const plan = planCuts(events, { to });
  assert.deepEqual(plan.map(c => [c.tick, c.shot, c.who]), [[0, 'chase', null], [270, 'two', 0], [670, 'wide', 1], [970, 'chase', 0]]);
  assert.equal(plan[1].with, 1, 'the two-shot frames the one who was cut too');
});

test('no shot of a film is shorter than two seconds, however close together the events come', () => {
  const events = Array.from({ length: 40 }, (_, i) => ({ tick: 100 + i * 25, type: i % 2 ? 'cut' : 'clash', id: 0, by: 1, a: 1, b: 0 }));
  const plan = planCuts(events, { to });
  assert.ok(plan.length > 2);
  for (const g of gaps(plan)) assert.ok(g >= 120, `a shot of ${g} ticks`);
});

test('a rope catching a star is a weak reason to cut, and a long while with nothing cuts to the next shot in turn', () => {
  const ropes = Array.from({ length: 60 }, (_, i) => ({ tick: 20 + i * 20, type: 'line', id: i % 2, body: -1 }));
  for (const g of gaps(planCuts(ropes, { to })).slice(0, -1)) assert.ok(g >= 4 * 60 - 30, `a shot of ${g} ticks on ropes alone`);
  const quiet = planCuts([], { to });
  assert.deepEqual(quiet.map(c => c.shot), ['chase', 'two', 'wide', 'fp']);
  for (const g of gaps(quiet)) assert.ok(g >= 120 && g <= 360 + 120);
});

test('a giant screaming, leaping or felling a tree cuts to the giant camera on that giant, and its eating to its face', () => {
  const plan = planCuts([{ tick: 200, type: 'giantScream', giant: 1 }, { tick: 500, type: 'giantLeap', phase: 'up', giant: 0, id: 3 }, { tick: 800, type: 'treeFall', by: 2 }], { to });
  assert.deepEqual(plan.slice(1).map(c => [c.tick, c.shot, c.giant]), [[170, 'giant', 1], [470, 'giant', 0], [770, 'giant', 2]]);
  assert.equal(plan[2].who, 3, 'the leap is filmed with the one it leaps at');
  const eat = planCuts([{ tick: 600, type: 'giantGrab', giant: 0, id: 2 }, { tick: 660, type: 'giantEat', giant: 0, victim: 2 }, { tick: 720, type: 'giantEat', giant: 0, victim: 2 }, { tick: 780, type: 'giantEat', giant: 0, victim: 2 }], { to });
  const face = eat.find(c => c.shot === 'face');
  assert.ok(face && face.giant === 0 && face.who === 2, 'the eating is filmed close on the face, though the grab cut came only a second before it');
});

test('a big event holds its shot against lesser events, and nothing cuts in the middle of a bite', () => {
  const held = planCuts([{ tick: 300, type: 'treeFall', by: 0 }, { tick: 450, type: 'cut', id: 1, by: 0 }, { tick: 700, type: 'cut', id: 1, by: 0 }], { to });
  assert.deepEqual(held.slice(0, 3).map(c => c.tick), [0, 270, 670],'the cut 2.5 s into the felling is not filmed; the one 7 s in is');
  // a busy hunt: everything at once, and bites among it
  const kinds = [{ type: 'clash', a: 0, b: 1 }, { type: 'giantScream', giant: 1 }, { type: 'cut', id: 1, by: 0 }, { type: 'giantLeap', phase: 'up', giant: 1, id: 0 }, { type: 'impact', id: 0, tier: 'full' }];
  const events = Array.from({ length: 70 }, (_, i) => ({ tick: 30 + i * 17, ...kinds[i % kinds.length] }));
  for (const t of [250, 310, 370, 820, 880]) events.push({ tick: t, type: 'giantEat', giant: 0, victim: 2 });
  const plan = planCuts(events, { to });
  for (const g of gaps(plan)) assert.ok(g >= 120, `a shot of ${g} ticks`);
  for (const c of plan) for (const t of [250, 310, 370, 820, 880]) assert.ok(!(c.tick > t - 18 && c.tick < t + 30), `a cut at ${c.tick} in the bite at ${t}`);
});

test('a film that starts just before a giant sniffs opens on the giant rather than cutting to it a moment in', () => {
  const plan = planCuts([{ tick: 60, type: 'giantSniff', phase: 'down', giant: 4 }], { to });
  assert.deepEqual([plan[0].tick, plan[0].shot, plan[0].giant], [0, 'giant', 4]);
  assert.ok(plan.every((c, i) => i === 0 || c.tick >= 120));
});

test('a plain list of shots shares the film equally in order, and a followed number is followed throughout', () => {
  const plan = planCuts([{ tick: 300, type: 'cut', id: 1, by: 0 }], { to, ...parseShots('wide,fp'), follow: 3 });
  assert.deepEqual(plan.map(c => [c.tick, c.shot, c.who]), [[0, 'wide', 3], [600, 'fp', 3]]);
  for (const c of planCuts([{ tick: 300, type: 'cut', id: 1, by: 0 }], { to, follow: 3 })) assert.equal(c.who, 3);
  assert.throws(() => parseShots('wide,drone'), /no such shot: drone/);
});
