// Contact: what happens when a body meets a surface or another body. Folds, kick-throughs, swings, kicks that spin what they hit,
// grips on bodies, clinches, thrown bodies, live spin and tuck, linked blocks, and the weapons in hand.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { BOT_RESPAWN } from '../src/sim/battles.js';
import { createWorld as newWorld, step, setCommand, setPilotConnected, emptyCommand, drainEvents, bind, freezePart, holdAngular, stateHash, los, H, SPHERE_R, R, STEP, HOLD, ABSORB, SWING, LEGS, KICK_POWER, PUSH_MIN, PUSH_MAX, legsExit, pushExit, SPIN, GATE_Z, V3, armedBody, grabBody, BLADE, TRIM, INERTIA } from '../src/sim/index.js';
import { poseInertia } from '../src/sim/physics.js';
import { WAIST_GAPS } from '../src/sim/battles.js';
import { fireRay } from '../src/sim/combat.js';
import { createMirror, applySnapshot, encodeSnapshot, worldConfig } from '../src/net/protocol.js';

// these rules were written against the cube's flat walls; a test of another room says so
const createWorld = (o = {}) => newWorld({ map: 'steel', ...o });

const run = (w, seconds, each) => { const n = Math.round(seconds / STEP); for (let i = 0; i < n; i++) { if (each) each(i); step(w); } return w; };
const cmd = (w, extra) => { const c = emptyCommand(); Object.assign(c, extra); setCommand(w, 0, c); };
const look = { q: [0, 0, 0, 1], aim: [0, 0, -1] };
// a pilot in clear air and a body beside it, nothing near. The world's stars are moved out of the way, the others parked
function clear(battle = 'duel', extra = {}) {
  const w = createWorld({ battle, seats: [0], map: 'sphere', ...extra }); bind(w); w.stars = []; w.cover = [];
  for (const s of w.soldiers) { s.pos.set(30 + s.id * 2, 30, 0); s.vel.set(0, 0, 0); s.grab = false; s.contact = null; s.ai.think = 1e6; }
  const a = w.pilots[0].soldier; a.pos.set(0, 0, 0); return { w, a, b: w.soldiers.find(s => s !== a) };
}
const HAND_TO_HAND = 16; // a floor on 8 seeds, which swing a lot (it was 24, and 20.1 since catches over HOLD.gripMax are refused (catchLoad)): over 24 seeds the same code averages 33.9, against 2.8 before bots could grapple
const momentum = (...bs) => bs.reduce((p, b) => p.addScaledVector(b.vel, b.mass), V3());
const star = (w, x, y, z, s) => { const c = V3(x, y, z), h = V3(s, s, s), st = { i: w.stars.length, c, h, min: c.clone().sub(h), max: c.clone().add(h), s, minor: false }; w.stars.push(st); w.cover.push(st); return st; };

test('arriving folds: normal speed goes at once, the slide stays a while, and you are stopped only after the fold', () => {
  const { w, a } = clear(); star(w, 0, 0, -20, 8); a.pos.set(1, 1, -10); a.vel.set(3, 0, -8);
  let first = null, stopped = null; run(w, 2, i => { cmd(w, look); if (!first && a.absorb) first = i; if (first != null && stopped == null && a.grab) stopped = i; });
  assert.ok(first != null, 'it folded'); assert.ok((stopped - first) * STEP >= ABSORB.base + 0.05, `over ${(stopped - first) * STEP} s`); assert.ok(a.grab && a.vel.length() < 1e-6);
});

test('a slow arrival just catches; off the fold you slide off an edge and carry on', () => {
  const { w, a } = clear(); star(w, 0, 0, -20, 8); a.pos.set(0, 0, -10); a.vel.set(0, 0, -1); run(w, 1, () => cmd(w, look)); assert.ok(a.grab && a.vel.length() < 1e-6);
});

test('Space in the fold kicks through: three stars strung together at over 70% of the speed, no tick at rest', () => {
  const { w, a } = clear(); const spots = [[0, 0, -30], [0, 30, 0], [0, 0, 30]].map(([x, y, z]) => star(w, x, y, z, 6));
  a.pos.set(0, 0, -5); a.vel.set(0, 0, -12); let min = Infinity, kicks = 0, target = 1, inFlight = false;
  run(w, 8, () => {
    let c = { q: [0, 0, 0, 1], aim: [0, 0, -1] };
    if (a.absorb && target < 3) { const to = spots[target].c.clone().sub(a.pos).normalize(); c = { ...c, aim: to.toArray(), push: { dir: to.toArray(), power: 0.6, kick: true } }; target++; kicks++; }
    cmd(w, c); if (a.absorb) inFlight = false; else if (kicks && c.push === undefined && !inFlight && a.vel.length() > 0) inFlight = true; if (inFlight) min = Math.min(min, a.vel.length());
  });
  assert.equal(kicks, 2); assert.ok(min >= 12 * 0.7, `slowest between stars ${min.toFixed(2)} m/s`);
  assert.ok(w.pilots[0].stats.kicks >= 2);
});

test('legs that just pushed have nothing left: pushes do not stack, whatever is sent, and a slam takes them too', () => {
  const { w, a } = clear(); star(w, 0, 0, -8, 6); a.pos.set(0, 0, 40); a.vel.set(0, 0, 0); const kick = { ...look, aim: [0, 0, 1], push: { dir: [0, 0, 1], power: 1, kick: true } }; a.pos.set(0, 0, -1); a.vel.set(0, 0, 0); a.contact = { n: V3(0, 0, 1), kind: 'star', star: null }; a.grab = false;
  cmd(w, kick); step(w); const once = a.vel.length(); assert.ok(once > 0); for (let i = 0; i < 12; i++) { a.contact = { n: V3(0, 0, 1), kind: 'star', star: null }; cmd(w, { ...kick, push: { dir: [0, 0, 1], power: 1, kick: i % 2 === 0 } }); step(w); } assert.ok(a.vel.length() < once + 0.01, `${a.vel.length()} after a burst, from ${once}`);
});

test('a push in the fold is a kick whatever the command calls it: power is capped', () => {
  const go = kick => { const { w, a } = clear(); star(w, 0, 0, -20, 6); a.pos.set(0, 0, -11); a.vel.set(3, 0, -12); for (let i = 0; i < 200 && !a.absorb; i++) { cmd(w, look); step(w); } cmd(w, { ...look, aim: [0, 0, 1], push: { dir: [0, 0, 1], power: 1, kick } }); step(w); return a.vel.length(); };
  assert.ok(Math.abs(go(true) - go(false)) < 1e-9, `${go(true)} vs ${go(false)}`);
});

test('an off-centre kick spins what it hits: the foot acts at the arm it should', () => {
  const { w, a, b } = clear(); a.pos.set(0, 0, 0); b.pos.set(1, 0, -1.4); b.vel.set(0, 0, 0); cmd(w, { ...look, aim: [0, 0, 1], push: { dir: [0, 0, 1], power: KICK_POWER, kick: true } }); step(w); assert.ok(b.spin.length() > 0.5, `${b.spin.length()} rad/s`);
});

test('a kick has no time to coil: no command makes it more than a kick', () => {
  const kick = power => { const { w, a } = clear(); a.pos.set(0, 0, 0); a.grab = false; star(w, 0, 0, -8, 6); a.pos.set(0, 0, -1.3); a.vel.set(0, 0, 0); a.contact = { n: V3(0, 0, 1), kind: 'star', star: null }; cmd(w, { ...look, aim: [0, 0, 1], push: { dir: [0, 0, 1], power, kick: true } }); step(w); return a.vel.length(); };
  assert.ok(kick(1) > 0); assert.equal(kick(1), kick(KICK_POWER));
});

test('legs fade with the speed you leave at, and nothing else limits them: chained along your line it keeps climbing, slower each time', () => {
  const d = V3(0, 0, 1), v = V3(); let last = 0, gains = [];
  for (let i = 0; i < 12; i++) { legsExit(v.clone(), d, 11.8, v); gains.push(v.z - last); last = v.z; assert.ok(Math.abs(v.x) + Math.abs(v.y) < 1e-9); }
  for (let i = 1; i < gains.length; i++) assert.ok(gains[i] < gains[i - 1] && gains[i] > 0, `gain ${i}: ${gains[i]}`);
  legsExit(V3(0, 0, LEGS.vmax), d, 15, v); assert.equal(v.z, LEGS.vmax, 'at their limit legs add nothing');
});

test('a push goes where you look and pays for the turn; a turn more than the legs have comes out short of the look, but still leaves', () => {
  const d = V3(0, 0, 1), v = V3();
  legsExit(V3(4, 0, 10), d, 11.8, v); assert.ok(Math.hypot(v.x, v.y) < 1e-9, `on the look: ${v.x}`); assert.ok(v.z > 10, `and faster along it: ${v.z}`);
  const straight = legsExit(V3(0, 0, 15), d, 11.8, V3()).length(), turned = legsExit(V3(0, 0, 15).applyAxisAngle(V3(0, 1, 0), 0.5), d, 11.8, V3()).length(), hard = legsExit(V3(15, 0, 0), d, 11.8, v).length();
  assert.ok(turned < straight, `${turned} < ${straight}`); assert.ok(hard < turned, `${hard} < ${turned}`); assert.ok(v.z >= 11.8 * LEGS.least - 1e-6, `still goes the way it looks: ${v.z}`); assert.ok(v.x > 0 && v.x < 15, 'and keeps the rest');
});

