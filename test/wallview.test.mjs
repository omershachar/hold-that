// The wall as the floor (src/client/wallview.js): the view turns only by the player's own press, and his keys walk him where he looks along the wall.
import { test } from 'node:test'; import assert from 'node:assert/strict';
import { Quaternion, Vector3 } from 'three';
import { WV, newWallView, resetWallView, viewAble, viewDown, viewStep, viewWay } from '../src/client/wallview.js';
import { READY, MINE } from '../src/client/combos.js'; import { EXTRA } from '../src/client/touchkeys.js'; import { stepIcon } from '../src/client/touchicons.js'; import { WORDS } from '../src/client/words.js';
import { crawlAxes } from '../src/sim/physics.js'; import { climbs } from '../src/client/climbpose.js'; import { CASES } from '../src/sandbox/cases.js';

const DT = 1 / 60, N = new Vector3(0, 0, 1), Y = new Vector3(0, 1, 0);
const upOf = q => new Vector3(0, 1, 0).applyQuaternion(q), lookOf = (q, p) => new Vector3(0, 0, -1).applyQuaternion(q.clone().multiply(new Quaternion().setFromAxisAngle(new Vector3(1, 0, 0), p)));
// a view that looks along the wall and a little up it; and one that faces the wall
const view = () => ({ S: newWallView(), q: new Quaternion().setFromAxisAngle(Y, Math.PI / 2 - 0.2), p: 0.25 }), facing = () => ({ S: newWallView(), q: new Quaternion(), p: 0 });
const run = (v, secs, o) => { let most = 0; for (let t = 0; t < secs - 1e-9; t += DT) { const was = upOf(v.q); v.p = viewStep(v.S, { q: v.q, pitch: v.p, dt: DT, ...o }); most = Math.max(most, was.angleTo(upOf(v.q))); } return most; };

test("The view's up changes only on the View press, and comes back on the second press", () => {
  const v = view(), q0 = v.q.clone(), look = lookOf(v.q, v.p);
  run(v, 3, { n: N }); assert.ok(v.q.equals(q0) && v.p === 0.25, 'a climb with no press leaves the view exactly as it was');
  assert.equal(viewDown(v.S, { wall: false }), null, 'off a wall the press does nothing'); assert.equal(viewDown(v.S, { wall: true }), 'on');
  run(v, 0.25, { n: N }); assert.ok(upOf(v.q).angleTo(N) < 1e-4, 'within a quarter of a second the wall is the floor'); assert.ok(lookOf(v.q, v.p).angleTo(look) < 1e-3, 'and he looks at what he looked at');
  const q1 = v.q.clone(); run(v, 2, { n: N }); assert.ok(v.q.equals(q1), 'then it stays, with the mouse still');
  assert.equal(viewDown(v.S, { wall: true }), 'off'); run(v, 0.25, { n: N }); assert.ok(upOf(v.q).angleTo(Y) < 1e-4, 'the second press: level again'); assert.ok(lookOf(v.q, v.p).angleTo(look) < 1e-3);
  assert.equal(v.S.busy, false); const q2 = v.q.clone(); run(v, 1, { n: N }); assert.ok(v.q.equals(q2));
});

test('The look never leaves what he was looking at while the view turns', () => {
  const v = view(), look = lookOf(v.q, v.p); viewDown(v.S, { wall: true });
  for (let i = 0; i < 12; i++) { v.p = viewStep(v.S, { q: v.q, pitch: v.p, n: N, dt: DT }); assert.ok(lookOf(v.q, v.p).angleTo(look) < 1e-3, `frame ${i}`); }
});

test('Pressed facing the wall, he ends looking up it and not at his feet; pressed again, he faces the wall', () => {
  const v = facing(); viewDown(v.S, { wall: true }); run(v, 0.25, { n: N }); assert.ok(upOf(v.q).angleTo(N) < 1e-4); assert.ok(Math.abs(v.p + WV.keep) < 1e-3, 'a little down at his floor'); assert.ok(new Vector3(0, 0, -1).applyQuaternion(v.q).angleTo(Y) < 1e-3, 'up the wall is ahead');
  viewDown(v.S, { wall: true }); run(v, 0.25, { n: N }); assert.ok(upOf(v.q).angleTo(Y) < 1e-4); assert.ok(new Vector3(0, 0, -1).applyQuaternion(v.q).angleTo(new Vector3(0, 0, -1)) < 1e-3, 'the wall is ahead again'); assert.ok(Math.abs(v.p - WV.keep) < 1e-3);
});

