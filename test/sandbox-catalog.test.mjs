// The situations (the advert's and the scenes' source): every old id still there, each room's set, and the default.
import test from 'node:test';
import assert from 'node:assert/strict';
import { SITUATIONS, HOME } from '../src/sandbox/situations.js';

const OLD = { situation: ['duel-swing', 'duel-swing-big', 'forest', 'forest-duel', 'forest-watch', 'wilds', 'wilds-battle', 'deepwood', 'guard-shot', 'guard-shot-eyes', 'parry', 'clash', 'clash-late', 'rope-swing', 'whip-guard', 'frozen-suit', 'battle-opening', 'battle-blades', 'battle-gun'] };

test('every id an old link names is still there, once', () => {
  for (const id of OLD.situation) assert.ok(SITUATIONS.some(s => s.id === id), id);
  assert.equal(new Set(SITUATIONS.map(s => s.id)).size, SITUATIONS.length);
});

test('each room with gravity has just fly, a duel, a team fight and a hunt', () => {
  for (const map of ['forest', 'wilds', 'deepwood']) { const here = SITUATIONS.filter(s => s.map === map && !s.watchOnly);
    assert.ok(here.some(s => s.id === map), `${map}: just fly`); for (const mode of ['duel', 'tdm', 'hunt']) assert.ok(here.some(s => s.id !== map && s.mode === mode), `${map} ${mode}`);
    const hunt = here.find(s => s.mode === 'hunt'); assert.equal(hunt.group, map); }
});

test('a link that names nothing opens the forest duel, by its own flag and not its place on the list', () => {
  assert.equal(SITUATIONS.filter(s => s.home).length, 1); assert.equal(HOME.id, 'forest-duel');
});