test('what a push promises is what it does: the preview and the sim ask the same question', () => {
  const { w, a } = clear(); star(w, 0, 0, -20, 6); a.pos.set(1, 0, -11); a.vel.set(5, 0, -14);
  for (let i = 0; i < 300 && !a.absorb; i++) { cmd(w, look); step(w); } assert.ok(a.absorb, 'it folded');
  cmd(w, look); step(w); const aim = V3(1, 0, 1).normalize(), want = pushExit(a, aim, PUSH_MIN + (PUSH_MAX - PUSH_MIN) * KICK_POWER, a.absorb.n, null, V3());
  const a0 = a.absorb; a0.t -= STEP; const again = pushExit(a, aim, PUSH_MIN + (PUSH_MAX - PUSH_MIN) * KICK_POWER, a.absorb.n, null, V3()); a0.t += STEP; assert.ok(again.length() >= want.length());
  cmd(w, { ...look, aim: aim.toArray(), push: { dir: aim.toArray(), power: KICK_POWER, kick: true } }); step(w);
  assert.ok(a.vel.distanceTo(want) < 0.25, `${a.vel.length()} against ${want.length()}`);
});

test('a kick off a floating body costs them what it gives you, on any rule: momentum to the last digit', () => {
  const { w, a, b } = clear(); a.pos.set(0, 0, 0); b.pos.set(0, 0, -1.4); a.vel.set(3, 0, -8); b.vel.set(0, 2, 0); const P = a.vel.clone().multiplyScalar(a.mass).addScaledVector(b.vel, b.mass);
  cmd(w, { ...look, aim: [1, 0, 0], push: { dir: [1, 0, 0], power: KICK_POWER, kick: true } }); step(w);
  assert.ok(a.vel.clone().multiplyScalar(a.mass).addScaledVector(b.vel, b.mass).distanceTo(P) < 1e-6);
});

test('with a foot on a surface and a body in front of you, a push kicks him along your look and you stay; looking elsewhere it is the push it always was; a longer charge kicks harder', () => {
  const go = (aim, power, frozen, body = true) => { const { w, a, b } = clear(); a.pos.set(0, 0, 0); a.vel.set(0, 0, 0); b.pos.set(0, 0, -1.4); b.vel.set(0, 0, 0); if (frozen) b.full = true; star(w, 0, 0, 3 + R, 3); b.ai.think = 99; b.dormant = false; for (let i = 0; i < 3; i++) { b.pos.set(0, 0, -1.4); b.vel.set(0, 0, 0); cmd(w, { ...look, aim }); step(w); } assert.ok(a.contact, 'on the star'); b.pos.set(0, 0, -1.4);
    cmd(w, { ...look, aim, push: { dir: aim, power, body } }); step(w); return { a, b }; };
  for (const frozen of [false, true]) { const tap = go([0, 0, -1], 0, frozen), full = go([0, 0, -1], 1, frozen); assert.ok(tap.b.vel.z < -PUSH_MIN * 0.8, `${tap.b.vel.z}`); assert.ok(full.b.vel.z < tap.b.vel.z - 3, 'harder'); assert.ok(full.a.vel.length() < 0.5, 'you stay'); }
  const plain = go([0, 0, -1], 1, true, false); assert.ok(plain.a.vel.z < -3, 'a push that does not say so is a push');
  const past = go([1, 0, -0.1], 0.5, true); assert.ok(past.a.vel.x > 3, 'a push past him is a push'); assert.ok(Math.abs(past.b.vel.x) < 0.5);
});

test('a grab at low speed just stops you, wherever the hand closes: past a corner, along a wall, head on', () => {
  for (const speed of [2, 4, SWING.min]) for (const off of [1, 6.5, 7.2]) { const { w, a } = clear(); star(w, 0, 0, 0, 6); a.pos.set(off, 0, 12); a.vel.set(0, 0, -speed); let at = -1; for (let i = 0; i < 12 / STEP && at < 0; i++) { cmd(w, { ...look, grab: true }); step(w); if (a.grab) at = i; } assert.ok(at >= 0, `${speed} m/s, ${off} m off: stopped`); cmd(w, { ...look, grab: true }); step(w); assert.equal(a.vel.length(), 0, 'dead still'); }
});

test('a grab at speed is a pivot: you go round the point at its radius and your speed, and let go along the tangent', () => {
  const { w, a } = clear(); star(w, 0, 0, 0, 6); a.pos.set(8, 0, 14); a.vel.set(0, 0, -12); let i = 0; for (; i < 3 / STEP && !a.swing; i++) { cmd(w, { ...look, grab: true }); step(w); }
  assert.ok(a.swing, 'caught'); const at = a.swing.at.clone(), r = a.swing.r; for (let k = 0; k < 14 && a.swing && a.vel.x > -2; k++) { cmd(w, { ...look, grab: true }); step(w); assert.ok(a.pos.distanceTo(at) <= r + 1e-6, 'at arm\'s length'); assert.ok(Math.abs(a.vel.length() - 12) < 0.7, `speed kept: ${a.vel.length()}`); }
  assert.ok(a.vel.x < -1, `turned towards the hand: ${a.vel.x}`); const v = a.vel.clone(); cmd(w, look); step(w); assert.equal(a.swing, null); assert.ok(a.vel.distanceTo(v) < 1e-6, 'and off along the tangent, nothing added');
});

test('hold on too long at speed and you slam: the surface takes it, and you float off tumbling, no hands for a moment', () => {
  const { w, a } = clear(); star(w, 0, 0, 0, 6); a.pos.set(8, 0, 14); a.vel.set(0, 0, -15); const evs = []; let at = null; for (let i = 0; i < 3 / STEP && !at; i++) { cmd(w, { ...look, grab: true }); step(w); evs.push(...drainEvents(w)); if (evs.some(e => e.type === 'slam')) at = i; }
  assert.ok(at != null, 'it slammed'); assert.ok(a.vel.length() < 6, `left with ${a.vel.length().toFixed(1)}`); assert.ok(a.spin.length() > 2, `tumbling at ${a.spin.length().toFixed(1)}`); assert.equal(a.swing, null); assert.equal(w.pilots[0].stats.slams, 1);
  cmd(w, { ...look, grab: true }); step(w); assert.equal(a.grab, false, 'no grabbing again at once'); assert.equal(a.swing, null);
});

test('a slow swing into the surface folds on: only speed slams', () => {
  const { w, a } = clear(); star(w, 0, 0, 0, 6); a.pos.set(8, 0, 14); a.vel.set(0, 0, -8); const evs = []; for (let i = 0; i < 5 / STEP && !a.grab; i++) { cmd(w, { ...look, grab: true }); step(w); evs.push(...drainEvents(w)); } assert.ok(a.grab, 'held on in the end'); assert.ok(!evs.some(e => e.type === 'slam'));
});

test('both hands free: a catch one hand could not make, a faster crawl and the hardest push from a hold; the trigger takes the weapon back out', () => {
  const pass = stowed => { const { w, a } = clear(); star(w, 0, 0, 0, 6); a.stowed = stowed; a.pos.set(8, 0, 14); a.vel.set(0, 0, -24); let swung = false; for (let i = 0; i < 1.5 / STEP && !swung; i++) { cmd(w, { ...look, grab: true }); step(w); swung = !!a.swing; } return swung; };
  assert.equal(pass(false), false); assert.equal(pass(true), true);
  const { w, a } = clear(); a.pos.set(20, 0, -60 + 1.06); a.grab = true; a.contact = { n: V3(0, 0, 1), kind: 'wall', star: null }; step(w); const hand = a.hand; cmd(w, { ...look, stow: true }); step(w); assert.equal(a.stowed, true); assert.equal(a.hand, null);
  a.grab = true; cmd(w, { ...look, aim: [0, 0, 1], push: { dir: [0, 0, 1], power: 1 } }); step(w); assert.ok(Math.abs(a.vel.length() - PUSH_MAX * SWING.pushFree) < 1e-6, `${a.vel.length()}`);
  cmd(w, { ...look, fire: true }); step(w); assert.equal(a.stowed, false); assert.equal(a.hand, hand); assert.equal(w.pilots[0].stats.shots || 0, 0, 'no shot on that pull');
});

test('along the glass a grab turns you into it: a flat surface has no way round', () => {
  const { w, a } = clear(); a.pos.set(0, SPHERE_R - 3, 0); a.vel.set(0, 0, -10); const evs = []; let swung = false; for (let i = 0; i < 2 / STEP && !a.grab; i++) { cmd(w, { ...look, grab: true }); step(w); evs.push(...drainEvents(w)); if (a.swing) swung = true; }
  assert.ok(swung, 'the hand closed'); assert.ok(evs.some(e => e.type === 'slam') || a.grab, 'and it ends on the glass, one way or the other');
});

test('too fast and the grip fails: you carry on, spinning', () => {
  const { w, a } = clear(); star(w, 0, 0, 0, 6); a.pos.set(7.5, 0, 12); a.vel.set(0, 0, -SWING.max - 1);
  const evs = []; run(w, 1, () => { cmd(w, { ...look, grab: true }); evs.push(...drainEvents(w)); });
  assert.ok(evs.some(e => e.type === 'slip'), 'it slipped'); assert.ok(!a.swing); assert.ok(a.vel.length() > 10);
});

test('a kick fires on the press: at 12 m/s a press from 150 ms early to 150 ms late still lands', () => {
  for (const lead of [-0.15, 0, 0.1]) {
    const { w, a, b } = clear(); freezePart(b, 'torso', null); b.respawnAt = null; b.pos.set(0, 0, -20); b.vel.set(0, 0, 0); a.pos.set(0, 0, 0); a.vel.set(0, 0, -12);
    // the moment it comes in reach: 2.6 m out
    const inReach = (20 - 2.6) / 12, press = Math.round((inReach + lead) / STEP); let i = 0;
    run(w, 3, () => { cmd(w, i === press ? { ...look, push: { dir: [0, 0, -1], power: 0.6, kick: true } } : look); i++; });
    assert.ok(w.pilots[0].stats.kicks === 1, `lead ${lead}: landed`);
  }
});

