// The giants' game keeps its own choices: what the first visit starts, what a saved pick is read back as, and what a pick builds.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { GIANTS_FIRST, GIANTS_FIGHTS, giantsPick, giantsFight, withFight, giantsHasBots, giantsPlan, giantsBestKey, giantsLevel, menuOnDeath, tuneKept, tuneBack, migrateBests } from '../src/client/giantsgame.js';
import { fieldBestKey } from '../src/client/field.js';
import { createWorld } from '../src/sim/index.js';

test('the first visit is the forest, alone, with every giant at Nightmare, and it builds a world with one suit and the giants', () => {
  const p = giantsPick(null); assert.deepEqual(p, GIANTS_FIRST); assert.equal(giantsFight(p), 'alone'); assert.equal(p.map, 'forest'); assert.equal(p.fury, 2);
  const { battle, opts, tune } = giantsPlan(p); assert.equal(tune.fury, 2); assert.equal(opts.giantsGame, true);
  const w = createWorld({ battle, seats: [0], arms: 'guns', lines: false, ...opts });
  assert.equal(w.soldiers.length, 1, 'nobody beside you'); assert.equal(opts.ambush, true); assert.equal(w.ambush, true, 'the giants start round you, hunting'); assert.ok(w.giants.length > 0 && w.gravity > 0 && w.map === 'forest'); assert.ok(w.twin && w.lines);
});

test('a saved pick comes back as it was saved, and rubbish comes back as choices the menu offers', () => {
  const saved = { map: 'wilds', mode: 'duel', alone: false, fury: 0, giants: false, bots: 2 }; assert.deepEqual(giantsPick(saved), saved);
  assert.deepEqual(giantsPick({ map: 'moon', mode: 'duel', alone: true, fury: 9 }), { map: 'forest', mode: 'duel', alone: false, fury: 1, giants: true, bots: 1 }, 'alone is only ever a hunt');
});

test('every fight on the menu can be picked and read back, and only Alone has no bots and a side of one', () => {
  for (const f of GIANTS_FIGHTS) { const p = withFight(GIANTS_FIRST, f); assert.equal(giantsFight(p), f); assert.equal(giantsHasBots(p), f !== 'alone'); assert.equal(giantsPlan(p).opts.team === 1, f === 'alone' || f === 'duel', f); assert.equal(giantsPlan(p).opts.ambush, f === 'alone' ? true : undefined, `${f}: only Alone is an ambush`); }
  assert.notEqual(giantsBestKey(withFight(GIANTS_FIRST, 'alone')), giantsBestKey(withFight(GIANTS_FIRST, 'hunt')), 'alone keeps its own best');
});

test('the bots play the level the menu shows, whatever the weightless game is set to, and Alone is played and scored at the middle one', () => {
  for (const bots of [0, 1, 2]) { const p = giantsPick({ ...GIANTS_FIRST, mode: 'duel', alone: false, bots }), { battle, opts } = giantsPlan(p); assert.equal(giantsLevel(p), bots);
    const w = createWorld({ battle, seats: [0], diff: 2 - bots, ...opts }); assert.equal(w.diffIdx, bots, 'the world is built at the pick\'s level, over any other'); }
  assert.equal(giantsLevel({ ...GIANTS_FIRST, bots: 2 }), 1); assert.equal(giantsPlan({ ...GIANTS_FIRST, bots: 2 }).opts.diff, 1);
});

test('what a giants\' fight writes into the tuning is put back as it was when the game ends', () => {
  const tune = giantsPlan({ ...GIANTS_FIRST, mode: 'tdm', alone: false, fury: 2, bots: 2 }).tune;
  for (const before of [{}, { fury: 0, g: 12 }, { botsC: 0, count: 2 }]) { const kept = tuneKept(before, tune), during = { ...before, ...tune, hurt: 20 };
    assert.deepEqual(tuneBack(during, kept), { ...before, hurt: 20 }, 'the fury and the levels as before; a slider moved meanwhile stays'); }
  assert.equal('fury' in tuneBack({ fury: 2 }, tuneKept({}, tune)), false, 'nothing was set: nothing is left set');
});

test('the menu comes up by itself on a death only in a hunt', () => {
  for (const f of GIANTS_FIGHTS) assert.equal(menuOnDeath(giantsPlan(withFight(GIANTS_FIRST, f)).battle), f === 'alone' || f === 'hunt', f);
});

test('bests saved under the old key come into the giants\' game once, copied, and never over a better one', () => {
  const a = { score: 7000, rank: 'B' }, b = { score: 4000, rank: 'C' }, c = { score: 9000, rank: 'A' };
  const old = { duel: { score: 1 }, [fieldBestKey('hunt', 'forest')]: a, [fieldBestKey('duel', 'wilds', false)]: b, [fieldBestKey('tdm', 'deepwood')]: b }, was = JSON.stringify(old);
  const now = migrateBests(old, { 'giants:tdm:deepwood': c, 'giants:alone:forest': a });
  assert.deepEqual(now, { 'giants:hunt:forest': a, 'giants:duel:wilds:nogiants': b, 'giants:tdm:deepwood': c, 'giants:alone:forest': a }); assert.equal(JSON.stringify(old), was, 'the old ones stay');
  assert.equal(now['giants:hunt:forest'], now[giantsBestKey({ ...GIANTS_FIRST, alone: false })] ); assert.deepEqual(migrateBests(null, undefined), {}); assert.deepEqual(migrateBests(old, now), now, 'a second time changes nothing');
});
