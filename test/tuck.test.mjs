// The tuck shield: knees held up in front cover what is drawn, a cone about the line they are held along (TUCK), not the whole front of the body.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createWorld, step, setCommand, emptyCommand, drainEvents, freezePart, zoneOf, bind, TUCK, SHOT, MASS, FLAG, EYE, V3 } from '../src/sim/index.js';

const rad = d => d * Math.PI / 180;
// an empty steel room: `b` at the middle facing +z, tucked on frozen legs; the pilot `a` braced (no spread) 12 m off, `deg` degrees round from dead ahead of him, and `up` degrees above
function room(deg = 0, up = 0) {
  const w = createWorld({ battle: 'tdm', seats: [0], map: 'steel', seed: 3 }); bind(w); w.stars = []; w.cover = []; for (const army of w.armies) army.inert = true;
  const a = w.pilots[0].soldier, b = w.soldiers.find(s => s.army.side === 1);
  for (const s of w.soldiers) { s.grab = false; s.contact = null; s.vel.set(0, 0, 0); s.shieldT = -9; if (s !== a && s !== b) { s.dormant = true; s.pos.set(500, 500, 500); } }
  b.pos.set(0, 0, 0); b.ai.cmd.q = [0, 1, 0, 0]; b.ai.cmd.aim = [0, 0, 1]; b.ai.cmd.tuck = true; freezePart(b, 'legs', null);
  a.pos.set(Math.sin(rad(deg)) * Math.cos(rad(up)), Math.sin(rad(up)), Math.cos(rad(deg)) * Math.cos(rad(up))).multiplyScalar(12).y -= EYE; a.fr.legs = true; a.hitT = 1e9;
  step(w); drainEvents(w); return { w, a, b };
}
// one flash shot from the pilot's eye at a point, and its event
function shoot(w, a, p) {
  const d = V3(...p).sub(V3().copy(a.pos).addScaledVector(V3(0, 1, 0), EYE)).normalize(); setCommand(w, 0, { ...emptyCommand(), trim: false, q: [0, 1, 0, 0], aim: d.toArray(), fire: true }); step(w);
  return drainEvents(w).find(e => e.type === 'shot');
}

test('from dead ahead a shot at the middle of a tucked soldier is absorbed by his frozen legs', () => {
  const { w, a, b } = room(0), e = shoot(w, a, [0, 0, 0]);
  assert.equal(e.hit, b.id); assert.equal(e.part, 'legs'); assert.equal(e.absorbed, true); assert.ok(!b.full && !b.disabled);
});

test('from 30 degrees to the side the same shot goes past the legs and freezes his arms', () => {
  const { w, a, b } = room(30), e = shoot(w, a, [0, 0, 0]);
  assert.equal(e.hit, b.id); assert.equal(e.part, 'arms'); assert.equal(e.absorbed, false); assert.ok(b.fr.arms && !b.full);
});

test('from dead ahead the shield leaves the head and the arms beside it open, and covers the chest', () => {
  for (const [p, part] of [[[0, 0.8, 0], 'head'], [[0.7, 0.1, 0], 'arms'], [[-0.7, 0.1, 0], 'arms'], [[0.3, 0.45, 0], 'legs'], [[0, -0.5, 0], 'legs']]) {
    const { w, a } = room(0), e = shoot(w, a, p); assert.equal(e.part, part, `aimed at ${p}`); assert.equal(e.absorbed, part === 'legs');
  }
});

test('legs that are not tucked cover nothing in front, and tucked ones nothing from the side or behind', () => {
  const { w, a, b } = room(0); b.ai.cmd.tuck = false; step(w); assert.equal(shoot(w, a, [0, 0, 0]).part, 'torso'); assert.ok(b.full);
  for (const deg of [90, 180]) { const r = room(deg), e = shoot(r.w, r.a, [0, 0, 0]); assert.notEqual(e.part, 'legs', `${deg} degrees`); assert.equal(e.absorbed, false); }
});

test('a shot the tucked legs stop kicks him along the shot by SHOT.kick for his mass, as any hit does, and turns him when it lands off his middle', () => {
  const { w, a, b } = room(0), e = shoot(w, a, [0, 0, 0]), want = SHOT.kick * MASS / b.mass; assert.equal(e.absorbed, true);
  assert.ok(Math.abs(-b.vel.z - want) < 0.05, `${b.vel.toArray()} against ${want}`); assert.ok(Math.hypot(b.vel.x, b.vel.y) < 0.1); assert.ok(b.spin.length() < 0.05, 'through the middle: no turn');
  const off = room(0); assert.equal(shoot(off.w, off.a, [0.3, 0, 0]).absorbed, true); assert.ok(off.b.spin.length() > 0.1 && off.b.spin.length() < 1.5, `turned at ${off.b.spin.length()} rad/s`);
});

test('a flag carrier behind his knees is kicked less, by his load', () => {
  const { w, a, b } = room(0); b.load = FLAG.mass; shoot(w, a, [0, 0, 0]); assert.ok(Math.abs(-b.vel.z - SHOT.kick * MASS / (b.mass + FLAG.mass)) < 0.05, `${b.vel.z}`);
});

test('the shield is as wide as TUCK.cone: a wider cone takes the shot from 30 degrees that the default lets by', () => {
  const { b } = room(0), at = V3(Math.sin(rad(30)), 0, Math.cos(rad(30))), was = TUCK.cone;
  try { assert.equal(zoneOf(b, at), 'arms'); TUCK.cone = 0.8; assert.equal(zoneOf(b, at), 'legs'); } finally { TUCK.cone = was; }
});
