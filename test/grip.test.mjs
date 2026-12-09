// The joint: a grip joins two suits at the point the hand closes on, and from then they move and turn as one body (physics.holdStep)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { createWorld, step, setCommand, emptyCommand, bind, holdAngular, drainEvents, grabBody, R, H, STEP, HOLD, ARC, BLADE, V3 } from '../src/sim/index.js';
import { applyImpulse, anchored } from '../src/sim/physics.js';

const cmd = (w, extra) => { const c = emptyCommand(); Object.assign(c, extra); setCommand(w, 0, c); };
const run = (w, seconds, each) => { for (let i = 0; i < Math.round(seconds / STEP); i++) { if (each) each(i); step(w); } };
const look = { q: [0, 0, 0, 1], aim: [0, 0, -1] }, right = { q: [0, 0, 0, 1], aim: [1, 0, 0] };
const momentum = (...bs) => bs.reduce((p, b) => p.addScaledVector(b.vel, b.mass), V3());
// a pilot in clear air with a live enemy in front of him, held: the enemy does only what its command says
function held(bAt = [0, 0, -1.5], mass = 72) {
  const w = createWorld({ battle: 'duel', seats: [0], map: 'sphere' }); bind(w); w.stars = []; w.cover = [];
  for (const s of w.soldiers) { s.pos.set(30 + s.id * 2, 30, 0); s.vel.set(0, 0, 0); s.grab = false; s.contact = null; s.ai.think = 1e6; }
  const a = w.pilots[0].soldier, b = w.soldiers.find(s => s !== a); a.pos.set(0, 0, 0); b.pos.set(...bAt); b.mass = mass; b.puppet = true; b.ai.cmd.q = [0, 0, 0, 1]; b.ai.cmd.aim = [0, 0, 1];
  cmd(w, { ...look, grab: true }); step(w); assert.equal(a.hold, b, 'held'); return { w, a, b, h: a.holdS };
}
const turned = (h, d0) => d0.angleTo(h.d);

// how far a point of the held suit is from its drawn outline (HOLD.body: a capsule along its up)
const offSuit = (b, x) => { const u = V3(0, 1, 0).applyQuaternion(b.q.clone().multiply(b.tq)), r = x.clone().sub(b.pos), t = Math.max(HOLD.body[0], Math.min(HOLD.body[1], r.dot(u))); return Math.abs(r.addScaledVector(u, -t).length() - HOLD.waist); };
test('a grip closes on the held suit as it is drawn, with the holder\'s hand at the drawn arm\'s length from his shoulders, and a body caught further out is drawn in', () => {
  const sq = held(); assert.ok(sq.b.pos.distanceTo(sq.a.pos) > HOLD.arm + HOLD.waist + 0.3, 'caught 1.5 m out, not snapped in');
  run(sq.w, 0.5, () => cmd(sq.w, { ...look, grab: true })); assert.ok(Math.abs(sq.b.pos.distanceTo(sq.a.pos) - (HOLD.arm + HOLD.waist)) < 1e-6, `square on, drawn in: ${sq.b.pos.distanceTo(sq.a.pos)} m`);
  const { w, a, b, h } = held([0.9, 0.6, -1.8]); run(w, 1, () => cmd(w, { ...right, grab: true }));
  const point = b.pos.clone().add(h.p), shoulders = a.pos.clone().add(h.c);
  assert.ok(offSuit(b, point) < 0.03, `on the drawn suit (its drawn tumble trails the pair by a tick): ${offSuit(b, point)} m off`); assert.ok(Math.abs(point.distanceTo(shoulders) - HOLD.arm) < 1e-6, `the hand at arm's length: ${point.distanceTo(shoulders)}`);
  assert.ok(Math.hypot(HOLD.arm, 0.33) < 0.31 + 0.3 + 0.1, 'an arm drawn from a shoulder 0.33 to the side reaches it');
});

test('the held body turns with the pair: its orientation and its suit go round by the angle the line between them does', () => {
  const { w, b, h } = held(), d0 = h.d.clone(), q0 = h.qb.clone(); run(w, 1.5, () => cmd(w, { ...right, grab: true }));
  const a = turned(h, d0); assert.ok(a > 1.4, `the pair turned ${a.toFixed(2)} rad`);
  const dq = h.qb.clone().multiply(q0.clone().invert()); assert.ok(Math.abs(2 * Math.acos(Math.min(1, Math.abs(dq.w))) - a) < 1e-6, 'its orientation by the same angle');
  assert.ok(Math.abs(2 * Math.acos(Math.min(1, Math.abs(b.tq.w))) - a) < 0.08, `its suit by about the same: ${(2 * Math.acos(b.tq.w)).toFixed(2)}`);
});

