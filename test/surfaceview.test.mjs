// The view on a surface (src/client/surfaceview.js), flown through the real rules at 60 frames a second: how fast it ever turns, how hard, and that forward on the screen is the way you go.
import test from 'node:test';
import assert from 'node:assert/strict';
import { Quaternion, Vector3 } from 'three';
import { createWorld, step, setCommand, emptyCommand, bind, STEP } from '../src/sim/index.js';
import { newSurfaceView, stepSurfaceView, levelView, surfaceWay, newClimbWay, climbWay, doubleTap, SV, surfaceTurns, bumpShake } from '../src/client/surfaceview.js';
import { speedFeel } from '../src/client/forest.js';

const V = (x, y, z) => new Vector3(x, y, z), X = V(1, 0, 0), Y = V(0, 1, 0), DEG = 180 / Math.PI;
const cam = (q, p) => q.clone().multiply(new Quaternion().setFromAxisAngle(X, p)), dir = (q, p, v) => v.clone().applyQuaternion(cam(q, p));
const facing = (f, up = Y) => { const r = V().crossVectors(f, up).normalize(), u = V().crossVectors(r, f).normalize(), e = new Quaternion(); e.setFromUnitVectors(V(0, 0, -1), f.clone().normalize()); const u2 = Y.clone().applyQuaternion(e), a = Math.atan2(V().crossVectors(u2, u).dot(f), u2.dot(u)); return new Quaternion().setFromAxisAngle(f.clone().normalize(), a).multiply(e); };

