// The debrief (src/client/debrief.js): what a battle was for one soldier, counted from the rules' own events, and the read of it against the battles before.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createWorld, step, drainEvents } from '../src/sim/index.js';
import { makeTally, tally, forget, summarize, standing, remember, insights, tiles, DEBRIEF } from '../src/client/debrief.js';

const side = id => id % 2, ev = (type, o) => ({ type, ...o });
const battle = (list, me = 0) => { const T = makeTally(); for (const [t, events] of list) tally(T, events, t, side, me); return T; };

test('shots, hits by part, blade hits, freezes and outs are counted for the one who did them, and a hit on your own side counts for nothing', () => {
  const T = battle([[10, [ev('shot', { id: 0, hit: 1, part: 'head' }), ev('shot', { id: 0, hit: -1 }), ev('shot', { id: 0, hit: 2, part: 'torso' }), ev('shot', { id: 0, hit: 3, part: 'legs', absorbed: true })]],
    [20, [ev('cut', { id: 3, by: 0, part: 'torso', froze: true }), ev('out', { id: 3, by: 0, full: true })]], [50, [ev('shot', { id: 1, hit: 0, part: 'head' }), ev('out', { id: 0, by: 1, full: true })]]]);
  const s = summarize(T, [0], 120, 'loss');
  assert.deepEqual([s.shots, s.hits, s.absorbed, s.head, s.knife, s.kills, s.outs, s.killAt, s.outAt, s.outBy, s.weapons], [4, 1, 1, 1, 1, 1, 1, [20], [50], ['gun'], { blade: 1 }]);
  assert.equal(s.acc, 0.5, 'a shot a shield stopped still hit'); assert.equal(s.headRate, 0.5); assert.equal(summarize(T, [1], 120).kills, 1);
});
test('a pilot who takes over another suit has every suit he was in counted as his, and the longest run is broken by his own out', () => {
  const T = makeTally(); tally(T, [ev('out', { id: 3, by: 0 }), ev('out', { id: 5, by: 0 })], 5, side, 0); tally(T, [ev('out', { id: 0, by: 1 })], 6, side, 0); tally(T, [ev('out', { id: 7, by: 2 })], 9, side, 2);
  const s = summarize(T, [...T.mine], 60); assert.equal(s.kills, 3); assert.equal(s.outs, 1); assert.equal(s.streak, 2);
  const t = makeTally(); tally(t, [ev('shot', { id: 2, hit: 1, part: 'head' }), ev('out', { id: 1, by: 2 })], 5, side, -1); tally(t, [ev('shot', { id: 2, hit: 3, part: 'torso' }), ev('out', { id: 3, by: 2 })], 9, side, 2);
  const m = summarize(t, ['me'], 20); assert.deepEqual([m.shots, m.kills, m.head, m.killAt], [1, 1, 0, [9]], 'what the suit did as a bot before he took it is not his'); assert.equal(summarize(t, [2], 20).kills, 2);
});
test('the usual is the mean of the battles before, the best their highest, and only the last few are remembered', () => {
  let past = []; for (let i = 0; i < DEBRIEF.keep + 5; i++) past = remember(past, { kills: i, outs: 1, acc: i % 2 ? 0.5 : null, result: i % 3 ? 'win' : 'loss' });
  assert.equal(past.length, DEBRIEF.keep); const st = standing(past.slice(-4)); assert.equal(st.avg.kills, (DEBRIEF.keep + 1 + DEBRIEF.keep + 2 + DEBRIEF.keep + 3 + DEBRIEF.keep + 4) / 4); assert.equal(st.avg.acc, 0.5); assert.equal(st.best.kills, DEBRIEF.keep + 4);
});
test('the read says what went well and what to work on, against the usual, and a first battle says there is nothing to compare with yet', () => {
  const now = { time: 180, shots: 40, hits: 6, acc: 0.15, head: 0, headRate: 0, limbs: 5, absorbed: 0, knife: 0, throws: 0, thrown: 0, kills: 6, outs: 4, killAt: [20, 40, 60, 80, 100, 120], outAt: [10, 90, 130, 170], outBy: [], streak: 3, weapons: {}, perMin: 2 };
  const past = [{ kills: 3, outs: 1, acc: 0.35, streak: 2 }, { kills: 2, outs: 1, acc: 0.3, streak: 1 }], lines = insights(now, standing(past), { blade: true });
  assert.ok(lines.length <= 3 && lines.some(l => l.tone === 'good') && lines.some(l => l.tone === 'bad'), JSON.stringify(lines)); assert.ok(lines.some(l => /your most/.test(l.text)));
  const fresh = insights(now, standing([]), { blade: true }); assert.ok(fresh.some(l => /first battle of this kind/i.test(l.text)), JSON.stringify(fresh)); assert.ok(fresh.some(l => /arms and legs/.test(l.text)));
  for (const l of [...lines, ...fresh]) assert.ok(l.text.length <= 110 && !/undefined|NaN|null/.test(l.text), l.text);
  const t = tiles(now, standing(past), { blade: true }); assert.deepEqual(t.map(x => x.id), ['kills', 'outs', 'acc', 'head', 'knife']); assert.equal(t[1].usual, 1); assert.equal(t[1].better, 'down');
});
test('two bots in a forest duel: the debrief of either is counted from the rules\' events alone, and what one froze the other was', () => {
  // (seed 7 since the bots time their press on the release's curve: seed 4's duel then had no swing land)
  const w = createWorld({ map: 'forest', battle: 'duel', seats: [], seed: 7, giants: false }), T = makeTally(), sideOf = id => w.soldiers[id].army.side;
  for (let i = 0; i < 60 * 90 && !w.result; i++) { step(w); const e = drainEvents(w); if (e.length) tally(T, e, w.time, sideOf); }
  const [a, b] = w.soldiers.map(s => summarize(T, [s.id], w.time)); assert.ok(a.shots + b.shots + a.knife + b.knife > 0, 'they fought');
  const [A, B] = w.soldiers; assert.equal(a.kills, T.by.get(B.id).outs.filter(o => o.by === A.id).length); assert.equal(b.kills, T.by.get(A.id).outs.filter(o => o.by === B.id).length);
});