test('a push off the line on a held body moves the pair and turns it: the momentum is all there, and the angular momentum is the push\'s lever about the pair\'s middle', () => {
  const { w, a, b, h } = held(); run(w, 0.2, () => cmd(w, { ...look, grab: true })); const p0 = momentum(a, b), L0 = holdAngular(a), w0 = h.w.length();
  const J = V3(144, 0, 0), lever = b.pos.clone().sub(a.pos).multiplyScalar(a.mass / (a.mass + b.mass)); applyImpulse(b, J, null); cmd(w, { ...look, grab: true }); step(w);
  assert.ok(momentum(a, b).distanceTo(p0.add(J)) < 1e-6, 'momentum: what it had and the push');
  assert.ok(holdAngular(a).distanceTo(L0.add(lever.cross(J))) < 1e-6, 'angular momentum: what it had and the lever x the push');
  assert.ok(w0 < 1e-6 && h.w.length() > 0.4, `it turns: ${h.w.length().toFixed(2)} rad/s`); assert.ok(a.vel.distanceTo(b.vel) > 0.4, 'the two ends move differently');
});

test('a heavier pair turns slower under the same steering', () => {
  const swing = mass => { const { w, h } = held(undefined, mass), d0 = h.d.clone(); run(w, 0.15, () => cmd(w, { ...right, grab: true })); return turned(h, d0); }; // (before either reaches HOLD.turn)
  const light = swing(72), heavy = swing(216); assert.ok(heavy < light * 0.9, `${heavy.toFixed(3)} rad against ${light.toFixed(3)}`);
});

