// A body with weight on its feet (src/client/weightgait.js): real runs of the rules (the row 'weight'), posed as the page poses them, without a renderer
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { bind, createWorld, setCommand, emptyCommand, step, MOVES, GRAV } from '../src/sim/index.js';
import { PLAY } from '../src/sim/playground.js';
import { poseLegs, solveArm, LEG } from '../src/client/rig.js';
import { newGround, stepGround, groundMode, groundTrunk, groundLow } from '../src/client/groundpose.js';
import { GAIT_W, HIPS, newWeight, stepWeight, weightHand, weightCross, weightEye, landingDip } from '../src/client/weightgait.js';

const V = () => new THREE.Vector3(), DT = 1 / 60, X = (PLAY.street.x[0] + PLAY.street.x[1]) / 2, FAST = { move: [0, 1], sprint: true, grab: true }, RUN = { move: [0, 1] }, Y = V().set(0, 1, 0);
// plan(t): what he does at t seconds (yaw: the way he looks, 0 down the street). Each frame gets where the balls of his feet are in the room, as the bones have them
function film(secs, plan, each) {
  const w = createWorld({ battle: 'duel', map: 'playground', moves: 'weight', crouch: true, freeHands: true, roll: true, lines: 'endless', seats: [0], seed: 7, noIntro: true, sandbox: true }); bind(w);
  const s = w.pilots[0].soldier; for (const o of w.soldiers) if (o !== s) { o.pos.set(100, PLAY.floor + 30, 100); o.puppet = true; } s.pos.set(X, PLAY.floor + 1.05, 100); s.vel.set(0, 0, 0);
  for (let i = 0; i < 20; i++) { setCommand(w, 0, emptyCommand()); step(w); } const A = s.anim = { ground: newGround() }, W = A.ground.W = newWeight(), q = new THREE.Quaternion(), qh = new THREE.Quaternion(), turn = new THREE.Quaternion(), F = [];
  for (let i = 0; i < secs * 60; i++) { const t = i * DT, { yaw = 0, ...c } = plan(t), look = [Math.sin(yaw), 0, -Math.cos(yaw)]; setCommand(w, 0, { ...emptyCommand(), ...c, aim: look, q: [0, Math.sin(-yaw / 2), 0, Math.cos(yaw / 2)] }); step(w);
    q.setFromAxisAngle(Y, Math.PI - yaw); const mode = groundMode(s, w.gravity, false, true); stepGround(A.ground, s.pos, s.vel, q, Y, mode, false, s.legs ? s.legs.crouch : 0, DT, t * 1000);
    stepWeight(W, { pos: s.pos, vel: s.vel, q, mode, pace: s.pace, crouch: s.legs ? s.legs.crouch : 0 }, DT); const trunk = groundTrunk(A.ground, q, Y, new THREE.Quaternion()); qh.copy(trunk).multiply(turn.setFromAxisAngle(Y, W.hip)); const r = poseLegs(s, qh, 5000 + t * 1000, DT);
    const mid = s.pos.clone(); if (r.hasN) mid.y -= r.sink; const L = [0, 1].map(k => { const kn = V(), an = V(); solveArm(HIPS[k], r.feet[k], r.poles[k], LEG.thigh, LEG.shin, kn, an); const ball = an.clone().addScaledVector(W.toe[k], GAIT_W.ball).applyQuaternion(qh).add(mid); return { hip: HIPS[k].clone().applyQuaternion(qh).add(mid), ball, ankle: an.applyQuaternion(qh).add(mid), knee: kn.applyQuaternion(qh).add(mid), down: W.feet[k].down }; });
    const f = { t, s, W: { ...W, tilt: W.tilt.clone(), dir: W.dir.clone(), feet: W.feet.map(x => ({ ...x })) }, sink: r.sink, L, v: Math.hypot(s.vel.x, s.vel.z), up: V().set(0, 1, 0).applyQuaternion(trunk), pos: s.pos.clone(), air: mode === 'air', steps: W.steps.splice(0) }; F.push(f); if (each) each(f); } return F; }