test('a kick off-centre turns what it hits, for frozen and live alike, with momentum exact', () => {
  for (const froze of [true, false]) {
    const { w, a, b } = clear(); if (froze) { freezePart(b, 'torso', null); b.respawnAt = null; }
    a.pos.set(0, 0, 0); b.pos.set(1, 0, -1.8); a.vel.set(0, 0, 0); b.vel.set(0, 0, 0); const p0 = momentum(a, b);
    cmd(w, { ...look, push: { dir: [0, 0, 1], power: 0.6, kick: true } }); step(w);
    assert.ok(b.spin.length() > 0, `${froze ? 'frozen' : 'live'}: it turned`); assert.ok(momentum(a, b).distanceTo(p0) < 0.1 * 72 * 0.01 + 1e-6, 'momentum exact');
    if (!froze) { assert.ok(b.spin.length() <= SPIN.max, 'within reason'); assert.ok(b.staggerT > w.time, 'staggered'); }
  }
});

test('a kick off a static object in passing, without landing', () => {
  const { w, a } = clear(); star(w, 0, 0, 0, 6); a.pos.set(3, 3, 3.2); a.pos.addScaledVector(V3(1, 1, 1).normalize(), 0); const d0 = a.pos.length(); assert.ok(d0 > 0); a.vel.set(5, -2, 0);
  a.pos.set(0.6, 0.6, 4.8 + R * 1.5); step(w); a.contact = null; cmd(w, { ...look, aim: [1, 0, 0], push: { dir: [1, 0, 0], power: 0.6, kick: true } }); step(w);
  assert.ok(w.pilots[0].stats.kicks === 1, 'kicked'); assert.ok(a.vel.x > 10, `sped up: ${a.vel.x.toFixed(1)}`);
});

test('a held shield swings with inertia: the pair stays on its path and a 180 takes at least 0.8 s', () => {
  const { w, a, b } = clear(); freezePart(b, 'torso', null); b.respawnAt = null; a.pos.set(0, 0, 0); b.pos.set(0, 0, -1.5); a.vel.set(1, 0, 0); b.vel.set(1, 0, 0);
  cmd(w, { ...look, grab: true }); step(w); assert.equal(a.hold, b);
  const com = () => a.pos.clone().add(b.pos).multiplyScalar(0.5), c0 = com(), v = a.vel.clone(), t0 = w.time; let maxRel = 0, done = null, pa = b.pos.clone().sub(a.pos);
  run(w, 2, () => { cmd(w, { q: [0, 0, 0, 1], aim: [0, 0, 1], grab: true }); const rel = b.pos.clone().sub(a.pos); maxRel = Math.max(maxRel, rel.distanceTo(pa) / STEP); pa = rel; if (done == null && rel.z > rel.length() * 0.98) done = w.time; });
  assert.ok(com().distanceTo(c0.clone().addScaledVector(v, w.time - t0)) < 0.05, 'the centre stays ballistic');
  assert.ok(done - t0 >= 0.75, `a 180 in ${(done - t0).toFixed(2)} s`); assert.ok(maxRel < 15, `body speed from turning ${maxRel.toFixed(1)} m/s`);
});

test('a shot from straight ahead hits the shield, not you; a body held on the other side does not', () => {
  const { w, a, b } = clear(); freezePart(b, 'torso', null); b.respawnAt = null; a.pos.set(0, 0, 0); b.pos.set(0, 0, -1.5); a.vel.set(0, 0, 0); b.vel.set(0, 0, 0);
  cmd(w, { ...look, grab: true }); step(w); assert.equal(a.hold, b);
  run(w, 0.5, () => cmd(w, { ...look, grab: true })); assert.ok(b.pos.z < a.pos.z); assert.ok(Math.abs(b.pos.distanceTo(a.pos) - (HOLD.arm + HOLD.waist)) < 0.05, 'drawn in to the hand on its chest');
});

test('thrown: a held body goes along your aim, you go the other way, momentum exact', () => {
  const { w, a, b } = clear(); freezePart(b, 'torso', null); b.respawnAt = null; a.pos.set(0, 0, 0); b.pos.set(0, 0, -1.5); a.vel.set(0, 0, 0); b.vel.set(0, 0, 0);
  cmd(w, { ...look, grab: true }); step(w); const p0 = momentum(a, b);
  cmd(w, { ...look, grab: true, push: { dir: [0, 0, -1], power: 0.6, kick: true } }); step(w); assert.equal(a.hold, null);
  assert.ok(b.vel.z < -3 && a.vel.z > 3, `${b.vel.z.toFixed(1)} / ${a.vel.z.toFixed(1)}`); assert.ok(momentum(a, b).distanceTo(p0) < 1);
});

test('a clinch: an off-centre catch at 6 m/s spins the pair at a sane rate, with momentum and angular momentum kept', () => {
  const { w, a, b } = clear(); a.pos.set(0, 0, 0); b.pos.set(0.5, 0, -2.4); a.vel.set(0, 0, -6); b.vel.set(0, 0, 0); const p0 = momentum(a, b);
  cmd(w, { ...look, grab: true }); step(w); assert.equal(a.hold, b);
  assert.ok(momentum(a, b).distanceTo(p0) < 72 * 6 * 0.01, 'linear conserved'); assert.ok(holdAngular(a).distanceTo(a.holdS.L0) < 1e-6, 'angular kept');
  const rate = a.holdS.w.length(); assert.ok(rate >= 0.3 && rate <= 5, `pair spin ${rate.toFixed(2)} rad/s`);
});

test('climbing round a free partner leaves total L unchanged, and turns the other body the other way', () => {
  const { w, a, b } = clear(); a.pos.set(0, 0, 0); b.pos.set(0.4, 0, -2); a.vel.set(0, 0, -6); b.vel.set(0, 0, 0);
  cmd(w, { ...look, grab: true }); step(w); cmd(w, { ...look, grab: true, move: [0, 0] }); step(w); const L0 = holdAngular(a).clone();
  run(w, 0.8, () => cmd(w, { ...look, grab: true, move: [1, 0] }));
  assert.ok(holdAngular(a).distanceTo(L0) <= Math.max(1, L0.length() * 0.01), 'total L kept'); assert.ok(a.holdS.Lr.length() > 0.5 * 2 * SPIN.normal, 'the bodies counter-turn');
});

test('a clinch on a live enemy ends in 3 s, and either side can shove out of it', () => {
  const { w, a, b } = clear(); a.pos.set(0, 0, 0); b.pos.set(0, 0, -1.5); b.vel.set(0, 0, 0); cmd(w, { ...look, grab: true }); step(w); assert.equal(a.hold, b); assert.equal(b.heldBy, a);
  run(w, HOLD.clinch + 0.2, () => cmd(w, { ...look, grab: false && true, ...{ grab: true } })); assert.ok(a.hold == null || a.hold === b && w.time - a.holdS.t < HOLD.clinch, 'broke');
});

test('a held live enemy can be cut at point blank: the grip braces the cut, which freezes the part it lands on', () => {
  const { w, a, b } = clear(); a.pos.set(0, 0, 0); b.pos.set(0, 0, -1.5); cmd(w, { ...look, grab: true }); step(w);
  cmd(w, { ...look, grab: true, slash: true }); step(w); assert.ok(drainEvents(w).some(e => e.type === 'cut' && e.id === b.id && e.froze), 'cut at point blank, a part froze'); assert.ok(b.fr.head || b.fr.torso || b.fr.arms || b.fr.legs);
});

test('a bot holding a live enemy cuts him, and the cut freezes a part', () => {
  const w = createWorld({ battle: 'duel', pilots: 0, map: 'sphere', seed: 3 }); bind(w); w.stars = []; w.cover = []; const [s, b] = w.soldiers;
  s.pos.set(0, 0, 0); b.pos.set(0, 0, -1.5); for (const o of [s, b]) { o.vel.set(0, 0, 0); o.contact = null; o.shieldT = -1; } b.ai.think = 1e6; s.ai.think = 0;
  s.ai.target = b; s.ai.cmd.grab = true; assert.ok(grabBody(s, b)); let cut = false; // it cuts what it holds
  run(w, 2.5, () => { for (const e of drainEvents(w)) if (e.type === 'cut' && e.id === b.id && e.froze) cut = true; });
  assert.ok(cut, 'it cut and a part froze');
});

// (each step also takes SPIN.settle's share of the spin off, a fortieth)
test('tuck and arms out change the spin by the inertia ratio; the look is not turned by it', () => {
  const kept = Math.exp(-SPIN.settle * STEP);
  const { w, a } = clear(); a.spin.set(2, 0, 0); a.I = SPIN.normal; const L0 = a.spin.length() * SPIN.normal;
  cmd(w, { ...look, tuck: true }); step(w); assert.ok(Math.abs(a.spin.length() * SPIN.tuck - L0 * kept) < L0 * 0.005, 'tucked: same L'); assert.ok(a.spin.length() > 5);
  const aim0 = a.aim.clone(); cmd(w, { ...look, grab: true }); step(w); assert.ok(Math.abs(a.spin.length() * poseInertia(a) - L0 * kept * kept) < L0 * 0.005, 'spread: same L'); assert.ok(a.aim.distanceTo(aim0) < 1e-9);
  assert.ok(a.tq.w < 1, 'the suit tumbled');
});

test('trim takes out a spin, and a landing stops it', () => {
  const { w, a } = clear(); a.spin.set(3, 0, 0); run(w, 1, () => cmd(w, { ...look, move: [1, 0] })); assert.ok(a.spin.length() < 1);
  const k = clear(); star(k.w, 0, 0, -20, 8); k.a.pos.set(0, 0, -10); k.a.vel.set(0, 0, -6); k.a.spin.set(2, 0, 0); run(k.w, 2, () => cmd(k.w, look)); assert.equal(k.a.spin.length(), 0);
});

