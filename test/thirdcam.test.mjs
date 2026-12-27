// The third-person camera (src/client/thirdcam.js) in the real rooms: never inside anything, never a jump, the crosshair and the aim on the same thing, the same at every frame rate.
import test from 'node:test'; import assert from 'node:assert/strict';
import { createWorld, bind, nearestSurface, probe, V3, HX, HY, H, HUB_R, GATE_R, SPHERE_R, CORRIDOR, R, EYE } from '../src/sim/index.js';
import { newThird, stepThird, thirdOff, place, armAt, depthOf, aimOff, keepOn, narrowOf, strays, zoomed, railGap, railsOf, damp } from '../src/client/thirdcam.js';
import * as THREE from 'three';

const ROOMS = ['sphere', 'steel', 'deep', 'hull', 'dojo', 'cube', 'forest', 'wreck', 'cargo-bay'], n = new THREE.Vector3(), pt = new THREE.Vector3();
const roomOf = map => { const w = createWorld({ seed: 7, battle: 'duel', map }); bind(w); const rails = w.round ? railsOf(HUB_R, GATE_R) : null; return { w, map, gap: p => { const d = nearestSurface(pt.set(p.x, p.y, p.z), n, 0).d; return rails ? Math.min(d, railGap(p, H, rails)) : d; } }; };
const axesOf = q => ({ r: new THREE.Vector3(1, 0, 0).applyQuaternion(q), u: new THREE.Vector3(0, 1, 0).applyQuaternion(q), b: new THREE.Vector3(0, 0, 1).applyQuaternion(q) });
const dice = seed => () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296);
const turn = r => new THREE.Quaternion(r() * 2 - 1, r() * 2 - 1, r() * 2 - 1, r() * 2 - 1).normalize();
const eyeAt = (body, ax) => body.clone().addScaledVector(ax.u, EYE), still = new THREE.Vector3(), camOf = (T, eye, ax) => place({}, eye, ax, thirdOff(T));
// somewhere a soldier can be: at least his own radius from everything, half the time right against something
function spot(room, r) { for (;;) { const p = new THREE.Vector3((r() * 2 - 1) * HX, (r() * 2 - 1) * HY, (r() * 2 - 1) * (H + CORRIDOR)); if (room.w.round && Math.abs(p.z) < H && p.length() > SPHERE_R - R) continue; let d = nearestSurface(p, n, 0).d; if (!(d > R)) continue; if (r() < 0.6) { for (let i = 0; i < 40 && d > R + 0.01; i++) { p.addScaledVector(n, -(d - R)); d = nearestSurface(p, n, 0).d; } if (!(d > R - 0.02)) continue; } return p; } }

for (const map of ROOMS) test(`${map}: wherever a soldier can be and however he is turned, the camera is inside nothing, and it moves no more than a step a frame as he flies and turns`, () => {
  const room = roomOf(map), r = dice(11); let least = 9, worst = 0, big = 0, seen = 0, tight = 0; bind(room.w);
  for (let k = 0; k < 160; k++) { const T = newThird(), body = spot(room, r), q = turn(r), v = new THREE.Vector3(r() - 0.5, r() - 0.5, r() - 0.5).setLength(2 + r() * 10), w = new THREE.Vector3(r() - 0.5, r() - 0.5, r() - 0.5).setLength(r() * 2); let was = null;
    T.k = 1; for (let i = 0; i < 45; i++) { const ax = axesOf(q), eye = eyeAt(body, ax); stepThird(T, 1 / 60, eye, ax, v, room.gap, true); const c = camOf(T, eye, ax); seen++; if (T.tight) tight++;
      if (T.k === 1) { const d = room.gap(c); least = Math.min(least, d); assert.ok(d > 0.1, `${map}: ${d.toFixed(3)} m from a surface, at ${body.toArray()}`); }
      const o = { ...T.off }; if (was && i > 5) { const st = Math.hypot(o.x - was.x, o.y - was.y, o.z - was.z); worst = Math.max(worst, st); if (st > 0.35) big++; } was = o;
      body.addScaledVector(v, 1 / 60); const d = nearestSurface(body, n, 0).d; if (d < R) { body.addScaledVector(n, R - d); v.addScaledVector(n, -v.dot(n) * 1.3); } q.premultiply(new THREE.Quaternion().setFromAxisAngle(w.clone().normalize(), w.length() / 60)); } }
  assert.ok(least > 0.1); assert.ok(big / seen < 0.004, `${map}: ${big} of ${seen} frames moved it more than 0.35 m`); assert.ok(worst < 1.5, `${map}: a jump of ${worst.toFixed(2)} m`); assert.ok(tight / seen < 0.09, `${map}: your own eyes for ${tight} of ${seen} frames`);
});

