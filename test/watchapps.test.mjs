// The watch's apps: the player's own order and what is hidden, and going in and out of the lists.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { HOME, settleHome, moveApp, toggleApp, makeApps } from '../src/client/watchapps.js';

test('the map stays first and cannot be hidden; a saved order with unknown or missing apps is made whole', () => {
  const m = settleHome({ order: ['sound', 'gone', 'map', 'sound'], hide: ['map', 'look', 'gone'] });
  assert.equal(m.order[0], 'map'); assert.equal(m.order[1], 'sound'); assert.deepEqual([...m.order].sort(), [...HOME].sort()); assert.deepEqual(m.hide, ['look']);
  assert.equal(moveApp(m, 'sound', -1).order.at(-1), 'sound'); assert.deepEqual(toggleApp(m, 'look').hide, []);
});
test('an app opens its list, a switch leaves the list up with its new mark, Back goes home', () => {
  let menu = null, on = false, my = null; const words = new Proxy({}, { get: (_, k) => String(k) });
  const apps = makeApps({ words, open: m => { menu = m; }, get: () => my, set: v => { my = v; }, lists: { look: () => [{ id: 'comic', label: 'Comic', mark: on ? 'On' : 'Off', stay: true, run: () => { on = !on; } }], orders: () => [], play: () => [], sound: () => [], tell: () => [] } });
  apps.home(); assert.ok(menu.items[0].map); menu.pick('look'); assert.equal(menu.items[0].mark, 'Off'); menu.pick('comic'); assert.equal(menu.items[0].mark, 'On'); menu.pick('<'); assert.ok(menu.items[0].map);
  menu.pick('arrange'); menu.pick('sound'); menu.pick('hide'); apps.home(); assert.ok(!menu.items.some(i => i.id === 'sound'));
});
