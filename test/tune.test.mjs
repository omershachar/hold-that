// The tuning panel's numbers without its page: what a set of numbers comes to, the presets, the saved sets and the score while watching.
import test from 'node:test';
import assert from 'node:assert/strict';
import { GRAV, LINE, TRIM, PUSH_MAX, GIANT, FOREST, WILDS, DEEPWOOD, STRIKE, TUCK, SHOT, TUNE, createWorld } from '../src/sim/index.js';
import { BOT_FOREST } from '../src/sim/forestbot.js';
import { KNOBS, CARDS, PRESETS, CARD_PRESETS, knobDefaults, fullSet, onlyChanged, sayValue, fall, fallSay, ropeRun, ropeSay, gasSay, hurtFalls, rollSay, swordSay, botSay, tierAt,
  applyPreset, presetOf, readSets, saveSet, dropSet, readLine, knobLine, benchLink, botRow, setTable, newScore, tally, giantBase, giantWrites, giantSay, furyWord,
  DOES, knobPct, knobMarks, knobTicks, dropFor, perchRate, TABLES, tuckSay, coneDeg, cardOn, inForce, knob, ownBattle } from '../src/client/tune.js';

const DEF = knobDefaults({ GRAV, LINE, TRIM, PUSH_MAX, BOT_FOREST, GIANT, STRIKE, TUCK, SHOT, TUNE }), now = (v = {}) => fullSet(v, DEF);

test('the presets: As built is the rules\' own, the others stay inside every range, and a card\'s preset changes that card only', () => {
  assert.deepEqual(applyPreset({ g: 18 }, 'built'), {}); assert.equal(presetOf({}), 'built');
  for (const p of [...PRESETS, ...CARD_PRESETS.bots]) for (const [key, v] of Object.entries(p.vals)) { const k = KNOBS.find(k => k.key === key); assert.ok(k && v >= k.min && v <= k.max, `${p.id}.${key}`); }
  const b = PRESETS.find(p => p.id === 'brutal').vals; assert.ok(b.hurt < b.hurtLegs && b.hurtLegs < b.hurtFull);
  const v = applyPreset({ g: 14, pull: 60 }, 'floaty', 'ropes'); assert.equal(v.g, 14); assert.equal(v.pull, 45); assert.equal(presetOf(v, 'ropes'), 'floaty');
  assert.deepEqual(applyPreset({ botsK: 2, cruise: 30 }, 'condor', 'bots'), { botsK: 0, botsC: 2 });
  assert.deepEqual(onlyChanged(now({ g: 18 }), DEF), { g: 18 });
});

test('My sets: saved by name (a name used again is replaced), read back from storage inside the ranges, deleted; the copied line and link read back', () => {
  let list = saveSet([], ' Heavy ', { g: 14 }); list = saveSet(list, 'Fast', { pull: 60 }); list = saveSet(list, 'Heavy', { g: 16 });
  assert.deepEqual(list.map(s => s.name), ['Heavy', 'Fast']); assert.equal(list[0].vals.g, 16);
  assert.deepEqual(readSets(JSON.stringify([...list, { name: '', vals: {} }, { name: 'x', vals: { g: 99, nope: 1 } }])), [...list, { name: 'x', vals: { g: 20 } }]);
  assert.deepEqual(readSets('not json'), []); assert.deepEqual(dropSet(list, 'Heavy').map(s => s.name), ['Fast']);
  assert.deepEqual(readLine(knobLine({ g: 14, hurtLegs: 25 })), { g: 14, hurtLegs: 25 });
  assert.equal(benchLink('http://x:5174/index.html#old', { g: 14 }), 'http://x:5174/index.html#sandbox=forest&g=14');
});

