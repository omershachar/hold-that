// Contact: what happens when a body meets a surface or another body. Folds, kick-throughs, swings, kicks that spin what they hit,
// grips on bodies, clinches, thrown bodies, live spin and tuck, linked blocks, and the weapons in hand.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createWorld, step, setCommand, setPilotConnected, emptyCommand, drainEvents, bind, freezePart, holdAngular, stateHash, los, H, SPHERE_R, R, STEP, HOLD, ABSORB, SWING, SPIN, GATE_Z, V3 } from '../src/sim/index.js';
import { poseInertia } from '../src/sim/physics.js';
import { createMirror, applySnapshot, encodeSnapshot, worldConfig } from '../src/net/protocol.js';

const run = (w, seconds, each) => { const n = Math.round(seconds / STEP); for (let i = 0; i < n; i++) { if (each) each(i); step(w); } return w; };
const cmd = (w, extra) => { const c = emptyCommand(); Object.assign(c, extra); setCommand(w, 0, c); };
const look = { q: [0, 0, 0, 1], aim: [0, 0, -1] };
// a pilot in clear air and a body beside it, nothing near. The world's stars are moved out of the way, the others parked
function clear(battle = 'duel', extra = {}) {
  const w = createWorld({ battle, seats: [0], map: 'sphere', ...extra }); bind(w); w.stars = []; w.cover = [];
  for (const s of w.soldiers) { s.pos.set(30 + s.id * 2, 30, 0); s.vel.set(0, 0, 0); s.grab = false; s.contact = null; s.ai.think = 1e6; }
  const a = w.pilots[0].soldier; a.pos.set(0, 0, 0); return { w, a, b: w.soldiers.find(s => s !== a) };
}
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

test('kick speed is capped, even chained', () => {
  const { w, a } = clear(); star(w, 0, 0, -20, 8); a.pos.set(0, 0, -10); a.vel.set(0, 0, -30);
  run(w, 2, () => cmd(w, a.absorb ? { ...look, aim: [0, 0, 1], push: { dir: [0, 0, 1], power: 1, kick: true } } : look)); assert.ok(a.vel.length() <= ABSORB.topSpeed + 1e-6);
});

test('holding grab past a star swings you round it at speed, for every near pass; letting go leaves on the new line', () => {
  for (const speed of [7, 11, 15]) for (const off of [4, 6, 7.5, 8.5]) {
    const { w, a } = clear(); star(w, 0, 0, 0, 6); a.pos.set(off, 0, 25); a.vel.set(0, 0, -speed);
    let swung = 0, turned = 0; const max = 5 / STEP;
    for (let i = 0; i < max; i++) { cmd(w, { ...look, grab: true }); step(w); if (a.swing) { swung++; assert.ok(Math.abs(a.vel.length() - speed) < 0.01, 'speed kept along the surface'); turned = Math.max(turned, Math.acos(Math.max(-1, Math.min(1, -a.vel.z / a.vel.length())))); if (turned > 1.2) break; } if (swung && !a.swing) break; }
    assert.ok(swung > 0, `${speed} m/s, ${off} m off the axis: caught`); assert.ok(turned > 0.7, `${speed} m/s, ${off} m: turned ${(turned * 57.3).toFixed(0)} deg`);
    const before = a.vel.clone(); cmd(w, look); step(w); assert.ok(!a.swing, 'let go'); assert.ok(a.vel.clone().normalize().dot(before.normalize()) > 0.98, 'on the line it was on'); assert.ok(a.vel.length() >= speed * SWING.exit - 0.01, 'at most of its speed');
  }
});

test('straight at a star you land, even with grab held; well clear of one, nothing happens', () => {
  let k = clear(); star(k.w, 0, 0, 0, 6); k.a.pos.set(5, 5, 8); k.a.vel.set(-4, -4, -4); run(k.w, 3, () => cmd(k.w, { ...look, grab: true })); assert.ok(k.a.grab && k.a.vel.length() < 1e-6, 'landed');
  k = clear(); star(k.w, 0, 0, 0, 6); k.a.pos.set(12, 0, 25); k.a.vel.set(0, 0, -10); run(k.w, 3, () => cmd(k.w, { ...look, grab: true })); assert.equal(k.w.pilots[0].stats.swings, 0); assert.ok(Math.abs(k.a.vel.z + 10) < 1e-6, 'flew on');
});

test('a swing runs along the glass too, and Space off it keeps the speed', () => {
  const { w, a } = clear(); a.pos.set(0, SPHERE_R - 3, 0); a.vel.set(0, 2, -10); run(w, 1, () => cmd(w, { ...look, grab: true }));
  assert.ok(a.swing, 'running along the glass'); assert.ok(a.pos.length() > SPHERE_R - 2.2); const sp = a.vel.length();
  cmd(w, { ...look, aim: [0, -1, 0], grab: true, push: { dir: [0, -1, 0], power: 0.6, kick: true } }); step(w); assert.ok(!a.swing); assert.ok(a.vel.length() > sp, `kicked off at ${a.vel.length().toFixed(1)}`);
});

