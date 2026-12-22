// Gravity as an option of a world, and the forest: a dev room with a ground, trunks and boughs, where the ropes are how you move.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createWorld, step, setCommand, emptyCommand, drainEvents, stateHash, PUSH_MIN, MAPS, DEV_MAPS, DEFAULT_MAP, GRAV, FOREST, PUSH_MAX, HOLD, STEP, R, H, HX, HY, V3 } from '../src/sim/index.js';
import { run, stillBots } from './helpers.mjs';

const forest = (o = {}) => stillBots(createWorld({ map: 'forest', battle: 'duel', seats: [0], seed: 7, ...o }));
const FLOOR = FOREST.floor + R, G = GRAV.g;
// one pilot, put somewhere at rest with nothing in its hands
const pilotAt = (x, y, z, o) => { const w = forest(o), s = w.pilots[0].soldier; s.pos.set(x, y, z); s.vel.set(0, 0, 0); s.grab = false; s.contact = null; return { w, s }; };
// every tick: the command cmd writes, then a step, then each
const play = (w, seconds, cmd, each) => run(w, seconds, (w, i) => { const c = emptyCommand(); if (cmd) cmd(c, i); setCommand(w, 0, c); if (each) each(i); });
const rope = (s, at, r) => { s.line = { side: 1, at, body: null, r, u: 0, t: 0, v0: 0 }; s.wasLine = 1; };
const held = c => { c.line = 1; };

test('a world with no gravity hashes exactly as it did before gravity existed, in every room and whether or not it is told gravity is 0', () => {
  const battle = o => { const w = createWorld({ seats: [0], seed: 7, ...o }); return stateHash(run(w, 12, (w, i) => { const c = emptyCommand(); c.fire = i % 40 === 0; c.move = [0.3, 1]; c.line = i > 200 && i < 320 ? 1 : 0; c.tuck = i % 90 < 30; if (i === 30 || i === 400) c.push = { dir: [0, 0.2, -1], power: 0.8 }; setCommand(w, 0, c); })); };
  // the hashes of these four battles at 8abe845, the commit before gravity (the steel one taken again when a shot stopped by tucked legs came to shove their holder, it was 4a189a52; taken again when every shot came to kick the body it hits, constants.SHOT: they were e8ee2852 and the Deep c49b1a26; the dojo's taken again when a frozen suit's turn came to be capped (SPIN.frozen) and a frozen bot to stay out 20 s (BOT_RESPAWN.out): it was 75439fb5)
  const rooms = [{ map: 'sphere', battle: 'duel' }, { map: 'steel', battle: 'tdm', team: 6 /* the team fight's size then */ }, { map: 'dojo', battle: 'duel' }, { map: 'deep', battle: 0, team: 8 }], before = ['63271bf2', 'fac65cc1', '9525ed2c', '04612d99']; // (taken again when the one sword became a 1 m blade 0.75 m from the shoulder and its swing went wide, 110 degrees: the steel one was 7eb41549, the dojo's dd59a21b) (the dojo's taken again when a suit shoved into a wall by another came to be put back inside it the same tick, physics.keepInRoom: it was 3118a29a) (ff8b0b69 before the blade was 1.2 m from a hand 0.75 m out, 1.95 1.95 for 2.5) (Taken again when a thrown blade came to weigh 5 kg, BLADE.mass: it was 47c725a6)
  rooms.forEach((o, i) => assert.equal(battle(o), before[i], o.map));
  assert.equal(battle({ ...rooms[1], gravity: 0 }), before[1]);
  for (const map of [...Object.keys(MAPS), 'dojo']) assert.equal(createWorld({ map, battle: 'duel' }).gravity, 0, map);
  assert.notEqual(battle({ ...rooms[1], gravity: 3 }), before[1], 'a world given gravity is another world');
});

test('the forest is a dev room with gravity that holds a duel and a team battle and nothing else', () => {
  assert.equal(Object.hasOwn(MAPS, 'forest'), false); assert.ok(DEV_MAPS.forest);
  for (const battle of ['duel', 'tdm']) { const w = forest({ battle }); assert.equal(w.map, 'forest'); assert.equal(w.gravity, G); assert.deepEqual([HX, HY, H], [80, 45, 80]); }
  for (const battle of [0, 'train', 'versus', 'ctf', 'survival']) { const w = createWorld({ map: 'forest', battle, pilots: 0 }); assert.equal(w.map, DEFAULT_MAP); assert.equal(w.gravity, 0); }
});

