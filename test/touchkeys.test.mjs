import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ICONS, GROUP_ICONS, iconMask } from '../src/client/touchicons.js';
import { columns } from '../src/client/touchgroups.js';
import { drawn, KEYS, KSIZE, KALL, cleanKeys, keyAt, keyRect, madeSize, fitAll, swapSides, sideOf, lookOf, restOf, isAway, idsOf, fillOf, COLOURS, ALWAYS, GROUPS_MAX, PRESETS, presetOf, layoutOf, layoutTo, snapTo, smallPic, ownLayouts, layoutPick } from '../src/client/touchkeys.js';

const S = { left: 0, top: 0, right: 844, bottom: 390 };
test('a button dragged anywhere is found again in the same place, at any size, with every button larger or smaller too', () => {
  for (let i = 0; i < 300; i++) { const s = 0.6 + (i % 13) / 10, all = 0.6 + (i % 10) / 10, w = drawn(55, s, all), r = { left: (i * 71) % (844 - w), top: (i * 29) % (390 - w), width: w, height: w };
    const b = keyRect(keyAt(r, S, s, all), 55, S, all); assert.ok(Math.abs(b.left - r.left) <= 1 && Math.abs(b.top - r.top) <= 1, JSON.stringify([r, b])); }
});
test('a button cannot leave the screen or go under the notch, on this phone or a smaller one', () => {
  const N = { left: 47, top: 0, right: 797, bottom: 369 }, p = keyAt({ left: -90, top: 900, width: 60, height: 60 }, N), r = keyRect(p, 60, N); assert.deepEqual([r.left, r.top], [47, 309]);
  const q = keyRect({ ax: 0, ay: 0, x: 3000, y: 3000, s: 1 }, 60, N); assert.deepEqual([q.left, q.top], [737, 309]);
});
test('what is stored cannot break the screen: an unknown button, a broken place and a wild size are put right, and the stick and Pause are never hidden', () => {
  assert.deepEqual(cleanKeys(null), { wide: null, tall: null, look: {}, groups: [] }); assert.deepEqual(cleanKeys({ wide: 4, tall: { own: { nope: {} } } }), { wide: null, tall: null, look: {}, groups: [] });
  const v = cleanKeys({ wide: { all: 99, own: { tFire: { ax: 1, ay: 1, x: 'a', y: -5, s: 50, off: 1 }, tPush: { ax: 0.5, ay: 1 }, stick: { ax: 0, ay: 1, x: 1, y: 1, s: 1, off: 1 }, tPause: { ax: 1, ay: 0, x: 1, y: 1, s: 1, off: 1 } } } }).wide;
  assert.equal(v.all, KALL.max); assert.deepEqual(v.own.tFire, { ax: 1, ay: 1, x: 0, y: 0, s: KSIZE.max, off: 1 }); assert.ok(!v.own.tPush && !v.own.stick.off && !v.own.tPause.off);
});
test('all the buttons grow together only as far as every one stays on the screen and on its own side', () => {
  const own = { stick: { ax: 0, ay: 1, x: 22, y: 10, s: 1 }, tNade: { ax: 0, ay: 1, x: 141, y: 199, s: 1 }, tFire: { ax: 1, ay: 1, x: 22, y: 10, s: 1 } }, k = fitAll(own, 1.5, S, 390); assert.ok(k > 1.2 && k <= 1.5, String(k));
  for (const [id, p] of Object.entries(own)) { const m = madeSize(id, 390), r = keyRect(p, m, S, k); assert.ok(p.ax ? r.left >= 422 : r.left + r.width <= 422); assert.ok(r.top >= 0); }
  // Pause stays in its corner while the stack under it grows: they never meet
  const up = { tPause: { ax: 1, ay: 0, x: 22, y: 8, s: 1 }, tReload: { ax: 1, ay: 1, x: 31, y: 159, s: 1 } }, q = fitAll(up, 1.5, S, 390), a = keyRect(up.tPause, 44, S, q), b = keyRect(up.tReload, madeSize('tReload', 390), S, q); assert.ok(q > 1 && a.top + a.height <= b.top + 12, String(q));
  assert.equal(fitAll(own, 0.7, S, 390), 0.7);
});
test('a hidden button does not hold the others back from growing, and two small sizes together never make one too small for a finger', () => {
  const own = { tFire: { ax: 1, ay: 1, x: 22, y: 10, s: 1 }, tKick: { ax: 1, ay: 1, x: 100, y: 10, s: 1 } }, k = fitAll({ ...own, tKick: { ...own.tKick, x: 98 } }, 1.5, S, 390), off = fitAll({ ...own, tKick: { ...own.tKick, x: 98, off: 1 } }, 1.5, S, 390); assert.ok(off >= k); assert.equal(off, 1.5);
  assert.ok(drawn(44, 0.6, 0.6) >= 34); assert.equal(drawn(60, 1.8, 1.5), 60 * 1.8);
});
test('swapping sides puts every button under the other hand but Pause and More, and swapping again puts them back', () => {
  const own = Object.fromEntries(KEYS.map((id, i) => [id, { ax: i % 2, ay: 1, x: i, y: i, s: 1 }])), t = swapSides(own); assert.equal(t.stick.ax, 1); assert.equal(t.tPause.ax, own.tPause.ax); assert.deepEqual(swapSides(t), own);
});
test('a phone on its side and standing up each have their own layout', () => { assert.equal(sideOf(844, 390), 'wide'); assert.equal(sideOf(390, 844), 'tall'); });

