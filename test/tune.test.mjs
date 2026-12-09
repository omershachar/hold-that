// The tuning panel's numbers without its page: what a set of numbers comes to, the presets, the saved sets and the score while watching.
import test from 'node:test';
import assert from 'node:assert/strict';
import { GRAV, LINE, TRIM, PUSH_MAX, GIANT, FOREST, WILDS, DEEPWOOD, STRIKE, TUCK, TUNE, createWorld } from '../src/sim/index.js';
import { BOT_FOREST } from '../src/sim/forestbot.js';
import { KNOBS, CARDS, PRESETS, CARD_PRESETS, knobDefaults, fullSet, onlyChanged, sayValue, fall, fallSay, ropeRun, ropeSay, gasSay, hurtFalls, rollSay, swordSay, botSay, tierAt,
  applyPreset, presetOf, readSets, saveSet, dropSet, readLine, knobLine, benchLink, botRow, setTable, newScore, tally, giantBase, giantWrites, giantSay, furyWord,
  DOES, knobPct, knobMarks, knobTicks, dropFor, perchRate, TABLES, tuckSay, coneDeg, cardOn, inForce, knob, ownBattle } from '../src/client/tune.js';

const DEF = knobDefaults({ GRAV, LINE, TRIM, PUSH_MAX, BOT_FOREST, GIANT, STRIKE, TUCK, TUNE }), now = (v = {}) => fullSet(v, DEF);

test('every card has numbers, every number says itself in a player\'s words, and the bots start at the middle level', () => {
  for (const c of CARDS) assert.ok(KNOBS.some(k => k.card === c.id), c.id);
  assert.equal(sayValue('g', DEF.g * 1.5, DEF.g), '1.5x as built'); assert.equal(sayValue('stagger', 30, DEF.stagger), '0.5 s'); assert.equal(sayValue('rollKeep', 0.85), '85%'); assert.equal(sayValue('botsK', 2), 'Hard'); assert.equal(sayValue('rope', 45), '45 m');
  assert.equal(DEF.botsK, 1); assert.equal(DEF.cruise, BOT_FOREST.cruise[1]);
  for (const k of KNOBS) assert.ok(!/ticks|m\/s²|GRAV|\b[a-z]+[A-Z]/.test(k.label), `${k.key}: "${k.label}" is in plain words`);
});

test('a fall: 20 m under the rules\' gravity (14) takes 1.7 s and lands at 24 m/s, just short of a stagger; a heavier world makes the same fall hurt', () => {
  const f = fall(20, DEF.g); assert.equal(f.t.toFixed(1), '1.7'); assert.equal(f.v.toFixed(0), '24');
  assert.match(fallSay(now()).text, /^A 20 m fall takes 1\.7 s and lands at 24 m\/s: Safe\. A full jump rises 4\.3 m\.$/);
  assert.equal(tierAt((DEF.hurtLegs + DEF.hurt) / 2, now()), 1, 'between the stagger and the legs marks'); assert.equal(fallSay(now({ g: 20 })).tier, 1);
  assert.equal(fall(1000, 9.81, 60).v, 60, 'no faster than the terminal speed');
  assert.deepEqual(hurtFalls(now()).map(f => f.tier), [0, 1, 2]);
});

test('a rope: from standing to its top speed in a second or two, sooner with a harder pull, never with no power to get there', () => {
  const r = ropeRun(now()), hard = ropeRun(now({ pull: 80, power: 3000, pullMost: 100 }));
  assert.ok(r.reached && r.t > 0.5 && r.t < 4, r.t); assert.ok(hard.t < r.t);
  assert.equal(ropeRun(now({ soft: 60, hard: 40 })).reached, false);
  assert.match(ropeSay(now()).text, /^From standing to 55 m\/s in \d\.\d s; a rope reaches 60 m/);
  assert.match(gasSay(now()).text, /^A full tank pulls for 11\.5 s\. On the ground it is full again after 1\.5 s; on a perch \(a trunk, a bough, a roof\) about 3x faster, 0\.5 s/);
  assert.match(rollSay(now()).text, /window of 0\.33 s/); assert.match(swordSay(now()).text, /^The sword is 7\.5 m, 3\.6 times your height\. A cut bites from 10 m\/s and puts a foe down from 32 m\/s, coming in at 13 m\/s or more\./);
  assert.match(botSay(now({ botsK: 2, botsC: 0 })).text, /^Kestrel: hard, Condor: easy, Kestrel stronger/);
});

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