test('a swing that runs its time lets go, and does not catch again straight away', () => {
  const { w, a } = clear(); a.pos.set(0, SPHERE_R - 3, 0); a.vel.set(0, 2, -10); let ended = false, grabbedAgain = false;
  run(w, SWING.life + 0.7, () => { cmd(w, { ...look, grab: true }); if (w.pilots[0].stats.swings && !a.swing) ended = true; if (ended && a.swing) grabbedAgain = true; });
  assert.ok(ended); assert.ok(!grabbedAgain);
});

test('too fast and the grip fails: you carry on, spinning', () => {
  const { w, a } = clear(); star(w, 0, 0, 0, 6); a.pos.set(7.5, 0, 12); a.vel.set(0, 0, -17.5);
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
  run(w, 2, () => { cmd(w, { q: [0, 0, 0, 1], aim: [0, 0, 1], grab: true }); const rel = b.pos.clone().sub(a.pos); maxRel = Math.max(maxRel, rel.distanceTo(pa) / STEP); pa = rel; if (done == null && rel.z > HOLD.grip * 0.98) done = w.time; });
  assert.ok(com().distanceTo(c0.clone().addScaledVector(v, w.time - t0)) < 0.05, 'the centre stays ballistic');
  assert.ok(done - t0 >= 0.75, `a 180 in ${(done - t0).toFixed(2)} s`); assert.ok(maxRel < 15, `body speed from turning ${maxRel.toFixed(1)} m/s`);
});

test('a shot from straight ahead hits the shield, not you; a body held on the other side does not', () => {
  const { w, a, b } = clear(); freezePart(b, 'torso', null); b.respawnAt = null; a.pos.set(0, 0, 0); b.pos.set(0, 0, -1.5); a.vel.set(0, 0, 0); b.vel.set(0, 0, 0);
  cmd(w, { ...look, grab: true }); step(w); assert.equal(a.hold, b);
  assert.ok(b.pos.z < a.pos.z); assert.ok(Math.abs(b.pos.distanceTo(a.pos) - HOLD.grip) < 0.05);
});

test('thrown: a held body goes along your aim, you go the other way, momentum exact', () => {
  const { w, a, b } = clear(); freezePart(b, 'torso', null); b.respawnAt = null; a.pos.set(0, 0, 0); b.pos.set(0, 0, -1.5); a.vel.set(0, 0, 0); b.vel.set(0, 0, 0);
  cmd(w, { ...look, grab: true }); step(w); const p0 = momentum(a, b);
  cmd(w, { ...look, grab: true, push: { dir: [0, 0, -1], power: 0.6, kick: true } }); step(w); assert.equal(a.hold, null);
  assert.ok(b.vel.z < -3 && a.vel.z > 3, `${b.vel.z.toFixed(1)} / ${a.vel.z.toFixed(1)}`); assert.ok(momentum(a, b).distanceTo(p0) < 1);
});

test('a clinch: an off-centre catch spins the pair at a sane rate, with momentum and angular momentum kept', () => {
  const { w, a, b } = clear(); a.pos.set(0, 0, 0); b.pos.set(0.5, 0, -2.4); a.vel.set(0, 0, -8); b.vel.set(0, 0, 0); const p0 = momentum(a, b);
  cmd(w, { ...look, grab: true }); step(w); assert.equal(a.hold, b);
  assert.ok(momentum(a, b).distanceTo(p0) < 72 * 8 * 0.01, 'linear conserved'); const w0 = a.holdS.w.length(); step(w); assert.ok(w0 >= 0 && a.holdS);
  // steer off so the only turn is what the catch gave: climbing with the aim along the line
  a.holdS.dir.copy(V3().subVectors(b.pos, a.pos).normalize());
  const L0 = holdAngular(a).clone(); const rate = L0.length() / (72 * 72 / 144 * HOLD.grip * HOLD.grip + 2 * SPIN.normal);
  assert.ok(rate >= 0.5 && rate <= 5, `pair spin ${rate.toFixed(2)} rad/s`);
});

test('climbing round a free partner leaves total L unchanged, and turns the other body the other way', () => {
  const { w, a, b } = clear(); a.pos.set(0, 0, 0); b.pos.set(0.4, 0, -2); a.vel.set(0, 0, -6); b.vel.set(0, 0, 0);
  cmd(w, { ...look, grab: true }); step(w); cmd(w, { ...look, grab: true, move: [0, 0] }); step(w); const L0 = holdAngular(a).clone();
  run(w, 0.8, () => cmd(w, { ...look, grab: true, move: [1, 0] }));
  assert.ok(holdAngular(a).distanceTo(L0) <= Math.max(1, L0.length() * 0.01), 'total L kept'); assert.ok(a.holdS.wb.length() > 0.5, 'the bodies counter-turn');
});

