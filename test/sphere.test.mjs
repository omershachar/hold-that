// The sphere room (geodesic ball, octahedral stars, round gates) and the pilot's trim jets and long reach.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createWorld, step, setCommand, emptyCommand, freezePart, bind, stateHash, nearestSurface, rayEnv, sweepEnv, overGate, outcome, STEP, R, H, SPHERE_R, CORNERS, GATE_Z, TRIM, REACH, MODES, BATTLES, V3 } from '../src/sim/index.js';
import { createMirror, applySnapshot, encodeSnapshot, worldConfig } from '../src/net/protocol.js';

const run = (w, seconds, each) => { const n = Math.round(seconds / STEP); for (let i = 0; i < n; i++) { if (each) each(w, i); step(w); } return w; };
const cmd = (w, extra) => { const c = emptyCommand(); Object.assign(c, extra); setCommand(w, 0, c); };
const inRoom = p => p.length() <= SPHERE_R + 1e-6 || (overGate(p.x, p.y) && Math.abs(p.z) <= H + 7);
const world = (battle = 'train', extra = {}) => { const w = createWorld({ battle, map: 'sphere', ...extra }); bind(w); return w; };
const free = (w, x, y, z) => { const s = w.pilots[0].soldier; s.pos.set(x, y, z); s.vel.set(0, 0, 0); s.contact = null; s.grab = false; s.crawl = null; return s; };
// one star of half-diagonal 6 in the middle of the room, nothing near it
const lone = w => { const st = w.stars.find(x => x.s === 6); st.c.set(0, 0, 0); st.min.set(-6, -6, -6); st.max.set(6, 6, 6); w.stars = [st]; w.cover = [st]; return st; };
const ALL = [...BATTLES.map((_, i) => i), 'versus', 'train', ...Object.keys(MODES)];
const MAP_NAMES = ['sphere', 'deep'];

test('the room is chosen per world, and the cube is still the cube', () => {
  assert.equal(createWorld({ battle: 0 }).map, 'sphere', 'a new player gets the sphere'); assert.equal(createWorld({ battle: 0, map: 'nonsense' }).map, 'sphere'); assert.equal(createWorld({ battle: 0, map: 'steel' }).map, 'steel');
  const w = world(0); assert.equal(w.map, 'sphere'); assert.ok(w.stars.every(st => st.s > 0), 'every star is an octahedron');
  assert.ok(w.cover.length >= 5 && w.cover.every(st => !st.minor), 'armies have stars to hold, handholds excluded');
});

test('every star field fits inside the glass, and clear of the gates', () => {
  for (const map of MAP_NAMES) for (const b of ALL) {
    const w = world(b, { map });
    assert.ok(w.stars.length <= 240, `${b}: fits the renderer's instance count (${w.stars.length})`);
    for (const st of w.stars) { const far = st.c.length() + st.s; assert.ok(far < SPHERE_R - 2, `${b}: star ${st.i} pokes through the glass (${far.toFixed(1)})`); assert.ok(Math.abs(st.c.z) + st.s < H - 3, `${b}: star ${st.i} sits in a hub`); }
  }
});

test('an octahedron collides as an octahedron: past its corners a body flies free, into a face it stops', () => {
  const w = world(); const st = lone(w);
  // aimed at the box's corner, where an octahedron has nothing
  let s = free(w, st.c.x - 5, st.c.y + 5, st.c.z + 12); s.vel.set(0, 0, -6); cmd(w, { autoCatch: false }); run(w, 3, () => cmd(w, { autoCatch: false }));
  assert.ok(s.pos.z < st.c.z - 4, `flew past: z ${s.pos.z.toFixed(1)} vs star ${st.c.z}`);
  // aimed at a face
  s = free(w, st.c.x + 2, st.c.y + 2, st.c.z + 10); s.vel.set(0, 0, -6); run(w, 2, () => cmd(w, {}));
  assert.ok(s.contact && s.contact.star === st && s.grab && s.vel.length() < 1e-6, 'caught the face');
  const k = (Math.abs(s.pos.x - st.c.x) + Math.abs(s.pos.y - st.c.y) + Math.abs(s.pos.z - st.c.z) - st.s) / Math.sqrt(3);
  assert.ok(Math.abs(k - R) < 0.05, `resting a body's radius off the face (${k.toFixed(3)})`);
});

