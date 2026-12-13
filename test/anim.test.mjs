// What a soldier's body shows and how a block turns: the leg rig posed from the real sim, the coil of a push seen by everyone, a block as a rigid body.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createWorld, step, setCommand, emptyCommand, drainEvents, bind, freezePart, nearestSurface, sanitizeCommand, R, STEP, CHARGE_TIME, PUSH_MIN, PUSH_MAX, FORMATION, SPIN, V3 } from '../src/sim/index.js';
import { createMirror, applySnapshot, encodeSnapshot, worldConfig } from '../src/net/protocol.js';
import { leaveBlock, dissolve, join } from '../src/sim/formation.js';
import { poseLegs, solveArm, HIP, LEG, swordHands, TWIN, SLUMP, SHIELD, TUCK_FEET, shielding } from '../src/client/rig.js';

const look = { q: [0, 0, 0, 1], aim: [0, 1, 0] };
const cmd = (w, extra, id = 0) => setCommand(w, id, { ...emptyCommand(), ...look, ...extra });
const run = (w, seconds, each) => { const n = Math.round(seconds / STEP); for (let i = 0; i < n; i++) { if (each) each(i); step(w); } return w; };
const L = LEG.thigh + LEG.shin, MS = STEP * 1000;
// a sim tick is also a drawn frame here: the pose runs off the same clock as the world, and hears the same events a client does
function posed(w, s, each) { let now = 1000, heard = []; return { tick() { if (each) each(); step(w); now += MS; for (const e of drainEvents(w)) { heard.push(e); const o = w.soldiers[e.id]; if (e.type === 'push' && o) { if (e.kick || e.off != null) { o.fxKick = now; o.fxKickO = e.off != null ? w.soldiers[e.off] : null; } else o.fxPush = now; } } return poseLegs(s, s.q, now, STEP); }, get now() { return now; }, heard }; }
const reach = (r, i) => r.feet[i].distanceTo(HIP[i]);

function clear(extra = {}) {
  const w = createWorld({ battle: 'duel', seats: [0], map: 'sphere', ...extra }); bind(w); w.stars = []; w.cover = [];
  for (const s of w.soldiers) { s.pos.set(30 + s.id * 2, 30, 0); s.vel.set(0, 0, 0); s.grab = false; s.contact = null; s.ai.think = 1e6; s.army.inert = true; }
  const a = w.pilots[0].soldier; a.pos.set(0, 0, 0); return { w, a, b: w.soldiers.find(s => s !== a) };
}
// the pilot holding on the glass at the bottom of the sphere, feet down, looking up
function onGlass() { const k = clear(); const { w, a } = k; a.pos.set(0, -60, 0); a.vel.set(0, -5, 0); run(w, 2.5, () => cmd(w, { grab: true })); assert.ok(a.grab && a.contact, 'holding on'); return k; }

/* ------------------ legs ------------------ */
test('two-bone legs: the thigh and shin keep their lengths, and the knee goes forward of the leg, however it points', () => {
  const k = V3(), an = V3();
  for (const foot of [V3(-0.13, -0.8, 0.1), V3(-0.13, -0.3, 0.3), V3(-0.13, -0.5, -0.4), V3(-0.13, 0.1, 0.6)]) {
    const pole = V3(-0.12, foot.z - HIP[0].z, -(foot.y - HIP[0].y)); solveArm(HIP[0], foot, pole, LEG.thigh, LEG.shin, k, an);
    assert.ok(Math.abs(k.distanceTo(HIP[0]) - LEG.thigh) < 1e-6 && Math.abs(k.distanceTo(an) - LEG.shin) < 1e-6, 'bone lengths');
    // side on, the knee lies on the chest side of the hip-to-foot line
    const dy = an.y - HIP[0].y, dz = an.z - HIP[0].z, ky = k.y - HIP[0].y, kz = k.z - HIP[0].z; assert.ok(dy * kz - dz * ky < 0, `knee forward for foot ${foot.toArray()}`);
  }
});