// one player in a room, seen by the view as the page sees him; keys(t) gives { move, grab, yaw, pitch, busy }, and what the picture did comes back
function fly({ world, at, vel = [0, 0, 0], look, pitch = 0, secs, keys, on = true, motion = true, set = null }) {
  const w = createWorld({ battle: 'duel', seats: [0], seed: 7, giants: false, noIntro: true, ...world }); bind(w); for (let i = 0; i < 5; i++) step(w); const s = w.pilots[0].soldier; for (const o of w.soldiers) if (o !== s) { o.pos.set(0, 0, 0); o.puppet = true; }
  if (set) set(w, s); else { s.pos.set(...at); s.vel.set(...vel); s.contact = null; s.grab = false; } const S = newSurfaceView(), C = newClimbWay(), q = facing(V(...look).normalize()); let p = pitch, was = null, wr = 0; const out = { turn: 0, acc: 0, jump: 0, side: 0, least: 1, ticks: 0, lag: 0, late: 0, moved: 0, ups: [], S, s, w, frames: [] };
  for (let i = 0; i * STEP < secs; i++) { const t = i * STEP, k = keys(t, s, w) || {}, c = emptyCommand(); if (k.yaw) q.multiply(new Quaternion().setFromAxisAngle(Y, k.yaw)); if (k.pitch) p += k.pitch; if (k.level) levelView(S);
    c.q = q.toArray(); c.aim = dir(q, p, V(0, 0, -1)).toArray(); c.move = [...(k.move || [0, 0])]; c.grab = !!k.grab; c.line = k.line || 0; c.loose = !w.gravity; c.autoCatch = !c.loose; const moving = Math.hypot(...c.move) > 0.05;
    if (on && s.contact && moving) { const d = V(), g = surfaceWay(S, q, s.contact.n, d); c.aim = d.toArray(); c.move[0] *= g; }
    if (!on) { const d = V(), hand = s.contact && moving && (s.grab || s.crawl || w.gravity && s.contact.n.y >= 0.7); if (climbWay(C, hand && w.gravity ? s.contact.n : null, dir(q, p, V(0, 0, -1)), q, d)) c.aim = d.toArray(); }
    const from = s.pos.clone(); setCommand(w, 0, c); step(w);
    const held = s.contact && (s.grab || s.crawl || (w.gravity && s.contact.n.y >= 0.7)); p = stepSurfaceView(S, { on, q, pitch: p, n: held ? s.contact.n : null, crawling: !!s.crawl, speed: s.crawl ? s.crawl.length() : 0, busy: !!k.busy, gravity: !!w.gravity, ahead: c.move[1], motion, dt: STEP });
    const now = cam(q, p); if (was && !k.yaw && !k.pitch) { const r = was.angleTo(now) * DEG / STEP; out.turn = Math.max(out.turn, r); if (i > 1) out.acc = Math.max(out.acc, Math.abs(r - wr) / STEP); wr = r; out.jump = Math.max(out.jump, r * STEP); } was = now;
    // the way he went, on the screen: right of it (0 for W), and up it or into it
    const d = s.pos.clone().sub(from); if (s.crawl && d.length() > 0.01 && Math.abs(d.clone().normalize().dot(s.contact ? s.contact.n : Y)) < 0.3) { d.normalize(); const r = dir(q, p, X), f = dir(q, p, V(0, 0, -1)), u = dir(q, p, Y), n = s.contact ? s.contact.n : Y, way = f.clone().add(u); way.addScaledVector(n, -way.dot(n)); const vu = Y.clone().applyQuaternion(q), off = vu.angleTo(n) * DEG; out.lag = off > 45 ? out.lag + STEP : 0; out.late = Math.max(out.late, out.lag); if (c.move[1] > 0 && !c.move[0]) { out.side = Math.max(out.side, Math.abs(d.dot(r))); if (off < 45) out.least = Math.min(out.least, d.dot(way.normalize())); } if (c.move[0]) out.least = Math.min(out.least, d.dot(r) * Math.sign(k.move[0])); out.ticks++; out.moved += from.distanceTo(s.pos); }
    out.ups.push(Y.clone().applyQuaternion(q)); out.frames.push({ t, q: q.clone(), p, n: s.contact ? s.contact.n.clone() : null, at: s.pos.clone() }); }
  out.q = q; out.p = p; return out;
}
const said = (name, o) => console.log('# ' + name + ': turn ' + o.turn.toFixed(0) + ' deg/s, ' + o.acc.toFixed(0) + ' deg/s2, step ' + o.jump.toFixed(2) + ' deg, sideways ' + o.side.toFixed(2) + ', forward ' + o.least.toFixed(2) + ', view behind the surface ' + o.late.toFixed(2) + ' s, crawled ' + o.moved.toFixed(1) + ' m');
const steady = o => { assert.ok(o.turn <= SV.turn + 1, 'turned at ' + o.turn); assert.ok(o.acc <= SV.acc + 10, 'gathered at ' + o.acc); assert.ok(o.jump <= SV.turn / 60 + 0.05); assert.ok(o.late < 1, 'behind for ' + o.late); };
const bigStar = w => w.stars.filter(s => s.h && Math.min(s.h.x, s.h.y, s.h.z) > 1.5).sort((a, b) => b.h.y - a.h.y)[0];