test('crawling goes all the way round a star without letting go or snagging', () => {
  const w = world(); const st = lone(w), s = free(w, 1, 1, 4 + R * Math.sqrt(3)); s.grab = true; step(w);
  let minD = Infinity, maxD = 0; const start = s.pos.clone(); let far = 0;
  run(w, 12, w2 => { const r = s.pos.clone().normalize(), a = V3(0, 1, 0).cross(r).normalize(); cmd(w2, { move: [0, 1], q: [0, 0, 0, 1], aim: a.toArray() }); const d = s.pos.distanceTo(st.c); minD = Math.min(minD, d); maxD = Math.max(maxD, d); far = Math.max(far, s.pos.distanceTo(start)); });
  assert.ok(s.contact && s.contact.star === st, 'still on it'); assert.ok(far > 8, `travelled across it: ${far.toFixed(1)} m`); assert.ok(maxD < st.s + R * 2 + 0.5, `never flew off: ${maxD.toFixed(1)}`);
});

test('a body stays in the room: the glass, the hubs, the tunnels', () => {
  const w = world(); const s = free(w, 0, 0, 0);
  for (const d of [[1, 0, 0], [0, -1, 0], [0.7, 0.7, 0], [0.5, 0.5, 0.7], [0.2, 0.1, 1], [0.05, 0.02, -1], [-0.6, 0.4, -0.7]]) {
    s.pos.set(0, 0, 0); s.vel.set(...d).normalize().multiplyScalar(40); s.contact = null; s.grab = false;
    for (let i = 0; i < 300; i++) { cmd(w, { autoCatch: false }); step(w); assert.ok(inRoom(s.pos), `left the room at ${s.pos.toArray().map(v => v.toFixed(1))}`); }
  }
});

test('catching the glass, then crawling along its curve, stays on the surface', () => {
  const w = world(); const s = free(w, 0, 40, 0); s.vel.set(0, 8, 0); run(w, 4, () => cmd(w, {}));
  assert.ok(s.grab && s.contact.kind === 'wall', 'caught the glass');
  const p0 = s.pos.clone(); run(w, 5, () => cmd(w, { move: [0, 1], q: [0, 0, 0, 1], aim: [0, 0, -1] }));
  assert.ok(Math.abs(s.pos.length() - (SPHERE_R - R - 0.02)) < 0.1, `on the curve: ${s.pos.length().toFixed(2)}`); assert.ok(s.pos.distanceTo(p0) > 15, 'and moved along it');
});

test('rays see the shapes: a shot goes through the corner of a star\'s box, stops on its face, and ends at the glass', () => {
  const w = world(); const st = lone(w), d = V3(0, 0, -1);
  assert.ok(rayEnv(V3(st.c.x, st.c.y, st.c.z + 20), d) < 20.1 - st.s + 0.2, 'face hit');
  const o = V3(st.c.x + 5.5, st.c.y + 5.5, st.c.z + 20); assert.ok(rayEnv(o, d) > 20 + st.s, 'corner missed');
  const t = rayEnv(V3(20, 0, 0), V3(1, 0.003, 0)); assert.ok(Math.abs(t - (SPHERE_R - 20)) < 0.1, `glass at ${t.toFixed(1)}`);
  assert.ok(sweepEnv(V3(st.c.x, st.c.y, st.c.z + 20), d, R) < rayEnv(V3(st.c.x, st.c.y, st.c.z + 20), d), 'a swept body touches sooner than a ray');
});