test('the forest has 25 to 40 trunks 50 to 80 m tall standing on the ground inside the walls, 12 to 25 m from the nearest other, and a few boughs under their tops', () => {
  for (const seed of [1, 7, 99]) {
    const w = forest({ seed }), trunks = w.stars.filter(st => st.part === 'trunk'), boughs = w.stars.filter(st => st.part === 'bough');
    assert.ok(trunks.length >= 25 && trunks.length <= 40, `${trunks.length} trunks`); assert.ok(boughs.length >= 3 && boughs.length <= 8);
    for (const t of trunks) {
      assert.equal(t.min.y, FOREST.floor); assert.ok(t.h.y * 2 >= 50 && t.h.y * 2 <= 80 && t.max.y < HY); assert.ok(Math.abs(t.c.x) < HX - 10 && Math.abs(t.c.z) < H - 10);
      const gap = Math.min(...trunks.filter(o => o !== t).map(o => Math.hypot(o.c.x - t.c.x, o.c.z - t.c.z))) - FOREST.thick; assert.ok(gap >= 12 && gap <= 25, `a lane of ${gap} m`);
      assert.ok(Math.abs(t.c.x) - FOREST.thick / 2 >= 6, 'the line between the gates is open');
    }
    for (const b of boughs) assert.ok(b.min.y - FOREST.floor > 30 && b.max.y < FOREST.floor + 50);
    for (const s of w.soldiers) assert.ok(Math.abs(s.pos.y - FLOOR) < 0.1 && s.contact, 'everyone starts standing on the ground');
  }
  assert.notEqual(forest({ seed: 1 }).stars[0].c.x, forest({ seed: 2 }).stars[0].c.x);
});

test('a frozen body let go 50 m up in the forest falls at g and comes to rest on the ground', () => {
  const { w, s } = pilotAt(0, FLOOR + 50, 0); s.full = true; s.spin.set(1, 0, 2);
  play(w, 2); assert.ok(Math.abs(FLOOR + 50 - s.pos.y - G * 2 * 2 / 2) < 0.4, `fell ${FLOOR + 50 - s.pos.y} m in 2 s`);
  play(w, 12); assert.ok(Math.abs(s.pos.y - FLOOR) < 1e-6 && s.vel.length() < 1e-6 && s.spin.length() < 0.01, `at ${s.pos.y}, moving ${s.vel.length()}`);
});

test('a live pilot who falls to the ground stands there, and one sliding along it stops', () => {
  const { w, s } = pilotAt(0, FLOOR + 20, 0); s.vel.set(6, 0, 0);
  play(w, 6); assert.ok(Math.abs(s.pos.y - FLOOR) < 0.05 && s.vel.length() === 0 && s.grab, `at ${s.pos.y}, moving ${s.vel.length()}`);
});

test('a pilot with an empty tank on one rope under a bough hangs still, and swinging there for 20 s stays up and gains no energy', () => {
  const b = forest().stars.find(st => st.part === 'bough'), at = V3(b.c.x, b.min.y, b.c.z), L = 20;
  let m = pilotAt(at.x, at.y - L, at.z); m.s.gas = 0; rope(m.s, at, L); const y0 = m.s.pos.y;
  play(m.w, 5, held); assert.ok(Math.abs(m.s.pos.y - y0) < 0.01 && m.s.vel.length() < 0.01, 'it hangs');
  m = pilotAt(at.x + L * 0.5, at.y - L * Math.cos(Math.PI / 6), at.z); m.s.gas = 0; rope(m.s, at, L);
  const E = () => m.s.vel.lengthSq() / 2 + G * m.s.pos.y, E0 = E(), swing = G * L * (1 - Math.cos(Math.PI / 6)); let most = -Infinity, low = Infinity, fast = 0;
  play(m.w, 20, held, () => { most = Math.max(most, E()); low = Math.min(low, m.s.pos.y); fast = Math.max(fast, m.s.vel.length()); });
  assert.ok(m.s.line && Math.abs(m.s.line.r - L) < 0.01, 'still on the rope, and it is as long as it was');
  assert.ok(most - E0 < 0.01 * swing, `energy grew by ${most - E0} of a swing's ${swing}`); assert.ok(E() - E0 > -0.05 * swing, `energy fell by ${E0 - E()}`);
  assert.ok(low > at.y - L - 0.1 && fast > 0.95 * Math.sqrt(2 * swing), `lowest ${low}, fastest ${fast}`);
});