// a stage for one case: the body at `at`, looking along `look` with `up` over its head, for `secs` at a frame rate
const facing = (look, up = [0, 1, 0]) => { const f = new THREE.Vector3(...look).normalize(), r = new THREE.Vector3().crossVectors(f, new THREE.Vector3(...up)).normalize(), u = new THREE.Vector3().crossVectors(r, f); return axesOf(new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(r, u, f.clone().negate()))); };
function hold(room, at, ax, { secs = 1, fps = 60, T = newThird(), want = true, narrow = 1, hand = 1 } = {}) { bind(room.w); const eye = eyeAt(new THREE.Vector3(...at), ax); for (let i = 0; i < secs * fps; i++) stepThird(T, 1 / fps, eye, ax, still, room.gap, want, narrow, hand); return { T, eye, cam: camOf(T, eye, ax), off: { ...T.off } }; }

test('in the open the whole arm is out: over the right shoulder, and your body from helmet to boots is in the picture, clear of the crosshair', () => {
  const { T, off } = hold(roomOf('sphere'), [0, 14, 20], facing([0, 0, -1])); assert.ok(T.s > 0.99 && T.k === 1 && !T.tight); assert.ok(off.x > 1 && off.z > 3); const half = Math.tan(40 * Math.PI / 180);
  for (const y of [0.2, -0.62, -1.7]) { const down = (off.y - y) / off.z, left = off.x / off.z; assert.ok(down < half && left < half * 16 / 9, 'in the picture'); assert.ok(Math.hypot(down, left) > 0.2, 'not under the crosshair'); }
});

test('with a wall at your back your head and shoulder stay in the picture and your helmet stays off the crosshair (the view was once pulled into it, and once put beside it with nothing of you to see)', () => {
  const { T, off } = hold(roomOf('steel'), [HX - R, 10, 5], facing([-1, 0, 0])); assert.ok(!T.tight && off.z > 0.6); const left = Math.atan2(off.x, off.z) * 180 / Math.PI, down = Math.atan2(off.y, off.z) * 180 / Math.PI; assert.ok(left < 45 && down < 40, 'in the picture'); assert.ok(Math.hypot(left, down) > 20 && Math.hypot(off.x, off.y, off.z) > 0.7, 'and not in the way');
});

test('on a star the view does not go through the star you hold (a box you were near was once left out of the reckoning)', () => {
  const room = roomOf('steel'); let tried = 0; for (const st of room.w.stars) for (const [at, look] of [[[st.c.x, st.c.y, st.min.z - R], [0, 0, -1]], [[st.c.x, st.max.y + R, st.c.z], [0, 1, 0.01]], [[st.min.x - R, st.c.y, st.c.z], [-1, 0, 0.2]]]) { if (nearestSurface(pt.set(...at), n, 0).d < R - 0.02) continue; tried++; const { cam } = hold(room, at, facing(look, look[1] ? [0, 0, 1] : [0, 1, 0])); assert.ok(room.gap(cam) > 0.19, `${room.gap(cam)}`); } assert.ok(tried > 10);
});