test('a charge is a crouch: the torso sinks toward the surface, the feet stay on it, and on release the legs drive out', () => {
  const { w, a } = onGlass(), P = posed(w, a); let charge = 0, r; const n = V3();
  for (let i = 0; i < 30; i++) r = P.tick();
  const stand = reach(r, 0), s0 = r.sink;
  const plane = () => { nearestSurface(a.pos, n, R); return nearestSurface(a.pos, n, R).d - r.sink; }; // the surface, from the drawn torso
  for (let i = 0; i < 30; i++) { charge = (i + 1) / 30; cmd(w, { grab: true, charge }); r = P.tick(); }
  assert.ok(a.charge > 0.9, `the sim knows: ${a.charge}`);
  const crouch = reach(r, 0); assert.ok(r.sink > 0.3 && s0 < 0.02, `torso sank ${r.sink.toFixed(2)} from ${s0.toFixed(2)}`); assert.ok(crouch < stand - 0.2, `hip to foot ${stand.toFixed(2)} -> ${crouch.toFixed(2)}`);
  assert.ok(Math.abs(-r.feet[0].dot(V3(0, 1, 0)) - (plane() - LEG.sole)) < 0.12, 'the foot is still on the surface');
  cmd(w, { push: { dir: [0, 1, 0], power: 1 } }); r = P.tick(); assert.ok(a.vel.y > 10, 'pushed'); assert.equal(a.charge, 0, 'a push uncoils');
  const u0 = reach(r, 0); for (let i = 0; i < 12; i++) { cmd(w, {}); r = P.tick(); }
  assert.ok(reach(r, 0) > L * 0.9 && u0 < L * 0.85, `legs extend on release: ${u0.toFixed(2)} -> ${reach(r, 0).toFixed(2)}`);
  assert.ok(r.feet[0].y < HIP[0].y - L * 0.8, 'behind the line of flight');
  assert.ok(r.sink < 0.1, 'the torso has come back up');
});

test('in flight the legs are relaxed and trail: bent, and behind the way the body is going', () => {
  const { w, a } = clear(), P = posed(w, a, () => cmd(w, {})); let r, zSlow, zFast; P.tick();
  for (let i = 0; i < 40; i++) { a.vel.copy(a.fwd).multiplyScalar(0.1); r = P.tick(); } zSlow = r.feet[0].z + r.feet[1].z;
  for (let i = 0; i < 40; i++) { a.vel.copy(a.fwd).multiplyScalar(8); a.pos.set(0, 0, 0); r = P.tick(); } zFast = r.feet[0].z + r.feet[1].z;
  assert.ok(zFast < zSlow - 0.2, `feet trail a flight chest first: ${zSlow.toFixed(2)} -> ${zFast.toFixed(2)}`);
  assert.ok(reach(r, 0) < L * 0.98 && reach(r, 1) < L * 0.95, 'relaxed, not locked out');
});

test('a kick: the knee leads toward the body it hits, then the leg extends at it', () => {
  const { w, a, b } = clear(); a.pos.set(0, 0, 0); b.pos.set(0.3, -0.2, -2); const P = posed(w, a); let r = null;
  for (let i = 0; i < 5; i++) { cmd(w, { aim: [0, 0, -1] }); r = P.tick(); }
  const dir = b.pos.clone().normalize().applyQuaternion(a.q.clone().invert()), knee = V3(), ankle = V3(); let i0 = dir.x >= 0 ? 1 : 0, kneeLed = false, maxAlong = 0, angle = 9;
  cmd(w, { aim: [0, 0, -1], push: { dir: [0, 0, 1], power: 0.6, kick: true } });
  let t = 0; for (let f = 0; f < 24; f++) { r = P.tick(); if (a.fxKick == null) continue; t = P.now - a.fxKick; const i = i0; solveArm(HIP[i], r.feet[i], r.poles[i], LEG.thigh, LEG.shin, knee, ankle);
    if (t < LEG.kick * 0.25 && t > 0 && knee.clone().sub(HIP[i]).dot(dir) > ankle.clone().sub(HIP[i]).dot(dir)) kneeLed = true;
    const al = ankle.clone().sub(HIP[i]); if (t < LEG.kick * 0.78 && al.length() > maxAlong) { maxAlong = al.length(); angle = al.normalize().angleTo(dir); } }
  assert.ok(a.fxKick, 'the kick landed'); assert.ok(kneeLed, 'the knee is out ahead of the foot while the leg chambers');
  assert.ok(maxAlong > L * 0.95, `full extension ${maxAlong.toFixed(2)}`); assert.ok(angle < 0.2, `at the target: off by ${angle.toFixed(2)} rad`);
});