test('a rope under gravity only ever shortens, and Tuck winds nothing', () => {
  const { w, s } = pilotAt(0, -20, 0); s.gas = 0; rope(s, V3(0, 0, 0), 20);
  play(w, 1, c => { c.line = 1; c.tuck = true; }); assert.ok(Math.abs(s.line.r - 20) < 0.01 && Math.abs(s.pos.y + 20) < 0.01, `rope ${s.line.r} m, at ${s.pos.y}`);
  s.vel.set(0, Math.sqrt(2 * G * 7), 0); play(w, 3, held); assert.ok(s.line.r < 14 && Math.abs(s.pos.y + s.line.r) < 0.05, `thrown up 7 m and caught there: rope ${s.line.r} m, at ${s.pos.y}`);
});

test('a 30 m swing on an empty tank let go at the bottom of its arc leaves at the speed energy says, and flies on', () => {
  const { w, s } = pilotAt(0, 0, 30); s.gas = 0; rope(s, V3(0, 0, 0), 30);
  let i = 0; while (s.pos.z > 0 && i++ < 600) { const c = emptyCommand(); c.line = 1; setCommand(w, 0, c); step(w); }
  const want = Math.sqrt(2 * G * 30), sp = s.vel.length(); assert.ok(Math.abs(sp - want) < 0.02 * want, `${sp} m/s, energy says ${want}`);
  play(w, 0.5); assert.equal(s.line, null); assert.ok(s.pos.z < -10 && Math.abs(s.vel.z) > 0.95 * want, `at z ${s.pos.z}, ${s.vel.z} m/s along`);
});

test('a full push straight up off the ground jumps as high as GRAV.jump, its speed under gravity, says, and lands standing', () => {
  const { w, s } = pilotAt(0, FLOOR, 0); play(w, 0.5); assert.ok(s.contact && s.grab, 'standing');
  let top = -Infinity; play(w, 4, (c, i) => { if (i === 0) c.push = { dir: [0, 1, 0], power: 1 }; }, () => { top = Math.max(top, s.pos.y); });
  const want = GRAV.jump * GRAV.jump / (2 * G); assert.ok(Math.abs(top - FLOOR - want) < 0.05 * want, `jumped ${top - FLOOR} m, the numbers say ${want}`);
  assert.ok(Math.abs(s.pos.y - FLOOR) < 0.05 && s.vel.length() === 0);
});

test('walking on the ground gathers speed and reaches 12.5 m/s after half a second, and letting the keys go stops it within a third of one', () => {
  const { w, s } = pilotAt(0, FLOOR, 0); play(w, 0.5); const W_ = c => { c.move = [0, 1]; };
  assert.equal(GRAV.walk, 12.5); play(w, 0.1, W_); assert.ok(Math.abs(s.vel.length() - GRAV.walkAcc * 0.1) < 1e-6, `${s.vel.length()} m/s after 0.1 s`);
  play(w, 0.4, W_); assert.ok(Math.abs(s.vel.length() - GRAV.walk) < 1e-6 && s.vel.z < 0, `${s.vel.length()} m/s after 0.5 s`);
  play(w, 2, W_); assert.ok(Math.abs(s.vel.length() - GRAV.walk) < 1e-6 && Math.abs(s.pos.y - FLOOR) < 0.05, 'and holds it');
  play(w, 0.05); assert.ok(s.vel.length() > 0 && s.vel.length() < GRAV.walk, 'slowing'); play(w, 0.3); assert.equal(s.vel.length(), 0);
});

test('half a stick walks at half the pace, gathered within a second, and turning round at full pace takes 2 x GRAV.walk / GRAV.walkAcc', () => {
  const { w, s } = pilotAt(0, FLOOR, 0); play(w, 0.5); play(w, 1, c => { c.move = [0, 0.5]; }); assert.ok(Math.abs(s.vel.length() - GRAV.walk / 2) < 1e-6, `${s.vel.length()} m/s`);
  play(w, 1, c => { c.move = [0, 1]; }); assert.ok(Math.abs(s.vel.z + GRAV.walk) < 1e-6); let n = 0;
  play(w, 1, c => { c.move = [0, -1]; }, () => { if (s.vel.z < GRAV.walk - 1e-6) n++; }); const want = 2 * GRAV.walk / GRAV.walkAcc / STEP; assert.ok(Math.abs(n - want) <= 1 && Math.abs(s.vel.z - GRAV.walk) < 1e-6, `${n} ticks to turn round, wanted ${want}`);
});

