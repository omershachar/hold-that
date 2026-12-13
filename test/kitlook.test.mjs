import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { opRoom, camoOf, strobeAt, jointFrame, helmetShape, vestShape, glassesShape, TORSO, KIT_LIGHTS } from '../src/client/kitlook.js';

test('the weightless rooms a player can pick, and the white room, dress their soldiers in kit, and the rooms with gravity do not', () => {
  for (const m of ['steel', 'sphere', 'deep', 'hull', 'dojo']) assert.equal(opRoom(m), true, m);
  for (const m of ['forest', 'wilds', 'deepwood', 'lab', undefined]) assert.equal(opRoom(m), false, String(m));
});

test('Kestrel wears dark slate and Condor coyote tan, and a third army takes a side\'s cloth', () => {
  const lum = hex => new THREE.Color(hex).getHSL({}, THREE.SRGBColorSpace).l;
  assert.ok(lum(camoOf(0).camo[3]) < 0.25 && lum(camoOf(1).camo[3]) > 0.4);
  assert.equal(camoOf(2), camoOf(0)); assert.equal(camoOf(-1), camoOf(1));
});

test('the helmet\'s strobe blinks on each soldier\'s own beat, and holds still with the motion setting off', () => {
  const lit = id => { let n = 0; for (let t = 0; t < 1.6; t += 0.01) if (strobeAt(t, id) === 1) n++; return n; };
  assert.ok(lit(0) > 3 && lit(0) < 15); assert.notEqual(strobeAt(0, 0), strobeAt(0, 1));
  for (let t = 0; t < 2; t += 0.1) assert.equal(strobeAt(t, 3, 0), 0.5);
});

test('a pad sits outside its joint, on the side the joint points to, along the limb', () => {
  const hip = new THREE.Vector3(0, 0, 0), knee = new THREE.Vector3(0, -0.4, 0.2), ankle = new THREE.Vector3(0, -0.8, 0), m = jointFrame(hip, knee, ankle, ankle.clone().sub(knee), 0.07);
  const p = new THREE.Vector3().setFromMatrixPosition(m), z = new THREE.Vector3().setFromMatrixColumn(m, 2), y = new THREE.Vector3().setFromMatrixColumn(m, 1);
  assert.ok(p.z > knee.z + 0.06, 'out in front of a knee bent forward'); assert.ok(Math.abs(z.length() - 1) < 1e-6 && Math.abs(y.dot(z)) < 1e-6);
  const straight = jointFrame(hip, new THREE.Vector3(0, -0.4, 0), ankle, new THREE.Vector3(0, -1, 0), 0.07, undefined, new THREE.Vector3(0, 0, 1));
  assert.ok(new THREE.Vector3().setFromMatrixPosition(straight).z > 0.06, 'a straight leg takes the fallback side');
});

test('the helmet covers the top of the head and the vest wraps the torso, with the lights on their surface', () => {
  const box = g => { g.computeBoundingBox(); return g.boundingBox; };
  const h = box(helmetShape()); assert.ok(h.max.y > 0.17 && h.min.x < -0.16 && h.max.x > 0.16, 'over a head 0.3 wide and 0.32 tall');
  const v = box(vestShape()); assert.ok(v.min.x < -TORSO.w / 2 && v.max.x > TORSO.w / 2 && v.max.z > TORSO.d / 2 + 0.05 && v.min.z < -TORSO.d / 2 - 0.15, 'plates and pouches in front, the pack behind');
  assert.ok(KIT_LIGHTS.patch.at[2] > TORSO.d / 2 + 0.04 && KIT_LIGHTS.nozzle.at[2] < -TORSO.d / 2);
  const g = box(glassesShape()); assert.ok(g.max.z > 0.35 && g.max.x < 0.5, 'the glasses sit forward in the visor\'s frame');
  for (const geo of [helmetShape(), vestShape()]) assert.ok(geo.attributes.color && geo.attributes.uv && geo.attributes.position.count < 12000, 'vertex shades, a texture\'s place, and a modest size');
});