// how far the ball of a foot goes over the ground from where it came down until it leaves: a number a step
function drifts(F) { const out = []; for (const k of [0, 1]) { let at = null, far = 0; for (const f of F) { if (f.t < 0.25) continue; const l = f.L[k]; if (l.down) { if (!at) { at = l.ball.clone(); far = 0; } far = Math.max(far, Math.hypot(l.ball.x - at.x, l.ball.z - at.z)); } else if (at) { out.push(far); at = null; } } } return out; }

const DASH = t => t < 0.5 ? {} : t < 1.7 ? RUN : t < 4.5 ? FAST : {}, TURN = t => t < 0.3 ? {} : { ...FAST, yaw: t < 2 ? 0 : 1.5 }, CROUCH = t => t < 0.3 ? {} : { tuck: true, move: [0, t > 0.7 && t < 3 ? 1 : 0] };
test('a foot that is down stays on its place: from a stand to a sprint and a stop, round a sharp turn, and crouched', () => {
  for (const [name, plan, secs] of [['sprint', DASH, 6], ['turn', TURN, 3.4], ['crouch', CROUCH, 4]]) { const d = drifts(film(secs, plan)); assert.ok(d.length > 6, name + ' takes ' + d.length + ' steps'); assert.ok(Math.max(...d) < 0.03, name + ': a foot slid ' + Math.max(...d)); }
});
test('the steps come quicker the faster he goes, longer too, and each is told once, harder in a sprint', () => {
  const F = film(5, DASH), rate = (a, b) => F.filter(f => f.t >= a && f.t < b).flatMap(f => f.steps).filter(e => e.k === 'step').length / (b - a), run = rate(1, 1.7), fast = rate(3, 4.5);
  assert.ok(run > 3.6 && run < 4.7, 'run ' + run); assert.ok(fast > 5.2 && fast < 6.3, 'sprint ' + fast); const hard = t => F.find(f => f.t > t && f.steps.length).steps[0].hard; assert.ok(hard(3.5) > hard(1.4) + 0.2);
  assert.equal(F.flatMap(f => f.steps).filter(e => e.k === 'scuff').length, 1, 'one scuff at the hard stop');
});
test('he stands upright, leans forward in a sprint more than in a run, back with a foot ahead as he brakes, and into a turn', () => {
  const F = film(6, DASH), at = t => F.find(f => f.t >= t), lean = f => Math.atan2(-f.up.z, f.up.y) + f.W.lean, deg = 180 / Math.PI; assert.ok(Math.abs(lean(at(0.4))) * deg < 5); const run = lean(at(1.6)) * deg, fast = lean(at(4.2)) * deg; assert.ok(run > 3 && run < 10, 'run ' + run); assert.ok(fast > 15 && fast < 30, 'sprint ' + fast);
  const brake = F.filter(f => f.t > 4.6 && f.t < 4.95); assert.ok(Math.min(...brake.map(lean)) * deg < -8, 'back ' + Math.min(...brake.map(lean)) * deg); assert.ok(Math.max(...brake.flatMap(f => f.L.filter(l => l.down).map(l => f.pos.z - l.ball.z))) > 0.4, 'a foot ahead of him');
  const T = film(3.4, TURN).filter(f => f.t > 2.05 && f.t < 2.4); assert.ok(Math.max(...T.map(f => Math.atan2(f.up.x, f.up.y))) * deg > 9, 'into the turn');
});
test('nothing of him snaps: no ankle goes faster past his body than a sprinter\'s, and the trunk never turns over more than 4 degrees in a frame', () => {
  for (const plan of [DASH, TURN, CROUCH, t => ({ ...FAST, charge: t > 2 && t < 2.3 ? 0.3 : 0 })]) { let was = null, most = 0, tip = 0; film(5, plan, f => { if (was && f.t > 0.1) { for (const k of [0, 1]) most = Math.max(most, f.L[k].ankle.clone().sub(f.pos).distanceTo(was.L[k].ankle.clone().sub(was.pos)) / DT); tip = Math.max(tip, f.up.angleTo(was.up)); } was = f; }); assert.ok(most < 26, 'an ankle at ' + most + ' m/s'); assert.ok(tip < 0.07, 'the trunk by ' + tip); }
});
test('crouched he walks on his feet, not on his knees', () => {
  const F = film(3, CROUCH).filter(f => f.t > 1.2); assert.ok(Math.min(...F.flatMap(f => f.L.map(l => l.knee.y - PLAY.floor))) > 0.2, 'a knee ' + Math.min(...F.flatMap(f => f.L.map(l => l.knee.y - PLAY.floor))) + ' m over the street');
});
test('a jump leaves off one leg, tucks near the top, and a leg reaches for the ground before it comes', () => {
  const F = film(3.4, t => ({ ...FAST, charge: t > 2 && t < 2.3 ? 0.3 : 0 })), air = F.filter(f => f.air && f.t > 2); assert.ok(air.length > 30 && air.length < 60, air.length + ' frames in the air'); const low = f => f.L.map(l => f.pos.y - l.ankle.y), first = low(air[3]), top = low(air.find(f => f.s && f.t > air[0].t + 0.33)), last = low(air[air.length - 1]);
  assert.ok(Math.max(...first) > 0.75 && Math.min(...first) < 0.68, 'one leg long, one knee up: ' + first); assert.ok(Math.max(...top) < 0.7, 'tucked: ' + top); assert.ok(Math.max(...last) > 0.82, 'reaching: ' + last);
});
test('a hand goes with the other side\'s leg, the long gun comes across the body in a sprint only', () => {
  const h = V(); let n = 0, right = 0; film(4.4, DASH, f => { if (f.t < 1.2) { assert.ok(weightCross(f.W) < 0.02); return; } if (f.t < 3.5) return; assert.ok(weightCross(f.W) > 0.9); const hand = weightHand(f.W, 0, false, h).z, leg = f.L.map(l => f.pos.z - l.ankle.z); if (Math.abs(leg[0] - leg[1]) < 0.3) return; n++; if ((hand > 0) === (leg[1] > leg[0])) right++; }); assert.ok(n > 10 && right / n > 0.8, right + ' of ' + n);
});
test('the eye goes up and down a few centimetres and rolls under half a degree, more in a sprint, not at all in the air, and a landing dips it by its force and gives it back in a quarter of a second', () => {
  const span = l => [Math.max(...l.map(e => e.y)) - Math.min(...l.map(e => e.y)), Math.max(...l.map(e => Math.abs(e.roll))) * 180 / Math.PI], F = []; film(3.4, t => t < 0.2 ? {} : t < 1.4 ? RUN : { ...FAST, charge: t > 2.6 && t < 2.8 ? 0.3 : 0 }, f => F.push({ t: f.t, air: f.air, ...weightEye(f.W, {}) }));
  const run = span(F.filter(f => f.t > 1 && f.t < 1.4)), fast = span(F.filter(f => f.t > 2.1 && f.t < 2.6)); assert.ok(run[0] > 0.015 && run[0] < fast[0] && fast[0] < 0.05, run + ' ' + fast); assert.ok(run[1] < fast[1] && fast[1] < 0.5); assert.ok(F.filter(f => f.air).every(f => f.y === 0 && f.roll === 0));
  assert.equal(landingDip(2, 0.07), 0); assert.ok(landingDip(7.5, 0.07) > 0.03 && landingDip(7.5, 0.07) < landingDip(14, 0.07)); assert.equal(landingDip(40, 0.07), 0.15); assert.equal(landingDip(40, 0.26), 0); assert.equal(landingDip(undefined, 9), 0);
});
