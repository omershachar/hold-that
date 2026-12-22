// The wilds: a big generated room with gravity and a walled town (wilds.js), and the grid every room's boxes are found by (grid.js).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createWorld, step, setCommand, emptyCommand, stateHash, bind, drainEvents, nearestSurface, rayEnv, sweepEnv, blockingStar, nearestStar, los, pickAnchor, mulberry,
  MAPS, DEV_MAPS, DEFAULT_MAP, WILDS, GRID, GRAV, GIANT, EYE, STEP, R, H, HX, HY, V3 } from '../src/sim/index.js';
import { run } from './helpers.mjs';

const wilds = (o = {}) => createWorld({ giants: true, map: 'wilds', battle: 'duel', seats: [0], seed: 7, ...o });
const boxes = w => w.stars.map(st => [st.min.toArray(), st.max.toArray(), st.part]);
const flat = (st, x, z) => Math.hypot(Math.max(st.min.x - x, 0, x - st.max.x), Math.max(st.min.z - z, 0, z - st.max.z));
// a pilot on a course of its own: ropes on and off, the look turning, walking, now and then a jump and a cut
const course = (w, i) => { const c = emptyCommand(); c.line = i % 240 < 150 ? 1 : i % 240 < 200 ? -1 : 0; c.aim = [Math.sin(i / 90), 0.5, -Math.cos(i / 90)]; c.move = [0.3, 1]; c.grab = i % 300 > 260; c.tuck = i % 500 > 480; c.slash = i % 70 === 0; if (i % 400 === 100) c.push = { dir: [0, 1, 0], power: 1 }; setCommand(w, 0, c); };
// in the wilds the course aims each rope at the top of the nearest tall thing 15 to 40 m off (a house, a tower, the wall, a tree), holds it two seconds and falls one
const TALL = ['building', 'tower', 'wall', 'trunk', 'roof'];
const climb = (w, i) => { const s = w.pilots[0].soldier, c = emptyCommand(), k = i % 180; if (k === 0) { const eye = s.pos.clone().addScaledVector(s.up, EYE);
    const to = w.stars.filter(st => TALL.includes(st.part) && st.max.y > s.pos.y + 4).map(st => V3(Math.max(st.min.x, Math.min(eye.x, st.max.x)), st.max.y - 0.5, Math.max(st.min.z, Math.min(eye.z, st.max.z)))).filter(p => { const d = p.distanceTo(eye); return d > 15 && d < 40; }).sort((a, b) => a.distanceTo(eye) - b.distanceTo(eye))[0];
    s.climbAim = to ? to.sub(eye).normalize().toArray() : [0, 1, 0]; }
  c.aim = s.climbAim || [0, 1, 0]; c.line = k < 120 ? 1 : 0; c.move = [0, 1]; c.tuck = k === 175; setCommand(w, 0, c); };
const withGrid = (off, fn) => { GRID.off = off; try { return fn(); } finally { GRID.off = false; } };

test('the wilds are a dev room with gravity, 1000 m square and 160 m tall, that holds a duel and a team battle and nothing else', () => {
  assert.equal(Object.hasOwn(MAPS, 'wilds'), false); assert.ok(DEV_MAPS.wilds);
  for (const battle of ['duel', 'tdm']) { const w = wilds({ battle }); assert.equal(w.map, 'wilds'); assert.equal(w.gravity, GRAV.g); assert.deepEqual([HX * 2, HY * 2, H * 2], [1000, 160, 1000]); }
  for (const battle of [0, 'ctf', 'survival']) assert.equal(createWorld({ giants: true, map: 'wilds', battle, pilots: 0 }).map, DEFAULT_MAP);
});

test('the same seed makes the same wilds and another seed another', () => {
  assert.deepEqual(boxes(wilds()), boxes(wilds({ battle: 'tdm', seats: [] })));
  assert.notDeepEqual(boxes(wilds()), boxes(wilds({ seed: 8 })));
});

