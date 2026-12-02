// The giants' screen: what a pick starts (src/client/field.js), against real worlds built from it.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { FIELD_MAPS, FIELD_MODES, mergeBots, fieldPick, fieldPlan, fieldBestKey, mapIcon, fieldGiants } from '../src/client/field.js';
import { createWorld, MODES, DEV_MAPS, mapGravity } from '../src/sim/index.js';

test('a saved pick that is broken or from an older page falls back field by field to the defaults', () => {
  assert.deepEqual(fieldPick(null), { map: 'forest', mode: 'hunt', fury: 1, giants: true, bots: 1 });
  assert.deepEqual(fieldPick({ map: 'steel', mode: 'ctf', fury: 7, giants: 'no', bots: 2 }), { map: 'forest', mode: 'hunt', fury: 1, giants: true, bots: 2 });
  assert.deepEqual(fieldPick({ map: 'deepwood', mode: 'duel', fury: 2, giants: false, bots: 0 }), { map: 'deepwood', mode: 'duel', fury: 2, giants: false, bots: 0 });
});

test('every room on the screen is a development room with gravity, which no weightless menu or room server offers', () => {
  for (const m of FIELD_MAPS) { assert.ok(Object.hasOwn(DEV_MAPS, m), m); assert.ok(mapGravity(m) > 0, m); assert.ok(fieldGiants(m) > 0, m); }
  assert.ok(!Object.hasOwn(MODES, 'hunt'), 'the hunt is not an arena mode the weightless menus list');
});

test('a plan builds a world with gravity, two swords, the real swing and ropes on, whatever the weightless menus chose', () => {
  for (const map of FIELD_MAPS) for (const mode of Object.keys(FIELD_MODES)) {
    const { battle, opts } = fieldPlan({ map, mode });
    // the menus' own setup (guns, ropes off) comes first, as startBattle spreads it, and the plan's options override it
    const w = createWorld({ battle, seats: [0], arms: 'guns', lines: false, map: opts.map, team: opts.team, ...(opts.arms ? { arms: opts.arms } : {}), lines: opts.lines });
    assert.ok(w.gravity > 0 && w.map === map, `${map} ${mode}`); assert.equal(w.arms, 'twin'); assert.ok(w.twin && w.swing && w.lines, `${map} ${mode}`);
    assert.equal(w.arena, mode); assert.ok(w.giants && w.giants.length > 0, `${map} ${mode} has giants`);
    const sides = [0, 1].map(s => w.soldiers.filter(m => m.army.side === s).length);
    assert.deepEqual(sides, mode === 'hunt' ? [4, 0] : mode === 'duel' ? [1, 1] : [4, 4], `${map} ${mode}`);
  }
});

test('the fury and the bots\' level go to the tuning panel as its own knobs, one level for both sides', () => {
  assert.deepEqual(fieldPlan({ fury: 2, bots: 0 }).tune, { fury: 2, botsK: 0, botsC: 0 });
  assert.equal(fieldBestKey('duel', 'forest'), 'duel:forest'); assert.notEqual(fieldBestKey('duel', 'forest'), 'duel');
  assert.notEqual(fieldBestKey('duel', 'forest', false), fieldBestKey('duel', 'forest'), 'a duel with no giants keeps its own best');
  assert.equal(fieldBestKey('hunt', 'forest', false), fieldBestKey('hunt', 'forest'), 'a hunt always has its giants');
});

test('No giants builds a duel or a team fight with no giants in it, and a hunt always has its giants', () => {
  for (const map of FIELD_MAPS) for (const mode of Object.keys(FIELD_MODES)) {
    const { battle, opts } = fieldPlan({ map, mode, giants: false }), hunt = mode === 'hunt';
    assert.equal(opts.giants, hunt ? undefined : false, `${map} ${mode}`);
    const w = createWorld({ battle, seats: [0], ...opts });
    assert.equal(w.giants.length > 0, hunt, `${map} ${mode}`); assert.equal(w.cfgGiants, hunt ? undefined : false, `${map} ${mode}`);
  }
  assert.equal(fieldPlan({ mode: 'duel', giants: true }).opts.giants, undefined); assert.equal(fieldPlan({ mode: 'duel', fury: 2, giants: false }).tune.fury, 2);
});

test('each room has its own picture, drawn with a giant in it', () => {
  const pics = FIELD_MAPS.map(mapIcon); assert.equal(new Set(pics).size, 3);
  for (const p of pics) { assert.match(p, /^<svg [^>]*viewBox="0 0 96 56"/); assert.match(p, /class="gi"/); assert.ok(!/NaN|undefined/.test(p)); }
  for (const m of FIELD_MAPS) { const p = mapIcon(m, false); assert.ok(!/class="gi"/.test(p), `${m} with No giants draws none`); assert.match(p, /class="tr"/); }
});

test('the Giants screen\'s old bot level is read into the one Bots control only when it was picked away from the default', () => {
  assert.equal(mergeBots(1, { bots: 2 }), 2); assert.equal(mergeBots(2, { bots: 1 }), 2); assert.equal(mergeBots(0, null), 0); assert.equal(mergeBots(1, { bots: 9 }), 1);
});
