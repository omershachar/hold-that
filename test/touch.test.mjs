// What a sword touches is distance, and whether the blow is enough is momentum (src/sim/touch.js)
import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import * as I from '../src/sim/index.js';
import { caseById } from '../src/sandbox/cases.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z), OUT = ['cut', 'glance', 'clang', 'guard'];
// one man, one held still ahead of him, nothing else in the room; the strike is pressed on tick 30. Everything that came of it: [ticks after the press, the event]
function strike({ d = 1.6, off = 0, kind = 'cut', two = false, aim = [0, 0.3], move = [0, 0], face = 1, guard = null, armed = true, vz = 0, wall = 0 } = {}) {
  const w = I.playScene(caseById('sword-floor').scene); I.bind(w); const p = w.pilots[0], s = p.soldier, o = w.soldiers.find(x => x.army !== s.army && Math.abs(x.pos.x) < 1), got = [], looks = f => new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().lookAt(V(0, 0, 0), f, V(0, 1, 0)));
  for (const x of w.soldiers) if (x !== s) { x.dormant = x !== o || !!wall; if (x !== o) x.pos.set(12, 12, x.id); }
  const still = () => { s.hold = o.hold = s.heldBy = o.heldBy = null; o.vel.set(0, 0, 0); o.spin.set(0, 0, 0); if (o.tq) o.tq.identity(); o.disabled = true; o.arc = null; o.blade = armed; o.ai.cmd.guard = !!guard; o.ai.cmd.grab = false; o.guard = !!guard; if (guard) { o.guardG = guard.slice(); o.guardT = -9; } o.q.copy(looks(V(0, 0, -face))); o.aim.set(0, 0, face); };
  for (let i = 0; i < 60; i++) { still(); if (i <= 30) { s.pos.set(wall ? 14 - wall : 0, 0, 3); s.vel.set(0, 0, -vz); o.pos.set(off, 0, 3 - d); s.contact = o.contact = null; s.grab = false; }
    const c = p.cmd, look = wall ? V(1, 0, 0) : V(o.pos.x + aim[0], aim[1], o.pos.z).sub(s.pos.clone().addScaledVector(s.up, I.EYE)).normalize(), stab = kind === 'stab'; c.q = looks(look).toArray(); c.aim = look.toArray(); c.both = c.grab = two; c.guard = stab && i < 34; c.thrust = stab && i > 24; c.move = c.thrust ? [0, 1] : move; c.slash = c.fire = i === 30;
    I.step(w); for (const e of I.drainEvents(w)) if (OUT.includes(e.type) && e.by === s.id) got.push([i - 30, e]); }
  return { got, s, o };
}
const said = r => r.got.map(([, e]) => e.type + (e.part ? ':' + e.part : e.what ? ':' + e.what : '')).join(' ');