test('a bot number moves all three levels by the same step, inside its range, and is written where a number already is', () => {
  const k = KNOBS.find(k => k.key === 'commit'); assert.deepEqual(botRow(k, 1, [0.5, 0.9, 1]), [0.6, 1, 1]);
  const t = { BOT_FOREST: { cruise: [20, 24, 26] } }; assert.equal(setTable(t, 'BOT_FOREST.cruise.1', 30), 24); assert.equal(t.BOT_FOREST.cruise[1], 30); assert.equal(setTable(t, 'BOT_FOREST.cruise', 3), undefined);
});

test('a giant knob spreads over the numbers it stands for, and a world built with the counts doubled has twice the giants', () => {
  const b = giantBase(GIANT, { FOREST: FOREST.giants, WILDS: WILDS.giants, DEEPWOOD: DEEPWOOD.giants }), w = Object.fromEntries(giantWrites('sprint', 30, b));
  assert.equal(w['GIANT.mad.run.1.1'], 30); assert.equal(w['GIANT.mad.run.1.0'], 36); assert.equal(w['GIANT.mad.run.2.1'], 38);
  assert.deepEqual(giantWrites('hold', 1.5, b), [['GIANT.hold', 2], ['GIANT.mad.hold.1', 1.5], ['GIANT.mad.hold.2', 1.25]]);
  const T = { GIANT, FOREST, WILDS, DEEPWOOD }, before = createWorld({ battle: 'duel', seats: [0], map: 'forest' }).giants.length;
  for (const [p, v] of giantWrites('count', 2, b)) setTable(T, p, v);
  try { assert.equal(createWorld({ battle: 'duel', seats: [0], map: 'forest' }).giants.length, 2 * before); } finally { for (const [p, v] of giantWrites('count', 1, b)) setTable(T, p, v); }
  assert.equal(FOREST.giants, b.counts.FOREST, 'put back');
});

test('where the numbers are used: in a weightless battle of your own the shield\'s knobs change TUCK and a sword knob changes nothing; with gravity both apply; online neither', () => {
  const vals = { shotKick: 5, tuckCone: 0.7, limb: 20, g: 9 };
  // what the panel does with the set in force: every knob of a table written by its path
  const write = where => { const t = { TUCK: { ...TUCK }, SHOT: { ...SHOT }, STRIKE: { ...STRIKE }, GRAV: { ...GRAV } }, v = inForce(vals, DEF, where); for (const key of ['shotKick', 'tuckCone', 'limb']) setTable(t, knob(key).at, v[key]); return { t, v }; };
  const float = write({ own: true, gravity: false }); assert.equal(float.t.SHOT.kick, 5); assert.equal(float.t.TUCK.cone, 0.7); assert.equal(float.t.STRIKE.limb, STRIKE.limb); assert.equal(float.v.g, DEF.g);
  const forest = write({ own: true, gravity: true }); assert.equal(forest.t.SHOT.kick, 5); assert.equal(forest.t.STRIKE.limb, 20); assert.equal(forest.v.g, 9); assert.deepEqual(forest.v, now(vals), 'with gravity it is the whole set, as before');
  for (const gravity of [true, false]) { const online = write({ own: false, gravity }); assert.deepEqual(online.v, DEF); assert.equal(online.t.SHOT.kick, SHOT.kick); }
  assert.equal(cardOn('tuck', { own: true, gravity: false }), true); assert.equal(cardOn('swords', { own: true, gravity: false }), false); assert.equal(cardOn('tuck', { own: false, gravity: true }), false); assert.equal(cardOn('tuck', null), false);
  for (const c of CARDS) assert.equal(cardOn(c.id, { own: true, gravity: true }), true, c.id);
  // a lesson (the first flight, the full training) is not a battle of your own, so nothing is tuned in it; practice in the same room is
  assert.equal(ownBattle({ training: true, practice: false }), false); assert.equal(ownBattle({ training: true, practice: true }), true); assert.equal(ownBattle({}), true);
  assert.equal(ownBattle({ online: true }), false); assert.equal(ownBattle({ attract: true }), false); assert.equal(ownBattle(null), false);
});