test('a look or a group that is broken is put right: an unknown shape or colour is dropped, a wild see-through is held, and a command the game has not is left out', () => {
  const v = cleanKeys({ look: { tFire: { sh: 'star', c: 'red', o: 0, i: 'sym' }, tPush: { c: 'url(x)' }, nope: { c: 'red' } }, groups: [{ k: 0, n: 'x'.repeat(50), i: 'nope', all: 5, c: [{ o: 'gate', who: 2 }, { o: 'fly' }, { id: 'tPause' }, { id: 'tKick' }, { o: 'hold', who: 9 }, null] }, { k: 0 }, { k: GROUPS_MAX }, 4] });
  assert.deepEqual(v.look, { tFire: { c: 'red', o: 0.2, i: 'sym' } }); assert.equal(v.groups.length, 1); const g = v.groups[0]; assert.equal(g.n.length, 14); assert.equal(g.i, GROUP_ICONS[0]); assert.equal(g.all, 1);
  assert.deepEqual(g.c, [{ o: 'gate', who: 2 }, { id: 'tKick' }, { o: 'hold', who: 'all' }]); assert.deepEqual(cleanKeys(v), v);
});
test('a look for every button is each one\'s, until it has one of its own', () => {
  const v = cleanKeys({ look: { '*': { c: 'blue', sh: 'hex' }, tFire: { c: 'red' } } }); assert.equal(lookOf(v, 'tFire').c, 'red'); assert.equal(lookOf(v, 'tFire').sh, 'hex'); assert.equal(lookOf(v, 'tPush').c, 'blue'); assert.equal(lookOf(cleanKeys(null), 'tFire').o, 1);
  for (const c of Object.keys(COLOURS)) assert.match(fillOf(c), /^rgba\(\d+,\d+,\d+,.9\)$/);
});
test('what is put away is in More, with every group that has no button of its own, and the stick, Pause and More are never put away', () => {
  const p = { ax: 1, ay: 1, x: 5, y: 5, s: 1 }, v = cleanKeys({ wide: { all: 1, own: { tKick: { ...p, off: 1 }, tFire: p, tAll: { ...p, off: 1 }, tG1: p } }, groups: [{ k: 0 }, { k: 1 }] });
  assert.deepEqual(restOf(v, v.wide), ['tG0', 'tKick']); assert.deepEqual(restOf(v, v.tall), ['tG0', 'tG1']); assert.ok(!isAway(v.wide, 'tG1') && isAway(v.tall, 'tG1')); assert.deepEqual(restOf(cleanKeys(null), null), []);
  for (const id of ALWAYS) assert.ok(!restOf(v, v.wide).includes(id)); assert.ok(idsOf(v).includes('tG1') && !idsOf(v).includes('tG2'));
});
test('every button and every group has a symbol to draw, and the panel is never wider than the phone', () => {
  for (const k of [...KEYS.filter(k => !['stick', 'tPause'].includes(k)), 'tScope', ...GROUP_ICONS]) { assert.ok(ICONS[k], k); assert.match(iconMask(k), /^url\("data:image\/svg\+xml,[^"]+"\)$/); }
  for (const W of [320, 390, 568, 844]) for (let n = 1; n <= 24; n++) { const c = columns(n, W); assert.ok(c >= 1 && c <= n && c * 66 + 18 <= W, `${n} on ${W}: ${c}`); }
});

test('every ready layout stands on every phone, its buttons clear of each other, and is a layout that can be stored', () => {
  for (const kind of PRESETS) for (const [W, H] of [[844, 390], [932, 430], [667, 375], [568, 320]]) { const vm = Math.min(W, H), P = presetOf(kind, vm); assert.deepEqual(cleanKeys(P).look, P.look); assert.deepEqual(cleanKeys(P).wide, P.wide); if (kind === 'standard') continue;
    for (const [side, w, h] of [['wide', W, H], ['tall', H, W]]) { const own = { ...P[side].own, tPause: { ax: 1, ay: 0, x: 16, y: 8, s: 1 } }, at = Object.keys(own).filter(id => !own[id].off).map(id => { const p = own[id], z = madeSize(id, vm); return { id, z, x: (p.ax ? w - p.x - z : p.x) + z / 2, y: (p.ay ? h - p.y - z : p.y) + z / 2 }; });
      for (const a of at) { assert.ok(a.x - a.z / 2 >= 0 && a.x + a.z / 2 <= w && a.y - a.z / 2 >= 0 && a.y + a.z / 2 <= h, `${kind} ${side} ${w}: ${a.id} is off the screen`); for (const b of at) if (a.id < b.id) assert.ok(Math.hypot(a.x - b.x, a.y - b.y) >= (a.z + b.z) / 2 - 1, `${kind} ${side} ${w}: ${a.id} meets ${b.id}`); } } }
});

test('a ready layout is known by its name until a button is changed, and is put on under the groups there are', () => {
  const g = [{ k: 0, n: 'Go', i: 'star', all: 0, c: [] }], x = layoutTo({ groups: g }, 'xbox', 390); assert.equal(layoutOf(null), 'standard'); assert.equal(layoutOf(x), 'xbox'); assert.equal(x.groups.length, 1); assert.equal(layoutOf(cleanKeys(JSON.parse(JSON.stringify(x)))), 'xbox'); assert.equal(layoutOf({ ...x, from: '' }), 'mine'); assert.equal(layoutOf(layoutTo(x, 'standard', 390)), 'standard');
  assert.equal(smallPic({ look: { tFire: { c: 'red' } } }), null); const pic = smallPic(x); assert.ok(pic.length > 10 && pic.every(q => q.x > 0 && q.x < 64 && q.y > 0 && q.y < 36));
});
test('nothing a player made is lost by choosing another layout: each has its own place among the choices', () => {
  const own = c => cleanKeys({ look: { tFire: { c } } }), pick = (s, v) => layoutPick(s.keys, s.mine, v, 390), tint = s => s.keys.look.tFire && s.keys.look.tFire.c; let s = pick({ keys: own('red'), mine: null }, 'xbox'); assert.equal(s.mine.length, 1); assert.deepEqual(ownLayouts(s.keys, s.mine).own.map(o => o.v), ['mine0']);
  s = { ...s, keys: { ...s.keys, from: '', look: { ...s.keys.look, tFire: { c: 'blue' } } } }; assert.deepEqual(ownLayouts(s.keys, s.mine).own.map(o => o.v), ['mine0', 'mine']); assert.equal(ownLayouts(s.keys, s.mine).on, 'mine');
  s = pick(s, 'standard'); s = pick(s, 'mine0'); assert.equal(tint(s), 'red'); s.keys.look.tFire.c = 'green'; s = pick(s, 'mine1'); assert.equal(tint(s), 'blue'); assert.equal(ownLayouts(s.keys, s.mine).on, 'mine1'); s = pick(s, 'mine0'); assert.equal(tint(s), 'green'); assert.equal(s.mine.length, 2);
});
test('a dragged button takes the line of the nearest one within reach, across and down each on its own', () => {
  const at = (left, top) => ({ left, top, width: 50, height: 50 }), others = [at(100, 100), at(107, 300)]; assert.deepEqual(snapTo(at(103, 200), others), { left: 100, top: 200, x: 125, y: null }); assert.deepEqual(snapTo(at(200, 296), others), { left: 200, top: 300, x: null, y: 325 }); assert.deepEqual(snapTo(at(200, 200), others), { left: 200, top: 200, x: null, y: null });
});
test('a phone layout saved while there was an Upright button still loads, without it, and keeps the rest', () => {
  const p = { ax: 1, ay: 1, x: 40, y: 40, s: 1 }, v = cleanKeys({ wide: { all: 1, own: { tDown: p, tFire: p } }, look: { tDown: { c: 'red' }, tFire: { c: 'red' } }, groups: [{ k: 0, n: 'Go', i: 'star', all: 0, c: [{ id: 'tDown' }, { id: 'tFire' }] }] });
  assert.ok(!JSON.stringify(v).includes('tDown')); assert.ok(v.wide.own.tFire); assert.equal(v.look.tFire.c, 'red'); assert.deepEqual(v.groups[0].c, [{ id: 'tFire' }]);
});