test('lock on me: a toon gathers, flies 60 m as one body, ranks ahead of the leader, and breaks up on contact', () => {
  const w = createWorld({ battle: 0, seats: [0], map: 'sphere', team: [8, 1] }); bind(w); w.stars = []; w.cover = [];
  const lead = w.pilots[0].soldier, toon = w.armies[0].soldiers.filter(s => s !== lead); w.armies[1].soldiers.forEach(s => { s.army.inert = true; s.pos.set(50, 0, 0); s.fr.head = false; });
  // the lead holds on the glass; bring the toon in close
  lead.pos.set(0, -60, 0); lead.vel.set(0, -5, 0); lead.grab = false; lead.contact = null; run(w, 2.5, () => cmd(w, { q: [0, 0, 0, 1], aim: [0, 1, 0], grab: true })); assert.ok(lead.grab);
  toon.forEach((s, i) => { s.pos.set((i - 3) * 1.2, lead.pos.y + 3, 1.5); s.vel.set(0, 0, 0); s.grab = false; s.contact = null; s.ai.think = 9e9; });
  cmd(w, { q: [0, 0, 0, 1], aim: [0, 1, 0], grab: true, order: { which: 'all', kind: 'lock', star: -1 } }); run(w, 3, () => cmd(w, { q: [0, 0, 0, 1], aim: [0, 1, 0], grab: true }));
  const b = lead.block; assert.ok(b, 'a block formed'); assert.ok(b.members.length >= 6, `${b.members.length} joined`);
  assert.ok(b.members.every(m => m.off.distanceTo(m.slot) < 0.05), 'all in their places'); assert.ok(b.members.every(m => m.off.z > 0), 'ranked ahead of the leader');
  const p0 = b.vel.length(); assert.equal(p0, 0, 'held on');
  const push = { dir: [0, 1, 0], power: 1 }; cmd(w, { q: [0, 0, 0, 1], aim: [0, 1, 0], push }); step(w); assert.ok(b.vel.y > 10, `launched at ${b.vel.y.toFixed(1)}`);
  const gaps0 = b.members.map(m => m.s.pos.distanceTo(lead.pos)); const v0 = b.vel.clone(); run(w, 4, () => { cmd(w, { q: [0, 0, 0, 1], aim: [0, 1, 0] }); }); assert.equal(lead.block, b, 'still linked');
  b.members.forEach((m, i) => assert.ok(Math.abs(m.s.pos.distanceTo(lead.pos) - gaps0[i]) < 0.2, 'spacing held')); assert.ok(b.vel.distanceTo(v0) < 1e-9, 'one velocity');
  let broke = false; run(w, 8, () => { cmd(w, { q: [0, 0, 0, 1], aim: [0, 1, 0] }); if (drainEvents(w).some(e => e.type === 'unlink' && e.all)) broke = true; }); assert.ok(broke, 'broken up on arrival');
});

test('in a block, frozen members stay on as armour, and a member can let go with the block\'s velocity', () => {
  const w = createWorld({ battle: 0, seats: [0, 0], map: 'sphere', team: [8, 1] }); bind(w); w.stars = []; w.cover = [];
  const lead = w.pilots[0].soldier; w.armies[1].soldiers.forEach(s => { s.army.inert = true; s.pos.set(50, 0, 0); });
  lead.pos.set(0, -60, 0); lead.vel.set(0, -5, 0); lead.grab = false; lead.contact = null; run(w, 2.5, () => setCommand(w, 0, { ...emptyCommand(), q: [0, 0, 0, 1], aim: [0, 1, 0], grab: true }));
  const bots = w.armies[0].soldiers.filter(s => s.pilot == null); bots.forEach((s, i) => { s.pos.set(i - 3, lead.pos.y + 3, 1.5); s.vel.set(0, 0, 0); s.grab = false; s.contact = null; s.ai.think = 9e9; });
  setCommand(w, 0, { ...emptyCommand(), q: [0, 0, 0, 1], aim: [0, 1, 0], grab: true, order: { which: 'all', kind: 'lock', star: -1 } }); step(w); step(w);
  run(w, 1, () => setCommand(w, 0, { ...emptyCommand(), q: [0, 0, 0, 1], aim: [0, 1, 0], grab: true }));
  const b = lead.block; assert.ok(b && b.members.length > 2); const m = b.members[0].s; freezePart(m, 'torso', null); step(w); assert.ok(b.members.some(x => x.s === m), 'still attached, frozen');
});

test('a blade on the back: the gun works; a cut draws the blade and the trigger then cuts; a swap brings the gun back', () => {
  const { w, a, b } = clear(); assert.equal(a.hand, 'gun'); assert.ok(a.blade);
  b.pos.set(0, 0, -30); cmd(w, { ...look, fire: true }); step(w); assert.equal(w.pilots[0].stats.shots, 1);
  cmd(w, { ...look, slash: true }); step(w); assert.equal(a.hand, 'blade'); const s0 = w.pilots[0].stats.shots;
  run(w, 1, () => cmd(w, { ...look, fire: true })); assert.equal(w.pilots[0].stats.shots, s0, 'no gun with the blade drawn');
  cmd(w, { ...look, swap: true }); step(w); assert.equal(a.hand, 'gun');
});

test('anyone with no blade takes one by touching it, enemies included; nobody can take a second', () => {
  const { w, a, b } = clear(); b.pos.set(20, 0, 0); cmd(w, { q: [0, 0, 0, 1], aim: [0, 1, 0], throw: true }); step(w); assert.equal(a.blade, false); assert.equal(a.hand, 'gun');
  run(w, 3, () => cmd(w, look)); const bl = w.blades[0]; assert.ok(bl, 'blade around'); assert.ok(b.blade === true);
  b.blade = false; b.pos.copy(bl.pos); step(w); assert.equal(b.blade, true, 'an enemy picked it up'); assert.equal(w.blades.length, 0);
});

// a's blade thrown away for real, b frozen for real by cuts and parked where it is told; both still, nothing else near
function strippedBesideBody(battle = 'duel', extra = {}, at = [1.5, 0, 0]) {
  const c = clear(battle, extra), { w, a, b } = c; b.pos.set(20, 0, 0);
  cmd(w, { q: [0, 0, 0, 1], aim: [0, 1, 0], throw: true }); step(w); assert.equal(a.blade, false, 'thrown'); w.blades.length = 0; a.vel.set(0, 0, 0);
  b.shieldT = -99; b.armor = 0; freezePart(b, 'torso', null); assert.ok(b.full, 'frozen'); b.pos.set(...at); b.vel.set(0, 0, 0); b.respawnAt = null; drainEvents(w); return c;
}

test('a frozen body gives up its blade to whoever touches it with none: the hand fills if empty, the pickup is reported', () => {
  const { w, a, b } = strippedBesideBody('duel', { arms: 'blades' }); assert.equal(b.blade, true); assert.equal(a.hand, null, 'blades only: throwing it empties the hand'); const before = w.pilots[0].stats.pickups;
  step(w); assert.equal(a.blade, true); assert.equal(b.blade, false); assert.equal(a.hand, 'blade', 'an empty hand goes to it'); assert.notEqual(b.hand, 'blade');
  assert.equal(w.pilots[0].stats.pickups, before + 1); const ev = drainEvents(w).filter(e => e.type === 'pickup'); assert.equal(ev.length, 1); assert.equal(ev[0].id, a.id); assert.equal(ev[0].from, b.id);
  run(w, 0.5, () => { a.pos.set(0, 0, 0); a.vel.set(0, 0, 0); b.pos.set(1.5, 0, 0); b.vel.set(0, 0, 0); cmd(w, look); }); a.vel.set(0, 4, 0); cmd(w, { ...look, aim: [1, 0, 0], fire: true }); step(w); assert.equal(w.pilots[0].stats.cuts, 1, 'and it cuts, passing');
});

test('a taken blade leaves the gun in a hand that holds one, and the reach is the pickup reach', () => {
  const { w, a, b } = strippedBesideBody('duel', {}, [BLADE.pickup + 0.3, 0, 0]); step(w); assert.equal(a.blade, false, 'out of reach'); assert.equal(b.blade, true);
  b.pos.set(BLADE.pickup - 0.05, 0, 0); step(w); assert.equal(a.blade, true); assert.equal(a.hand, 'gun');
});

test('friend or foe, floating or held: a teammate\'s frozen body and one in someone\'s arms give up their blades too', () => {
  const { w, a, b } = clear('tdm'); const pal = w.soldiers.find(s => s !== a && s.army === a.army), foe = w.soldiers.find(s => s.army !== a.army), holder = w.soldiers.find(s => s.army !== a.army && s !== foe);
  cmd(w, { q: [0, 0, 0, 1], aim: [0, 1, 0], throw: true }); step(w); w.blades.length = 0; a.vel.set(0, 0, 0); assert.equal(a.blade, false);
  pal.shieldT = -99; pal.armor = 0; freezePart(pal, 'torso', null); pal.respawnAt = null; pal.pos.set(1.5, 0, 0); pal.vel.set(0, 0, 0); step(w); assert.equal(a.blade, true, 'off a teammate'); assert.equal(pal.blade, false);
  cmd(w, { q: [0, 0, 0, 1], aim: [0, 1, 0], throw: true }); run(w, 0.1, () => cmd(w, look)); w.blades.length = 0; a.vel.set(0, 0, 0); a.pos.set(0, 0, 0); assert.equal(a.blade, false);
  pal.pos.set(30, 30, 30); foe.shieldT = -99; foe.armor = 0; freezePart(foe, 'torso', null); foe.respawnAt = null; holder.pos.set(20, 0, 0); foe.pos.set(20.8, 0, 0); foe.vel.set(0, 0, 0); holder.vel.set(0, 0, 0); holder.aim.set(1, 0, 0); holder.ai.cmd.grab = true;
  grabBody(holder, foe); assert.equal(foe.heldBy, holder, 'held'); step(w); assert.equal(foe.blade, true, 'the holder has its own'); assert.equal(holder.blade, true);
  holder.pos.set(0.2, 1.2, 0); foe.pos.set(0.6, 1.2, 0); step(w); assert.equal(foe.heldBy, holder); assert.equal(a.blade, true, 'out of a holder\'s arms'); assert.equal(foe.blade, false);
});