test('in the tunnel behind a gate the view follows you, square or round, looking in or out (it was once stuck in your helmet there: the room was taken to end at its wall)', () => {
  for (const map of ['steel', 'sphere']) for (const s of [1, -1]) { const room = roomOf(map); for (const look of [[0, 0, -s], [0, 0, s], [1, 0, 0]]) { const { T, cam } = hold(room, [0, 0, s * (H + 3.5)], facing(look)); assert.ok(T.s > 0.5, `${map} ${look}: ${T.s}`); assert.ok(room.gap(cam) > 0.19); } }
});

test('the rails round a round room gate, which no soldier touches, are kept out of the picture too', () => {
  const rails = railsOf(HUB_R, GATE_R); assert.ok(railGap({ x: GATE_R + 1.3, y: 0, z: H - 0.35 }, H, rails) < 0); assert.ok(railGap({ x: 0, y: 0, z: 0 }, H, rails) > 20); const { cam } = hold(roomOf('sphere'), [0, GATE_R + 3, H - R], facing([0, 0, -1])); assert.ok(railGap(cam, H, rails) > 0.19);
});

test('a left-hander is looked at over his left shoulder, and beside a wall on his left over his right one until there is room', () => {
  const room = roomOf('steel'), ax = facing([0, 0, -1]), hand = -1; let h = hold(room, [0, 10, 5], ax, { hand }); assert.equal(h.T.side, -1); assert.ok(h.off.x < -0.2, String(h.off.x)); const r = hold(room, [0, 10, 5], ax); assert.ok(Math.abs(h.off.x + r.off.x) < 1e-6);
  h = hold(room, [-HX + R, 10, 5], ax, { hand }); assert.equal(h.T.side, 1); h = hold(room, [-HX + 9, 10, 5], ax, { T: h.T, secs: 2, hand }); assert.equal(h.T.side, -1);
});

test('beside a wall on your right the view goes over to your left shoulder, stays while the right one is short of room, and comes home in the open; under a ceiling it comes down level with you', () => {
  const room = roomOf('steel'), at = { side: [HX - R, 10, 5], free: [HX - 9, 10, 5], roof: [0, HY - R, 5] }; let h = hold(room, at.side, facing([0, 0, -1])); assert.equal(h.T.side, -1); assert.ok(h.T.s > 0.9);
  h = hold(room, at.side, facing([0, 0, -1]), { T: h.T, secs: 2 }); assert.equal(h.T.side, -1); h = hold(room, at.free, facing([0, 0, -1]), { T: h.T, secs: 2 }); assert.equal(h.T.side, 1); assert.ok(h.T.lean > 0.99);
  h = hold(room, at.roof, facing([0, 0, -1])); assert.equal(h.T.up, 0); assert.ok(h.T.s > 0.4 && h.off.y < 0.2, `${h.T.s}`);
});

test('where there is no room at all the view is your own eyes, does not flicker at the edge of it, and goes there and back without a jump', () => {
  const T = newThird(), ax = facing([0, 0, -1]), eye = new THREE.Vector3(); let free = 9, flips = 0, was = false, last = null, worst = 0; const gap = p => free - Math.hypot(p.x, p.y, p.z);
  for (let i = 0; i < 600; i++) { free = i < 60 ? 9 : 0.33 + 0.12 * Math.sin(i * 0.9); if (i > 500) free = 9; stepThird(T, 1 / 60, eye, ax, still, gap, true); if (i > 60 && i < 500 && T.tight !== was) flips++; was = T.tight; const o = { ...thirdOff(T) }; if (last && i !== 60) worst = Math.max(worst, Math.hypot(o.x - last.x, o.y - last.y, o.z - last.z)); last = o; }
  assert.ok(flips <= 2, `${flips} flips`); assert.ok(worst < 0.3, `${worst}`); assert.ok(T.k === 1 && T.s > 0.9);
});