test('Leaving the wall for any reason turns the view back within a quarter of a second', () => {
  for (const o of [{ n: null }, { n: null, floor: true }]) { const v = view(); viewDown(v.S, { wall: true }); run(v, 0.5, { n: N }); run(v, 0.25, o); assert.ok(upOf(v.q).angleTo(Y) < 1e-4, JSON.stringify(o)); run(v, 0.1, o); assert.equal(v.S.on, false); const q = v.q.clone(); run(v, 1, { n: N }); assert.ok(v.q.equals(q), 'and a wall met after that turns nothing'); }
  { const v = view(); viewDown(v.S, { wall: true }); run(v, 0.5, { n: N }); run(v, 0.1, { n: null, floor: true }); assert.equal(v.S.on, true, 'the lip of a ledge half way up is not the end of it'); run(v, 0.25, { n: N }); assert.ok(upOf(v.q).angleTo(N) < 1e-4, 'the wall above is his floor again'); }
  const v = view(); viewDown(v.S, { wall: true }); run(v, 0.5, { n: N }); run(v, WV.off / 2, { n: null }); assert.equal(v.S.on, true, 'a moment between two walls is not leaving'); assert.ok(upOf(v.q).angleTo(N) < 1e-4);
});

test('Round a corner on to the next wall the up follows it within a quarter of a second, and never faster than he was promised', () => {
  const v = view(), E = new Vector3(1, 0, 0); viewDown(v.S, { wall: true }); run(v, 0.5, { n: N });
  const most = run(v, 0.25, { n: E }); assert.ok(upOf(v.q).angleTo(E) < 1e-4); assert.ok(most < Math.PI / 2 / WV.turn * DT * 1.01, 'an even turn, no jump');
  resetWallView(v.S); assert.equal(v.S.on, false); assert.equal(viewAble(v.S, false), false);
});

test('W with the view turned walks him where he looks along the wall, and D to his right', () => {
  const v = view(); viewDown(v.S, { wall: true }); run(v, 0.5, { n: N }); v.q.multiply(new Quaternion().setFromAxisAngle(Y, -0.7)); v.p = -0.3; // (he looks somewhere else on his floor)
  const way = new Vector3(), w = new Vector3(), d = new Vector3(), look = lookOf(v.q, v.p); assert.ok(viewWay(v.q, N, way)); crawlAxes(v.q.toArray(), way.toArray(), N, w, d);
  const flat = look.clone().addScaledVector(N, -look.dot(N)).normalize(); assert.ok(w.angleTo(flat) < 1e-3, 'W is the look, flat on the wall'); assert.ok(Math.abs(w.dot(N)) < 1e-6);
  assert.ok(d.angleTo(new Vector3(1, 0, 0).applyQuaternion(v.q)) < 1e-3, 'D is the right of his screen');
});

test('A body whose up is the wall stands on it and walks; one that is upright climbs it', () => {
  const s = up => ({ contact: { n: N }, grab: true, crawl: null, up: new Vector3(...up) });
  assert.equal(climbs(s([0, 1, 0]), 14), true); assert.equal(climbs(s([0, 0, 1]), 14), false);
});

test('View is a ready-made combo on Shift and V, a step a phone and a pad can hold too, and the test room names both presses', () => {
  const r = READY.find(q => q.n === 'view'); assert.deepEqual(r.key, ['ShiftLeft', 'KeyV']); assert.deepEqual(r.c, [{ id: 'xView', h: MINE }]); assert.ok(EXTRA.includes('xView')); assert.equal(stepIcon({ id: 'xView' }), 'tScope');
  assert.equal(WORDS.set.combos.readyNames.view, 'View'); assert.equal(WORDS.set.keys.names.xView, 'View');
  const c = CASES.find(q => q.id === 'city-climb'); assert.ok(c.look.split(/\s+/).length <= 14, c.look); assert.match(c.look, /Shift, Ctrl and C/); assert.match(c.look, /Shift and V/);
});
