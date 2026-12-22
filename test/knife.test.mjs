// The long knife: the press is the strike, and a swing in the floating room obeys momentum.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createWorld, step, setCommand, emptyCommand, drainEvents, bind, swingPose, swingAngle, swordOf, TUNE, ARC, BLADE } from '../src/sim/index.js';

const swinging = fn => () => { const was = TUNE.swing; TUNE.swing = 1; try { fn(); } finally { TUNE.swing = was; } };
// the seat alone in the middle of the cube, still, its foe parked far away; `at` puts a foe somewhere instead
function alone(at = [0, 30, -40]) {
  const w = createWorld({ map: 'steel', battle: 'duel', seats: [0] }); bind(w); const a = w.pilots[0].soldier, b = w.soldiers.find(s => s.army.side === 1);
  a.pos.set(0, 30, 0); b.pos.set(...at); for (const s of [a, b]) { s.vel.set(0, 0, 0); s.spin.set(0, 0, 0); s.grab = false; s.contact = null; s.hand = 'blade'; } b.ai.think = 1e9; b.ai.cmd.q = [0, 0, 0, 1]; b.ai.cmd.aim = [0, 0, 1]; return { w, a, b };
}
const press = (w, slash = true) => { const c = emptyCommand(); Object.assign(c, { aim: [0, 0, -1], q: [0, 1, 0, 0], slash }); setCommand(w, 0, c); step(w); };
// the arc's axis (a x d): the way the blade turns about the shoulder in the release
const axis = a => [a.a[1] * a.d[2] - a.a[2] * a.d[1], a.a[2] * a.d[0] - a.a[0] * a.d[2], a.a[0] * a.d[1] - a.a[1] * a.d[0]];

test('the swing is a long knife: a 0.4 m blade, 1.15 m from the shoulder to the point, and a slash of at most eight ticks', () => {
  const w = createWorld({ map: 'steel', battle: 'duel', seats: [0], swing: true }); assert.equal(BLADE.len, 0.4); assert.equal(swordOf(w), 1.15); assert.equal(swordOf(createWorld({ map: 'steel', battle: 'duel', seats: [0] })), BLADE.reach, 'the cut on the press keeps its reach'); assert.ok(ARC.wind <= 3 && ARC.wind + ARC.ticks <= 8, `${ARC.wind} + ${ARC.ticks} ticks`);
});

test('the knife moves on the tick the press lands, with no pause before the cut', swinging(() => {
  const { w, a } = alone(); const len = swordOf(w); press(w); const arc = a.arc; assert.ok(arc);
  const rest = swingPose(a, arc, len, arc.w0 - 1).tip.clone(), now = swingPose(a, arc, len, w.tick).tip;
  assert.ok(now.distanceTo(rest) > 0.1, `moved ${now.distanceTo(rest)} m on the press`);
  for (let e = -ARC.wind + 1; e <= ARC.ticks; e++) assert.notEqual(swingAngle(arc, e), swingAngle(arc, e - 1), `still at tick ${e}`);
}));

test('the release is fastest in its middle, along the look, and still at its two ends', swinging(() => {
  const { w, a } = alone(); press(w); const arc = a.arc, d = e => swingAngle(arc, e + 0.5) - swingAngle(arc, e - 0.5), T = ARC.ticks;
  assert.ok(d(T / 2) > d(1) && d(T / 2) > d(T - 1)); assert.ok(d(T / 2) > 1.5 * (swingAngle(arc, T) - swingAngle(arc, 0)) / T, 'the middle beats the mean pace');
}));

test('a swing in the air turns the swinger the other way, and the turn stops when the knife does', swinging(() => {
  const { w, a } = alone(); press(w); const n = axis(a.arc); let most = 0;
  while (a.arc) { step(w); const k = a.spin.x * n[0] + a.spin.y * n[1] + a.spin.z * n[2]; if (a.arc && a.arc.out) most = Math.min(most, k); }
  assert.ok(most < -0.5, `the body turned against the knife at ${-most} rad/s`); assert.ok(a.spin.length() < 0.2, `and is nearly still after: ${a.spin.length()}`);
  assert.ok(a.tq.w < 0.9999, 'the suit is left turned a little');
}));


test('a foe met in the middle of the slash is cut harder than one met at its start: the edge\'s speed is the shoulder\'s turn times the distance along it', swinging(() => {
  const hit = at => { const { w, a } = alone(at); press(w); for (let i = 0; i < ARC.ticks + 2; i++) { for (const e of drainEvents(w)) if ((e.type === 'cut' || e.type === 'glance') && e.by === a.id) return e.speed; step(w); } return null; };
  const front = hit([ARC.side, 30, -2.0]), side = hit([1.9, 30, -0.4]);
  assert.ok(front != null && side != null, `front ${front}, side ${side}`); assert.ok(front > side, `front ${front} against side ${side}`);
}));