test('the gate rule works through a round gate, on the sphere too', () => {
  const w = world(0); const ours = w.armies[0].soldiers, cz = GATE_Z[1];
  for (const e of w.armies[1].soldiers) { e.army.inert = true; }
  const hold = () => CORNERS.forEach(([cx, cy], i) => { const s = ours[10 + i]; s.pos.set(cx * 0.82, cy * 0.82, cz - R); s.vel.set(0, 0, 0); });
  run(w, 2, () => hold()); assert.ok(w.gates[0].armed, 'four helmets on the rim light it');
  const runner = ours[20]; runner.pos.set(4.6, 0, cz - 0.8); runner.vel.set(0, 0, -3); run(w, 0.5, () => hold());
  assert.equal(outcome(w, 0), 'win'); assert.equal(w.result.how, 'gate');
});

test('training targets: orbs flying about, any hit lights one, and it goes dark again', () => {
  const w = world('train'), orbs = w.armies[1].soldiers;
  assert.equal(orbs.length, 5); const p0 = orbs[0].pos.clone(), v0 = orbs[0].vel.length(); run(w, 3); assert.ok(orbs[0].pos.distanceTo(p0) > 2, 'flying'); assert.ok(Math.abs(orbs[0].vel.length() - v0) < 1e-6, 'nothing slows them');
  freezePart(orbs[0], 'legs', w.pilots[0].soldier); assert.ok(orbs[0].full, 'a hit "on the legs" still lights it'); run(w, 7); assert.ok(!orbs[0].full, 'dark again, to go round once more');
});

test('a mirror builds the same room as the server', () => {
  const w = world('tdm', { seats: [0] }); run(w, 1); const m = createMirror(worldConfig(w));
  assert.equal(m.map, 'sphere'); assert.equal(m.stars.length, w.stars.length); assert.ok(m.stars.every((st, i) => st.c.distanceTo(w.stars[i].c) < 1e-9));
  applySnapshot(m, JSON.parse(JSON.stringify(encodeSnapshot(w))), 0); assert.equal(m.pilots[0].soldier.trim, w.pilots[0].soldier.trim);
});

test('every mode plays on the sphere, deterministically, with armies that actually go somewhere', () => {
  for (const b of [0, 1, 2, 'versus', 'duel', 'tdm', 'ctf', 'survival']) {
    const a = run(world(b, { pilots: 0, seats: [], seed: 7 }), 40); bind(a);
    const live = a.soldiers.filter(s => !s.dormant);
    for (const s of live) assert.ok(inRoom(s.pos) && Number.isFinite(s.pos.x), `${b}: ${s.army.short} ${s.id} out of the room at ${s.pos.toArray()}`);
    const moved = live.filter(s => s.pushes > 0).length; assert.ok(moved > live.length * 0.3 || b === 'survival', `${b}: only ${moved}/${live.length} ever moved`);
    assert.equal(stateHash(run(world(b, { pilots: 0, seats: [], seed: 7 }), 40)), stateHash(a), `${b}: deterministic`);
  }
});

test('trim steers a flight, runs out, and refills on touching something; off, a flight is a straight line', () => {
  const w = world('train'); const s = free(w, 0, 20, 0); s.vel.set(0, 0, -5); s.trim = TRIM.budget;
  const look = { q: [0, 0, 0, 1], aim: [0, 0, -1] };
  run(w, 0.5, () => cmd(w, { ...look, move: [1, 0] }));
  assert.ok(s.vel.x > TRIM.acc * 0.4, `D pushes you right: ${s.vel.x.toFixed(2)} m/s`); assert.ok(Math.abs(s.vel.z + 5) < 0.01, 'and only right');
  run(w, 3, () => cmd(w, { ...look, move: [1, 0] }));
  const spent = s.vel.x; assert.ok(Math.abs(spent - TRIM.budget) < 0.15, `the budget is the limit: ${spent.toFixed(2)}`); assert.ok(s.trim < 1e-6);
  run(w, 0.5, () => cmd(w, { ...look, move: [1, 0] })); assert.ok(Math.abs(s.vel.x - spent) < 1e-9, 'empty does nothing');
  const t = free(w, 0, 50, 0); t.vel.set(0, 9, 0); run(w, 2, () => cmd(w, look)); assert.ok(t.contact && t.trim === TRIM.budget, 'a landing refills it');
  const u = free(w, 0, 20, 0); u.vel.set(0, 0, -5); run(w, 1, () => cmd(w, { ...look, move: [1, 0], trim: false })); assert.equal(u.vel.x, 0, 'trim off');
});