test('the score while watching: a hit and a down count for the side that made them, a fall for the side that fell', () => {
  const side = id => id < 4 ? 0 : 1, sc = newScore();
  for (const e of [{ type: 'freeze', id: 5, by: 1 }, { type: 'out', id: 5, by: 1, full: true }, { type: 'out', id: 2, by: -1, full: true }, { type: 'freeze', id: 2, by: 2 }, { type: 'impact', id: 3 }]) tally(sc, e, side);
  assert.deepEqual(sc, [{ hits: 1, downs: 1, fell: 1 }, { hits: 0, downs: 0, fell: 0 }]);
});

test('the giants\' card: fury in a word, a 15 m giant\'s run, reach and hold for a player, and the stand-again slider gone', () => {
  const b = giantBase(GIANT, { FOREST: FOREST.giants, WILDS: WILDS.giants, DEEPWOOD: DEEPWOOD.giants });
  assert.deepEqual({ fury: DEF.fury, sprint: DEF.sprint, hold: DEF.hold, reach: DEF.reach, count: DEF.count }, { fury: GIANT.fury, sprint: GIANT.mad.run[1][1], hold: GIANT.mad.hold[1], reach: 1, count: 1 });
  assert.deepEqual([0, 1, 2].map(furyWord), ['calm', 'hungry', 'nightmare']); assert.equal(sayValue('fury', 2), '2 · nightmare');
  assert.match(giantSay(now(), b).text, /^Hungry: .* A 15 m giant runs 40 m in 2\.7 s, sees you from 120 m, reaches 10 m and eats you after 3\.0 s in its hand; it tears down a tree every 15 s at most\. Next battle: 5 in the forest, 16 in the wilds, 30 in the deepwood\.$/);
  assert.match(giantSay(now({ fury: 0 }), b).text, /^Calm: .* walks 40 m in 8\.9 s, .* puts you down after 4\.0 s in its hand\. Next/);
  assert.ok(giantSay(now({ fury: 2 }), b).run > giantSay(now(), b).run, 'a nightmare runs faster');
  assert.ok(!KNOBS.some(k => k.key === 'giantBack'), 'giants no longer stand again');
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

test('the tank\'s words: a perch fills it about three times as fast as the ground, by GRAV.perch where the rules have one, else by the ratio it was built with', () => {
  const v = now({ gas: 9, refill: 3 });
  assert.equal(gasSay(v, 9).text, 'A full tank pulls for 9 s. On the ground it is full again after 3.0 s; on a perch (a trunk, a bough, a roof) about 3x faster, 1.0 s.');
  assert.equal(gasSay(v).up, 1); assert.equal(perchRate(v, 6), 6); assert.match(gasSay(v, 6).text, /about 2x faster, 1\.5 s\.$/);
});

test('the pictures: every knob says what it does, sits on its scale, and a speed is measured against walking, a giant and a rope\'s top speed', () => {
  for (const k of KNOBS) if (!k.at.startsWith('bots.')) assert.ok(DOES[k.key], k.key);
  const walk = KNOBS.find(k => k.key === 'walk'), soft = KNOBS.find(k => k.key === 'soft');
  assert.equal(knobPct(walk, walk.min), 0); assert.equal(knobPct(walk, walk.max), 100); assert.equal(knobPct(walk, 99), 100);
  assert.deepEqual(knobMarks(walk, now()).map(m => m.label.split(' ')[0]), ['giant'].filter(() => DEF.sprint <= walk.max));
  assert.ok(!knobMarks(soft, now()).some(m => m.label.startsWith('rope top')), 'not itself');
  const gas = knobTicks(KNOBS.find(k => k.key === 'gas')); assert.ok(gas.length >= 5 && gas.length <= 12 && gas.every(t => t.at >= 0 && t.at <= 100));
  assert.ok(Math.abs(dropFor(DEF.hurt, 9.81) - DEF.hurt ** 2 / 19.62) < 1e-9); assert.equal(dropFor(60, 9.81), Infinity);
});

test('the tuck shield: every number of TUCK is a knob that starts at the rules\' own, the cone is said as its angle, and a knob writes the table', () => {
  assert.ok(TABLES.includes('TUCK'));
  for (const f of Object.keys(TUCK)) { const k = KNOBS.find(k => k.at === 'TUCK.' + f); assert.ok(k, f); assert.equal(k.card, 'tuck'); assert.equal(DEF[k.key], TUCK[f]); assert.ok(TUCK[f] >= k.min && TUCK[f] <= k.max, `${f} is inside its range`); }
  assert.equal(sayValue('tuckCone', TUCK.cone), '28°'); assert.equal(sayValue('tuckCone', 0.5), '60°'); assert.equal(coneDeg(1), 0); assert.equal(sayValue('tuckMg', 0.3), '30%'); assert.equal(sayValue('tuckShove', 1), '1 m/s');
  const s = tuckSay(now()); assert.match(s.text, /within 28° of the line/); assert.match(s.text, /shoves you back at 1 m\/s, a machine gun's at 0\.3 m\/s/); assert.match(s.text, /30% of how far off/);
  assert.ok(tuckSay(now({ tuckCone: 0.7 })).deg > s.deg, 'a lower number covers more'); assert.equal(tuckSay(now({ tuckShove: 4, tuckMg: 0.5 })).mg, 2);
  const t = { TUCK: { ...TUCK } }; assert.equal(setTable(t, 'TUCK.shove', 2.5), TUCK.shove); assert.equal(t.TUCK.shove, 2.5); assert.equal(setTable(t, 'TUCK.nothing', 1), undefined);
  assert.deepEqual(applyPreset({ tuckShove: 3, g: 9 }, 'built', 'tuck'), { g: 9 }, 'the card\'s own Reset puts only its numbers back');
});

test('where the numbers are used: in a weightless battle of your own the shield\'s knobs change TUCK and a sword knob changes nothing; with gravity both apply; online neither', () => {
  const vals = { tuckShove: 3, tuckCone: 0.7, limb: 20, g: 9 };
  // what the panel does with the set in force: every knob of a table written by its path
  const write = where => { const t = { TUCK: { ...TUCK }, STRIKE: { ...STRIKE }, GRAV: { ...GRAV } }, v = inForce(vals, DEF, where); for (const key of ['tuckShove', 'tuckCone', 'limb']) setTable(t, knob(key).at, v[key]); return { t, v }; };
  const float = write({ own: true, gravity: false }); assert.equal(float.t.TUCK.shove, 3); assert.equal(float.t.TUCK.cone, 0.7); assert.equal(float.t.STRIKE.limb, STRIKE.limb); assert.equal(float.v.g, DEF.g);
  const forest = write({ own: true, gravity: true }); assert.equal(forest.t.TUCK.shove, 3); assert.equal(forest.t.STRIKE.limb, 20); assert.equal(forest.v.g, 9); assert.deepEqual(forest.v, now(vals), 'with gravity it is the whole set, as before');
  for (const gravity of [true, false]) { const online = write({ own: false, gravity }); assert.deepEqual(online.v, DEF); assert.equal(online.t.TUCK.shove, TUCK.shove); }
  assert.equal(cardOn('tuck', { own: true, gravity: false }), true); assert.equal(cardOn('swords', { own: true, gravity: false }), false); assert.equal(cardOn('tuck', { own: false, gravity: true }), false); assert.equal(cardOn('tuck', null), false);
  for (const c of CARDS) assert.equal(cardOn(c.id, { own: true, gravity: true }), true, c.id);
  // a lesson (the first flight, the full training) is not a battle of your own, so nothing is tuned in it; practice in the same room is
  assert.equal(ownBattle({ training: true, practice: false }), false); assert.equal(ownBattle({ training: true, practice: true }), true); assert.equal(ownBattle({}), true);
  assert.equal(ownBattle({ online: true }), false); assert.equal(ownBattle({ attract: true }), false); assert.equal(ownBattle(null), false);
});

test('the two clash rules of #108 are on the swords card, off at the rules\' own 0, said in seconds, and a knob writes TUNE', () => {
  for (const f of ['clashWindow', 'cutWindup']) { const k = knob(f); assert.equal(k.card, 'swords'); assert.equal(k.at, 'TUNE.' + f); assert.ok(!k.more, 'shown, not folded'); assert.deepEqual([k.min, k.max, k.step], [0, 15, 1]); assert.equal(DEF[f], TUNE[f]); assert.equal(DEF[f], 0); }
  assert.ok(TABLES.includes('TUNE')); assert.equal(sayValue('clashWindow', 6), '0.1 s'); assert.equal(sayValue('cutWindup', 0), 'Off');
  assert.doesNotMatch(swordSay(now()).text, /clash/); assert.match(swordSay(now({ clashWindow: 6, cutWindup: 3 })).text, /Two cuts 0\.1 s apart clash\. A cut lands 0\.05 s after the swing\.$/);
  const t = { TUNE: { ...TUNE } }; assert.equal(setTable(t, 'TUNE.clashWindow', 6), 0); assert.equal(t.TUNE.clashWindow, 6); assert.equal(TUNE.clashWindow, 0, 'the rules\' own untouched');
});