test('flying straight at a wall and holding it moves the picture nowhere, and the wall is then your floor', () => {
  const o = fly({ world: { map: 'dojo' }, at: [0, 6, 0], vel: [-8, 0, 0], look: [-1, 0, 0], secs: 4, keys: () => ({ grab: true }) }); said('landing face-on at 8 m/s', o);
  assert.ok(o.s.contact); assert.ok(o.turn < 1, 'turned ' + o.turn); assert.ok(o.ups.at(-1).dot(o.s.contact.n) > 0.999);
});
test('a landing at speed on a wall beside you is one steady roll about the crosshair', () => {
  const o = fly({ world: { map: 'dojo' }, at: [-10.5, 6, 4], vel: [-9, 0, -5], look: [0, 0, -1], secs: 5, keys: () => ({ grab: true }) }); said('landing beside you', o); steady(o);
  assert.ok(o.ups.at(-1).dot(o.s.contact.n) > 0.999); assert.ok(dir(o.q, o.p, V(0, 0, -1)).angleTo(V(0, 0, -1)) * DEG < 1, 'the spot under the crosshair stayed there');
});
test('a landing gathers speed once and gives it back once, gently, and is done in about a second', () => {
  const o = fly({ world: { map: 'dojo' }, at: [-10.5, 6, 4], vel: [-9, 0, -5], look: [0, 0, -1], secs: 4, keys: () => hold }), v = o.frames.slice(1).map((f, i) => cam(f.q, f.p).angleTo(cam(o.frames[i].q, o.frames[i].p)) * DEG / STEP), a = v.slice(1).map((x, i) => (x - v[i]) / STEP), top = v.indexOf(Math.max(...v));
  assert.ok(a.every((x, i) => i < top ? x > -2 : x < 2), 'one speed-up, one slow-down'); assert.ok(Math.max(...a.map(Math.abs)) < 500); assert.ok(Math.max(...a.slice(1).map((x, i) => Math.abs(x - a[i]) / STEP)) < SV.jerk * 1.1, 'no jolt');
  const on = v.findIndex(x => x > 0.01), end = o.ups.findIndex(u => u.angleTo(o.s.contact.n) * DEG < 2); assert.ok(end > on && (end - on) * STEP < 1, 'took ' + (end - on) * STEP);
});
test('a kick through a wall is over before the view answers', () => { const S = newSurfaceView(), q = new Quaternion(); let p = 0; for (let i = 0; i < 6; i++) p = stepSurfaceView(S, { on: true, q, pitch: p, n: X, dt: STEP }); for (let i = 0; i < 60; i++) p = stepSurfaceView(S, { on: true, q, pitch: p, dt: STEP }); assert.ok(q.angleTo(new Quaternion()) < 1e-6 && p === 0); });
const hold = { grab: true }, W = { grab: true, move: [0, 1] }, wait = (t, k) => t < 1 ? hold : k;
test('crawling round the outside of a block, over two edges, turns the view steadily and forward is always up the screen', () => {
  const o = fly({ world: { map: 'steel' }, look: [0, 0, -1], secs: 6, keys: t => wait(t, W), set: (w, s) => { const b = bigStar(w); s.pos.set(b.c.x, b.c.y + b.h.y - 1.5, b.max.z + 1.1); s.vel.set(0, 0, -1); s.contact = null; } }); said('over an edge', o); steady(o);
  assert.ok(o.moved > 12); assert.ok(o.side < 0.05, 'sideways ' + o.side); assert.ok(o.least > 0.7, 'forward ' + o.least); const seen = new Set(o.frames.filter(f => f.n).map(f => f.n.toArray().map(Math.round).join())); assert.ok(seen.size >= 3, [...seen].join(' '));
});
test('crawling up a wall and on to the ceiling, and from the floor up a wall, turns the view once each, steadily', () => {
  const o = fly({ world: { map: 'dojo' }, at: [0, 9, -12], vel: [0, 0, -4], look: [0, 0, -1], secs: 5, keys: t => wait(t, W) }); said('wall to ceiling', o); steady(o); assert.ok(o.ups.some(u => u.y < -0.999), 'the ceiling is the floor'); assert.ok(o.side < 0.05 && o.least > 0.7, o.side + ' ' + o.least);
  const f = fly({ world: { map: 'dojo' }, at: [0, -12.9, -9], look: [0, -0.2, -1], secs: 5, keys: t => wait(t, W), set: null, vel: [0, -1, 0] }); said('floor to wall', f); steady(f); assert.ok(f.ups.some(u => u.z > 0.999)); assert.ok(f.side < 0.05 && f.least > 0.7, f.side + ' ' + f.least);
});
test('along a round room and round a star the view turns with the ground under it', () => {
  const o = fly({ world: { map: 'sphere' }, at: [0, -56, 0], vel: [0, -4, 0], look: [1, -0.3, 0], secs: 8, keys: t => t < 2 ? hold : W }); said('along the round wall', o); steady(o); assert.ok(o.moved > 20 && o.side < 0.05 && o.least > 0.7, o.moved + ' ' + o.side + ' ' + o.least); assert.ok(o.ups.at(-1).dot(o.s.contact.n) > 0.99);
  const r = fly({ world: { map: 'sphere' }, look: [0, 0, -1], secs: 9, keys: t => wait(t, W), set: (w, s) => { const b = w.stars[0]; s.pos.set(b.c.x + 1.5, b.c.y + 1, b.max.z + 0.5); s.vel.set(0, 0, -3); s.contact = null; } }); said('round a star', r); steady(r); assert.ok(r.moved > 12 && r.side < 0.35 && r.least > 0.5, r.moved + ' ' + r.side + ' ' + r.least);
});
test('right stays right on the screen on a wall, on a ceiling, and while the view is still turning', () => {
  const o = fly({ world: { map: 'dojo' }, at: [0, 11, 0], vel: [0, 4, -4], look: [0.2, 0.1, -1], secs: 5, keys: t => t < 0.4 ? hold : { grab: true, move: [1, 0] } }); said('right on the ceiling', o); assert.ok(o.moved > 6); assert.ok(o.least > -0.05, 'went left ' + o.least); assert.ok(o.ups.some(u => u.y < -0.99));
});
test('under an aim the view does not turn, and it goes on after', () => {
  const o = fly({ world: { map: 'dojo' }, at: [-10.5, 6, 4], vel: [-9, 0, -5], look: [0, 0, -1], secs: 6, keys: t => ({ grab: true, busy: t < 4 }) }); const at4 = o.frames.find(f => f.t >= 3.9); assert.ok(at4.q.angleTo(o.frames[0].q) < 1e-6); assert.ok(o.ups.at(-1).dot(o.s.contact.n) > 0.999);
});
test('let go and the last up stays; the way back turns you level with the room, onto the same spot, from any side up', () => {
  const o = fly({ world: { map: 'dojo' }, at: [-10.5, 6, 4], vel: [-9, 0, -5], look: [0, 0.1, -1], secs: 9, keys: (t, s) => t < 3 ? hold : t < 3.02 ? { grab: true } : { level: Math.abs(t - 6) < 0.005 } }); const f = o.frames.find(x => x.t >= 5.8); assert.ok(Math.abs(Y.clone().applyQuaternion(f.q).y) < 0.05); assert.ok(o.ups.at(-1).y > 0.999); assert.ok(dir(o.q, o.p, V(0, 0, -1)).angleTo(dir(f.q, f.p, V(0, 0, -1))) * DEG < 2);
  for (const up of [V(0, -1, 0.001), V(1, 0.1, 0), V(0.5, -0.8, 0.3)]) { const S = newSurfaceView(), q = facing(V(0.3, 0.2, -1).normalize(), up.normalize()); let p = 0, most = 0; const was = cam(q, p); levelView(S); let n = 0, l = was; for (; n < 200; n++) { p = stepSurfaceView(S, { on: false, q, pitch: p, dt: STEP }); const c = cam(q, p); most = Math.max(most, l.angleTo(c) * DEG / STEP); l = c; if (!S.on) break; } assert.ok(Y.clone().applyQuaternion(q).y > 0.9999); assert.ok(most <= SV.level + 1); assert.ok(n < 75, 'took ' + n); }
});
test('with the setting off nothing turns by itself; with Motion off it turns slower and the look is never lifted', () => {
  const at = { world: { map: 'dojo' }, at: [-10.5, 6, 4], vel: [-9, 0, -5], look: [0, 0, -1], secs: 5, keys: () => hold }; assert.ok(fly({ ...at, on: false }).turn < 1e-6); const c = fly({ ...at, motion: false }); said('Motion off', c); assert.ok(c.turn <= SV.turn * SV.calm + 1);
  const up = { world: { map: 'dojo' }, at: [0, 0, -10], vel: [0, 0, -4], look: [0, 0, -1], secs: 3.5, keys: t => wait(t, W) }; assert.ok(Math.abs(fly({ ...up, motion: false }).p + Math.PI / 2) < 0.01); assert.ok(fly(up).p > -0.7, 'you see where you climb');
});
test('swinging under gravity the view is level a moment after a wall is let go, and turns no more', () => {
  const S = newSurfaceView(), q = facing(V(0, 0, -1), V(1, 0, 0)); let p = 0, l = cam(q, p), most = 0; const n = V(1, 0, 0); for (let i = 0; i < 240; i++) { if (i > 100) { q.multiply(new Quaternion().setFromAxisAngle(Y, 0.02)); l = cam(q, p); } p = stepSurfaceView(S, { on: true, q, pitch: p, n: i < 30 ? n : null, gravity: true, dt: STEP }); if (i > 160) assert.ok(cam(q, p).angleTo(l) < 1e-6); most = Math.max(most, i > 100 ? 0 : l.angleTo(cam(q, p)) * DEG / STEP); l = cam(q, p); } assert.ok(Y.clone().applyQuaternion(q).y > 0.9999); assert.ok(most <= SV.turn + 1);
});
test('a corner whose two walls take turns does not shake the view', () => {
  const S = newSurfaceView(), q = facing(V(0, 0, -1)); let p = -0.3, l = cam(q, p), sum = 0; for (let i = 0; i < 300; i++) { p = stepSurfaceView(S, { on: true, q, pitch: p, n: i < 60 || i % 6 < 3 ? Y : V(0, 0, 1), crawling: true, dt: STEP }); if (i > 60) sum += cam(q, p).angleTo(l) * DEG; l = cam(q, p); } assert.ok(sum < 0.01, 'turned ' + sum);
});
test('two quick presses are one gesture, and a third begins again', () => { const T = { at: -1e9 }; assert.deepEqual([0, 200, 300, 900, 1150].map(t => doubleTap(T, t)), [false, true, false, false, true]); });
test('climbing a tower of the city, a ledge on the way leaves the view alone, and the roof at the top is level', () => {
  const o = fly({ world: { map: 'city' }, look: [0, 0.1, -1], secs: 14, keys: (t, s, w) => t < 1 || s.pos.y > w.top ? hold : W, set: (w, s) => { const b = w.stars.find(x => x.part === 'tower' && x.h.x > 8 && x.h.y > 14 && x.min.y > -80 + 20), l = w.stars.filter(x => x.part === 'roof' && Math.abs(x.c.x - b.c.x) < 0.1 && Math.abs(x.c.z - b.c.z) < 0.1); s.pos.set(b.c.x, b.min.y + 3, b.max.z + 1.1); s.vel.set(0, 0, -1); s.contact = null; w.tower = b; w.top = Math.max(...l.map(x => x.max.y)) + 1.04; } }); said('up a tower of the city', o); steady(o);
  const out = o.frames.filter(f => f.t > 2.6 && f.at.y < o.w.tower.max.y + 20), most = Math.max(...out.map(f => Y.clone().applyQuaternion(f.q).angleTo(V(0, 0, 1)) * DEG)); assert.ok(out.length > 60 && most < 2, 'on the ledge the view turned ' + most); assert.ok(o.frames.some(f => f.t > 4 && Y.clone().applyQuaternion(f.q).y > 0.999), 'and stood up on the roof'); assert.ok(o.side < 0.05 && o.least > 0.7, o.side + ' ' + o.least);
});
test('with a level view the same climb never turns the picture, goes out round the ledges and ends on the roof', () => {
  for (const look of ['[0, 0.1, -1]', '[0, 0.9, -1]', '[0.3, 0, -1]']) { const o = fly({ world: { map: 'city' }, on: false, look: JSON.parse(look), secs: 14, keys: (t, s, w) => t < 1 || s.pos.y > w.top ? hold : W, set: (w, s) => { const b = w.stars.find(x => x.part === 'tower' && x.h.x > 8 && x.h.y > 14 && x.min.y > -80 + 20), l = w.stars.filter(x => x.part === 'roof' && Math.abs(x.c.x - b.c.x) < 0.1 && Math.abs(x.c.z - b.c.z) < 0.1); s.pos.set(b.c.x, b.min.y + 3, b.max.z + 1.1); s.vel.set(0, 0, -1); s.contact = null; w.tower = b; w.top = Math.max(...l.map(x => x.max.y)) + 1.04; } }); said('level up a tower, looking ' + look, o); assert.ok(o.turn < 0.01, 'turned at ' + o.turn); assert.ok(o.s.pos.y > o.w.top - 0.5, 'stopped at ' + o.s.pos.y + ' of ' + o.w.top); }
});
test('with a level view W is where you look again once you look somewhere else, or let the key go', () => {
  const C = newClimbWay(), q = facing(V(0, 0, -1)), out = V(), wall = V(0, 0, 1), under = V(0, -1, 0), ahead = V(0, 0, -1);
  assert.equal(climbWay(C, wall, ahead, q, out), false); assert.ok(out.y > 0.99, 'up the wall you face'); assert.equal(climbWay(C, under, ahead, q, out), true); assert.ok(out.z > 0.99, 'out under the ledge'); assert.equal(climbWay(C, wall, ahead, q, out), false); assert.ok(out.y > 0.99, 'and up over it');
  climbWay(C, under, ahead, q, out); assert.equal(climbWay(C, under, V(1, 0, -0.2).normalize(), q, out), false); assert.ok(out.x > 0.9); climbWay(C, wall, ahead, q, out); climbWay(C, null, ahead, q, out); assert.equal(climbWay(C, under, ahead, q, out), false);
});
test('where there is gravity Feet down turns nothing, and in the floating room it turns the view as before', () => {
  assert.equal(surfaceTurns(1, true), false); assert.equal(surfaceTurns(0, true), false); assert.equal(surfaceTurns(1, false), true); assert.equal(surfaceTurns(0, false), false); assert.equal(surfaceTurns(null, false), false);
  assert.equal(bumpShake(12.5, true), 0, 'walking into a wall shakes no view'); assert.ok(bumpShake(12.5, false) > 0.5); assert.equal(bumpShake(3, false), 0.25);
});
test('under gravity, with Feet down on and the mouse still, a climb from the street to the roof leaves the view its up, its pitch, its yaw and its field of view', () => {
  const on = surfaceTurns(1, true), o = fly({ world: { map: 'city' }, on, look: [0, 0, -1], secs: 14, keys: (t, s, w) => t < 1 || s.pos.y > w.top ? hold : W, set: (w, s) => { const b = w.stars.find(x => x.part === 'tower' && x.h.x > 8 && x.h.y > 14 && x.min.y > -80 + 20), l = w.stars.filter(x => x.part === 'roof' && Math.abs(x.c.x - b.c.x) < 0.1 && Math.abs(x.c.z - b.c.z) < 0.1); s.pos.set(b.c.x, b.min.y + 3, b.max.z + 1.1); s.vel.set(0, 0, -1); s.contact = null; w.tower = b; w.top = Math.max(...l.map(x => x.max.y)) + 1.04; } });
  const f0 = o.frames[0], view = f => cam(f.q, f.p); let turned = 0, tilt = 0, pitch = 0, fov = 0, on2 = 0;
  for (let i = 1; i < o.frames.length; i++) { const f = o.frames[i]; turned = Math.max(turned, view(f0).angleTo(view(f)) * DEG); tilt = Math.max(tilt, Y.clone().applyQuaternion(f.q).angleTo(Y) * DEG); pitch = Math.max(pitch, Math.abs(f.p - f0.p) * DEG); fov = Math.max(fov, speedFeel(f.at.distanceTo(o.frames[i - 1].at) / STEP, true).fov); if (f.n && f.n.y < 0.7) on2++; }
  assert.ok(on2 > 120, 'he was on the wall for ' + on2 + ' ticks'); assert.ok(o.s.pos.y > o.w.top - 0.5, 'and reached the roof: ' + o.s.pos.y);
  assert.ok(turned < 1e-4, 'the view turned ' + turned); assert.ok(tilt < 1e-4, 'its up left the world\'s up by ' + tilt); assert.equal(pitch, 0); assert.equal(fov, 0, 'the field of view opened by ' + fov);
});