test('arriving: a foot reaches the surface at least 100 ms before the torso stops', () => {
  const { w, a } = clear(); a.pos.set(0, -40, 0); a.vel.set(0, -8, 0); const P = posed(w, a), n = V3(); let footT = null, stopT = null, reachedBefore = null, prev = null; const down = V3(0, -1, 0);
  for (let f = 0; f < 360; f++) {
    cmd(w, {}); const r = P.tick(), t = P.now, S = nearestSurface(a.pos, n, R).d;
    // along the normal, drawn: how far the torso is off the surface, and the lower foot
    const torso = S - (r.hasN ? r.sink : 0), foot = torso + Math.min(r.feet[0].dot(n), r.feet[1].dot(n)) * 1 - LEG.sole;
    if (reachedBefore == null && !a.contact && Math.max(reach(r, 0), reach(r, 1)) > L * 0.75 && S < 6) reachedBefore = S;
    if (footT == null && foot < 0.2) footT = t;
    if (footT != null && stopT == null && prev != null && t > footT && prev - torso < 0.0005 && a.vel.length() < 1) stopT = t;
    prev = torso; if (stopT) break;
  }
  assert.ok(reachedBefore != null && reachedBefore > R, `a leg was already out ${reachedBefore} m from the surface`);
  assert.ok(footT && stopT, `foot ${footT} stop ${stopT}`); assert.ok(stopT - footT >= 100, `foot first by ${(stopT - footT).toFixed(0)} ms`);
});

test('frozen legs stay as they were, and do not coil', () => {
  const { w, a } = onGlass(), P = posed(w, a); let r; for (let i = 0; i < 10; i++) { cmd(w, { grab: true }); r = P.tick(); } freezePart(a, 'legs', a); const f0 = r.feet[0].clone();
  for (let i = 0; i < 30; i++) { cmd(w, { grab: true, charge: 1 }); r = P.tick(); } assert.equal(a.charge, 0); assert.ok(r.feet[0].distanceTo(f0) < 1e-9);
});

/* ------------------ the coil, seen by everyone ------------------ */
test('a charge reaches the other players: a command field, a sim state, a snapshot flag', () => {
  assert.equal(sanitizeCommand({ charge: 7 }).charge, 1); assert.equal(sanitizeCommand({ charge: 'x' }).charge, 0);
  const { w, a } = onGlass(), m = createMirror(worldConfig(w)); const seen = () => { applySnapshot(m, encodeSnapshot(w), 0); return m.soldiers[a.id].charge; };
  assert.equal(seen(), 0, 'not charging');
  for (const [c, want] of [[0.1, 1 / 3], [0.5, 2 / 3], [1, 1]]) { cmd(w, { grab: true, charge: c }); step(w); assert.ok(Math.abs(seen() - want) < 1e-9, `${c} -> ${want}`); }
  cmd(w, { push: { dir: [0, 1, 0], power: 1 } }); step(w); assert.equal(seen(), 0, 'released');
});

