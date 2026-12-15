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
  const behind = fpGrip(new V(0, 0, 0.4)); assert.ok(behind.z <= -FP.near && behind.y === FP.rest.y, 'behind the eye: the hand is at its low place');
  const far = fpGrip(new V(-0.2, -0.1, -3)); assert.ok(Math.abs(far.length() - FP.far) < 1e-9);
  const wide = fpGrip(new V(-0.9, -0.8, -1.3)); assert.ok(wide.x >= -FP.x && wide.y >= FP.low - 1e-9);
});

test('whatever wall you hold and wherever you look, the arm lies over the middle of the view only when what it holds is there', () => {
  let drawn = 0;
  for (const side of [-1, 1]) for (let yaw = -180; yaw < 180; yaw += 10) for (let pitch = -80; pitch <= 80; pitch += 10) for (const d of [0.4, 0.7, 1]) {
    const a = yaw * Math.PI / 180, b = pitch * Math.PI / 180, raw = new V(Math.sin(a) * Math.cos(b), Math.sin(b), -Math.cos(a) * Math.cos(b)).multiplyScalar(d);
    const off = Math.acos(-raw.z / d) * 180 / Math.PI, across = raw.x * -side > FP.across; if (off < 60 && !across) continue;
    const hand = fpGrip(raw.clone(), side), shoulder = new V(0.3 * side, -0.5, 0.05); drawn++;
    for (let u = 0; u <= 1; u += 0.02) { const q = shoulder.clone().lerp(hand, u); if (q.z > -0.06) continue; assert.ok(Math.hypot(q.x / q.z, q.y / q.z) > 0.36, `side ${side} yaw ${yaw} pitch ${pitch} at ${d} m: the arm is over the crosshair`); }
  }
  assert.ok(drawn > 1000);
});