test('the wilds are a few thousand boxes at most, each named for what it is and inside the room', () => {
  for (const seed of [1, 7, 99]) { const w = wilds({ seed });
    assert.ok(w.stars.length > 1000 && w.stars.length < 4000, `${w.stars.length} boxes`);
    for (const st of w.stars) { assert.ok(WILDS.parts.includes(st.part) || st.part === 'giant', st.part);
      assert.ok(st.min.x >= -HX - 1e-9 && st.max.x <= HX + 1e-9 && st.min.z >= -H - 1e-9 && st.max.z <= H + 1e-9 && st.min.y >= -HY - 1e-9 && st.max.y < HY, `${st.part} ${st.min.toArray()} ${st.max.toArray()}`); }
    for (const part of WILDS.parts) assert.ok(w.stars.some(st => st.part === part), `no ${part}`);
    // the ground covers the room's floor: no hole down to it anywhere
    const area = w.stars.filter(st => st.part === 'ground' || st.part === 'bed').reduce((a, st) => a + (st.max.x - st.min.x) * (st.max.z - st.min.z), 0); assert.equal(area, 1e6);
  }
});

test('every suit starts standing on the ground, clear of every box, in the town square or outside its gate', () => {
  for (const battle of ['duel', 'tdm']) { const w = wilds({ battle, seats: [0, 1] }); bind(w); const t = w.town;
    for (const s of w.soldiers) {
      for (const st of w.stars) { const d = Math.hypot(Math.max(st.min.x - s.pos.x, 0, s.pos.x - st.max.x), Math.max(st.min.y - s.pos.y, 0, s.pos.y - st.max.y), Math.max(st.min.z - s.pos.z, 0, s.pos.z - st.max.z)); assert.ok(d >= R - 1e-6, `soldier ${s.id} is in a ${st.part}`); }
      const down = rayEnv(s.pos, V3(0, -1, 0)); assert.ok(down < R + 0.1, `soldier ${s.id} is ${down} m over the ground`);
      const inSquare = s.pos.x > t.square[0] && s.pos.x < t.square[2] && s.pos.z > t.square[1] && s.pos.z < t.square[3], outside = Math.hypot(s.pos.x - t.x, s.pos.z - t.z) > t.r;
      assert.ok(s.army.side === 0 ? inSquare : outside, `soldier ${s.id} of side ${s.army.side} at ${s.pos.toArray()}`);
    }
    run(w, 1); for (const s of w.soldiers) assert.ok(s.pos.y > w.town.ground, 'still on the ground a second later');
  }
});

test('the town is walled: its gate is open from the start outside it to the square, and the wall stands between the square and the forest everywhere else', () => {
  const w = wilds(); bind(w); const t = w.town, y = t.ground + R + EYE, mid = V3(t.x, y, t.z);
  assert.ok(los(V3(w.starts[1][0], y, w.starts[1][2]), mid), 'through the gate');
  for (const [dx, dz] of [[1, 0], [-1, 0], [0.7, 0.7], [-0.7, -0.7]]) assert.equal(los(V3(t.x + dx * (t.r + 20), y, t.z + dz * (t.r + 20)), mid), false, `over the wall at ${dx}, ${dz}`);
  const walls = w.stars.filter(st => st.part === 'wall'); assert.ok(Math.max(...walls.map(st => st.max.y)) - t.ground === WILDS.town.wall[1]);
  const towers = w.stars.filter(st => st.part === 'tower'); assert.equal(towers.length, 2); for (const [, , top] of t.towers) assert.ok(top >= 40 && top <= 60, `a tower ${top} m tall`);
  for (const st of w.stars.filter(st => st.part === 'building')) assert.ok(st.max.y - t.ground >= 8 && st.max.y - t.ground <= 24);
});

