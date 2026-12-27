import { test } from 'node:test';
import assert from 'node:assert/strict';
import { PANELS, PRESETS, PRESET_IDS, SIZE, cleanLayout, cleanPlace, placesOf, placeAt, rectOf } from '../src/client/hudlayout.js';

test('a panel put anywhere is found again in the same place, whatever point of the screen it hangs from', () => {
  for (let i = 0; i < 300; i++) { const W = 900 + (i * 37) % 1700, H = 600 + (i * 53) % 800, w = 60 + (i * 7) % 300, h = 20 + (i * 11) % 180, s = 0.6 + (i % 12) / 10, r = { left: (i * 71) % (W - w * s), top: (i * 29) % (H - h * s), width: w * s, height: h * s };
    const b = rectOf(placeAt(r, W, H, s), w, h, W, H); assert.ok(Math.abs(b.left - r.left) <= 0.51 && Math.abs(b.top - r.top) <= 0.51); }
});
test('a panel in a corner stays in it in another window, and one dragged off the screen is kept on it', () => {
  const p = placeAt({ left: 1280 - 210, top: 720 - 110, width: 200, height: 100 }, 1280, 720), r = rectOf(p, 200, 100, 2560, 1440); assert.deepEqual([r.left + 200, r.top + 100], [2550, 1430]);
  const q = rectOf(placeAt({ left: -500, top: 5000, width: 200, height: 100 }, 1280, 720), 200, 100, 1280, 720); assert.deepEqual([q.left, q.top], [0, 620]);
});
test('what is stored cannot break the screen: an unknown panel, a broken place and a wild size are put right', () => {
  assert.deepEqual(cleanLayout(null), { preset: 'standard', own: null }); assert.equal(cleanLayout({ preset: 'x' }).preset, 'standard');
  const v = cleanLayout({ preset: 'bare', own: { mapbox: { ax: 0, ay: 1, x: 'a', y: 1e9, s: 90 }, nope: { off: 1 }, suit: 7, orders: { ax: 0.3, ay: 0 } } }); assert.deepEqual(Object.keys(v.own), ['mapbox']); assert.equal(v.own.mapbox.s, SIZE.max); assert.equal(v.own.mapbox.x, 0);
  assert.equal(cleanPlace({ ax: 0, ay: 0, x: 0, y: 0, s: 0 }).s, SIZE.min);
});
test('every ready layout names real panels with places that are already clean, and keeps the rounds in view', () => {
  for (const id of PRESET_IDS) for (const [k, p] of Object.entries(PRESETS[id])) { assert.ok(PANELS.includes(k)); assert.deepEqual(cleanPlace(p), p); assert.ok(k !== 'rounds' || !p.off); }
  assert.deepEqual(placesOf({ preset: 'cockpit', own: null }), PRESETS.cockpit); assert.deepEqual(placesOf({ preset: 'cockpit', own: {} }), {});
});

test('the standard layout is the owner\'s: the map large low on the left, the rounds low on the right, no objective, suit, hits or orders; the corners are kept as a layout of their own', () => {
  const S = PRESETS.standard; for (const id of ['left', 'suit', 'killfeed', 'orders']) assert.equal(S[id].off, 1, id);
  assert.deepEqual([S.mapbox.ax, S.mapbox.ay], [0, 1]); assert.ok(S.mapbox.s > 1); assert.deepEqual([S.rounds.ax, S.rounds.ay], [1, 1]); assert.ok(!S.rounds.off);
  for (const id of ['compass', 'gatehud', 'wstrip', 'feed']) assert.ok(!S[id], `${id} stays where style.css has it`);
  assert.deepEqual(PRESETS.corners, {}); assert.deepEqual(placesOf(null), S); assert.deepEqual(placesOf({ preset: 'corners', own: null }), {});
});
test('a left-hander\'s map stands low on the right, away from his gun, with the rounds and the orders on the left; his own arrangement is left alone', () => {
  const S = placesOf(null, true); assert.deepEqual([S.mapbox.ax, S.mapbox.ay, S.mapbox.x], [1, 1, -PRESETS.standard.mapbox.x]); assert.deepEqual([S.rounds.ax, S.orders.ax, S.orders.ay, S.orders.off], [0, 0, 1, 1]); assert.ok(S.orders.y < -90, 'over the rounds');
  for (const id of PRESET_IDS) for (const p of Object.values(placesOf({ preset: id }, true))) assert.deepEqual(cleanPlace(p), p); assert.deepEqual(placesOf({ preset: 'bare' }, true).mapbox, PRESETS.bare.mapbox, 'what hangs from the top stays');
  const own = { mapbox: { ax: 0, ay: 1, x: 5, y: -5, s: 1 } }; assert.deepEqual(placesOf({ preset: 'standard', own }, true), own); assert.deepEqual(placesOf(null, false), PRESETS.standard);
});
