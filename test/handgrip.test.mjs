import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Vector3 as V } from 'three';
import { gripPoint, fpGrip, FP } from '../src/client/handgrip.js';
import { HOLD, R } from '../src/sim/index.js';

const me = (o = {}) => ({ pos: new V(0, 0, 0), up: new V(0, 1, 0), full: false, ...o });
const look = new V(0, 0, -1);

test('a suit held puts your hand on the point of it the rules hold, wherever the held suit is drawn', () => {
  const other = { pos: new V(0, 0, -0.8), rpos: new V(0.1, 0, -0.8) };
  const at = gripPoint(me({ hold: other, holdS: { p: new V(0, 0.3, 0.2) } }), look, new V());
  assert.ok(at.distanceTo(new V(0.1, 0.3, -0.6)) < 1e-9, at.toArray().join());
});

test('a suit held on a mirror, with no grip point sent, is reached HOLD.arm from the shoulders toward it', () => {
  const at = gripPoint(me({ hold: { pos: new V(0, HOLD.shoulder, -3) } }), look, new V());
  assert.ok(Math.abs(at.y - HOLD.shoulder) < 1e-9 && Math.abs(at.z + HOLD.arm) < 1e-9);
});

test('the steel held puts the hand on the surface across from the shoulders, a little along the look', () => {
  const at = gripPoint(me({ grab: true, contact: { n: new V(1, 0, 0) } }), new V(0, 0, -1), new V());
  assert.ok(Math.abs(at.x + R) < 1e-9, 'on the surface, R from the middle'); assert.ok(Math.abs(at.y - HOLD.shoulder) < 1e-9); assert.ok(at.z < -0.2, 'ahead along the look');
});

test('nothing held, a crawl, or a frozen suit puts no hand anywhere', () => {
  assert.equal(gripPoint(me(), look, new V()), null);
  assert.equal(gripPoint(me({ grab: true, crawl: {}, contact: { n: new V(1, 0, 0) } }), look, new V()), null);
  assert.equal(gripPoint(me({ full: true, hold: { pos: new V() }, holdS: { p: new V() } }), look, new V()), null);
});

test('a grip behind the eye or past an arm is kept where a hand can be seen and reached', () => {
  const near = fpGrip(new V(0, 0, 0.4)); assert.equal(near.z, -FP.near);
  const far = fpGrip(new V(0.2, -0.1, -3)); assert.ok(Math.abs(far.length() - FP.far) < 1e-9);
  const low = fpGrip(new V(0.9, -2, -0.5)); assert.equal(low.x, FP.x); assert.equal(low.y, FP.low);
});