test('a 4 s walk across the forest floor covers GRAV.walk a second less the start, with the swords out and with them stowed', () => {
  const want = GRAV.walk * 4 - GRAV.walk * GRAV.walk / (2 * GRAV.walkAcc) + GRAV.walk * STEP / 2; // (the start costs v²/2a metres, less half a tick at v: the speed is gathered before each tick's move)
  for (const stowed of [false, true]) { const { w, s } = pilotAt(0, FLOOR, 0); play(w, 0.5, (c, i) => { c.stow = stowed && i === 0; }); assert.equal(s.stowed, stowed); const from = s.pos.clone();
    play(w, 4, c => { c.move = [0, 1]; }); const d = s.pos.distanceTo(from); assert.ok(Math.abs(d - want) < 0.1 && !!s.contact, `${stowed ? 'stowed' : 'out'}: ${d} m, wanted ${want}`); }
});

test('a 25 m drop onto the forest floor lands at 22 m/s, a stagger, and the legs still work', () => {
  const { w, s } = pilotAt(0, FLOOR + 25, 0), ev = []; play(w, 3, null, () => ev.push(...drainEvents(w)));
  const hit = ev.find(e => e.type === 'impact'); assert.ok(Math.abs(hit.speed - Math.sqrt(2 * G * 25)) < 0.3, `${hit.speed} m/s`); assert.equal(hit.tier, 'stagger'); assert.ok(!s.fr.legs);
});

test('a tap jump looking level off the forest floor leaves the ground as high as GRAV.jumpUp of its push says, and one from a walk keeps the walk', () => {
  const tap = PUSH_MIN * GRAV.jump / PUSH_MAX, lift = tap * GRAV.jumpUp, side = tap * Math.sqrt(1 - GRAV.jumpUp * GRAV.jumpUp);
  let { w, s } = pilotAt(0, FLOOR, 0); play(w, 0.5); let top = -Infinity;
  play(w, 3, (c, i) => { if (i === 0) c.push = { dir: [0, 0, -1], power: 0 }; }, () => { top = Math.max(top, s.pos.y); }); assert.ok(Math.abs(top - FLOOR - lift * lift / (2 * G)) < 0.1 * lift * lift / (2 * G), `rose ${top - FLOOR} m`);
  ({ w, s } = pilotAt(0, FLOOR, 0)); play(w, 0.5); play(w, 1, c => { c.move = [0, 1]; }); const walk = s.vel.clone(); assert.ok(Math.abs(walk.length() - GRAV.walk) < 1e-6 && walk.z < 0, 'walking along the look');
  play(w, 1 / 60, c => { c.move = [0, 1]; c.push = { dir: [0, 0, -1], power: 0 }; });
  assert.ok(Math.abs(s.vel.z - (walk.z - side)) < 1e-6, `along the ground ${s.vel.z} m/s`); assert.ok(Math.abs(s.vel.y - (lift - G * STEP)) < 1e-6, `up ${s.vel.y} m/s`);
});

test('holding grab beside a trunk holds a pilot on it against gravity, and letting go drops them', () => {
  const t = forest().stars.find(st => st.part === 'trunk'), { w, s } = pilotAt(t.max.x + R + 0.3, FLOOR + 30, t.c.z);
  play(w, 5, c => { c.grab = true; }); assert.ok(s.grab && Math.abs(s.pos.y - (FLOOR + 30)) < 0.2, `at ${s.pos.y - FLOOR} m up`);
  play(w, 2); assert.ok(s.pos.y < FLOOR + 20, `still ${s.pos.y - FLOOR} m up`);
});

test('the trim jets steer a fall and cannot hold a pilot up', () => {
  const { w, s } = pilotAt(0, FLOOR + 40, 0);
  play(w, 2, c => { c.aim = [0, 1, 0]; c.q = [Math.SQRT1_2, 0, 0, Math.SQRT1_2]; c.move = [0, 1]; });
  assert.ok(s.trim === 0 && s.vel.y < -10 && s.vel.y > -G * 2, `falling at ${s.vel.y} m/s with ${s.trim} of the trim left`);
});