test('the key takes the view out of your eyes and back into them in about a third of a second, moving all the way, and leaves it exactly at your eyes', () => {
  const room = roomOf('sphere'), ax = facing([0, 0, -1]), at = [0, 14, 20]; let T = newThird(), was = 0; for (let i = 0; i < 20; i++) { const h = hold(room, at, ax, { T, secs: 1 / 60 }), d = Math.hypot(h.off.x, h.off.y, h.off.z); assert.ok(d >= was && d - was < 0.35); was = d; } assert.ok(was > 3);
  for (let i = 0; i < 20; i++) { const h = hold(room, at, ax, { T, secs: 1 / 60, want: false }), d = Math.hypot(h.off.x, h.off.y, h.off.z); assert.ok(d <= was && was - d < 0.35); was = d; } assert.equal(was, 0); assert.equal(T.k, 0);
});

test('it moves the same at 30, 60 and 144 frames a second', () => {
  const at = [30, 60, 144].map(fps => { const T = newThird(), ax = facing([0, 0, -1]), eye = new THREE.Vector3(); let wall = 0.9; const gap = p => wall - p.z, out = []; for (let i = 1; i <= fps * 1.5; i++) { if (i > fps * 0.5) wall = 9; stepThird(T, 1 / fps, eye, ax, still, gap, true); if (i % (fps / 2) === 0) out.push(T.s); } return out; });
  for (let i = 0; i < 3; i++) { assert.ok(Math.abs(at[0][i] - at[1][i]) < 0.03 && Math.abs(at[2][i] - at[1][i]) < 0.03, JSON.stringify(at)); } assert.ok(Math.abs(damp(damp(1, 0, 5, 0.1), 0, 5, 0.1) - damp(1, 0, 5, 0.2)) < 1e-12);
});

test('the aim goes to what is under the crosshair: a man anywhere from arm\'s length to across the room is met by the shot from your eye when he is in the middle of the picture', () => {
  const room = roomOf('sphere'), w = room.w, me = w.pilots[0].soldier, foe = w.soldiers.find(s => s.army.side !== me.army.side), r = dice(5); let met = 0, n2 = 0;
  for (let i = 0; i < 200; i++) { const ax = facing([r() - 0.5, r() - 0.5, -1]), far = 1.6 + r() * r() * 40; me.pos.set(0, 0, 25); const eye = eyeAt(me.pos, ax), T = newThird(); T.k = 1; bind(w); stepThird(T, 1 / 60, eye, ax, still, room.gap, true); thirdOff(T);
    const f = ax.b.clone().negate(), from = eye.clone().addScaledVector(ax.r, T.off.x).addScaledVector(ax.u, T.off.y); foe.pos.copy(from).addScaledVector(f, far); foe.up.set(0, 1, 0); const c = probe(w, from, f, 0); if (c.hit !== foe) continue; n2++;
    const a = aimOff({}, T.off, depthOf(c.t, true)), aim = new THREE.Vector3().addScaledVector(ax.r, a.x).addScaledVector(ax.u, a.y).addScaledVector(ax.b, a.z); assert.ok(Math.abs(aim.length() - 1) < 1e-9); const shot = probe(w, eye, aim, 0); if (!shot.hit && shot.t < c.t * 0.95) { n2--; continue; } /* (a star between the two: strays says so) */ if (shot.hit === foe) met++; }
  assert.ok(n2 > 120, `${n2}`); assert.equal(met, n2);
});

test('beside a wall the aim is turned a little and never half across you, and a cross shows only where the shot would end somewhere else than the crosshair', () => {
  const off = { x: 1.05, y: 0.78, z: 3 }, deg = d => Math.acos(-aimOff({}, off, depthOf(d, false)).z) * 180 / Math.PI; assert.ok(deg(0.3) < 15 && deg(40) < 2 && deg(Infinity) < 0.5); assert.equal(strays({ x: 0.1, y: 0, z: -10 }), false); assert.equal(strays({ x: 0.6, y: 0, z: -4 }), true);
});

