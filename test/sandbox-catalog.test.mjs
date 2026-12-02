// The workbench's one list: every situation and screen in exactly one group, in the data's order, the old links' ids still there, the filter, and the default.
import test from 'node:test';
import assert from 'node:assert/strict';
import { SITUATIONS, VARIANTS, HOME } from '../src/sandbox/situations.js';
import { SCREENS, MISSING } from '../src/sandbox/screens.js';
import { catalog, matches } from '../src/sandbox/catalog.js';

const OLD = { situation: ['duel-swing', 'duel-swing-big', 'forest', 'forest-duel', 'forest-watch', 'wilds', 'wilds-battle', 'deepwood', 'guard-shot', 'guard-shot-eyes', 'parry', 'clash', 'clash-late', 'rope-swing', 'whip-guard', 'frozen-suit', 'battle-opening', 'battle-blades', 'battle-gun'],
  screen: ['title', 'help', 'settings', 'settings-keys', 'arena', 'brief', 'mp-connect', 'mp-error', 'intro', 'training', 'hud-drill', 'hud-duel', 'hud-tdm', 'hud-ctf', 'hud-survival', 'hud-frozen', 'pause', 'end-win', 'end-loss', 'end-draw', 'end-arena'] };

test('every situation, screen and missing screen is on the list exactly once, and every id an old link names is still there', () => {
  const rows = catalog().flatMap(g => g.rows.map(r => r.item));
  assert.equal(rows.length, SITUATIONS.length + SCREENS.length + MISSING.length); assert.equal(new Set(rows).size, rows.length);
  for (const id of OLD.situation) assert.ok(SITUATIONS.some(s => s.id === id), id);
  for (const id of OLD.screen) assert.ok(SCREENS.some(s => s.id === id), id);
  assert.equal(new Set(SITUATIONS.map(s => s.id)).size, SITUATIONS.length);
});

test('the list runs the sword lab first, then gravity rooms, weightless rooms, battles, screens; each group by rank; a screen not here yet comes after the rest of its group', () => {
  const groups = catalog(), secs = [...new Set(groups.map(g => g.section))];
  assert.deepEqual(secs, ['Sword lab', 'Gravity rooms', 'Weightless rooms', 'Battles', 'Screens']);
  assert.deepEqual(groups.slice(0, 4).map(g => g.id), ['lab', 'forest', 'wilds', 'deepwood']);
  assert.deepEqual(groups[0].rows.map(r => r.item.id), ['lab', 'lab-giant']);
  for (const g of groups) { assert.ok(g.rows.length, g.id); const live = g.rows.filter(r => r.kind !== 'missing'), off = g.rows.filter(r => r.kind === 'missing');
    assert.deepEqual(g.rows, [...live, ...off], g.id); for (const part of [live, off]) part.forEach((r, i) => { if (i) assert.ok(r.item.rank > part[i - 1].item.rank, `${g.id}: ${r.item.title}`); }); }
  assert.deepEqual(groups[1].rows.map(r => r.item.id), ['forest', 'forest-duel', 'forest-tdm', 'forest-watch', 'forest-hunt']);
});

test('each room with gravity has just fly, a duel, a team fight and a hunt, and a hunt chooses its fury as a variant', () => {
  for (const map of ['forest', 'wilds', 'deepwood']) { const here = SITUATIONS.filter(s => s.map === map && !s.watchOnly);
    assert.ok(here.some(s => s.id === map), `${map}: just fly`); for (const mode of ['duel', 'tdm', 'hunt']) assert.ok(here.some(s => s.id !== map && s.mode === mode), `${map} ${mode}`);
    const hunt = here.find(s => s.mode === 'hunt'); assert.equal(hunt.variants, 'fury'); assert.equal(hunt.group, map); }
  assert.deepEqual(VARIANTS.fury.options.map(o => [o.id, o.knobs.fury]), [['calm', 0], ['hungry', undefined], ['nightmare', 2]]);
});

test('the filter keeps an entry when every word typed is in its title, id, room or group', () => {
  const g = catalog().find(x => x.id === 'wilds'), hunt = g.rows.find(r => r.item.id === 'wilds-hunt');
  assert.ok(matches(hunt, g, '')); assert.ok(matches(hunt, g, 'HUNT wilds')); assert.ok(matches(hunt, g, 'gravity')); assert.ok(!matches(hunt, g, 'forest'));
});

test('a link that names nothing opens the forest duel, by its own flag and not its place on the list', () => {
  assert.equal(SITUATIONS.filter(s => s.home).length, 1); assert.equal(HOME.id, 'forest-duel');
  // and it offers the room with no giants, built as the panel builds one: no giants counted, and marked as made with none
  assert.equal(HOME.variants, 'giants'); const none = VARIANTS.giants.options.find(o => o.id === 'none'), w = {}; none.build(w); assert.equal(none.knobs.count, 0); assert.equal(w.cfgGiants, false);
});