test('S brakes: with enough left, a slow flight can be stopped in the air', () => {
  const w = world('train'); const s = free(w, 0, 20, 0); s.vel.set(0, 0, -4);
  run(w, 0.67, () => cmd(w, { q: [0, 0, 0, 1], aim: [0, 0, -1], move: [0, -1] })); assert.ok(s.vel.length() < 0.2, `stopped: ${s.vel.length().toFixed(2)}`);
});

test('holding grab, a hand reaches for a star just out of the body\'s touch, and pulls in smoothly', () => {
  const w = world(); const st = lone(w);
  // pass a face at reach distance, not touching
  const s = free(w, 0, 20, 0); s.vel.set(0, 0, -5); s.pos.set(st.c.x, st.c.y + st.s / 2 + 0.5, st.c.z + st.s / 2 + (R + REACH * 0.8) * Math.sqrt(3) * 0.99); s.contact = null; s.grab = false;
  let jump = 0, prev = s.pos.clone(); run(w, 1.5, () => { cmd(w, { grab: true }); jump = Math.max(jump, s.pos.distanceTo(prev)); prev = s.pos.clone(); });
  assert.ok(s.contact && s.contact.kind === 'star', 'caught it'); assert.ok(jump < 0.45, `no snap: largest step ${jump.toFixed(2)} m`);
});

test('arms frozen, no reach', () => {
  const w = world(); const s = free(w, 0, 20, 0); s.fr.arms = true;
  const st = lone(w); s.pos.set(st.c.x, st.c.y + st.s / 2 + 0.5, st.c.z + st.s / 2 + (R + REACH * 0.8) * Math.sqrt(3) * 0.99); s.vel.set(0, 0, -5);
  run(w, 0.15, () => cmd(w, { grab: true })); assert.ok(!s.grab, 'no hand to catch with');
});

test('a push from a gate hub clears the star you are on: the landing query does not stop at your feet', () => {
  const w = world(0); const s = w.pilots[0].soldier; step(w); assert.ok(s.contact, 'starts on its hub');
  assert.ok(nearestSurface(s.pos, V3(), R).d < R + 0.4);
  const t = sweepEnv(s.pos, V3(0, 0, -1), R); assert.ok(t > 3, `clear ahead: ${t.toFixed(1)}`);
});

test('holding W while pushing still pushes, on either map', () => {
  for (const map of ['steel', 'sphere']) {
    const w = createWorld({ battle: 'train', map }); bind(w); step(w); const s = w.pilots[0].soldier;
    cmd(w, { move: [0, 1], push: { dir: [0, 0, -1], power: 1 } }); step(w); for (let i = 0; i < 20; i++) { cmd(w, { move: [0, 1], trim: false }); step(w); }
    assert.ok(s.vel.length() > 14, `${map}: flew at ${s.vel.length().toFixed(2)} m/s`); assert.ok(!s.contact, `${map}: left the surface`);
  }
});

test('from the end of a tunnel a ray always lands somewhere', () => {
  const w = world();
  for (const [o, d] of [[[4.5, 0, 65.9], [0, 0, 1]], [[0, 0, 66.5], [1, 0, 0]], [[2, 2, 64], [0.6, 0.6, 0.5]], [[0, 0, -66.5], [0, 1, 0]]]) {
    const dir = V3(...d).normalize();
    for (const t of [rayEnv(V3(...o), dir), sweepEnv(V3(...o), dir, R)]) assert.ok(Number.isFinite(t) && t < 20, `${o} along ${d}: ${t}`);
  }
});

test('a map that is not a name is no map', () => { for (const map of [['sphere'], { sphere: 1 }, 7, null]) assert.equal(createWorld({ battle: 0, map }).map, 'sphere'); });
