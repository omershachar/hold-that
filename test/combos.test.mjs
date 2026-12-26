// Combos (src/client/combos.js): one press that does several things
import test from 'node:test'; import assert from 'node:assert/strict';
import { planOf, makeRunner, begunBy, bindTo, freeSlot, READY, readyChord, setupCode, readSetup, WITH, MINE } from '../src/client/combos.js';
import { cleanKeys, withGroups, slotOf, SLOTS, GROUPS_MAX } from '../src/client/touchkeys.js';
const rig = (o = {}) => { const log = [], w = { able: true, orders: true, ...o }; return { log, w, r: makeRunner({ down: id => log.push('+' + id), up: (id, c) => log.push((c ? '!' : '-') + id), order: (o, who) => log.push(o + who), able: () => w.able, canOrder: () => w.orders }) }; }, run = (r, s) => { for (let i = 0; i < Math.round(s * 60); i++) r.tick(1 / 60); };
const g = (k, c, o = {}) => ({ k, n: 'x', i: 'star', all: 1, c, ...o });

test('steps go one after another, together, or a while later, and a held one makes the next wait for it', () => {
  const p = planOf([{ id: 'tPush', h: 1 }, { id: 'tTuck' }, { id: 'tKick', d: WITH }, { o: 'gate', who: 'all', d: 3 }]);
  assert.deepEqual([p[0].at, p[0].end], [0, 0.5]); assert.ok(Math.abs(p[1].at - 0.62) < 1e-9 && p[2].at === p[1].at); assert.ok(Math.abs(p[3].at - (p[1].end + 1)) < 1e-9);
  const { log, r } = rig(); r.start(g(0, [{ id: 'tTuck' }, { id: 'tNade' }])); assert.deepEqual(log, ['+tTuck'], 'the first is done at the press'); run(r, 1); assert.deepEqual(log, ['+tTuck', '-tTuck', '+tNade', '-tNade']); assert.ok(!r.busy);
});
test('a step held as long as the button is let go with it, and one let go before its turn is a tap', () => {
  const { log, r } = rig(); r.start(g(0, [{ id: 'tLineL', h: MINE }, { id: 'tLineR', d: WITH, h: MINE }])); run(r, 3); assert.deepEqual(log, ['+tLineL', '+tLineR']); r.release(0); run(r, 0.1); assert.deepEqual(log.slice(2), ['-tLineL', '-tLineR']);
  const b = rig(); b.r.start(g(0, [{ id: 'tTuck' }, { id: 'tGrab', h: MINE }])); b.r.release(0); run(b.r, 1); assert.deepEqual(b.log, ['+tTuck', '-tTuck', '+tGrab', '-tGrab']);
});
test('stopped, or its player out, a combo lets go of all it holds as if taken away, and does no more', () => {
  const { log, r } = rig(); r.start(g(0, [{ id: 'tPush', h: 2 }, { id: 'tNade' }])); r.stop(); assert.deepEqual(log, ['+tPush', '!tPush']); run(r, 3); assert.equal(log.length, 2);
  const b = rig(); b.r.start(g(0, [{ id: 'tPush', h: 2 }, { id: 'tNade' }])); b.w.able = false; run(b.r, 3); assert.deepEqual(b.log, ['+tPush', '!tPush']);
  const c = rig({ orders: false }); c.r.start(g(0, [{ o: 'gate', who: 'all' }])); assert.deepEqual(c.log, []); assert.ok(!c.r.busy);
});
test('pressed again a combo starts over, two run side by side, and one press is one run', () => {
  const { log, r } = rig(); r.start(g(0, [{ id: 'tPush', h: 2 }])); r.start(g(0, [{ id: 'tPush', h: 2 }])); assert.deepEqual(log, ['+tPush', '!tPush', '+tPush']); r.start(g(1, [{ o: 'gate', who: 2 }])); assert.equal(log.at(-1), 'gate2'); run(r, 9); assert.equal(log.filter(x => x === '+tPush').length, 2);
});
test('two buttons held go before one, the first of them has to be down, and a press belongs to one combo', () => {
  const G = [g(0, [{ id: 'tNade' }], { key: ['KeyG'] }), g(1, [{ id: 'tTuck' }], { key: ['ShiftLeft', 'KeyG'], pad: [4, 2] }), g(2, [], { key: ['KeyJ'] })];
  assert.equal(begunBy(G, 'key', 'KeyG', () => false).k, 0); assert.equal(begunBy(G, 'key', 'KeyG', c => c === 'ShiftLeft').k, 1); assert.equal(begunBy(G, 'pad', 2, () => false), null); assert.equal(begunBy(G, 'key', 'KeyJ', () => true), null, 'an empty one leaves its key alone');
  bindTo(G, 2, 'key', ['KeyG']); assert.equal(G[0].key, undefined); assert.deepEqual(G[1].key, ['ShiftLeft', 'KeyG']); bindTo(G, 1, 'pad', null); assert.equal(G[1].pad, undefined);
});
test('what is stored is cleaned: only known steps, times and buttons, never the browser\'s keys, and an old group stays as it was', () => {
  const v = cleanKeys({ groups: [{ k: 11, n: 'a', all: 1, key: ['ControlLeft'], pad: [9], c: [{ id: 'xGun', d: 9, h: 2 }, { id: 'tPause' }, { o: 'gate', who: 7, d: 0 }] }, { k: 0, n: 'b', key: ['KeyQ', 'KeyQ'], pad: [4, 12], c: [{ id: 'tTuck' }] }, { k: 12, c: [] }] }).groups;
  assert.deepEqual(v, [{ k: 11, n: 'a', i: 'star', all: 1, c: [{ id: 'xGun', h: 2 }, { o: 'gate', who: 'all', d: 0 }] }, { k: 0, n: 'b', i: 'star', all: 0, c: [{ id: 'tTuck' }], pad: [4, 12] }]);
  for (const k of ['Escape', 'Enter', 'F5', 'AltLeft', '__proto__']) assert.equal(cleanKeys({ groups: [{ k: 0, key: [k] }] }).groups[0].key, undefined, k);
  assert.equal(SLOTS.length, GROUPS_MAX); for (let k = 0; k < GROUPS_MAX; k++) assert.equal(slotOf(`tG${k}`), k); assert.equal(slotOf('tG12'), -1);
});
test('a combo deleted takes its button and look along, and the ready ones are whole as they come', () => {
  const p = { ax: 1, ay: 1, x: 5, y: 5, s: 1 }, v = withGroups({ wide: { all: 1, own: { tG7: p, tFire: p } }, look: { tG7: { c: 'red' } }, groups: [{ k: 7, c: [] }] }, G => { G.length = 0; }); assert.ok(!v.wide.own.tG7 && v.wide.own.tFire && !v.look.tG7);
  READY.forEach((r, i) => assert.deepEqual(cleanKeys({ groups: [{ k: i, n: r.n, i: r.i, all: 1, c: r.c }] }).groups[0].c, r.c)); assert.equal(freeSlot([{ k: 0 }, { k: 2 }]), 1); assert.equal(freeSlot(SLOTS.map((_, k) => ({ k }))), -1);
});
test('a setup says which ready keyboard it plays on without a mouse, and a name nobody made is dropped', () => {
  const s = { keys: { push: 'Space' }, pad: null, touch: cleanKeys(null), mine: [] }; assert.equal(readSetup(setupCode({ ...s, noMouse: 'arrows' })).noMouse, 'arrows'); const r = readSetup(setupCode({ ...s, noMouse: 'arrows', turnSpeed: 9000, keyAim: 0 })); assert.deepEqual([r.turnSpeed, r.keyAim], [300, 0]); assert.ok(!('turnSpeed' in readSetup(setupCode({ ...s, noMouse: 'arrows', turnSpeed: 'fast' })))); for (const bad of ['toString', 7, 'x']) assert.ok(!('noMouse' in readSetup(setupCode({ ...s, noMouse: bad }))));
});
test('a setup goes out as a code and comes back the same, over line breaks, and nonsense is refused', () => {
  const s = { keys: { push: 'Space', nade: 'KeyV' }, pad: { 1: 2, 2: 1 }, touch: cleanKeys({ groups: [g(0, [{ id: 'tNade' }], { n: 'ירי ⚡', key: ['KeyG'] })] }), mine: [] }, code = setupCode(s); assert.deepEqual(readSetup(` ${code.slice(0, 20)}\n${code.slice(20)}`), s);
  for (const bad of ['HT1.' + btoa('{}'), '', 'hello', 'HT1.', 'HT1.!!!!', 'HT1.' + btoa('7'), code.slice(0, 40)]) assert.equal(readSetup(bad), null, bad);
  assert.deepEqual(readSetup('HT1.' + btoa(JSON.stringify({ keys: { push: '<b>', nade: 7, tuck: 'Escape', use: 'constructor' }, touch: { groups: 'x' }, mine: 9 }))), { keys: {}, pad: null, touch: cleanKeys(null), mine: [] });
});
test('the ready combos\' keys are known as theirs, and a setup says the mouse is in the left hand', () => { for (const r of READY) if (r.key) assert.ok(readyChord(r.key), r.n); assert.ok(!readyChord(['KeyG'])); const s = { keys: { push: 'Space' }, pad: null, touch: cleanKeys(null), mine: [], kv: 5, mouseLeft: 1 }; assert.deepEqual(readSetup(setupCode(s)), s); });