test('bots charge a push as anyone does: the harder, the longer the legs bend, for all to see', () => {
  const w = createWorld({ battle: 'tdm', seats: [], seed: 9, map: 'sphere' }); let coiled = 0, pushes = 0, sawCoil = new Map(), mirror = createMirror(worldConfig(w)), seenOnMirror = 0;
  run(w, 25, () => {
    for (const s of w.soldiers) if (s.charge > 0) { sawCoil.set(s.id, Math.max(sawCoil.get(s.id) || 0, s.charge)); }
    for (const e of drainEvents(w)) if (e.type === 'push' && !e.kick && e.off == null) { const power = (e.speed - PUSH_MIN) / (PUSH_MAX - PUSH_MIN); if (power > 0.03) { pushes++; if (Math.abs((sawCoil.get(e.id) || 0) - power) < 0.1) coiled++; } sawCoil.delete(e.id); }
    if (w.tick % 3 === 0) { applySnapshot(mirror, encodeSnapshot(w), w.time); if (mirror.soldiers.some(s => s.charge > 0)) seenOnMirror++; }
  });
  assert.ok(pushes > 10, `${pushes} bot pushes`); assert.equal(coiled, pushes, 'every one came out of a coil as deep as its power'); assert.ok(seenOnMirror > 5, 'clients see it');
});

test('a bot that loses its footing while coiling does not push off nothing', () => {
  const w = createWorld({ battle: 'tdm', seats: [], seed: 5, map: 'sphere' }); let done = false; bind(w);
  run(w, 25, () => { if (done) return; const s = w.soldiers.find(x => x.ai.coil && !x.block); if (!s) return; w.stars = []; s.contact = null; s.grab = false; s.pos.set(0, 0, 0); s.vel.set(0, 0, 0); const n = s.pushes; step(w); assert.equal(s.ai.coil, null); step(w); assert.equal(s.charge, 0, 'the legs straighten with the next command'); assert.equal(s.pushes, n); done = true; });
  assert.ok(done, 'found one');
});

/* ------------------ a block turns ------------------ */
// a held block in the middle of the sphere's floor: the leader on the glass, the toon linked and settled into its slots
function block(members = 7) {
  const w = createWorld({ battle: 0, seats: [0], map: 'sphere', team: [members + 1, 1] }); bind(w); w.stars = []; w.cover = [];
  const lead = w.pilots[0].soldier, toon = w.armies[0].soldiers.filter(s => s !== lead); w.armies[1].soldiers.forEach(s => { s.army.inert = true; s.pos.set(50, 0, 0); s.ai.think = 9e9; });
  lead.pos.set(0, -60, 0); lead.vel.set(0, -5, 0); lead.grab = false; lead.contact = null; run(w, 2.5, () => cmd(w, { grab: true })); assert.ok(lead.grab);
  toon.forEach((s, i) => { s.pos.set((i - 3) * 1.2, lead.pos.y + 3, 1.5); s.vel.set(0, 0, 0); s.grab = false; s.contact = null; s.ai.think = 9e9; });
  cmd(w, { grab: true, order: { which: 'all', kind: 'lock', star: -1 } }); run(w, 3, () => cmd(w, { grab: true }));
  assert.equal(lead.block.members.length, members); return { w, lead, b: lead.block, all: [lead, ...lead.block.members.map(m => m.s)] };
}
const momentum = bs => bs.reduce((p, s) => p.addScaledVector(s.vel, s.mass), V3());
// angular momentum from nothing but the bodies, about their own centre of mass: each one's orbit and its own spin
function angular(bs, I = s => s.I) {
  const M = bs.reduce((m, s) => m + s.mass, 0), c = bs.reduce((p, s) => p.addScaledVector(s.pos, s.mass / M), V3()), v = momentum(bs).divideScalar(M), L = V3();
  for (const s of bs) { L.add(s.pos.clone().sub(c).cross(s.vel.clone().sub(v)).multiplyScalar(s.mass)).addScaledVector(s.spin, I(s)); } return L;
}
const clearly = (w, bs) => { for (const s of w.soldiers) if (!bs.includes(s) && !s.dormant) { s.pos.set(55, 0, 0); s.vel.set(0, 0, 0); } };
const launchAt = (w, dir, power = 1) => { cmd(w, { aim: dir, push: { dir, power } }); step(w); };