test('sixteen giants of three sizes stand on the ground outside the wall, in the clearings and out in the open, with no tree near any', () => {
  const w = wilds(), t = w.town, trunks = w.stars.filter(st => st.part === 'trunk');
  assert.equal(w.giants.length, 16); assert.deepEqual([0, 1, 2].map(k => w.giants.some(g => g.size === k)), [true, true, true]);
  for (const g of w.giants) {
    assert.ok(Math.hypot(g.pos.x - t.x, g.pos.z - t.z) > t.r + 20, 'outside the wall');
    assert.ok(Math.abs(g.boxes[0].min.y - g.pos.y) < 1e-9); assert.ok(rayEnv(V3(g.pos.x + GIANT.legs[0] * g.sc, g.pos.y + 1, g.pos.z + GIANT.legs[0] * g.sc), V3(0, -1, 0)) <= 1 + 1e-9, 'its feet are on the ground');
    assert.ok(trunks.every(st => flat(st, g.pos.x, g.pos.z) > 15), 'no tree within 15 m');
    for (const p of w.starts) assert.ok(Math.hypot(p[0] - g.pos.x, p[2] - g.pos.z) > GIANT.clear);
  }
});

test('a rope fired from the town square at a roof catches on that roof', () => {
  const w = wilds(); bind(w); const s = w.pilots[0].soldier, eye = s.pos.clone().addScaledVector(s.up, EYE);
  // the nearest roof with a side in sight: aim a hand's breadth inside its nearest point
  const roof = w.stars.filter(st => st.part === 'roof').map(st => { const p = V3(Math.max(st.min.x, Math.min(eye.x, st.max.x)), Math.max(st.min.y, Math.min(eye.y, st.max.y)), Math.max(st.min.z, Math.min(eye.z, st.max.z))).lerp(st.c, 0.02);
    return { st, p, d: p.distanceTo(eye) }; }).filter(({ p, d }) => d < 40 && Math.abs(rayEnv(eye, p.clone().sub(eye).normalize()) - d) < 0.1).sort((a, b) => a.d - b.d)[0]; assert.ok(roof, 'a roof in sight of the square');
  const aim = roof.p.clone().sub(eye).normalize().toArray();
  run(w, 0.2, () => { const c = emptyCommand(); c.aim = aim; c.line = 1; setCommand(w, 0, c); });
  const l = s.line; assert.ok(l, 'the rope caught'); assert.ok(flat(roof.st, l.at.x, l.at.z) < 0.01 && l.at.y >= roof.st.min.y - 0.01 && l.at.y <= roof.st.max.y + 0.01, `on the roof: ${l.at.toArray()}`);
  assert.ok(s.pos.y > w.town.ground + R + 0.5, 'and it lifts the pilot');
});