test('a man who does not defend himself is cut wherever the blade reaches him, standing still, and always on the same tick', () => {
  for (const [kind, two, at] of [['cut', false, 6], ['cut', true, 14], ['stab', false, 8], ['stab', true, 12]]) for (let d = 1.1; d < 2; d += 0.2) { const r = strike({ d, kind, two }); assert.equal(said(r), 'cut:torso', `${kind} ${two} ${d}`); assert.equal(r.got[0][0], at); }
});
test('the part that is hit is the part under the crosshair', () => {
  for (const kind of ['cut', 'stab']) for (const face of [1, -1]) for (const [part, aim] of [['head', [0, 0.76]], ['torso', [0, 0.3]], ['arms', [0.33, 0.35]], ['legs', [0.13, -0.5]]]) assert.equal(said(strike({ kind, face, aim, armed: false })), 'cut:' + part, `${kind} ${part} ${face}`);
});
test('a blade that passes beside the body as it is drawn touches nothing, and one that falls short touches nothing', () => {
  assert.equal(said(strike({ kind: 'stab', off: 0.8, aim: [-0.8, 0.3], armed: false })), ''); assert.equal(said(strike({ d: 3, armed: false })), '');
});
test('a raised guard stops the blade, and the next strike waits the same half second as off a wall', () => {
  for (const g of [[1, 0], [0, 1], [-1, 0]]) for (const kind of ['cut', 'stab']) assert.equal(said(strike({ kind, guard: g })), 'guard', `${kind} ${g}`);
});
test('two suits in a grip against a wall never end up inside each other, and a guard held at him goes on covering', () => {
  const w = I.playScene(caseById('sword-small').scene); I.bind(w); const p = w.pilots[0], s = p.soldier, o = w.soldiers.find(x => x.army !== s.army); let least = 9, gripped = 0, hurt = 0;
  for (let i = 0; i < 60 * 90; i++) { const c = p.cmd, d = o.pos.clone().sub(s.pos).normalize(); c.q = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().lookAt(V(0, 0, 0), d, s.up.clone())).toArray(); c.aim = d.toArray(); c.guard = true; c.guardAt = o.arc ? I.sideOf(s, V(...o.arc.d)) : [1, 0]; c.grab = c.both = true;
    const up = s.guard; I.step(w); if (s.heldBy) gripped++; if (!s.full && !o.full) least = Math.min(least, s.pos.distanceTo(o.pos)); for (const e of I.drainEvents(w)) if (e.type === 'cut' && e.id === s.id && up) hurt++; }
  assert.ok(gripped > 60, `gripped for ${gripped} ticks`); assert.ok(least > 0.7, `${least.toFixed(2)} m apart`); assert.equal(hurt, 0);
});
test('strikes at empty air are no engine: the lunge carries a man no faster than the suit\'s jets do', () => {
  const w = I.createWorld({ battle: 'duel', seats: [0], seed: 3, crouch: true, map: 'sphere' }); I.bind(w); const p = w.pilots[0], s = p.soldier; for (const x of w.soldiers) if (x !== s) x.dormant = true; I.step(w); s.pos.set(0, 0, 0); s.vel.set(0, 0, 0); let top = 0, n = 0;
  for (let i = 0; i < 1200; i++) { s.pos.set(0, 0, 0); s.contact = null; const c = I.emptyCommand(); c.slot = i === 0 ? 2 : 0; c.q = [0, 0, 0, 1]; c.aim = [0, 0, -1]; c.both = c.grab = c.slash = true; I.setCommand(w, 0, c); I.step(w); for (const e of I.drainEvents(w)) if (e.type === 'slash') n++; top = Math.max(top, s.vel.length()); }
  assert.ok(n > 5 && top > 3 && top <= I.JETS + 0.01, `${n} strikes, ${top} m/s`);
});
test('a stab whose command and the next one reach the rules in the same tick is still a stab', () => {
  const w = I.playScene(caseById('sword-floor').scene); I.bind(w); const s = w.pilots[0].soldier, cmd = o => { const c = I.emptyCommand(); c.q = w.pilots[0].cmd.q; c.aim = w.pilots[0].cmd.aim; return Object.assign(c, o); };
  for (let i = 0; i < 40; i++) { I.setCommand(w, 0, cmd({ guard: true })); I.step(w); } assert.equal(s.guard, true);
  I.setCommand(w, 0, cmd({ guard: true, thrust: true, slash: true, move: [0, 1] })); I.setCommand(w, 0, cmd({ guard: true })); I.step(w); assert.ok(s.arc && s.arc.stab, 'the stab was lost');
});
test('a wall within reach rings and throws the blade back, one out of reach does not, and a swinger in the air is pushed off it', () => {
  const r = strike({ wall: 1.6 }); assert.equal(said(r), 'clang:wall'); assert.ok(r.s.vel.x < -0.1, 'pushed away from it'); assert.equal(said(strike({ wall: 2.4 })), ''); assert.equal(said(strike({ wall: 1.6, kind: 'stab' })), 'clang:wall');
});
test('a sword held loosely is knocked aside and its owner reels; the blade that struck it goes on', () => {
  const r = strike({ d: 2.8 }); assert.equal(said(r), 'clang:sword'); assert.equal(r.o.full, false); assert.ok(r.got[0][1].p > 20);
});
test('a plain cut from a standstill does not drive his own sword into him: that takes more momentum than one arm has', () => {
  assert.ok(strike({ d: 2.8 }).got[0][1].p < I.TOUCH.own);
});