test('a push through the centre of mass sends a full ring off without turning; an oblique one turns it at a fraction of a rad/s', () => {
  // a full ring of eight is symmetric about the leader's line
  let k = block(8); launchAt(k.w, [0, 1, 0]); run(k.w, 1, () => cmd(k.w, {})); assert.ok(k.b.w.length() < 0.02, `straight up: ${k.b.w.length().toFixed(3)} rad/s`);
  const rates = [];
  for (const [dir, power] of [[[0.5, 0.866, 0], 1], [[0, 0.707, 0.707], 1], [[0.3, 0.9, 0.3], 1], [[0.6, 0.8, 0], 0.5]]) {
    k = block(8); launchAt(k.w, dir, power); run(k.w, 1, () => cmd(k.w, {})); rates.push(k.b.w.length());
    assert.ok(k.lead.block === k.b, 'still flying'); assert.ok(k.b.L.length() > 1, 'it took a torque');
  }
  const mean = rates.reduce((a, b) => a + b) / rates.length; assert.ok(mean >= 0.2 && mean <= 0.7, `oblique launches: ${rates.map(r => r.toFixed(2))} rad/s`);
  for (const r of rates) assert.ok(r < FORMATION.maxSpin, 'below the cap');
});

test('in flight a turning block is one rigid body: constant angular momentum, one centre, spacing constant, attitude actually changing', () => {
  const { w, b, all, lead } = block(5); launchAt(w, [0.4, 0.9, 0.17]); run(w, 0.5, () => cmd(w, {})); clearly(w, all);
  const pairs = []; for (let i = 0; i < all.length; i++) for (let j = i + 1; j < all.length; j++) pairs.push([all[i], all[j], all[i].pos.distanceTo(all[j].pos)]);
  const L0 = angular(all), P0 = momentum(all), q0 = b.q.clone(), M = all.reduce((m, s) => m + s.mass, 0), c0 = all.reduce((p, s) => p.addScaledVector(s.pos, s.mass / M), V3()); let worst = 0;
  assert.ok(L0.length() > 10, `a real spin to conserve: ${L0.length().toFixed(0)}`);
  const n = Math.round(3 / STEP);
  for (let i = 0; i < n; i++) { cmd(w, {}); step(w); for (const [p, q, d] of pairs) worst = Math.max(worst, Math.abs(p.pos.distanceTo(q.pos) - d)); }
  assert.equal(lead.block, b, 'still linked'); assert.ok(worst < 0.01, `spacing moved at most ${worst.toFixed(4)} m`);
  assert.ok(angular(all).distanceTo(L0) / L0.length() < 0.01, `L: ${L0.length().toFixed(1)} -> ${angular(all).length().toFixed(1)}`);
  assert.ok(momentum(all).distanceTo(P0) / P0.length() < 1e-6, 'momentum');
  const c1 = all.reduce((p, s) => p.addScaledVector(s.pos, s.mass / M), V3()); assert.ok(c1.distanceTo(c0.addScaledVector(P0, n * STEP / M)) < 0.02, 'the centre of mass flies straight');
  assert.ok(b.q.angleTo(q0) > 0.1, `it turned ${b.q.angleTo(q0).toFixed(2)} rad`);
  for (const s of all) assert.ok(s.spin.distanceTo(b.w) < 1e-9, 'every body shows the block\'s turn');
});