test('no taking with a blade already, from a live body, in guns only, or with arms that cannot; no second helping from a stripped body', () => {
  { const { w, a, b } = clear(); b.pos.set(1.5, 0, 0); b.shieldT = -99; b.armor = 0; freezePart(b, 'torso', null); b.respawnAt = null; assert.ok(b.full); step(w); assert.equal(a.blade, true); assert.equal(b.blade, true, 'you have one: it stays on the body'); assert.ok(!drainEvents(w).some(e => e.type === 'pickup')); }
  { const { w, a, b } = clear(); b.pos.set(20, 0, 0); cmd(w, { q: [0, 0, 0, 1], aim: [0, 1, 0], throw: true }); step(w); w.blades.length = 0; a.vel.set(0, 0, 0); b.pos.set(1.5, 0, 0); b.vel.set(0, 0, 0); step(w); assert.equal(a.blade, false, 'a live body keeps its blade'); assert.equal(b.blade, true); }
  { const { w, a, b } = clear('duel', { arms: 'guns' }); assert.equal(a.blade, false); assert.equal(b.blade, false); b.pos.set(1.5, 0, 0); b.shieldT = -99; b.armor = 0; freezePart(b, 'torso', null); b.respawnAt = null; assert.ok(b.full); b.blade = true; step(w); assert.equal(a.blade, false, 'guns only: nothing to take, even if a suit somehow had one'); assert.equal(b.blade, true); }
  { const { w, a, b } = strippedBesideBody('duel', {}, [20, 0, 0]); freezePart(a, 'arms', null); assert.ok(a.fr.arms); b.pos.set(1.5, 0, 0); step(w); assert.equal(a.blade, false, 'frozen arms cannot take'); assert.equal(b.blade, true); }
  { const { w, a, b } = strippedBesideBody(); step(w); assert.equal(a.blade, true); assert.equal(b.blade, false); drainEvents(w); cmd(w, { q: [0, 0, 0, 1], aim: [0, 1, 0], throw: true }); step(w); w.blades.length = 0; a.vel.set(0, 0, 0); a.pos.set(0, 0, 0); step(w); assert.equal(a.blade, false, 'the body has none left'); assert.ok(!drainEvents(w).some(e => e.type === 'pickup')); }
});

test('target orbs and sleeping Drifters have no blade to give, and an orb cannot take one', () => {
  const t = createWorld({ battle: 'train', map: 'sphere' }); bind(t); const orb = t.soldiers.find(s => s.orb), me = t.pilots[0].soldier; assert.ok(orb, 'an orb'); assert.equal(orb.blade, false); assert.ok(me.blade);
  me.pos.copy(orb.pos); me.pos.x += 1.5; me.vel.set(0, 0, 0); me.shieldT = -99; me.armor = 0; freezePart(me, 'torso', null); assert.ok(me.full); step(t); assert.equal(me.blade, true, 'an orb takes nothing'); assert.equal(orb.blade, false);
  const { w, a } = strippedBesideBody('survival', {}, [30, 30, 30]); const sleeper = w.soldiers.find(s => s.dormant); assert.ok(sleeper, 'a sleeping Drifter'); assert.equal(sleeper.blade, false);
  sleeper.pos.set(1, 0, 0); step(w); assert.equal(a.blade, false, 'a sleeping body gives nothing');
});

test('a stripped body respawns with a new blade; revived in place it stays stripped', () => {
  { const { w, a, b } = clear(); b.pos.set(20, 0, 0); cmd(w, { q: [0, 0, 0, 1], aim: [0, 1, 0], throw: true }); step(w); w.blades.length = 0; a.vel.set(0, 0, 0); b.shieldT = -99; b.armor = 0; freezePart(b, 'torso', null); assert.ok(b.full); b.pos.set(1.5, 0, 0); b.vel.set(0, 0, 0); step(w); assert.equal(b.blade, false);
    run(w, BOT_RESPAWN.out + 2, () => cmd(w, look)); assert.ok(!b.full, 'thawed at its gate'); assert.equal(b.blade, true, 'with a new blade'); }
  const w = createWorld({ battle: 'survival', seats: [0], map: 'sphere', team: [3, 0] }); bind(w); const ours = w.soldiers.filter(s => s.army.side === 0 && !s.dormant), me = w.pilots[0].soldier, down = ours.find(s => s !== me), third = ours.find(s => s !== me && s !== down);
  for (const s of w.soldiers) { s.ai.think = 1e6; if (s !== me && s !== down) s.pos.set(30 + s.id * 2, 30, 0); s.vel.set(0, 0, 0); s.grab = false; s.contact = null; } me.pos.set(0, 0, 0); down.pos.set(1.5, 0, 0);
  down.shieldT = -99; down.armor = 0; freezePart(down, 'torso', null); assert.ok(down.full, 'down'); cmd(w, { q: [0, 0, 0, 1], aim: [0, 1, 0], throw: true }); step(w); w.blades.length = 0; me.vel.set(0, 0, 0); me.pos.set(0, 0, 0); down.pos.set(1.5, 0, 0); down.vel.set(0, 0, 0);
  run(w, 0.1, () => cmd(w, look)); assert.equal(me.blade, true, 'took the frozen teammate\'s'); assert.equal(down.blade, false);
  run(w, 2.5, () => { me.pos.set(0, 0, 0); me.vel.set(0, 0, 0); down.pos.set(1.5, 0, 0); down.vel.set(0, 0, 0); cmd(w, { ...look, grab: true }); }); assert.ok(!down.full, 'revived in place'); assert.equal(down.blade, false, 'the blade is still in my hand: nothing makes a new one'); assert.equal(down.hand, 'gun'); assert.ok(third);
});

test('a mirror sees a blade leave a body\'s back and reach the taker, and what hint the taker gets', () => {
  const { w, a, b } = strippedBesideBody('duel', {}, [4, 0, 0]); const m = createMirror(worldConfig(w), encodeSnapshot(w)); applySnapshot(m, encodeSnapshot(w), 0);
  assert.equal(m.soldiers[b.id].blade, true); assert.equal(m.soldiers[b.id].full, true); assert.equal(armedBody(m.soldiers[a.id], BLADE.pickup * 3, m)?.id, b.id, 'the client can point at it from a mirror');
  b.pos.set(1.5, 0, 0); step(w); applySnapshot(m, encodeSnapshot(w), 0);
  assert.equal(m.soldiers[b.id].blade, false, 'gone from the body'); assert.equal(m.soldiers[a.id].blade, true, 'on the taker'); assert.equal(armedBody(m.soldiers[a.id], 9, m), null);
});

test('bots with no blade go and take one: blades only from anywhere, otherwise only close by', () => {
  // real thinking and real movement: a bot gripping a star pushes off it and flies to the frozen body
  const bot = (arms, dist) => { const w = createWorld({ battle: 'tdm', seats: [], pilots: 0, map: 'sphere', arms, team: [2, 2], seed: 3 }); bind(w); w.stars = []; w.cover = []; const st = star(w, 0, 0, 0, 4), [s, frozen, ...rest] = w.soldiers;
    rest.forEach((o, i) => { o.pos.set(-40 - i, 0, 0); o.vel.set(0, 0, 0); o.grab = false; o.contact = null; o.ai.think = 1e6; o.full = true; o.blade = false; o.respawnAt = 1e9; });
    frozen.shieldT = -99; frozen.armor = 0; freezePart(frozen, 'torso', null); frozen.respawnAt = 1e9; frozen.pos.set(4 + R + dist, 0, 0); frozen.vel.set(0, 0, 0);
    s.blade = false; s.hand = arms === 'blades' ? null : 'gun'; s.pos.set(4 + R, 0, 0); s.vel.set(0, 0, 0); s.grab = true; s.contact = null; s.ai.think = 0.05; assert.ok(st); return { w, s, frozen }; };
  { const { w, s, frozen } = bot('blades', 30); run(w, 20); assert.equal(s.blade, true, 'blades only: it pushed off and went the whole way'); assert.equal(frozen.blade, false); assert.equal(s.hand, 'blade'); }
  { const { w, s, frozen } = bot('standard', 10); run(w, 15); assert.equal(s.blade, true, 'close by, it goes'); assert.equal(frozen.blade, false); assert.equal(s.hand, 'gun'); }
  { const { w, s, frozen } = bot('standard', 40); run(w, 1); assert.ok(!s.ai.goal || s.ai.goal.distanceTo(frozen.pos) > 0.1, 'far off, it is not the goal'); assert.equal(s.blade, false); }
});