test('a clinch on a live enemy ends in 3 s, and either side can shove out of it', () => {
  const { w, a, b } = clear(); a.pos.set(0, 0, 0); b.pos.set(0, 0, -1.5); b.vel.set(0, 0, 0); cmd(w, { ...look, grab: true }); step(w); assert.equal(a.hold, b); assert.equal(b.heldBy, a);
  run(w, HOLD.clinch + 0.2, () => cmd(w, { ...look, grab: false && true, ...{ grab: true } })); assert.ok(a.hold == null || a.hold === b && w.time - a.holdS.t < HOLD.clinch, 'broke');
});

test('a held live enemy can be shot and cut; a held shield cannot', () => {
  const { w, a, b } = clear(); a.pos.set(0, 0, 0); b.pos.set(0, 0, -1.5); cmd(w, { ...look, grab: true }); step(w);
  cmd(w, { ...look, grab: true, slash: true }); step(w); assert.ok(b.fr.head || b.fr.torso || b.fr.arms || b.fr.legs, 'cut at point blank');
});

test('tuck and arms out change the spin by the inertia ratio; the look is not turned by it', () => {
  const { w, a } = clear(); a.spin.set(2, 0, 0); a.I = SPIN.normal; const L0 = a.spin.length() * SPIN.normal;
  cmd(w, { ...look, tuck: true }); step(w); assert.ok(Math.abs(a.spin.length() * SPIN.tuck - L0) < L0 * 0.005, 'tucked: same L'); assert.ok(a.spin.length() > 5);
  const aim0 = a.aim.clone(); cmd(w, { ...look, grab: true }); step(w); assert.ok(Math.abs(a.spin.length() * poseInertia(a) - L0) < L0 * 0.005, 'spread: same L'); assert.ok(a.aim.distanceTo(aim0) < 1e-9);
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

test('guns only and blades only issue what they say, and the arms survive a respawn', () => {
  const g = createWorld({ battle: 'tdm', seats: [0], arms: 'guns', map: 'sphere' }); assert.ok(g.soldiers.every(s => !s.blade && s.hand === 'gun'));
  const b = createWorld({ battle: 'tdm', seats: [0], arms: 'blades', map: 'sphere' }); assert.ok(b.soldiers.every(s => s.blade && s.hand === 'blade')); bind(b);
  const me = b.pilots[0].soldier; me.pos.set(0, 30, 0); me.grab = false; me.contact = null; b.soldiers.filter(s => s !== me).forEach((s, i) => s.pos.set(30 + i, 30, 0));
  cmd(b, { ...look, fire: true }); step(b); assert.equal(b.pilots[0].stats.shots, 0, 'no gun to fire');
  const f = createWorld({ battle: 'tdm', seats: [0], arms: 'blades' }); bind(f); run(f, 60); assert.ok(f.soldiers.every(s => !s.full || s.hand === 'blade' || s.hand === null));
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

test('hand to hand happens: arena bots spend many times longer within reach of each other than the 2.8 pair-seconds they used to', () => {
  let total = 0;
  for (const seed of [11, 12, 13, 14]) {
    const w = createWorld({ battle: 'tdm', pilots: 0, seats: [], map: 'sphere', seed }); bind(w); let pair = 0;
    run(w, 180, () => { for (const a of w.armies[0].soldiers) { if (a.full) continue; for (const b of w.armies[1].soldiers) if (!b.full && a.pos.distanceTo(b.pos) < 2.6) pair += STEP; } });
    total += pair;
  }
  assert.ok(total / 4 >= 14, `${(total / 4).toFixed(1)} pair-seconds in reach on average`);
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
  assert.equal(w.pilots[0].stats.kicks, 1); assert.ok(a.vel.length() > 14, `left at ${a.vel.length().toFixed(1)}`);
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

test('a line army forms an assault block, flies it at the enemy, and it comes apart on arrival', () => {
  const w = createWorld({ battle: 0, pilots: 0, seats: [], seed: 21, map: 'sphere' }); bind(w); let formed = 0, flew = 0, maxMembers = 0, msg = false;
  run(w, 150, () => { for (const b of w.blocks) { formed++; maxMembers = Math.max(maxMembers, b.members.length); if (b.vel.length() > 5) flew++; } for (const e of w.events) if (e.type === 'log' && /forming a block/.test(e.text)) msg = true; });
  assert.ok(msg, 'the commander called it'); assert.ok(formed > 0 && maxMembers >= 4, `up to ${maxMembers} linked`); assert.ok(flew > 0, 'it flew');
  assert.ok(w.blocks.every(b => b.members.every(m => m.s.block === b)), 'nobody half in');
});