test('a body bumping a member off-centre turns the block: momentum and angular momentum both conserved', () => {
  const { w, b, all, lead } = block(8); launchAt(w, [0, 1, 0]); run(w, 0.3, () => cmd(w, {})); const other = w.soldiers.find(s => !all.includes(s) && !s.dormant); clearly(w, all);
  // straight at the centre of the corner member, across the line of flight, so the blow's line misses the block's centre by a good way
  const m = b.members.slice().sort((p, q) => q.off.x + q.off.y - p.off.x - p.off.y)[0].s, across = V3(1, 0, 0);
  other.ai.think = 9e9; other.army.inert = true; other.vel.copy(b.vel).addScaledVector(across, -8); other.pos.copy(m.pos).addScaledVector(across, 3); other.spin.set(0, 0, 0);
  const bodies = [...all, other], L0 = angular(bodies), P0 = momentum(bodies), w0 = b.w.length();
  let bumped = false; for (let i = 0; i < 40 && !bumped; i++) { cmd(w, {}); const p = other.vel.clone(); step(w); if (other.vel.distanceTo(p) > 0.5) bumped = true; }
  assert.ok(bumped, 'they met'); assert.equal(lead.block, b, 'a bump does not break a block');
  // a member takes the blow this tick and the whole block has it by the next; let the two finish with each other
  let quiet = 0; for (let i = 0; i < 240 && quiet < 6; i++) { cmd(w, {}); const p = other.vel.clone(); step(w); quiet = other.vel.distanceTo(p) < 1e-9 ? quiet + 1 : 0; }
  assert.ok(quiet >= 6, 'they are done');
  assert.ok(b.w.length() > w0 + 0.1, `turned by it: ${w0.toFixed(3)} -> ${b.w.length().toFixed(3)} rad/s`); assert.ok(b.w.length() < 1.2, 'not violently');
  assert.ok(momentum(bodies).distanceTo(P0) / P0.length() < 1e-3, `momentum ${P0.toArray().map(x => x.toFixed(1))} -> ${momentum(bodies).toArray().map(x => x.toFixed(1))}, block v ${b.vel.toArray().map(x => x.toFixed(2))} other ${other.vel.toArray().map(x => x.toFixed(2))}, members ${all.length} block ${b.members.length}`);
  const L1 = angular(bodies); assert.ok(L1.distanceTo(L0) / Math.max(L0.length(), 1) < 0.02, `L ${L0.toArray().map(x => x.toFixed(0))} -> ${L1.toArray().map(x => x.toFixed(0))}`);
});

test('letting go conserves it all: the one who leaves takes its point of the block\'s velocity and its spin, the rest carry on as they were', () => {
  const { w, b, all, lead } = block(5); launchAt(w, [0.4, 0.9, 0.17]); run(w, 0.5, () => cmd(w, {})); clearly(w, all);
  bind(w); const L0 = angular(all), P0 = momentum(all), w0 = b.w.clone();
  const m = b.members[0].s; leaveBlock(m); assert.equal(m.block, null, 'gone');
  assert.ok(momentum(all).distanceTo(P0) / P0.length() < 1e-3, 'momentum');
  assert.ok(angular(all).distanceTo(L0) / L0.length() < 0.02, `L ${L0.length().toFixed(1)} -> ${angular(all).length().toFixed(1)}`);
  assert.ok(b.w.distanceTo(w0) / w0.length() < 0.05, 'the rest keep turning as they were');
  // and a whole block coming apart hands everyone the same
  const rest = all.filter(s => s !== m); run(w, 0.2, () => cmd(w, {})); m.pos.set(55, 0, 0); const L1 = angular(rest), P1 = momentum(rest); dissolve(b); assert.ok(!lead.block && rest.every(s => !s.block), 'all free');
  assert.ok(momentum(rest).distanceTo(P1) / P1.length() < 1e-3, 'momentum at the break');
  assert.ok(angular(rest).distanceTo(L1) / L1.length() < 0.03, `L ${L1.length().toFixed(1)} -> ${angular(rest).length().toFixed(1)}`);
});