// boxes 16 m square with their faces on the grid's cell edges (GRID.cell), and gaps of one cell, for a room of the steel cube's size
const edgeStars = () => { const out = []; for (let i = -3; i < 3; i++) for (let j = -3; j < 3; j++) { if ((i + j) % 2) continue; const c = V3(i * 16 + 8, (i - j) * 4, j * 16 + 8), h = V3(8, 8, 8); out.push({ i: out.length, c, h, min: c.clone().sub(h), max: c.clone().add(h) }); } return out; };
const AXES = [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]];
test('the grid answers every question about the boxes exactly as asking every box does: in every kind of room, on cell edges, along the axes, for rays of no length and sweeps wider than a cell', () => {
  const least = GRID.least, rooms = [[{ map: 'wilds' }], [{ map: 'forest' }], [{ map: 'sphere' }], [{ map: 'steel', battle: 'tdm' }], [{ map: 'deep', battle: 0, team: 4 }], [{ map: 'steel', battle: 'tdm' }, 'forced'], [{ map: 'steel', battle: 'tdm' }, 'edges']];
  try { for (const [o, how] of rooms) {
    GRID.least = how ? 0 : least; // (forced: the grid even for the steel cube's 17 stars, which would ask them all)
    const w = createWorld({ battle: 'duel', seats: [0], seed: 7, ...o }); bind(w); if (how === 'edges') { w.stars = edgeStars(); w.cover = w.stars; }
    const s = w.pilots[0].soldier, rnd = mulberry(1234), n = V3(), stars = w.stars, room = [HX, HY, H];
    const ask = (p, d, r, maxT) => { const a = nearestSurface(p, n, r); s.pos.copy(p); s.aim.copy(d); const pick = pickAnchor(s, w, 3), b = blockingStar(p, d, maxT);
      return [rayEnv(p, d), sweepEnv(p, d, r), a.d, a.kind, a.star, n.toArray(), b && b.star, b && b.t, pick && pick.star, pick && pick.at.toArray(), los(p, V3(p.x + d.x * maxT, p.y + d.y * maxT, p.z + d.z * maxT)), los(p, p), blockingStar(p, d, 0), nearestStar(p), nearestStar(p, x => x.c.y > p.y)]; };
    for (let k = 0; k < 400; k++) {
      // a third of the points anywhere, a third within a few metres of a box (where contact and ties are decided), a third on the 4 m lattice, which holds every cell edge
      const st = stars[Math.floor(rnd() * stars.length)], q = k % 3;
      const p = q === 0 ? V3(...room.map(h => (rnd() * 2 - 1) * h * 0.98)) : q === 1 ? st.c.clone().add(V3(...[st.h.x, st.h.y, st.h.z].map(h => (rnd() * 2 - 1) * (h + 3)))) : V3(...room.map(h => Math.round((rnd() * 2 - 1) * h * 0.9 / 4) * 4));
      const d = k % 4 === 0 ? V3(...AXES[(k >> 2) % 6]) : V3(rnd() * 2 - 1, rnd() * 2 - 1, rnd() * 2 - 1).normalize(), r = [0, 0.3, R, 3, 16, 20][k % 6], maxT = k % 10 === 0 ? 0 : 5 + rnd() * 200;
      assert.deepEqual(ask(p, d, r, maxT), withGrid(true, () => ask(p, d, r, maxT)), `${o.map}${how ? ' ' + how : ''} query ${k}`);
    }
  } } finally { GRID.least = least; }
});

test('the wilds have no gates: a body flying at the end wall where a gate would be is stopped by the wall', () => {
  const w = wilds(); bind(w); const s = w.pilots[0].soldier;
  for (const sg of [1, -1]) {
    s.pos.set(0, 0, sg * (H - 6)); s.vel.set(0, 0, sg * 20); s.grab = false; s.contact = null; s.line = s.line2 = null;
    assert.ok(Math.abs(rayEnv(V3(0, 0, sg * (H - 6)), V3(0, 0, sg)) - 6) < 1e-9, 'a ray meets the wall');
    let far = 0; run(w, 1, () => { far = Math.max(far, s.pos.z * sg); }); assert.ok(far <= H - R + 1e-6, `${far} m along z, the wall is at ${H}`);
  }
});

test('a minute of falling and swinging in the wilds replays to the same hash, and to the same hash with the grid off', () => {
  const minute = off => withGrid(off, () => { const w = wilds(); let lines = 0; run(w, 60, (w, i) => { climb(w, i); for (const e of drainEvents(w)) if (e.type === 'line') lines++; }); return { w, lines }; });
  const a = minute(false), b = minute(false), c = minute(true), s = a.w.pilots[0].soldier;
  assert.ok(a.lines > 5, `${a.lines} ropes caught`); assert.ok([s.pos, s.vel].every(v => v.toArray().every(Number.isFinite)) && s.pos.y > WILDS.floor);
  assert.equal(stateHash(a.w), stateHash(b.w)); assert.equal(stateHash(a.w), stateHash(c.w));
});

