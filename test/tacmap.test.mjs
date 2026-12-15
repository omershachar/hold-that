import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Quaternion, Vector3 as V } from 'three';
import { mapAxes, mapFrame, project, onMap, toRim, cutBox, cutBall, levelOf, nextRange, reachOf, LEVEL } from '../src/client/tacmap.js';

const view = q => ({ look: new V(0, 0, -1).applyQuaternion(q), right: new V(1, 0, 0).applyQuaternion(q), up: new V(0, 1, 0).applyQuaternion(q) });
const any = i => new Quaternion(Math.sin(i * 1.3), Math.cos(i * 2.1), Math.sin(i * 0.7 + 1), Math.cos(i * 1.9 + 2)).normalize();
const frame = (cam, me, o = {}) => mapFrame({ S: 300, axes: mapAxes({ ...cam, turn: true, grav: false, side: 0, ...o }), me, turn: true, range: 'mid', half: 60, grav: false, ...o });

test('weightless and at any roll: what you look at is straight up the map from you, what is on your right is on its right, and what is over your head is marked above', () => {
  for (let i = 0; i < 40; i++) { const c = view(any(i)), me = new V(i % 7, -i % 5, i % 3), F = frame(c, me), you = project(F, me);
    const ahead = project(F, me.clone().addScaledVector(c.look, 20)); assert.ok(Math.abs(ahead.x - you.x) < 1e-6 && ahead.y < you.y - 10 && levelOf(ahead.h) === 0);
    const right = project(F, me.clone().addScaledVector(c.right, 10)); assert.ok(right.x > you.x + 5 && Math.abs(right.y - you.y) < 1e-6);
    assert.equal(levelOf(project(F, me.clone().addScaledVector(c.up, LEVEL + 1)).h), 1); assert.equal(levelOf(project(F, me.clone().addScaledVector(c.up, -LEVEL - 1)).h), -1); }
});
test('turning it goes round you: you keep your place and a thing that was ahead is on the left after a quarter turn right', () => {
  const me = new V(3, 2, 1), thing = new V(3, 2, -19), a = frame(view(new Quaternion()), me), b = frame(view(new Quaternion().setFromAxisAngle(new V(0, 1, 0), -Math.PI / 2)), me);
  const y0 = project(a, me), y1 = project(b, me), t = project(b, thing); assert.ok(Math.hypot(y0.x - y1.x, y0.y - y1.y) < 1e-9); assert.ok(t.x < y1.x - 10 && Math.abs(t.y - y1.y) < 1e-6);
});
test('with gravity the map is the ground, whether you look up, level or straight down', () => {
  for (const pitch of [-Math.PI / 2, -1.2, 0, 1.2, Math.PI / 2]) { const c = view(new Quaternion().setFromAxisAngle(new V(1, 0, 0), pitch)), A = mapAxes({ ...c, turn: true, grav: true, side: 0 }); assert.ok(Math.abs(A.a.z + 1) < 1e-6 && Math.abs(A.r.x - 1) < 1e-6 && A.n.y === 1, `pitch ${pitch}`); }
});
test('fixed it is the room from above with the other gate at the top, from either side and wherever you look', () => {
  for (const side of [0, 1]) for (let i = 0; i < 5; i++) { const F = frame(view(any(i)), new V(0, 0, 0), { turn: false, range: 'room', side }), gate = project(F, new V(0, 0, side === 0 ? -60 : 60)); assert.ok(Math.abs(gate.x - 150) < 1e-6 && gate.y < 20); }
});
test('a thing off the map is put on its rim in its own direction, and one on it is left where it is', () => {
  for (let i = 0; i < 40; i++) { const c = view(any(i)), F = frame(c, new V()), p = project(F, new V(Math.sin(i) * 300, Math.cos(i) * 300, 80)); if (onMap(F, p)) continue; const r = toRim(F, p, 9);
    assert.ok(Math.abs(Math.hypot(r.x - F.mid, r.y - F.mid) - (F.R - 9)) < 1e-6); assert.ok(Math.abs(Math.atan2(p.y - F.cy, p.x - F.cx) - Math.atan2(r.y - F.cy, r.x - F.cx)) < 1e-6); }
});
test('the walls are the room cut by your own plane: four sides level, three to six at a slant, every corner on the room, and none where the plane misses', () => {
  const level = cutBox(frame(view(new Quaternion()), new V()), new V(-60, -60, -60), new V(60, 60, 60)); assert.equal(level.length, 4);
  for (let i = 0; i < 60; i++) { const F = frame(view(any(i)), new V(5, -4, 9)), b = cutBox(F, new V(-60, -60, -60), new V(60, 60, 60)); assert.ok(b.length >= 3 && b.length <= 6);
    const you = project(F, F.at); let s = 0; b.forEach((p, j) => { const q = b[(j + 1) % b.length]; s += Math.sign((q.x - p.x) * (you.y - p.y) - (q.y - p.y) * (you.x - p.x)); }); assert.equal(Math.abs(s), b.length, 'you are inside them'); }
  assert.equal(cutBox(frame(view(new Quaternion()), new V()), new V(-1, 8, -1), new V(1, 9, 1)), null);
  const ball = cutBall(frame(view(any(3)), new V(0, 0, 0)), 66); assert.ok(ball.r > 0); assert.equal(cutBall(frame(view(new Quaternion()), new V(0, 70, 0)), 66), null);
});
test('the range key goes near, middle, the whole room and round again, and no range reaches past the room', () => {
  assert.deepEqual(['near', 'mid', 'room'].map(nextRange), ['mid', 'room', 'near']); assert.ok(reachOf('near', 60) < reachOf('mid', 60) && reachOf('mid', 60) < reachOf('room', 60)); assert.ok(reachOf('mid', 14) <= 14 * 1.25);
});