test('a link in the air conserves both: the arrival\'s offset becomes the block\'s turn', () => {
  const { w, a, b: o } = clear({ battle: 'tdm' }); const third = w.soldiers.find(s => s !== a && s !== o); a.vel.set(0, 0, 0); o.pos.set(2, 0, 0); o.vel.set(0, 0, 0); third.pos.set(0, 3, 0); third.vel.set(2, 0, 0);
  const bodies = [a, o, third]; clearly(w, bodies); a.aim.set(0, 0, 1); drainEvents(w);
  const L0 = angular(bodies), P0 = momentum(bodies);
  join(a, o, true); join(a, third, true); step(w); // the way the AI links its own
  assert.ok(a.block.w.length() > 0.01, 'it turns'); assert.ok(momentum(bodies).distanceTo(P0) / P0.length() < 1e-6, 'momentum');
  assert.ok(angular(bodies).distanceTo(L0) / L0.length() < 0.03, `L ${L0.toArray().map(x => x.toFixed(1))} -> ${angular(bodies).toArray().map(x => x.toFixed(1))}`);
  for (let i = 0; i < 300; i++) step(w);
  assert.ok(a.block.w.length() <= FORMATION.maxSpin + 1e-9, 'never past what a grip can hold'); assert.ok(a.pos.distanceTo(third.pos) < 3, 'closed up');
});

test('a mirror sees a block turn: it draws spin and rigid velocities from snapshots alone', () => {
  const { w, b, all } = block(5); launchAt(w, [0.4, 0.9, 0.17]); run(w, 0.5, () => cmd(w, {})); const m = createMirror(worldConfig(w)); applySnapshot(m, encodeSnapshot(w), 0);
  const a = all[1], ma = m.soldiers[a.id]; assert.ok(ma.spin.distanceTo(a.spin) < 2e-3 && a.spin.length() > 0.05, 'the turn'); assert.ok(ma.vel.distanceTo(a.vel) < 2e-3, 'the velocity at its point');
  assert.ok(all[1].vel.distanceTo(all[2].vel) > 0.01, 'members really do move at different velocities');
});

test('With two swords each arm holds its own, the swing is on the arm the rules name, and a throw leaves the right hand\'s', () => {
  // arm 0 of the rig is the soldier's own right (the rules' hand 1, `blade`), arm 1 its left (hand 0, `blade2`)
  const s = { blade: true, blade2: true, hand: 'blade', arc: null }, H = (o, twin = true) => ({ ...swordHands({ ...s, ...o }, twin) });
  assert.deepEqual(H({}), { twin: true, s0: true, s1: true, arc: -1 });
  assert.equal(H({ arc: { hand: 1 } }).arc, 0); assert.equal(H({ arc: { hand: 0 } }).arc, 1); assert.equal(H({ arc: {} }).arc, 0, 'a swing with no hand on it is the right one');
  assert.deepEqual(H({ blade2: false }), { twin: true, s0: true, s1: false, arc: -1 }, 'the left one is thrown first');
  assert.equal(H({ stowed: true, hand: null }).twin, false, 'put away, they are drawn as any blade is');
  // any other room: one blade, on the arm it was always on, whatever a swing says of hands
  assert.deepEqual(H({ arc: { hand: 0 } }, false), { twin: false, s0: true, s1: false, arc: 0 });
});

test('The guard of two swords is a cross: mirrored hands, and each blade ends on the other side of the body', () => {
  for (const k of ['rest', 'guard', 'up']) { assert.equal(TWIN[k][0].x, -TWIN[k][1].x); assert.equal(TWIN[k][0].y, TWIN[k][1].y); }
  const tip = i => TWIN.guard[i].x + TWIN.up[i].x * TWIN.len;
  assert.ok(TWIN.guard[0].x < 0 && tip(0) > 0.1, 'the left blade crosses to the right'); assert.ok(TWIN.guard[1].x > 0 && tip(1) < -0.1, 'the right blade crosses to the left');
  assert.ok(TWIN.rest[0].y < TWIN.guard[0].y && Math.abs(TWIN.rest[0].x) > Math.abs(TWIN.guard[0].x), 'carried lower and wider than they guard');
});

