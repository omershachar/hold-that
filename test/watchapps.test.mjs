// The watch's apps: the player's own order and what is hidden, going in and out of the rings, taking hold of a level, carrying an app; and a picture for every one.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { HOME, settleHome, trayOf, carry, makeApps } from '../src/client/watchapps.js';
import { ICONS, HUE } from '../src/client/watchicons.js';
import { PANELS } from '../src/client/hudlayout.js';
import { ORDER_KINDS } from '../src/client/voicewords.js';
import { ARMS_IDS } from '../src/client/chooser.js';
import { MODE_IDS } from '../src/client/setupscreen.js';

const words = new Proxy({}, { get: (_, k) => String(k) });
function rig() {
  let menu = null, on = false, vol = 2, my = null; const apps = makeApps({ words, open: m => { menu = m; }, get: () => my, set: v => { my = v; }, lists: { look: () => [{ id: 'comic', label: 'Comic', on, stay: true, run: () => { on = !on; } }], orders: () => [], play: () => [], go: () => [], screen: () => [], tell: () => [], room: () => [], sand: () => [], kit: () => [], friends: () => [], suit: () => [], freeze: () => [{ id: 'freeze', label: 'Freeze', now: false, run: () => { } }],
    sound: () => [{ id: 'music', label: 'Volume', level: vol / 5, nudge: d => { vol = Math.max(0, Math.min(5, vol + d)); }, run() { } }] } });
  return { apps, get menu() { return menu; }, get vol() { return vol; }, get my() { return my; } };
}
test('the map stays first and cannot be hidden; a saved order with unknown or missing apps is made whole', () => {
  const m = settleHome({ order: ['sound', 'gone', 'map', 'sound'], hide: ['map', 'look', 'gone'] });
  assert.equal(m.order[0], 'map'); assert.equal(m.order[1], 'sound'); assert.deepEqual([...m.order].sort(), [...HOME].sort()); assert.deepEqual(m.hide, ['look']);
});
test('an app opens its ring, a switch leaves it up as it now is, Back goes to the app it came from', () => {
  const r = rig(); r.apps.home(); assert.ok(r.menu.items[0].map); r.menu.pick('look'); assert.equal(r.menu.app, 'look'); assert.equal(r.menu.items[0].on, false); r.menu.pick('comic'); assert.equal(r.menu.items[0].on, true); r.menu.pick('<'); assert.equal(r.menu.items[r.menu.sel].id, 'look');
});
test('a level: a click takes hold, the wheel turns it (up is more), a click lets go', () => {
  const r = rig(); r.apps.app('sound'); assert.ok(!r.menu.grab); r.menu.pick('music'); r.menu.grab(-1); assert.equal(r.vol, 3); r.menu.grab(1); r.menu.grab(1); assert.equal(r.vol, 1); assert.equal(r.menu.items[0].level, 0.2); r.menu.pick('music'); assert.ok(!r.menu.grab);
});
test('an app is carried round the ring, and past the closed eye it is hidden, and back', () => {
  const r = rig(); r.apps.arrange(); r.menu.pick('tell'); r.menu.grab(1); assert.deepEqual(r.my.hide, ['tell']); r.apps.home(); assert.ok(!r.menu.items.some(i => i.id === 'tell'));
  r.apps.arrange(); r.menu.pick('tell'); r.menu.grab(-1); assert.deepEqual(r.my.hide, []); r.menu.grab(-1); assert.equal(r.my.order.at(-1), 'sound'); r.menu.pick('tell'); assert.ok(!r.menu.grab);
  let my = null; for (let i = 0; i < 30; i++) my = carry(my, 'orders', 1); assert.equal(trayOf(my).at(-1), 'orders', 'it stops at the end');
});
test('every app and row has a picture of its own, and every app a colour', () => {
  for (const id of HOME) { assert.ok(ICONS[id], id); assert.ok(HUE[id], id); }
  for (const id of [...PANELS, ...ORDER_KINDS, ...MODE_IDS.map(k => 'mode-' + k), 'freeze', 'thaw', 'suit-cadet', 'suit-trooper', 'suit-scout', 'suit-unit', 'ours', 'theirs', 'cloth', 'accent', 'mix', 'plain', 'mags', 'bodies', 'mapRange', 'newroom', 'code', 'begin', 'side-0', 'side-1', 'out', 'with', 'against', 'skill', 'gravity', 'endless', 'clear', 'mend', 'giant', 'nades', 'mines', 'sbx', ...['forest', 'wilds', 'deepwood', 'dojo'].map(k => 'room-' + k), ...ARMS_IDS.map(k => 'arms-' + k), 'again', 'pause', 'resume', 'leave', 'all', 'preview', 'comic', 'motion', 'hints', 'mapTurn', 'quality', 'fov', 'sens', 'musicOn', 'music', 'sfx', 'arrange', '<', '|', ...['settings', 'help', 'modes', 'mp', 'dress', 'first', 'train', 'practice', 'news'].map(k => 'to-' + k)]) assert.ok(ICONS[id], id);
});