test('going to your own eyes, or in for the sights, turns the look so the crosshair stays on what it was on', () => {
  const was = { x: 1.05, y: 0.78 }, now = { x: 0, y: 0 }, d = 12, k = keepOn({}, was, now, d); assert.ok(Math.abs(Math.tan(k.right) * d + now.x - was.x) < 1e-9 && Math.abs(Math.tan(k.up) * d + now.y - was.y) < 1e-9); assert.equal(zoomed(0, 1).k, 0); assert.ok(zoomed(1, 0).s < 0.5);
});

test('on an upright phone you stand inside the picture, not at its edge', () => {
  const fov = 113, aspect = 390 / 844, n3 = narrowOf(fov, aspect), o = armAt({}, 1, 1, 1, n3); assert.ok(n3 < 1); assert.ok(o.x / o.z < Math.tan(fov * Math.PI / 360) * aspect * 0.6); assert.equal(narrowOf(80, 16 / 9), 1);
});

test('flying side on into a wall at full speed the arm comes in on the way there, not all at once as you hit it (it looked ahead to a place behind the wall, and threw that away)', () => {
  const room = roomOf('steel'); for (const speed of [8, 15, 22]) for (const fps of [30, 60, 144]) { bind(room.w); const ax = facing([0.05, 0, -1]), body = new THREE.Vector3(HX - 14, 4, 5), v = new THREE.Vector3(speed, 0, -speed / 5), T = newThird(); let was = null, worst = 0;
    for (let i = 0; i < 2 * fps; i++) { const eye = eyeAt(body, ax); stepThird(T, 1 / fps, eye, ax, v, room.gap, true); thirdOff(T); assert.ok(room.gap(camOf(T, eye, ax)) > 0.1); if (was && T.k === 1) worst = Math.max(worst, Math.hypot(T.off.x - was.x, T.off.y - was.y, T.off.z - was.z) * fps / 60); was = { ...T.off };
      body.addScaledVector(v, 1 / fps); if (body.x > HX - R) { body.x = HX - R; v.x *= -0.3; } }
    assert.ok(T.s > 0.3); assert.ok(worst < 0.4, `${speed} m/s at ${fps} fps: ${worst.toFixed(2)} m in a sixtieth`); }
});

test('on an upright phone your helmet stays off the crosshair with a wall at your back, the hand that holds a ceiling too, and the camera is inside nothing (the crosshair once burned a hole in the helmet and cut the arm off)', () => {
  const n3 = narrowOf(113, 390 / 844), room = roomOf('steel'), side = Math.tan(113 * Math.PI / 360) * 390 / 844; assert.ok(n3 < 0.7);
  const back = hold(room, [HX - R, 10, 5], facing([-1, 0, 0]), { narrow: n3 }); thirdOff(back.T, 0, 0, n3); assert.ok(!back.T.tight); assert.ok(Math.hypot(back.T.off.x, back.T.off.y) > 0.5, 'the helmet is 0.3 m from its middle to its crown'); 
  const top = hold(room, [5, HY - R, 12], facing([0, 0, -1]), { narrow: n3 }), o = thirdOff(top.T, 0, 0, n3); assert.ok(!top.T.tight && o.z > 1); assert.ok(Math.abs(o.x) > 0.45, `the raised hand was under the crosshair at 0.37 m to the side, now ${o.x.toFixed(2)}`); assert.ok(Math.abs(o.x) / o.z < side * 0.75, 'and he is in the picture');
  for (const map of ['steel', 'sphere', 'hull']) { const rm = roomOf(map), r = dice(5); bind(rm.w); for (let k = 0; k < 60; k++) { const ax = axesOf(turn(r)), T = newThird(), eye = eyeAt(spot(rm, r), ax); for (let i = 0; i < 40; i++) stepThird(T, 1 / 60, eye, ax, still, rm.gap, true, n3); if (T.k === 1) assert.ok(rm.gap(place({}, eye, ax, thirdOff(T, 0, 0, n3))) > 0.1, map); } }
});
