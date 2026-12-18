// The hologram's logic (holo.js): what shows at a level, paging past six, where the ring puts a tile, and what closes it. No DOM.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { PER, pageOf, holoView, place, nearest, holoShows, holoClosesOn } from '../src/client/holo.js';
import { makeApps, HOME } from '../src/client/watchapps.js';

const items = n => Array.from({ length: n }, (_, i) => ({ id: 'x' + i, label: 'Item ' + i }));
test('six things at most show at a level, the chosen one always on the page that shows', () => {
  assert.equal(PER, 6);
  assert.deepEqual(pageOf(5, 4), { page: 0, pages: 1, from: 0, to: 5 });
  assert.deepEqual(pageOf(14, 0), { page: 0, pages: 3, from: 0, to: 6 });
  assert.deepEqual(pageOf(14, 6), { page: 1, pages: 3, from: 6, to: 12 });
  assert.deepEqual(pageOf(14, 13), { page: 2, pages: 3, from: 12, to: 14 });
  for (let n = 1; n < 30; n++) for (let s = 0; s < n; s++) { const p = pageOf(n, s); assert.ok(p.from <= s && s < p.to && p.to - p.from <= PER); }
});
test('a menu becomes tiles with a word and a picture each; a bad or empty menu shows nothing', () => {
  assert.equal(holoView(null), null); assert.equal(holoView({ items: [] }), null);
  const v = holoView({ app: 'look', title: 'Look', sel: 7, items: items(14) });
  assert.equal(v.tiles.length, 6); assert.equal(v.page, 1); assert.equal(v.pages, 3); assert.equal(v.at, 1); assert.equal(v.tiles[0].i, 6); assert.equal(v.tiles[v.at].label, 'Item 7');
  const w = holoView({ sel: 99, items: items(3) }); assert.equal(w.sel, 2); assert.equal(holoView({ sel: -4, items: items(3) }).sel, 0);
  const r = holoView({ sel: 0, items: [{ id: 'freeze', as: 'thaw', label: 'Let them go', now: true }, { id: 'v', label: 'Volume', level: 2 }, { id: 's', label: 'Sound', on: false }, { id: '<', label: 'Back', tone: 'dim' }] });
  assert.equal(r.tiles[0].icon, 'thaw'); assert.ok(r.tiles[0].now); assert.equal(r.tiles[1].level, 1); assert.equal(r.tiles[2].on, false); assert.equal(r.tiles[1].on, null); assert.ok(r.tiles[3].dim);
});
test('it shows the watch\'s own list: the same apps, one source', () => {
  let menu = null; const words = new Proxy({}, { get: (_, k) => String(k) }), lists = Object.fromEntries(HOME.map(id => [id, () => [{ id: id + '1', label: id, run() { } }]]));
  makeApps({ words, open: m => { menu = m; }, get: () => null, set() { }, lists }).home();
  const v = holoView(menu); assert.ok(v.pages >= 3); const shown = []; for (let p = 0; p < v.pages; p++) shown.push(...holoView({ ...menu, sel: p * PER }).tiles.map(t => t.id));
  assert.deepEqual(shown, menu.items.map(i => i.id));
});
test('the ring puts the chosen tile in front and the others round it, never the long way', () => {
  assert.deepEqual(place(2, 2, 6), { a: 0, near: 1 }); assert.equal(place(3, 2, 6).a, 60); assert.equal(place(1, 2, 6).a, -60); assert.ok(Math.abs(place(5, 2, 6).near) < 0.01);
  assert.equal(place(1, 0, 3).a, 72, 'a short ring keeps room for five');
  assert.equal(nearest(170, -170), 190); assert.equal(nearest(-170, 170), -190); assert.equal(nearest(60, 60), 60);
});
test('it is up only in a battle that is going, with a menu on the watch and the switch on; Esc puts it away before it would pause', () => {
  const m = { items: items(2) }, base = { on: true, mode: 'play', paused: false, menu: m };
  assert.ok(holoShows(base)); assert.ok(!holoShows({ ...base, on: false })); assert.ok(!holoShows({ ...base, mode: 'title' })); assert.ok(!holoShows({ ...base, paused: true })); assert.ok(!holoShows({ ...base, menu: null })); assert.ok(!holoShows({ ...base, menu: { items: [] } }));
  assert.ok(holoClosesOn('Escape', true)); assert.ok(!holoClosesOn('Escape', false)); assert.ok(!holoClosesOn('KeyW', true));
});