test('a forest duel between two bots runs 60 s with every number finite and nobody under the ground, and replays to the same hash', () => {
  const duel = () => run(forest({ seats: undefined, pilots: 0 }), 60), w = duel();
  for (const s of w.soldiers) { for (const v of [s.pos, s.vel, s.spin]) assert.ok(v.toArray().every(Number.isFinite), `soldier ${s.id}`); assert.ok(s.pos.y >= FLOOR - 1e-6 && Math.abs(s.pos.x) <= HX && Math.abs(s.pos.z) <= H); }
  assert.equal(stateHash(w), stateHash(duel()));
  const team = run(forest({ battle: 'tdm', seats: undefined, pilots: 0 }), 20); for (const s of team.soldiers) assert.ok(s.pos.toArray().every(Number.isFinite) && s.pos.y >= FLOOR - 1e-6);
});

// a rope and a held body do not go together, with gravity or without (line.js: a hold lets the rope go), so a pilot who takes a body on a rope falls with it
const finite = s => [s.pos, s.vel, s.spin].every(v => v.toArray().every(Number.isFinite));
const pairFalls = (freeze, name) => test(name, () => {
  const { w, s } = pilotAt(0, FLOOR + 30, 0), o = w.soldiers.find(x => x !== s); o.pos.set(0, FLOOR + 30, -1.2); o.vel.set(0, 0, 0); o.grab = false; o.contact = null; if (freeze) o.full = true;
  rope(s, V3(0, FLOOR + 50, 0), 20); const grab = c => { c.grab = true; c.line = 1; };
  play(w, 1, grab); assert.equal(s.hold, o, 'held'); assert.equal(s.line, null, 'a hold lets the rope go');
  for (const b of [s, o]) assert.ok(Math.abs(b.vel.y + G * 1) < 0.05 * G && Math.hypot(b.vel.x, b.vel.z) < 0.5, `falling at ${b.vel.toArray()}: g for a second, and nothing gained`);
  const hand = o.pos.clone().add(s.holdS.p).distanceTo(s.pos.clone().add(s.holdS.c)); assert.ok(Math.abs(hand - HOLD.arm) < 0.01, `the hand ${hand} m from the shoulders`);
  let low = Infinity; play(w, 5, grab, () => { low = Math.min(low, s.pos.y, o.pos.y); assert.ok(finite(s) && finite(o)); });
  assert.ok(low >= FLOOR - 1e-6, `lowest ${low - FLOOR} m over the ground`); assert.ok(s.vel.length() < 0.01 && o.pos.y < FLOOR + 3 && s.pos.y < FLOOR + 3, 'both are down and still');
});
pairFalls(true, 'a pilot on a rope who takes hold of a frozen body lets the rope go, and the pair falls together at g and lands on the ground');
pairFalls(false, 'two suits in a clinch fall together at g and land on the ground, with every number finite');

test('a pilot falling at 43 m/s who presses Push on the tick the feet first touch the ground still lands: the legs freeze and no push leaves the ground', () => {
  const V = (GRAV.hurtLegs + GRAV.hurtFull) / 2; // (a landing that freezes the legs)
  for (const k of [0, 1]) { const { w, s } = pilotAt(0, FLOOR + 6, 0); s.vel.set(0, -V, 0); let at = -1, i = 0; const ev = [];
    // the tick the feet touch: found by a fall with no keys, then pressed on it (k 0) and on the one after (k 1)
    const probe = pilotAt(0, FLOOR + 6, 0); probe.s.vel.set(0, -V, 0); while (!probe.s.contact && i < 60) { play(probe.w, STEP); i++; } at = i + k;
    for (let t = 0; t < 40; t++) { play(w, STEP, c => { if (t === at) c.push = { dir: [0, 1, 0], power: 1 }; }); ev.push(...drainEvents(w)); }
    assert.ok(ev.some(e => e.type === 'impact' && e.tier === 'legs'), `push ${k} ticks after the touch: ${ev.map(e => e.type).join(' ')}`); assert.ok(s.fr.legs && !ev.some(e => e.type === 'push')); }
});
