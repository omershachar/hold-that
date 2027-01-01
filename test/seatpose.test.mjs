// How a body sits, and how it gets to the seat (src/client/seatpose.js)
import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { SEATED, seatEase, seatLegs, seatGlide, seatGo, seatTurn, yawTo } from '../src/client/seatpose.js';
import { HIP, LEG } from '../src/client/rig.js';

test('sitting, the thighs lie near level and the soles are on the floor, with neither leg longer than it is', () => {
  const r = { feet: [0, 1].map(() => new THREE.Vector3(0, -0.8, 0)), vel: [0, 1].map(() => new THREE.Vector3(1, 1, 1)), poles: [0, 1].map(() => new THREE.Vector3(0, 0, 1)), stride: 1 }; seatLegs(1, r);
  for (let i = 0; i < 2; i++) { const d = r.feet[i].clone().sub(HIP[i]), l = d.length(), way = d.clone().normalize(), out = r.poles[i].clone().addScaledVector(way, -r.poles[i].dot(way)).normalize(), half = Math.sqrt(LEG.thigh ** 2 - (l / 2) ** 2); assert.ok(l < 2 * LEG.thigh, `${l}`); const knee = HIP[i].clone().addScaledVector(way, l / 2).addScaledVector(out, half); assert.ok(Math.abs(knee.y - HIP[i].y) < 0.16 && knee.z > 0.35, `${knee.toArray()}`); assert.equal(r.vel[i].length(), 0); }
});

test('he is drawn on his way down to the seat and up from it, with no jump between two frames, whatever the display', () => {
  for (const hz of [30, 60, 144]) { const V = (...a) => new THREE.Vector3(...a), s = { sits: null, pos: V(0, 1, 1.4), ppos: V(0, 1, 1.4), q: new THREE.Quaternion(), pturn: new THREE.Quaternion(), rturn: new THREE.Quaternion(), rpos: V() }; let was = s.pos.clone(), most = 0; const turned = new THREE.Quaternion().setFromAxisAngle(V(0, 1, 0), 3);
    const frames = n => { for (let i = 0; i < n * hz; i++) { s.rpos.copy(s.pos); s.rturn.copy(s.q); seatGlide(s, 1 / hz, true); most = Math.max(most, s.rpos.distanceTo(was) * hz); was.copy(s.rpos); } };
    s.sits = 7; s.pos.set(0, 0.7, 0); s.q.copy(turned); seatGo(s, true); s.ppos.copy(s.pos); s.pturn.copy(s.q); frames(1); assert.ok(s.rpos.distanceTo(s.pos) < 1e-9 && s.rturn.angleTo(turned) < 1e-6); s.sits = null; s.pos.set(0, 1, 1.4); s.q.identity(); seatGo(s, true); s.ppos.copy(s.pos); s.pturn.copy(s.q); frames(0.2); const a = s.rturn.angleTo(turned); assert.ok(a > 0.5 && a < 2.5, `half way round: ${a}`); frames(1); assert.ok(s.rturn.angleTo(s.q) < 1e-6); assert.ok(s.rpos.distanceTo(s.pos) < 1e-9); assert.equal(s.glide, null); assert.ok(most < 8, `${hz} ${most}`); }
});

test('the view comes round the short way, and all of it', () => { const V = { t: SEATED.glide, turn: yawTo(3, -3) }; let a = 0; for (let i = 0; i < 60; i++) a += seatTurn(V, 1 / 60); assert.ok(Math.abs(a - (2 * Math.PI - 6)) < 1e-9, `${a}`); assert.equal(seatTurn(V, 0.1), 0); assert.equal(seatEase(0.005, false, 0.01), 0); });
