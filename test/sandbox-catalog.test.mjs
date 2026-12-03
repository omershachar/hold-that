// The situations (the advert's and the scenes' source) and the screens (tools/sandbox-check.cjs): every old id still there, each room's set, and the default.
import test from 'node:test';
import assert from 'node:assert/strict';
import { SITUATIONS, VARIANTS, HOME } from '../src/sandbox/situations.js';
import { SCREENS } from '../src/sandbox/screens.js';

const OLD = { situation: ['duel-swing', 'duel-swing-big', 'forest', 'forest-duel', 'forest-watch', 'wilds', 'wilds-battle', 'deepwood', 'guard-shot', 'guard-shot-eyes', 'parry', 'clash', 'clash-late', 'rope-swing', 'whip-guard', 'frozen-suit', 'battle-opening', 'battle-blades', 'battle-gun'],
  screen: ['title', 'help', 'settings', 'settings-keys', 'arena', 'brief', 'mp-connect', 'mp-error', 'intro', 'training', 'hud-drill', 'hud-duel', 'hud-tdm', 'hud-ctf', 'hud-survival', 'hud-frozen', 'pause', 'end-win', 'end-loss', 'end-draw', 'end-arena'] };

test('every id an old link names is still there, once', () => {
  for (const id of OLD.situation) assert.ok(SITUATIONS.some(s => s.id === id), id);
  for (const id of OLD.screen) assert.ok(SCREENS.some(s => s.id === id), id);
  assert.equal(new Set(SITUATIONS.map(s => s.id)).size, SITUATIONS.length); assert.equal(new Set(SCREENS.map(s => s.id)).size, SCREENS.length);
});

test('each room with gravity has just fly, a duel, a team fight and a hunt, and a hunt chooses its fury as a variant', () => {
  for (const map of ['forest', 'wilds', 'deepwood']) { const here = SITUATIONS.filter(s => s.map === map && !s.watchOnly);
    assert.ok(here.some(s => s.id === map), `${map}: just fly`); for (const mode of ['duel', 'tdm', 'hunt']) assert.ok(here.some(s => s.id !== map && s.mode === mode), `${map} ${mode}`);
    const hunt = here.find(s => s.mode === 'hunt'); assert.equal(hunt.variants, 'fury'); assert.equal(hunt.group, map); }
  assert.deepEqual(VARIANTS.fury.options.map(o => [o.id, o.knobs.fury]), [['calm', 0], ['hungry', undefined], ['nightmare', 2]]);
});

test('a link that names nothing opens the forest duel, by its own flag and not its place on the list', () => {
  assert.equal(SITUATIONS.filter(s => s.home).length, 1); assert.equal(HOME.id, 'forest-duel');
  // and it offers the room with no giants, built as the panel builds one: no giants counted, and marked as made with none
  assert.equal(HOME.variants, 'giants'); const none = VARIANTS.giants.options.find(o => o.id === 'none'), w = {}; none.build(w); assert.equal(none.knobs.count, 0); assert.equal(w.cfgGiants, false);
});
