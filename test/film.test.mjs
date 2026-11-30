import { test } from 'node:test';
import assert from 'node:assert/strict';
import { planCuts, parseShots } from '../tools/film-plan.mjs';

const to = 20 * 60;
const gaps = plan => plan.map((c, i) => (plan[i + 1] ? plan[i + 1].tick : to) - c.tick);

test('a film cuts just before a cut, a giant falling and a big impact, to the shot each reads best in, following who did it', () => {
  const events = [{ tick: 300, type: 'cut', id: 1, by: 0 }, { tick: 700, type: 'giantDown', by: 1 }, { tick: 1000, type: 'impact', id: 0, tier: 'full' }];
  const plan = planCuts(events, { to });
  assert.deepEqual(plan.map(c => [c.tick, c.shot, c.who]), [[0, 'chase', null], [270, 'orbit', 0], [670, 'wide', 1], [970, 'chase', 0]]);
});

test('no shot of a film is shorter than two seconds, however close together the events come', () => {
  const events = Array.from({ length: 40 }, (_, i) => ({ tick: 100 + i * 25, type: i % 2 ? 'cut' : 'clash', id: 0, by: 1, a: 1 }));
  const plan = planCuts(events, { to });
  assert.ok(plan.length > 2);
  for (const g of gaps(plan)) assert.ok(g >= 120, `a shot of ${g} ticks`);
});

test('a rope catching a star is a weak reason to cut, and a long while with nothing cuts to the next shot in turn', () => {
  const ropes = Array.from({ length: 60 }, (_, i) => ({ tick: 20 + i * 20, type: 'line', id: i % 2, body: -1 }));
  for (const g of gaps(planCuts(ropes, { to })).slice(0, -1)) assert.ok(g >= 4 * 60 - 30, `a shot of ${g} ticks on ropes alone`);
  const quiet = planCuts([], { to });
  assert.deepEqual(quiet.map(c => c.shot), ['chase', 'orbit', 'wide', 'fp']);
  for (const g of gaps(quiet)) assert.ok(g >= 120 && g <= 360 + 120);
});

test('a plain list of shots shares the film equally in order, and a followed number is followed throughout', () => {
  const plan = planCuts([{ tick: 300, type: 'cut', id: 1, by: 0 }], { to, ...parseShots('wide,fp'), follow: 3 });
  assert.deepEqual(plan.map(c => [c.tick, c.shot, c.who]), [[0, 'wide', 3], [600, 'fp', 3]]);
  for (const c of planCuts([{ tick: 300, type: 'cut', id: 1, by: 0 }], { to, follow: 3 })) assert.equal(c.who, 3);
  assert.throws(() => parseShots('wide,drone'), /no such shot: drone/);
});