// held, drawn in, and still for a moment; then the one held twists (mx, the move keys: 1 turns the pair the way the holder's right swing does) while the holder does c
// for `ticks` ticks. slip: the tick the hand slipped (-1: it did not); open: the tick it opened any way (a slip, or a clinch the twist tired out); ev: the events from the twist on
function twisting(mx, c, before = 0, ticks = 60) {
  const g = held(); run(g.w, 0.7, () => cmd(g.w, { ...look, grab: true })); run(g.w, before, () => cmd(g.w, { ...c, grab: true })); drainEvents(g.w);
  const w0 = g.h.w.y, L0 = holdAngular(g.a), ys = [], ev = []; g.b.ai.cmd.move = [mx, 0]; let slip = -1, open = -1;
  for (let i = 0; i < ticks; i++) { cmd(g.w, { ...c, grab: true }); step(g.w); ev.push(...drainEvents(g.w)); if (!g.a.hold) { open = i; if (ev.some(e => e.type === 'slip')) slip = i; break; } ys.push(g.h.w.y); }
  return { ...g, w0, L0, ys, slip, open, ev };
}
// a full twist against a holder swinging the other way, on a hand that holds a little less (HOLD.gripMax 800): what a slip does, made by the muscles alone (a cut slips it too, with a shove of its own)
function slipping() { const g0 = HOLD.gripMax; HOLD.gripMax = 800; try { return twisting(-1, right, 0.25); } finally { HOLD.gripMax = g0; } }
test('a held pilot\'s full twist turns a holder who keeps still, and the grip holds while it does', () => {
  const { a, ys, open, L0 } = twisting(1, look, 0, 30); assert.equal(open, -1, 'held'); assert.ok(ys.at(-1) < -0.5, `the pair turns at ${ys.at(-1).toFixed(2)} rad/s`); assert.ok(holdAngular(a).distanceTo(L0) < 1e-6, 'the angular momentum is kept');
});
test('a twist against a holder swinging the other way slows his turn: half a stick all but stops it and holds, a full one slows it and tires the hand open in under a second', () => {
  const half = twisting(-0.5, right, 0.25); assert.ok(half.w0 < -0.6 * HOLD.turn, `swinging at ${half.w0.toFixed(2)}`); assert.equal(half.slip, -1, 'half a stick: held'); assert.ok(Math.max(...half.ys) > half.w0 + 1.2, `and all but stopped: ${Math.max(...half.ys).toFixed(2)}`);
  const full = twisting(-1, right, 0.25); assert.equal(full.slip, -1, 'a full twist does not slip the hand'); assert.ok(full.open > 20 && full.open < 50, `it tires it, and the hand opens after ${full.open} ticks`); assert.ok(full.ev.some(e => e.type === 'breakaway'), 'as a clinch run out');
  assert.ok(full.ys.at(-1) > full.w0 + 0.4, `once the turn has slowed: ${full.w0.toFixed(2)} to ${full.ys.at(-1).toFixed(2)}`); assert.equal(full.b.heldBy, null);
});
test('a twist the holder goes with never loosens the grip', () => { const { slip, ys } = twisting(-1, { ...look, move: [1, 0] }); assert.equal(slip, -1); assert.ok(ys.at(-1) > 0.9 * HOLD.turn, `turning together at ${ys.at(-1).toFixed(2)}`); });
test('a cut that shoves the two apart is more than the hand can hold, and the holder cannot close on the body leaving', () => {
  const { w, a, b } = held(); run(w, 0.7, () => cmd(w, { ...look, grab: true }));
  applyImpulse(b, V3(0, 0, -1.6 * 72), V3(0.3, 0.3, 0)); applyImpulse(a, V3(0, 0, 1.6 * 72), null); cmd(w, { ...look, grab: true }); step(w);
  assert.equal(a.hold, null, 'slipped'); const v = b.vel.clone().sub(a.vel).length(); assert.ok(v > HOLD.chase, `leaving at ${v.toFixed(2)} m/s`);
  run(w, 0.4, () => cmd(w, { ...look, grab: true })); assert.equal(a.hold, null, 'Grab still down, not caught again'); assert.ok(a.pos.distanceTo(b.pos) < 2 * R + 0.5, 'though still within reach');
});
test('a shot-sized shove on a held body is held', () => {
  const { w, a, b } = held(); run(w, 0.7, () => cmd(w, { ...look, grab: true })); applyImpulse(b, V3(72, 0, 0), V3(0, 0.3, 0)); cmd(w, { ...look, grab: true }); step(w); assert.equal(a.hold, b);
});
test('a pilot pushed free is not caught again while he leaves faster than a hand reaches, though the holder keeps Grab down', () => {
  const { w, a, b } = held(); run(w, 0.7, () => cmd(w, { ...look, grab: true })); b.ai.cmd.push = { dir: [0, 0, -1], power: 1, kick: true }; let again = 0, near = 0;
  run(w, 1, i => { cmd(w, { ...look, grab: true }); if (i > 0 && a.hold) again++; if (a.pos.distanceTo(b.pos) < 2 * R + 0.5) near++; });
  assert.equal(again, 0, 'never held again'); assert.ok(near > 3, `within reach for ${near} ticks`);
});
test('a hand closes on a body drifting away slower than it reaches', () => {
  const w = createWorld({ battle: 'duel', seats: [0], map: 'sphere' }); bind(w); w.stars = []; w.cover = [];
  for (const s of w.soldiers) { s.pos.set(30 + s.id * 2, 30, 0); s.vel.set(0, 0, 0); s.contact = null; s.ai.think = 1e6; }
  const a = w.pilots[0].soldier, b = w.soldiers.find(s => s !== a); a.pos.set(0, 0, 0); b.pos.set(0, 0, -1.5); b.puppet = true; b.vel.set(0, 0, -0.9 * HOLD.chase);
  cmd(w, { ...look, grab: true }); step(w); assert.equal(a.hold, b);
});
test('a hand that slips says so: a slip event names the holder, the one held and what the hand had to hold, before the release', () => {
  const g = slipping(), ev = g.ev, i = ev.findIndex(e => e.type === 'slip'), r = ev.findIndex(e => e.type === 'release');
  assert.ok(i >= 0 && r > i, 'slip, then release'); assert.deepEqual([ev[i].id, ev[i].body], [g.a.id, g.b.id]); assert.ok(ev[i].load > 800, `${ev[i].load} N m`);
});
test('two bodies put in one place and gripped are joined at the grip\'s own length, with every number finite', () => {
  const { w, a, b } = held([0, 0, 0]); run(w, 0.5, () => cmd(w, { ...look, grab: true }));
  assert.ok([a.pos, a.vel, b.pos, b.vel].every(v => v.toArray().every(Number.isFinite))); assert.ok(Math.abs(a.pos.distanceTo(b.pos) - (HOLD.arm + HOLD.waist)) < 0.05, `${a.pos.distanceTo(b.pos)} m`);
});
test('a holder with a hand on the wall keeps it there while he holds a body: a twist turns the body round him and the grip holds, a cut slips it and the wall keeps him', () => {
  const setup = () => { const w = createWorld({ battle: 'duel', seats: [0], map: 'steel' }); bind(w); w.stars = []; w.cover = [];
    for (const s of w.soldiers) { s.pos.set(10 + s.id * 3, 0, 0); s.vel.set(0, 0, 0); s.grab = false; s.contact = null; s.ai.think = 1e6; }
    const a = w.pilots[0].soldier, b = w.soldiers.find(s => s !== a); b.puppet = true; b.ai.cmd.q = [0, 0, 0, 1]; b.ai.cmd.aim = [0, 0, 1]; a.pos.set(0, 0, H - R - 0.02);
    run(w, 0.3, () => cmd(w, { ...look, grab: true })); assert.ok(anchored(a), 'on the wall'); b.pos.set(0, 0, a.pos.z - 1.5); assert.ok(grabBody(a, b)); run(w, 0.7, () => cmd(w, { ...look, grab: true })); return { w, a, b }; };
  const t = setup(), at = t.a.pos.clone(); t.b.ai.cmd.move = [1, 0]; run(t.w, 0.5, () => cmd(t.w, { ...look, grab: true }));
  assert.equal(t.a.hold, t.b, 'held'); assert.ok(anchored(t.a) && t.a.pos.distanceTo(at) < 1e-6, 'still on the wall'); assert.ok(t.a.holdS.w.length() > 0.5, `the body goes round him at ${t.a.holdS.w.length().toFixed(2)} rad/s`);
  const c = setup(); applyImpulse(c.b, V3(0, 0, -1.6 * 72), V3(0.3, 0.3, 0)); cmd(c.w, { ...look, grab: true }); step(c.w); assert.equal(c.a.hold, null, 'slipped'); assert.ok(anchored(c.a), 'and the wall keeps him');
});