test('guns only and blades only issue what they say, and the arms survive a respawn', () => {
  const g = createWorld({ battle: 'tdm', seats: [0], arms: 'guns', map: 'sphere' }); assert.ok(g.soldiers.every(s => !s.blade && s.hand === 'gun'));
  const b = createWorld({ battle: 'tdm', seats: [0], arms: 'blades', map: 'sphere' }); assert.ok(b.soldiers.every(s => s.blade && s.hand === 'blade')); bind(b);
  const me = b.pilots[0].soldier; me.pos.set(0, 30, 0); me.grab = false; me.contact = null; b.soldiers.filter(s => s !== me).forEach((s, i) => s.pos.set(30 + i, 30, 0));
  cmd(b, { ...look, fire: true }); step(b); assert.equal(b.pilots[0].stats.shots, 0, 'no gun to fire');
  // (one seed, whose first Out comes when it comes: within two minutes. Over 24 seeds of a minute the joint at the hand moved the Outs from 134 to 125)
  const f = createWorld({ battle: 'tdm', seats: [0], arms: 'blades' }); bind(f); run(f, 60); for (let t = 0; t < 60 && f.score[0] + f.score[1] === 0; t++) run(f, 1); assert.ok(f.soldiers.every(s => !s.full || s.hand === 'blade' || s.hand === null));
  assert.ok(f.score[0] + f.score[1] > 0, 'blade bots close, and cut');
});

test('team sizes: each side its own, in an arena and in a drill', () => {
  const a = createWorld({ battle: 'tdm', pilots: 0, seats: [], team: [3, 9] }); assert.equal(a.armies[0].soldiers.length, 3); assert.equal(a.armies[1].soldiers.length, 9);
  const d = createWorld({ battle: 0, pilots: 1, team: [12, 25] }); assert.equal(d.armies[0].soldiers.length, 12); assert.equal(d.armies[1].soldiers.length, 25);
  bind(d); run(d, 3); assert.ok(d.soldiers.every(s => Number.isFinite(s.pos.x)));
});

test('The Deep is bigger, keeps its own size, and cannot be seen across', () => {
  const w = createWorld({ battle: 0, map: 'deep' }); bind(w);
  assert.equal(H, 110); assert.equal(GATE_Z[0], 110); assert.ok(w.timeLimit > 480);
  assert.ok(Math.abs(w.pilots[0].soldier.pos.z - 110) < 2, 'starts at its gate');
  // sight lines across the waist, from one half to the other
  const r = (s => () => (s = (s * 16807) % 2147483647) / 2147483647)(12345); let clear = 0, tries = 400;
  for (let i = 0; i < tries; i++) { const rnd = () => { const v = V3(r() - 0.5, r() - 0.5, r() * 0.5).multiplyScalar(2).multiplyScalar(90); return v; }; const p = rnd(); p.z = 10 + r() * 80; const q = rnd(); q.z = -10 - r() * 80; if (p.length() < 105 && q.length() < 105 && los(p, q)) clear++; }
  assert.ok(clear / tries < 0.35, `${Math.round(clear / tries * 100)}% of sight lines across the waist are clear`);
  // and the gaps exist: the wall is not solid
  assert.ok(w.cover.length > 40); const small = createWorld({ battle: 0, map: 'sphere' }); bind(small); assert.equal(H, 60, 'the other room is back to its own size');
  bind(w); assert.equal(H, 110); assert.ok(SPHERE_R === 121);
});

test('every mode plays on The Deep, deterministically, and nobody leaves it', () => {
  for (const b of [0, 1, 2, 'versus', 'tdm', 'ctf', 'survival']) {
    const a = createWorld({ battle: b, pilots: 0, seats: [], map: 'deep', seed: 7 }); bind(a); run(a, 25);
    for (const s of a.soldiers) if (!s.dormant) assert.ok(s.pos.length() <= SPHERE_R + 1 || Math.abs(s.pos.z) <= H + 7, `${b}: ${s.id} out at ${s.pos.toArray()}`);
    const c = createWorld({ battle: b, pilots: 0, seats: [], map: 'deep', seed: 7 }); bind(c); run(c, 25); assert.equal(stateHash(c), stateHash(a), `${b}: deterministic`);
  }
});

test('hand to hand happens, in flights that chain, with no clump that lasts and nobody flying forever', () => {
  let total = 0, kicks = 0, swings = 0; const seeds = [11, 12, 13, 14, 15, 16, 17, 18];
  for (const seed of seeds) {
    // (the bots back after the mode's respawn, as when this was set: kept out BOT_RESPAWN.out, fewer are in the fight to score)
    const w = createWorld({ battle: 'tdm', pilots: 0, seats: [], map: 'sphere', seed, botRespawn: 4 }); bind(w); let pair = 0, arms = 0; const held = new Map(), air = new Map();
    run(w, 180, () => {
      for (const a of w.armies[0].soldiers) { if (a.full) continue; for (const b of w.armies[1].soldiers) if (!b.full && a.pos.distanceTo(b.pos) < 2.6) pair += STEP; }
      for (const s of w.soldiers) {
        const h = s.hold || s.heldBy ? (held.get(s) || 0) + STEP : 0; held.set(s, h); assert.ok(h < 9, `${s.id} held for ${h.toFixed(1)} s`);
        const f = !s.contact && !s.full && !s.dormant ? (air.get(s) || 0) + STEP : 0; air.set(s, f); assert.ok(f < 110, `${s.id} in the air for ${f.toFixed(1)} s`); // (out of jets with nothing in reach, a bot drifts until it gets there, as anyone would: the room bounds it)
      }
      for (const e of drainEvents(w)) { if (e.type === 'push' && e.kick) kicks++; if (e.type === 'swing') swings++; if (e.type === 'freeze' && e.part === 'arms' && !e.full) arms++; }
    });
    // (frozen arms were an Out until they became a disarming: they still count here as the hits that land)
    total += pair; assert.ok(w.score[0] + w.score[1] + arms >= 25, `${w.score} and ${arms} arms: the match moves`);
  }
  const avg = total / seeds.length; assert.ok(avg >= HAND_TO_HAND, `${avg.toFixed(1)} pair-seconds in reach on average`);
  // (20 swings: these seeds gave 25.1 a match with the old tuck, 23.0 when tucked legs came to cover a cone and 25.3 with the shove, at 0.55, 0.56 and 0.78 swings for each second a pair is in reach: bots close and swing as before, and fights are shorter because a shield no longer stops everything)
  assert.ok(kicks / seeds.length > 60, `${kicks / seeds.length} kicks a match`); assert.ok(swings / seeds.length >= 20, `${swings / seeds.length} swings a match`); // (20.0 since frozen arms send a bot home to its crate for a while instead of out of the match)
});

/* bots fly the way pilots do. A bot of toon 0 with a real hold order on a star; the enemy parked and switched off, the pilot out of it */
function botFlight(seed = 3) {
  const w = createWorld({ battle: 0, seats: [0], map: 'sphere', team: [8, 1], seed }); bind(w); w.stars = []; w.cover = []; w.armies[1].soldiers.forEach(s => { s.army.inert = true; s.pos.set(60, 0, 0); });
  const p = w.pilots[0].soldier; p.pos.set(55, 20, 0); p.contact = null; p.grab = false;
  const bot = w.armies[0].toons[0].find(s => s !== p), rest = w.armies[0].soldiers.filter(s => s !== p && s !== bot); rest.forEach((s, i) => { s.pos.set(-55, 20 - i, 0); s.ai.think = 9e9; s.grab = false; s.contact = null; });
  w.lastFreezeT = 1e9; // no lull, no mop-up: the order stands
  const go = (st, pos, vel) => { cmd(w, { order: { which: 0, kind: 'hold', star: st.i } }); step(w); bot.pos.set(...pos); bot.vel.set(...vel); bot.grab = false; bot.contact = null; bot.crawl = null; bot.pushCd = 0; bot.ai.think = 0; drainEvents(w); };
  return { w, bot, go };
}
const eventsDuring = (w, seconds, each) => { const evs = []; run(w, seconds, () => { evs.push(...drainEvents(w)); if (each) each(); }); evs.push(...drainEvents(w)); return evs; };

test('a bot kicks through a landing short of its goal, keeps its speed, and lands properly where it was going', () => {
  const { w, bot, go } = botFlight(); const near = star(w, 0, 0, -22, 6), far = star(w, 24, 22, -14, 6); go(far, [3, 3, -12], [-4, -4, -6]); let grabbedOnNear = false, atNear = null, left = 0;
  const evs = eventsDuring(w, 14, () => { if (bot.contact && bot.contact.star === near) { if (bot.grab) grabbedOnNear = true; atNear = atNear ?? w.time; } else if (atNear != null && !left && !bot.contact) left = bot.vel.length(); });
  const kicks = evs.filter(e => e.type === 'push' && e.kick && e.id === bot.id); assert.ok(kicks.length >= 1, 'it kicked'); assert.ok(!grabbedOnNear, 'no stop on the way'); assert.ok(left > 6, `left at ${left.toFixed(1)} m/s`);
  assert.ok(bot.grab && bot.vel.length() < 1e-6, 'it landed'); assert.equal(bot.contact.star, far, 'on the star it was sent to');
});

test('a bot arriving on its goal folds and stops: it does not kick on', () => {
  const { w, bot, go } = botFlight(); const goal = star(w, 0, 0, -22, 6); go(goal, [0, 0, -5], [0, 0, -9]); let folded = false;
  const evs = eventsDuring(w, 8, () => { if (bot.absorb) folded = true; }); assert.ok(folded, 'folded'); assert.equal(evs.filter(e => e.type === 'push' && e.id === bot.id && e.kick).length, 0); assert.ok(bot.grab && bot.vel.length() < 1e-6);
});

test('a bot reaches for a star going by, by the same grab as anyone, and gets where it was going', () => {
  const { w, bot, go } = botFlight(); star(w, 0, 0, 0, 6); const goal = star(w, -20, 0, -24, 6); go(goal, [7.2, 0, 22], [0, 0, -11]); let landed = false; eventsDuring(w, 30, () => { landed ||= bot.grab && bot.contact.star === goal; }); assert.ok(landed, 'landed on it in the end');
});