test('frozen legs held in a tuck go to a shield of their own: the feet further forward and further apart than a plain tuck, with a gap between them to shoot through, and they go back when the tuck ends', () => {
  for (let i = 0; i < 2; i++) { assert.ok(SHIELD.feet[i].z > TUCK_FEET[i].z + 0.05, 'the table: further forward'); assert.ok(Math.abs(SHIELD.feet[i].x) > Math.abs(TUCK_FEET[i].x) + 0.1, 'the table: further apart'); }
  const { a } = clear(), q = a.q.clone(), kn = [V3(), V3()], an = V3(); let now = 1000;
  const frames = n => { for (let i = 0; i < n; i++) poseLegs(a, q, now += 16, STEP); return a.legs; }, gap = r => r.feet[1].x - r.feet[0].x;
  // a plain tuck, legs unfrozen: as it has always been
  a.tucked = true; const plain = frames(120).feet.map(f => f.clone()); assert.ok(plain.every((f, i) => f.distanceTo(TUCK_FEET[i]) < 0.01) && !shielding(a), 'unfrozen legs tuck as before');
  // the legs freeze as they trail, untucked; then the tuck brings them up as a shield
  a.tucked = false; frames(120); freezePart(a, 'legs', null); assert.ok(a.fr.legs && !a.full, 'only the legs'); const froze = frames(30).feet.map(f => f.clone());
  a.tucked = true; assert.ok(shielding(a)); const r = frames(120);
  for (let i = 0; i < 2; i++) { assert.ok(r.feet[i].z > plain[i].z + 0.05, 'further forward than a tuck'); assert.ok(reach(r, i) < L - 0.01, 'within the leg\'s reach');
    solveArm(HIP[i], r.feet[i], r.poles[i], LEG.thigh, LEG.shin, kn[i], an); }
  assert.ok(gap(r) > gap({ feet: plain }) + 0.2, 'further apart than a tuck'); assert.ok(gap(r) - SHIELD.boot > SHIELD.minGap && SHIELD.minGap >= 0.3, 'a clear gap between the boots, a hand and a gun wide');
  assert.ok(kn[1].x - kn[0].x > 0.3 && kn[1].x - kn[0].x < gap(r), 'the knees apart, the feet wider than the knees'); assert.ok(SHIELD.gun.x > r.feet[0].x + 0.2 && SHIELD.gun.x < r.feet[1].x - 0.2, 'the gun hand between them');
  const held = r.feet.map(f => f.clone()); frames(60); assert.ok(a.legs.feet.every((f, i) => f.distanceTo(held[i]) < 1e-4), 'stiff: held, it does not sway');
  a.tucked = false; frames(240); assert.ok(a.legs.feet.every((f, i) => f.distanceTo(froze[i]) < 0.002), 'let go, they are back as they froze');
  a.tucked = true; frames(120); freezePart(a, 'torso', null); assert.ok(a.full && !shielding(a), 'a suit that is out holds no shield');
});

test('a suit that is down in a room with gravity slumps, knees bent, where a frozen one in space keeps the pose it was hit in', () => {
  const { a } = clear(); freezePart(a, 'torso', null); assert.ok(a.full, 'down');
  const q = a.q.clone(); poseLegs(a, q, 1000, STEP); const was = a.legs.feet.map(f => f.clone());
  for (let i = 0; i < 120; i++) poseLegs(a, q, 1000 + i * 16, STEP); assert.ok(a.legs.feet.every((f, i) => f.equals(was[i])), 'frozen legs stay as they were');
  for (let i = 0; i < 120; i++) poseLegs(a, q, 3000 + i * 16, STEP, true); assert.ok(a.legs.poles.every(p => p.z > 0.1), 'the knees go forward');
  for (let i = 0; i < 2; i++) { assert.ok(a.legs.feet[i].distanceTo(SLUMP[i]) < 0.01, 'the feet are at the slump'); assert.ok(reach(a.legs, i) < L * 0.8, 'the knee is bent'); }
});