// the two bodies' angular momentum about their shared middle, from how they move and spin: what a release must leave whole
const angular = (a, b) => { const M = a.mass + b.mass, c = a.pos.clone().multiplyScalar(a.mass).addScaledVector(b.pos, b.mass).divideScalar(M), v = momentum(a, b).divideScalar(M);
  return [a, b].reduce((L, s) => L.add(s.pos.clone().sub(c).cross(s.vel.clone().sub(v)).multiplyScalar(s.mass)).addScaledVector(s.spin, s.I), V3()); };
test('a hand that slips lets the two go as the joint moved them, at its turn times its length, with the momentum and the angular momentum the grip held', () => {
  const g = slipping(), { a, b } = g; assert.ok(g.slip > 1, 'slipped');
  assert.ok(momentum(a, b).length() < 1e-9, 'no momentum from nowhere'); assert.ok(angular(a, b).distanceTo(g.L0) < 1e-6, `angular momentum ${angular(a, b).y.toFixed(3)} against ${g.L0.y.toFixed(3)}`);
  const rel = b.vel.distanceTo(a.vel), joint = Math.abs(g.ys.at(-1)) * a.pos.distanceTo(b.pos); assert.ok(Math.abs(rel - joint) < 0.01, `parting at ${rel.toFixed(3)} m/s, the joint's ${joint.toFixed(3)}`);
});
test('a clinch that runs out opens the hand and the two leave as the joint was moving them, with no shove apart', () => {
  const { w, a, b, h } = held(); const L0 = holdAngular(a), p0 = momentum(a, b); let wd = 0;
  while (a.hold) { wd = h.w.length() * h.d.length(); cmd(w, { ...look, grab: true, move: [1, 0] }); step(w); } assert.ok(w.time > HOLD.clinch, 'let go when the clinch ran out: climbing round a still body does not tire the hand');
  assert.ok(momentum(a, b).distanceTo(p0) < 1e-9, 'momentum kept'); assert.ok(angular(a, b).distanceTo(L0) < 1e-6, 'angular momentum kept');
  const rel = b.vel.distanceTo(a.vel); assert.ok(wd > 1 && Math.abs(rel - wd) < 0.05, `parting at ${rel.toFixed(2)} m/s, the joint's ${wd.toFixed(2)}`);
});
test('a pilot who twists free is not caught again in the moment after, though the holder keeps Grab down and he stays in reach', () => {
  const g = twisting(-1, right, 0.25), { w, a, b } = g; assert.ok(g.open > 1, 'twisted free'); let again = 0, near = 0;
  run(w, 0.4, () => { cmd(w, { q: [0, 0, 0, 1], aim: b.pos.clone().sub(a.pos).normalize().toArray(), grab: true }); if (a.pos.distanceTo(b.pos) < 2 * R + 0.5) near++; if (a.hold) again++; });
  assert.equal(again, 0, 'never caught again'); assert.ok(near > 10, `within reach for ${near} ticks`);
});
test('a pilot who has twisted free and then drifts beside the holder is caught again', () => {
  const g = slipping(), { w, a, b } = g; assert.ok(g.slip > 1, 'slipped'); b.ai.cmd.move = [0, 0];
  b.vel.copy(a.vel).add(V3(0.2, 0, 0)); a.spin.set(0, 0, 0); b.spin.set(0, 0, 0); b.pos.copy(a.pos).add(V3(0, 0, -1)); // (both stopped turning, and he drifts beside the holder, as a star touched or the jets would leave them)
  cmd(w, { q: [0, 0, 0, 1], aim: [0, 0, -1], grab: true }); step(w); assert.equal(a.hold, b);
});
test('a hand closes on a still body as it always has', () => { const { a, b } = held(); assert.equal(a.hold, b); assert.equal(b.heldBy, a); });
test('a hand cannot close on a body flying past it off-centre faster than it could hold, though it takes one met square on at any speed', () => {
  const pass = (off, v) => { const w = createWorld({ battle: 'duel', seats: [0], map: 'sphere' }); bind(w); w.stars = []; w.cover = [];
    for (const s of w.soldiers) { s.pos.set(30 + s.id * 2, 30, 0); s.vel.set(0, 0, 0); s.grab = false; s.contact = null; s.ai.think = 1e6; }
    const a = w.pilots[0].soldier, b = w.soldiers.find(s => s !== a); b.puppet = true; a.pos.set(0, 0, 0); b.pos.set(off, 0, -2.4); a.vel.set(0, 0, -v); cmd(w, { ...look, grab: true }); step(w); return !!a.hold; };
  assert.equal(pass(0.5, 8), false, '0.5 m off at 8 m/s: slips through'); assert.equal(pass(0.5, 4), true, 'at 4 m/s: held'); assert.equal(pass(0, 10), true, 'square on at 10 m/s: held');
});

