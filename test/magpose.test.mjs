// A change of magazine as it is drawn (magpose.js), against the rules' own stages (constants.AMMO): the magazine is out and home when the rules say, one is in the hand all the way between,
// nothing it draws jumps from one frame to the next, and a magazine put in its place does not remember how it was turned a frame ago.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { AMMO } from '../src/sim/constants.js';
import { changePose, newPose, seatMag } from '../src/client/magpose.js';

const FRAME = 1 / 60, FINE = 1 / 240;
const plans = [['gun', false], ['gun', true], ['m24', false], ['m24', true]];

test('The magazine is out of the weapon and home in it when the rules say, in every change', () => {
  for (const [kind, drop] of plans) {
    const C = AMMO[kind][drop ? 'drop' : 'keep'], P = newPose(); let out = null, home = null;
    for (let at = 0; at <= C.t; at += FINE) { changePose(at, C, drop, 0, P); if (out == null && !P.seated) out = at; if (out != null && home == null && P.seated) home = at; }
    assert.ok(Math.abs(out - C.out) < 0.01 && Math.abs(home - C.in) < 0.01, `${kind} ${drop ? 'dropped' : 'kept'}: out at ${out}, home at ${home}`);
  }
});

test('In the ordinary change the hand holds a magazine all the way from the old one coming out to the new one going home, with no more than a moment between', () => {
  for (const kind of ['gun', 'm24']) {
    const C = AMMO[kind].keep, P = newPose(); let empty = 0, worst = 0;
    for (let at = C.out; at < C.in; at += FINE) { changePose(at, C, false, 0, P); if (P.held == null) { empty += FINE; worst = Math.max(worst, empty); } else empty = 0; }
    assert.ok(worst <= 0.06, `${kind}: nothing in the hand for ${worst.toFixed(2)} s`);
  }
});

test('Nothing in a change jumps: how far the magazine is out, how far it is from the belt and the gun and hand coming up each move a little a frame, at 60 and at 144 frames a second', () => {
  for (const [kind, drop] of plans) for (const dt of [FRAME, 1 / 144]) {
    const C = AMMO[kind][drop ? 'drop' : 'keep'], P = newPose(); let was = null, worst = 0, where = '';
    for (let at = 0; at <= C.t; at += dt) { changePose(at, C, drop, 0, P); if (was) for (const f of ['gun', 'hand', 'belt', 'slide']) { if (f === 'slide' && !(P.held && was.held)) continue; /* (not drawn when no magazine is in the hand) */ const d = Math.abs(P[f] - was[f]) * FRAME / dt; if (d > worst) { worst = d; where = `${f} at ${at.toFixed(2)}`; } } was = { ...P }; }
    assert.ok(worst <= 0.18, `${kind} ${drop ? 'dropped' : 'kept'}: ${where} moves ${worst.toFixed(2)} of its way in one frame`);
  }
});

test('The drawn magazine is put at its place the same however it was turned the frame before (it is given the world turn each frame, and kept it in y and z)', () => {
  const M = { at: new THREE.Vector3(0.01, -0.07, -0.14), lean: 0.2, len: 0.17 }, g = new THREE.Group();
  for (let i = 0; i < 5; i++) {
    g.quaternion.setFromEuler(new THREE.Euler(0.4 + i, 1.1 * i, -0.7 * i)); seatMag(g, M, 0.3);
    assert.ok(Math.abs(g.rotation.x + M.lean) < 1e-9 && g.rotation.y === 0 && g.rotation.z === 0, `turn ${g.rotation.toArray()}`);
  }
});