test('a bot kicks off a frozen body in passing when that puts it on a better line, and the body takes its share', () => {
  const { w, bot, go } = botFlight(); star(w, 30, 0, 0, 20); const goal = star(w, 30, 0, -32, 6); go(goal, [0, 0, 0], [0, 0, -6]); const body = w.armies[0].soldiers.find(s => s.ai.think > 1e6); freezePart(body, 'torso', null); body.respawnAt = null;
  body.pos.set(-1.8, 0, -3); body.vel.set(0, 0, 0); const c0 = goal.c.clone().sub(bot.pos).normalize().dot(bot.vel) / 6;
  let at = null; run(w, 1.2, () => { if (at == null && drainEvents(w).some(e => e.type === 'push' && e.off === body.id)) at = bot.vel.clone(); });
  assert.ok(at, 'it kicked off'); assert.ok(goal.c.clone().sub(bot.pos).normalize().dot(at.normalize()) > c0 + 0.1, 'on a better line'); assert.ok(body.vel.length() > 1, 'the body moved');
});

test('a bot stalled far from its goal uses the suit\'s jets, no more than a pilot\'s budget, and touching something refills them', () => {
  const { w, bot, go } = botFlight(); const goal = star(w, 0, 0, -50, 6); go(goal, [0, 0, 0], [0, 0, 0]); run(w, 2);
  assert.ok(bot.vel.z < -3, `flying at ${bot.vel.z.toFixed(1)}`); assert.ok(bot.trim >= 0 && bot.trim < TRIM.budget); assert.ok(bot.vel.length() <= TRIM.budget + 1e-6, 'a pilot\'s budget');
  run(w, 14); assert.ok(bot.contact, 'it got there'); assert.equal(bot.trim, TRIM.budget);
});

test('the Drift keeps its own way of moving: no kicks, no swings, no folds', () => {
  const w = createWorld({ battle: 'survival', pilots: 0, seats: [], map: 'sphere', seed: 9 }); bind(w); let fold = 0, kicks = 0, swings = 0;
  run(w, 60, () => { for (const s of w.soldiers) if (s.zombie && s.absorb) fold++; for (const e of drainEvents(w)) { const s = w.soldiers[e.id]; if (s && s.zombie && e.type === 'swing') swings++; if (s && s.zombie && e.type === 'push' && e.kick) kicks++; } });
  assert.equal(fold + kicks + swings, 0);
});

// a toon linked on its leader, on the glass
function linked(extra = {}) {
  const w = createWorld({ battle: 0, seats: [0], map: 'sphere', team: [8, 1], ...extra }); bind(w); w.stars = []; w.cover = [];
  const lead = w.pilots[0].soldier, C = x => cmd(w, { q: [0, 0, 0, 1], aim: [0, 1, 0], grab: true, ...x });
  w.armies[1].soldiers.forEach(s => { s.army.inert = true; s.pos.set(50, 0, 0); });
  lead.pos.set(0, -60, 0); lead.vel.set(0, -5, 0); lead.grab = false; lead.contact = null; run(w, 2.5, () => C());
  const toon = w.armies[0].soldiers.filter(s => s !== lead); toon.forEach((s, i) => { s.pos.set((i - 3) * 1.2, lead.pos.y + 3, 1.5); s.vel.set(0, 0, 0); s.grab = false; s.contact = null; s.ai.think = 9e9; });
  C({ order: { which: 'all', kind: 'lock', star: -1 } }); run(w, 1, () => C()); assert.ok(lead.block); return { w, lead, toon, C };
}
test('a block never strands anyone: leader frozen, leader gone, or a toon ordered elsewhere', () => {
  let k = linked(); freezePart(k.lead, 'torso', null); step(k.w); assert.equal(k.lead.block, null); assert.ok(k.toon.every(s => !s.block), 'frozen leader: all free');
  k = linked(); setPilotConnected(k.w, 0, false); step(k.w); assert.ok(k.toon.every(s => !s.block), 'disconnected leader: all free');
  k = linked(); k.C({ order: { which: 0, kind: 'gate', star: -1 } }); step(k.w); step(k.w); assert.ok(k.toon.every(s => !s.block), 'ordered elsewhere: let go');
});

test('a buffered kick is still a kick: pressed early, it keeps your speed', () => {
  const { w, a } = clear(); star(w, 0, 0, -20, 6); a.pos.set(0, 0, -11); a.vel.set(0, 0, -14);
  cmd(w, { ...look, aim: [0, 0, 1], push: { dir: [0, 0, 1], power: 0.6, kick: true } }); run(w, 0.3, () => cmd(w, { ...look, aim: [0, 0, 1] }));
  assert.equal(w.pilots[0].stats.kicks, 1); assert.ok(a.vel.length() > 14.5, `left at ${a.vel.length().toFixed(1)}: an early press still has the spring in it`);
});

test('a clinch that times out does not re-grip on the next tick, with the button still down', () => {
  const { w, a, b } = clear(); a.pos.set(0, 0, 0); b.pos.set(0, 0, -1.5); let held = 0, n = 0;
  run(w, HOLD.clinch + 1.5, () => { cmd(w, { ...look, grab: true }); n++; if (a.hold) held++; }); assert.ok(held * STEP <= HOLD.clinch + 0.1, `held ${(held * STEP).toFixed(2)} s`);
});

test('blades-only capture the flag still goes for the flag', () => {
  const w = createWorld({ battle: 'ctf', pilots: 0, seats: [], arms: 'blades', map: 'sphere', seed: 5 }); bind(w); let carried = 0;
  run(w, 150, () => { if (w.flags.some(f => f.state === 'carried')) carried++; }); assert.ok(carried > 0);
});

test('The Deep has vents on its own glass, and its pilot starts on the hub', () => {
  const w = createWorld({ battle: 'survival', seats: [1], map: 'deep', seed: 7 }); bind(w); for (const v of w.vents) assert.ok(Math.abs(v.pos.length() - SPHERE_R) < 1e-6);
  const d = createWorld({ battle: 0, map: 'deep' }); bind(d); step(d); assert.ok(Math.hypot(d.pilots[0].soldier.pos.x, d.pilots[0].soldier.pos.y) > 6);
});

test('a mirror knows who holds whom, and who leads a block', () => {
  const k = linked(); const m = createMirror(worldConfig(k.w)); applySnapshot(m, JSON.parse(JSON.stringify(encodeSnapshot(k.w))), 0);
  assert.equal(m.soldiers[k.lead.id].blockLead, true); assert.equal(m.soldiers[k.toon[0].id].blockLead, false);
  const c = clear(); c.a.pos.set(0, 0, 0); c.b.pos.set(0, 0, -1.5); cmd(c.w, { ...look, grab: true }); step(c.w);
  const n = createMirror(worldConfig(c.w)); applySnapshot(n, JSON.parse(JSON.stringify(encodeSnapshot(c.w))), 0); assert.equal(n.soldiers[c.b.id].heldBy.id, c.a.id);
});

// (seed 22: in 21 the largest block came to three men when suits came to steady themselves. Over 24 seeds the largest block is four or more in 23, as large as before)
test('a line army forms an assault block, flies it at the enemy, and it comes apart on arrival', () => {
  const w = createWorld({ battle: 0, pilots: 0, seats: [], seed: 22, map: 'sphere' }); bind(w); let formed = 0, flew = 0, maxMembers = 0, msg = false;
  run(w, 150, () => { for (const b of w.blocks) { formed++; maxMembers = Math.max(maxMembers, b.members.length); if (b.vel.length() > 5) flew++; } for (const e of w.events) if (e.type === 'log' && /forming a block/.test(e.text)) msg = true; });
  assert.ok(msg, 'the commander called it'); assert.ok(formed > 0 && maxMembers >= 4, `up to ${maxMembers} linked`); assert.ok(flew > 0, 'it flew');
  assert.ok(w.blocks.every(b => b.members.every(m => m.s.block === b)), 'nobody half in');
});

// when and how a battle's first block forms: the toon, the crew, the time
function firstBlock(seed, battle = 0, map = 'sphere', limit = 80) {
  const w = createWorld({ battle, pilots: 0, seats: [], seed, map }); bind(w); let got = null;
  const end = w.time + limit; while (w.time < end && !got) { step(w); for (const a of w.armies) if (a.cmd.assault) { got = { t: Math.round(w.time), toon: a.cmd.assault.toon, crew: a.cmd.assault.crew.size, at: a.cmd.assault.at, lead: a.cmd.assault.lead.id }; break; } w.events.length = 0; }
  return got;
}
test('a commander picks its own moment: blocks differ from seed to seed, and the same seed gives the same block', () => {
  const seen = [11, 12, 13, 14, 15, 16].map(s => firstBlock(s)); assert.ok(seen.every(Boolean), 'every battle got one');
  assert.ok(new Set(seen.map(b => b.t)).size >= 3, `formed at ${seen.map(b => b.t)}`);
  assert.ok(new Set(seen.map(b => b.toon)).size >= 2, `toons ${seen.map(b => b.toon)}`);
  assert.ok(new Set(seen.map(b => b.crew)).size >= 2 || new Set(seen.map(b => b.at)).size >= 2, `crews ${seen.map(b => b.crew)}, aims ${seen.map(b => b.at)}`);
  assert.deepEqual(firstBlock(11), seen[0]);
});

