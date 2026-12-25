// Orders for a giant (the sandbox's set: go, strike, follow, stop, order: null) and a soldier giants keep away from (sim/extras.js shy): off unless somebody uses them.
import { test, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { createWorld, setCommand, emptyCommand, sanitizeSbx, drainEvents, step, setExtra, extraOf, stateHash, playScene, sandboxReset, SCENE, SBX } from '../src/sim/index.js';
import { encodeSnapshot } from '../src/net/protocol.js';

// the range in the lab: one giant of our own on its open strip (z near 0), a target to order it at, held still on the floor the giant stands on
function lab() {
  const w = createWorld({ battle: 'range', seats: [0], seed: 7, sandbox: true });
  ops(w, [{ op: 'remove', giant: 0 }, { op: 'giant', at: [-30, 0, 0] }]); const g = w.giants[w.giants.length - 1];
  return { w, g };
}
const T = 12, R = 14; // the target the tests order giants at, and the ring kept round him (m)
const ops = (w, list) => { drainEvents(w); setCommand(w, 0, { ...emptyCommand(), sbx: list }); step(w); return drainEvents(w).filter(e => e.type === 'sbx'); };
const idle = (w, s, each) => { for (let i = 0; i < s * 60; i++) { setCommand(w, 0, emptyCommand()); step(w); if (each) each(drainEvents(w)); } };
const flat = (g, s) => Math.hypot(g.pos.x - s.pos.x, g.pos.z - s.pos.z);
const hold = (w, id, x) => ops(w, [{ op: 'set', id, at: [x, w.giants.at(-1).pos.y + 1.07, 0], frozen: true }]);
let scene = null; afterEach(() => { if (scene) sandboxReset(scene); scene = null; });

test('a giant order is sanitized to one order, the same again when sanitized twice, and nothing else is let through', () => {
  const clean = l => sanitizeSbx(l);
  assert.deepEqual(clean({ op: 'set', giant: 0, go: [1e9, -3] }), [{ op: 'set', giant: 0, go: [SBX.far, -3] }]);
  assert.deepEqual(clean({ op: 'set', giant: 0, follow: { id: 4, d: -2 } }), [{ op: 'set', giant: 0, follow: { id: 4, d: 0 } }]);
  assert.deepEqual(clean({ op: 'set', giant: 0, stop: true, strike: 3 }), [{ op: 'set', giant: 0, stop: true }]);
  assert.deepEqual(clean({ op: 'set', giant: 0, order: null, go: [1, 2] }), [{ op: 'set', giant: 0, order: null }]);
  for (const o of [{ go: [1] }, { go: [1, NaN] }, { strike: -1 }, { strike: 1.5 }, { follow: { id: 1 } }, { stop: 1 }, { order: false }]) assert.equal(clean({ op: 'set', giant: 0, ...o }), null, JSON.stringify(o));
  for (const o of [{ go: [3, 4] }, { strike: 2 }, { follow: { id: 1, d: 6 } }, { stop: true }, { order: null }]) { const a = clean({ op: 'set', giant: 0, ...o }); assert.deepEqual(clean(a), a); }
});

test('a world where no giant has an order and no soldier is kept away from steps exactly as it always did', () => {
  const s = SCENE['deepwood-hunt'], until = s.tick + 600, hashes = w => { const h = []; return [h, x => { if (x.tick % 60 === 0) h.push(stateHash(x)); }]; };
  const [ha, ea] = hashes(), a = playScene(s, [], { tick: until, each: ea }); sandboxReset(a);
  // the same, but each soldier given no shy and each giant's order taken back when it had none: both are no-ops
  const log = [{ t: s.tick + 1, p: 0, c: { ...emptyCommand(), sbx: [0, 1, 2, 3, 4, 5, 6, 7].map(i => ({ op: 'set', giant: i, order: null })) } }];
  const [hb, eb] = hashes(), b = scene = playScene(s, log, { tick: until, each: w => { if (w.tick === s.tick) for (const m of w.soldiers) setExtra(w, m.id, { shy: null }); eb(w); } });
  assert.equal(b.shy, undefined); assert.ok(b.giants.every(g => !g.order)); assert.deepEqual(hb, ha); assert.equal(stateHash(b), stateHash(a));
});

test('go: the giant walks to the point and stands there', () => {
  const { w, g } = lab(), [e] = ops(w, [{ op: 'set', giant: g.i, go: [20, 0] }]); assert.ok(e.ok); assert.deepEqual(e.order, { go: [20, 0] });
  idle(w, 15); assert.ok(Math.hypot(g.pos.x - 20, g.pos.z) < 2, `at ${g.pos.x}, ${g.pos.z}`);
  const x = g.pos.x; idle(w, 3); assert.equal(g.pos.x, x, 'there, it stays');
});

test('strike: the giant goes for that soldier and winds up its blows at him', () => {
  const { w, g } = lab(); hold(w, T, 15); const [e] = ops(w, [{ op: 'set', giant: g.i, strike: T }]); assert.ok(e.ok);
  let at = 0; idle(w, 15, evs => { for (const v of evs) if (v.type === 'giantWindup' && v.id === T && !at) at = w.tick; });
  assert.ok(at > 0, 'a blow wound up at him'); assert.equal(g.target, T); assert.ok(flat(g, w.soldiers[T]) < g.L * 1.5);
  assert.equal(ops(w, [{ op: 'set', giant: g.i, strike: 9999 }])[0].ok, false, 'nobody by that id: refused');
});

test('follow: the giant keeps d metres from that soldier, and comes after him when he moves', () => {
  const { w, g } = lab(), t = w.soldiers[T]; hold(w, T, 0); ops(w, [{ op: 'set', giant: g.i, follow: { id: T, d: 10 } }]);
  idle(w, 12); assert.ok(Math.abs(flat(g, t) - 10) < 1.5, `${flat(g, t)} m`); assert.equal(g.target, -1, 'it follows, it does not hunt');
  hold(w, T, 20); idle(w, 12); assert.ok(Math.abs(flat(g, t) - 10) < 1.5, `${flat(g, t)} m after he moved`); assert.ok(g.pos.x > 0);
});

test('stop: the giant stands where it is, and with the order taken back it chooses for itself again', () => {
  const { w, g } = lab(); ops(w, [{ op: 'set', giant: g.i, go: [20, 0] }]); idle(w, 3); const x0 = g.pos.x; assert.ok(x0 > -24, 'it was walking');
  ops(w, [{ op: 'set', giant: g.i, stop: true }]); const x = g.pos.x; idle(w, 5); assert.equal(g.pos.x, x); assert.equal(g.hunt, 0); assert.equal(g.target, -1);
  const [e] = ops(w, [{ op: 'set', giant: g.i, order: null }]); assert.equal(e.order, null); assert.equal(g.order, null);
  let hunted = false; idle(w, 20, () => { if (g.hunt === 2) hunted = true; }); assert.ok(hunted, 'its own senses again: it hunts');
});

// the lab's giant left to itself for 20 s with target T held still in its way: how often it took him as its target, and how near it came
function alone(shy) {
  const { w, g } = lab(), t = w.soldiers[T]; hold(w, T, 0); if (shy) setExtra(w, T, { shy });
  let n = 0, least = Infinity; idle(w, 20, () => { if (g.hunt === 2 && g.target === T) n++; least = Math.min(least, flat(g, t)); }); return { n, least };
}

test('left to itself, the lab\'s giant does take the held soldier as its target and comes near him', () => {
  const { n, least } = alone(0); assert.ok(n > 0); assert.ok(least < R, `${least} m`);
});

test('a soldier giants keep away from is never their target, and the giant never walks nearer him than r', () => {
  const { n, least } = alone(R); assert.equal(n, 0); assert.ok(least >= R - 1e-9, `came to ${least} m`);
  const { w, g } = lab(), t = w.soldiers[T]; hold(w, T, 0);
  assert.equal(setExtra(w, T, { shy: R }), true); assert.equal(w.shy, true); assert.equal(extraOf(w, T).shy, R);
  assert.equal(encodeSnapshot(w).xs, undefined, 'rules only: in no snapshot');
  // ordered across him or at him: it waits at his ring, and winds up nothing at him
  ops(w, [{ op: 'set', giant: g.i, go: [20, 0] }]); let low = Infinity; idle(w, 15, () => { low = Math.min(low, flat(g, t)); });
  assert.ok(low >= R - 1e-9, `came to ${low} m`); assert.ok(g.pos.x < 0, 'he stands across its way');
  ops(w, [{ op: 'set', giant: g.i, strike: T }]); let wound = false; low = Infinity; idle(w, 10, evs => { low = Math.min(low, flat(g, t)); if (evs.some(v => v.type === 'giantWindup' && v.id === T)) wound = true; });
  assert.equal(wound, false); assert.notEqual(g.target, T); assert.ok(low >= R - 1e-9);
  // put inside its ring, it walks out
  ops(w, [{ op: 'set', giant: g.i, stop: true }]); hold(w, T, g.pos.x + 3); ops(w, [{ op: 'set', giant: g.i, order: null }]); assert.ok(flat(g, t) < R); idle(w, 15); assert.ok(flat(g, t) >= R - 1e-9, `${flat(g, t)} m`);
  setExtra(w, T, { shy: null }); assert.equal(w.shy, undefined, 'none left: the world is as it was');
});