test('the forest replays to the hashes it had before the grid, with its giants standing still, and to the same hash with the grid off while they walk', () => {
  // the hashes at 7f643a7, main without the grid: one pilot on the course with the bot asleep, 40 s, then two forest bots for a minute (seed 7's pilot hash retaken when GRAV.breakG went from 120 to 600: its course broke a rope at 120;
  // all three retaken when the giants began to hunt, and the hash took in where they are, and again for the softer landings and the jump that rises; the bots' one for the graded strike and normal swords, and again when a bite short of deciding stopped freezing arms; the pilot's two when GRAV.miss went from 1 to 0.3: its course misses ropes and presses again sooner)
  const got = [], fury = GIANT.fury; GIANT.fury = 0; // (calm giants, GIANT.fury 0: a mad one's arms are longer and it is another world. test/giants.test.mjs holds fury 0 to the old hashes too)
  try { for (const seed of [7, 11]) { const w = createWorld({ giants: true, map: 'forest', battle: 'duel', seats: [0], seed }); for (const s of w.soldiers) if (s.pilot == null) s.dormant = true; for (const g of w.giants) g.still = true; run(w, 40, course); got.push(stateHash(w)); }
  // (a change to the bots' rules changes the last one, and so it should)
  got.push(stateHash(run(createWorld({ giants: true, map: 'forest', battle: 'duel', pilots: 0, seed: 7 }), 60))); } finally { GIANT.fury = fury; }
  assert.deepEqual(got, ['320ff99a', 'f035ed86', '555c8043']); // (taken again when the one sword became a 1 m blade 0.75 m from the shoulder and its swing went wide, 110 degrees: 49e12eac, 8f500915, 82dfd704; the roll went the same day) (the bots' bdc24027 before they timed their press on the release's curve, lookTicks) (the pilot's d81b1fb0 and 61c059c8 before the swing turned about the shoulder on one animated curve) (61e4719e before the blade was 1.2 m from a hand 0.75 m out, 1.95 1.95 for 2.5, and the swing wound up) (569bb7a0 before the blade was 1.2 m from a hand 0.75 m out, 1.95 1.95 for 2.5, and the swing wound up) (49e12eac before the blade was 1.2 m from a hand 0.75 m out, 1.95 1.95 for 2.5, and the swing wound up) (the bots' one retaken when the swing became one, the fast one (d0aa3180 before); all three retaken for one sword everywhere: the forest's own was two long swords with a shaped swing; the bots' one again when they began to reel, dash, shape their cuts to how they come in and chain them; again when a shaped swing began to cut ropes as it sweeps them; all three retaken when the swing under gravity became the snappy one: a wind-up, a sweep fastest across the look, forward a chop; all three retaken when the swing grew long under gravity; the bots' one retaken when they began to land on the brake and roll late, and again when the duel's bots began to refill on a perch and to steer their passes closer; all three when walking began to gather speed as a velocity and the move keys began to reel)
  const walking = off => withGrid(off, () => stateHash(run(createWorld({ map: 'forest', battle: 'hunt', pilots: 0, seed: 7 }), 30))); assert.equal(walking(false), walking(true));
});

test('a 4 v 4 of bots in the wilds flies on its ropes for a minute with every number finite and nobody inside a box, and replays to the same hash', () => {
  for (const seed of [1, 2, 3, 7]) {
    const minute = () => { const w = createWorld({ giants: true, map: 'wilds', battle: 'tdm', team: 4, pilots: 0, seed }), n = V3(); let ropes = 0, air = 0, closest = Infinity;
      run(w, 60, w => { bind(w); for (const e of drainEvents(w)) if (e.type === 'line') ropes++; for (const s of w.soldiers) { assert.ok([s.pos, s.vel].every(v => v.toArray().every(Number.isFinite)), `soldier ${s.id}`); closest = Math.min(closest, nearestSurface(s.pos, n, R).d); if (!s.contact) air++; } });
      return { w, ropes, air: air * STEP / w.soldiers.length, closest }; };
    const a = minute(), b = minute();
    assert.ok(a.closest > R - 0.45, `seed ${seed}: a body ${a.closest} m from a surface`); /* (a flight at 45 m/s grazing a corner, or a giant's box moving onto a body, is up to 0.4 m in for a tick or two before it is pushed out: seen once the bots fly the town, bigmaps.js) */ assert.ok(a.ropes >= 40, `seed ${seed}: ${a.ropes} ropes`); assert.ok(a.air >= 3, `seed ${seed}: ${a.air} s in the air a bot`);
    assert.equal(stateHash(a.w), stateHash(b.w), `seed ${seed}`);
  }
});