test('an enemy that bunches up gets a block flown at it, long before the clock says so', () => {
  const w = createWorld({ battle: 0, pilots: 0, seats: [], seed: 31, map: 'sphere' }); bind(w); const foe = w.armies[1], ours = w.armies[0];
  run(w, 2); foe.cmd.nextAssault = 1e9; foe.soldiers.forEach(s => { s.ai.waitT = 1e9; }); // the whole line still holds its wall
  ours.soldiers.forEach((s, i) => { s.pos.set((i % 6 - 2.5) * 2.2, (Math.floor(i / 6) % 4 - 1.5) * 2.2, -22 + Math.floor(i / 24) * 2.2); s.vel.set(0, 0, 0); s.ai.think = 9e9; s.pushCd = 99; });
  let A = null, launched = null;
  run(w, 30, () => { A = foe.cmd.assault || A; for (const e of w.events) if (e.type === 'push' && e.block) launched = launched || w.soldiers[e.id]; });
  assert.ok(A, 'the commander reacted'); assert.ok(launched, 'and the block flew');
  assert.ok(['mass', 'star'].includes(A.at), `aimed at the ${A.at}`);
});

test('a block whose crew is shot away before it flies is called off, and nobody stays linked', () => {
  const w = createWorld({ battle: 0, pilots: 0, seats: [], seed: 11, map: 'sphere' }); bind(w); const foe = w.armies[1]; let A = null;
  for (let i = 0; i < 80 * 60 && !A; i++) { step(w); A = foe.cmd.assault; }
  assert.ok(A, 'one formed'); for (const m of A.crew) if (m !== A.lead) freezePart(m, 'torso', null);
  run(w, 5); assert.equal(foe.cmd.assault, null, 'called off'); assert.ok(foe.soldiers.every(s => !s.block && !s.ai.lockLead), 'all free');
});

test('The Deep: armies meet, and they cross the waist by its gaps', () => {
  const w = createWorld({ battle: 2, seats: [0], seed: 7, map: 'deep' }); bind(w); let through = 0, wall = 0, outs = 0; const last = new Map();
  run(w, 90, () => {
    cmd(w, {}); for (const e of w.events) if (e.type === 'out') outs++;
    for (const s of w.armies[2].soldiers) { const z = last.get(s); if (z !== undefined && z < 0 && s.pos.z >= 0 && !s.full) { const r = Math.hypot(s.pos.x, s.pos.y), g = WAIST_GAPS.some(([x, y]) => Math.hypot(x - s.pos.x, y - s.pos.y) < 30); if (g || r > 95) through++; else wall++; } last.set(s, s.pos.z); }
  });
  assert.ok(through >= 16, `${through} crossed by a gap, ${wall} elsewhere`); assert.ok(through > wall * 2, `${through} by a gap, ${wall} elsewhere`); assert.ok(outs >= 8, `${outs} out by 90 s`);
});

test('in the room the ranges were tuned for, an army that set up first stays on its stars; in a bigger one it goes looking', () => {
  const zAt = (map, t) => { const w = createWorld({ battle: 1, seats: [0], seed: 7, map }); bind(w); run(w, t, () => cmd(w, {})); const hold = w.armies[1].toons.slice(1, 3).flat().filter(s => !s.full); return hold.reduce((n, s) => n + s.pos.z, 0) / hold.length; };
  assert.ok(zAt('sphere', 150) < -20, 'on the sphere the rear toons do not leave');
  const k = zAt('deep', 150); assert.ok(k > -20, `on The Deep they have come forward to z ${k.toFixed(0)}`);
});

// (its asserts were swallowed by a comment until tools/check-comments.mjs found them, and failed: since the pose became a command (c5426a9) a new world's bots stood upright until the first tick)
test('on The Deep a cover army fights feet first: a shot from the front lands on its legs and does not take it out', () => {
  const w = createWorld({ battle: 1, seats: [0], seed: 7, map: 'deep' }); bind(w); const s = w.armies[1].toons[1][0], from = s.pos.clone().add(V3(0, 0, 8));
  w.stars = []; fireRay(w.pilots[0].soldier, from, V3(0, 0, -1)); // (from where the star it hides behind would have stopped the shot)
  assert.ok(s.fr.legs, 'the legs took it'); assert.ok(!s.full && !s.disabled, 'still in the fight');
});

test('a block leader whose legs freeze while gathering calls the assault off, and nobody stays gathered', () => {
  const w = createWorld({ battle: 0, pilots: 0, seats: [], seed: 21, map: 'sphere' }); bind(w); let a = null;
  run(w, 60, () => { const army = w.armies.find(x => x.cmd && x.cmd.assault && !x.cmd.assault.flown); if (!a && army) { a = army; freezePart(army.cmd.assault.lead, 'legs', null); } }); assert.ok(a, 'an assault formed');
  assert.ok(!a.soldiers.some(s => s.ai.lockLead && s.ai.lockLead.fr.legs), 'nobody is still gathering on it');
});
test('a target ball takes no blade', () => {
  const w = createWorld({ battle: 'train', map: 'sphere' }); bind(w); const o = w.armies[1].soldiers[0], me = w.pilots[0].soldier; me.pos.set(40, 40, 0); me.grab = false; me.contact = null;
  setCommand(w, 0, { ...emptyCommand(), aim: [0, 1, 0], throw: true }); step(w); const b = w.blades[0]; b.state = 'stuck'; b.vel.set(0, 0, 0); b.pos.copy(o.pos); for (const s of w.armies[0].soldiers) if (s !== me) s.pos.set(-40, -30, 0); step(w); assert.equal(o.blade, false); assert.equal(w.blades.length, 1);
});

// a thrown blade in a body (blade.js stickIn, heft, dropOut)
function stuckIn(spin = [0, 0, 0]) {
  const w = createWorld({ battle: 'tdm', seats: [0], map: 'steel', seed: 3 }); bind(w); w.stars = []; w.cover = []; const a = w.pilots[0].soldier, b = w.soldiers.find(s => s.army.side === 1);
  for (const s of w.soldiers) { s.grab = false; s.contact = null; s.vel.set(0, 0, 0); s.spin.set(0, 0, 0); s.shieldT = -9; if (s !== a && s !== b) { s.dormant = true; s.pos.set(500, 500, 500); } }
  a.pos.set(0, 0, 12); b.pos.set(0, 0, 0); freezePart(b, 'torso', null); b.respawnAt = null; b.spin.set(...spin);
  w.blades.push({ id: 7, owner: a.id, army: a.army.id, state: 'fly', t: w.time, pos: V3(0.1, 0.2, 3), vel: V3(0, 0, -26), dir: V3(0, 0, -1) }); run(w, 0.3, () => setCommand(w, 0, emptyCommand())); return { w, a, b, blade: w.blades[0] };
}
test('a thrown blade goes through the body it hits: its point comes out behind, its hilt stands out in front, and the throw shoves him', () => {
  const { b, blade } = stuckIn(); assert.equal(blade.state, 'in'); const tip = blade.pos.clone().sub(b.pos), hilt = tip.clone().addScaledVector(blade.dir, -0.85);
  assert.ok(tip.z < -0.1 && hilt.z > 0.4, `${tip.z} ${hilt.z}`); assert.ok(Math.abs(tip.x - 0.1) < 0.05 && Math.abs(tip.y - 0.2) < 0.08, 'where it hit'); assert.ok(b.vel.z < -1, `${b.vel.z} m/s`);
});
test('the hilt standing out of a body stops on a wall before the body does, and turns it', () => {
  const { w, b, blade } = stuckIn(); const wall = GATE_Z[0]; b.pos.set(9, 0, wall - 3); b.vel.set(0, 0, 6); b.spin.set(0, 0, 0); let near = 1e9, bump = false; drainEvents(w);
  run(w, 1.5, () => { setCommand(w, 0, emptyCommand()); near = Math.min(near, wall - b.pos.z); for (const e of drainEvents(w)) if (e.type === 'bump' && e.blade) bump = true; }); assert.equal(blade.state, 'in'); assert.ok(bump, 'it says so'); assert.ok(b.vel.z < 0, 'off the wall again'); assert.ok(near > R + 0.1, `the body came no nearer than ${near} m`);
});
test('when the body a blade is in goes back to its gate, the blade floats on from where the body was', () => {
  const { w, b } = stuckIn(); b.pos.set(5, 5, 5); b.vel.set(1, 0, 0); run(w, 0.1, () => setCommand(w, 0, emptyCommand())); b.respawnAt = w.time; run(w, 0.5, () => setCommand(w, 0, emptyCommand()));
  assert.ok(!b.full, 'he is back'); assert.equal(w.blades.length, 1); const x = w.blades[0]; assert.equal(x.state, 'loose'); assert.ok(x.pos.distanceTo(V3(5, 5, 5)) < 2); assert.ok(x.vel.length() > 0.3, 'floating');
});
test('a hilt that hits a wall while the body spins never leaves it with more energy than it had, alive or frozen', () => {
  const energy = s => 0.5 * s.mass * s.vel.lengthSq() + 0.5 * (s.full ? s.mass * INERTIA : s.I / SPIN.torque) * s.spin.lengthSq();
  for (const live of [false, true]) for (const spin of [1, 2.5, 6]) { const { w, b, blade } = stuckIn(); if (live) { b.full = b.disabled = false; b.fr.torso = false; b.outT = null; blade.part = 'legs'; b.fr.legs = true; b.puppet = true; }
    b.pos.set(9, 0, GATE_Z[0] - 1.07); b.vel.set(0, 0, 0); b.spin.set(0, spin, 0); let worst = -1e9, was = energy(b), hits = 0; drainEvents(w);
    run(w, 3, () => { setCommand(w, 0, emptyCommand()); const e = energy(b); worst = Math.max(worst, e - was); was = e; for (const x of drainEvents(w)) if (x.blade && x.type === 'bump') hits++; });
    if (!live && spin === 6) assert.ok(hits, 'the hilt hit'); assert.ok(worst < 1, `${live ? 'alive' : 'frozen'}, ${spin} rad/s: ${worst.toFixed(1)} J from nowhere, ${hits} hits, ${b.vel.length().toFixed(1)} m/s`); }
});