test('after time runs back the counts forget what was undone, by the tick rule the feed uses', () => {
  const T = makeTally(), whole = makeTally();
  const early = [ev('shot', { id: 2, hit: 1, part: 'head' }), ev('out', { id: 1, by: 2 })], mid = [ev('shot', { id: 2, hit: 3, part: 'torso' }), ev('throw', { id: 2 }), ev('out', { id: 3, by: 2 })], late = [ev('cut', { by: 2, id: 1, part: 'arms' }), ev('out', { id: 0, by: 1 })];
  tally(T, early, 5, side, 2, 300); tally(T, mid, 9, side, 2, 540); tally(T, late, 12, side, 2, 720);
  tally(whole, early, 5, side, 2, 300); tally(whole, mid, 9, side, 2, 540);
  forget(T, 540, side); // a batch at the tick he stops at stays: only what came after goes
  const same = (a, b) => assert.deepEqual(summarize(a, [2, 0, 'me'], 9), summarize(b, [2, 0, 'me'], 9));
  same(T, whole); assert.equal(T.time, 9); assert.equal(T.log.length, 2);
  forget(T, 300, side); assert.equal(summarize(T, ['me'], 5).kills, 1, 'the second battle-second went too'); assert.equal(summarize(T, ['me'], 5).throws, 0);
  forget(T, 0, side); assert.deepEqual(summarize(T, [0, 1, 2, 3, 'me'], 0).shots, 0); assert.equal(summarize(T, [0, 1, 2, 3, 'me'], 0).kills, 0);
  const none = makeTally(); tally(none, early, 5, side, 2); forget(none, 1, side); assert.equal(summarize(none, ['me'], 5).kills, 1, 'a batch counted with no tick is not on the log and stays');
});