// a person's reaction to what he sees: 0.25 s to see it, 0.1 s for his input and 0.1 s for the network
const REACT = 0.45;
// seconds from the first key until the hand opens, the one held twisting with `move` from 0.3 s after the catch against a holder who keeps his look
const freeAfter = move => { const { w, a, b } = held(); let t = 0; while (a.hold && t < HOLD.clinch + 1) { if (t >= 0.3) b.ai.cmd.move = move; cmd(w, { ...look, grab: true }); step(w); t += STEP; } return t - 0.3; };
test('a held pilot who twists hard tires the hand open in one to two seconds, half a stick takes longer, and one who does nothing is held to the end of the clinch', () => {
  const full = freeAfter([1, 0]), half = freeAfter([0.5, 0]), none = freeAfter([0, 0]);
  assert.ok(full > 0.8 && full < 2, `a full twist: ${full.toFixed(2)} s`); assert.ok(half > full && half < none, `half a stick: ${half.toFixed(2)} s`); assert.ok(Math.abs(none + 0.3 - HOLD.clinch) < 0.05, `doing nothing: ${(none + 0.3).toFixed(2)} s`);
});
test('a pair turned as fast as the holder can turn it parts slower than a cut needs to freeze, and a cut on the one held at that turn only reels him, for longer than a person takes to see it', () => {
  const g = held(); run(g.w, 1.5, () => cmd(g.w, { ...look, grab: true, move: [1, 0] })); assert.ok(g.h.w.length() > 0.95 * HOLD.turn, `turning at ${g.h.w.length().toFixed(2)} rad/s`);
  cmd(g.w, { ...look, grab: false }); step(g.w); const v = g.b.vel.distanceTo(g.a.vel); assert.ok(v < ARC.fly, `parting at ${v.toFixed(2)} m/s`);
  const c = held(); run(c.w, 1.5, () => cmd(c.w, { ...look, grab: true, move: [1, 0] })); drainEvents(c.w); cmd(c.w, { q: [0, 0, 0, 1], aim: c.b.pos.clone().sub(c.a.pos).normalize().toArray(), grab: true, slash: true, move: [1, 0] }); step(c.w);
  const ev = drainEvents(c.w), reel = ev.find(e => e.type === 'stagger' && e.id === c.b.id); assert.ok(reel, 'it reels'); assert.ok(!ev.some(e => e.type === 'cut' && e.froze), 'and nothing freezes');
  assert.ok(reel.t >= REACT && reel.t < BLADE.cd, `the reel lasts ${reel.t} s: long enough to see, short of the cutter's next cut`);
});
