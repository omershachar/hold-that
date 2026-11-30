// The course: a fixed parkour room with gravity, rings to fly through in order and pads to land on (course.js).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createWorld, step, setCommand, emptyCommand, stateHash, bind, drainEvents, rayEnv, MAPS, DEV_MAPS, COURSE, GRAV, R, V3 } from '../src/sim/index.js';

const make = () => createWorld({ map: 'course', battle: 'duel', seats: [0] });
const boxes = w => w.stars.map(st => [st.min.toArray(), st.max.toArray(), st.part]);
const tick = (w, c = emptyCommand()) => { setCommand(w, 0, c); step(w); return drainEvents(w); };
// put the runner just short of a ring and fly it through, along the ring's face, `off` metres off its middle
const through = (w, k, off = 0, sign = 1) => { const g = w.course.rings[k], s = w.pilots[0].soldier, side = Math.abs(g.n.y) > 0.9 ? V3(1, 0, 0) : V3(0, 1, 0).cross(g.n).normalize();
  s.pos.copy(g.c).addScaledVector(side, off).addScaledVector(g.n, -0.6 * sign); s.vel.copy(g.n).multiplyScalar(40 * sign); s.contact = null; s.grab = false; w.course.last = s.pos.clone(); return tick(w); };

test('the course is a dev room with gravity, run alone: nobody else awake, no score and no clock to end it', () => {
  assert.equal(Object.hasOwn(MAPS, 'course'), false); assert.ok(DEV_MAPS.course);
  const w = make(); assert.equal(w.map, 'course'); assert.equal(w.gravity, GRAV.g); assert.equal(w.giants, null);
  assert.deepEqual(w.soldiers.filter(s => !s.dormant).map(s => s.id), [w.pilots[0].soldier.id]);
  assert.equal(w.def.timeLimit, Infinity); assert.equal(w.def.scoreTo, Infinity);
  const s = w.pilots[0].soldier, p0 = w.course.pads[0]; assert.ok(Math.abs(s.pos.x - p0.c.x) < 1e-9 && Math.abs(s.pos.z - p0.c.z) < 1e-9 && s.pos.y > p0.max.y, 'the runner starts on the start pad');
  for (let i = 0; i < 120; i++) tick(w); assert.ok(s.contact && s.contact.star === p0, 'and stands there'); assert.equal(w.course.t0, -1, 'the clock waits for the runner to leave it');
});

test('the course builds the same every time, about 400 m long, in eight sections each with its ring and its pad', () => {
  const a = make(), b = make(), C = a.course; assert.deepEqual(boxes(a), boxes(b)); assert.deepEqual(C.rings.map(g => [g.c.toArray(), g.n.toArray(), g.r]), b.course.rings.map(g => [g.c.toArray(), g.n.toArray(), g.r]));
  assert.equal(COURSE.sections.length, 8); assert.equal(C.pads.length, 9); assert.ok(C.pads.every(st => st.part === 'pad'));
  for (let k = 0; k < 8; k++) assert.ok(C.rings.some(g => g.section === k), `section ${k} has a ring`);
  assert.equal(C.rings.filter(g => g.section === 7).length, 3, 'the dive is three rings');
  const len = C.pads[0].c.distanceTo(C.pads[8].c); assert.ok(len > 380 && len < 440, `${len} m`);
  // wide at first, tighter later
  for (let i = 1; i < C.rings.length; i++) assert.ok(C.rings[i].r <= C.rings[i - 1].r, `ring ${i}`);
});

test('every ring is in plain sight of where it is flown from: its section\'s pad, or the ring before it', () => {
  const w = make(); bind(w); const C = w.course;
  C.rings.forEach((g, i) => { const first = i === 0 || C.rings[i - 1].section !== g.section, pad = C.pads[g.section];
    const from = first ? V3(Math.max(pad.min.x, Math.min(pad.max.x, g.c.x)), pad.max.y + 2, Math.max(pad.min.z, Math.min(pad.max.z, g.c.z))) : C.rings[i - 1].c.clone();
    const d = g.c.clone().sub(from), len = d.length(); d.divideScalar(len); assert.ok(rayEnv(from, d) >= len - 1e-3, `ring ${i} is hidden from ${from.toArray()}`);
    // nothing solid in the ring's own disc
    for (const st of w.stars) assert.ok(!(g.c.x > st.min.x - 0.5 && g.c.x < st.max.x + 0.5 && g.c.y > st.min.y - 0.5 && g.c.y < st.max.y + 0.5 && g.c.z > st.min.z - 0.5 && g.c.z < st.max.z + 0.5), `ring ${i} in a ${st.part}`); });
});

test('passing the rings in order emits ring for each, and the last one emits course with a split for every section', () => {
  const w = make(), C = w.course, s = w.pilots[0].soldier, seen = [];
  C.t0 = 0; C.impacts = 2; // as if the runner had left the start pad at once and been hurt twice on the way
  for (let i = 0; i < C.rings.length; i++) { for (let k = 0; k < 30; k++) seen.push(...tick(w)); seen.push(...through(w, i, i % 2 ? 1 : -1, i === 4 ? -1 : 1)); }
  const rings = seen.filter(e => e.type === 'ring'), done = seen.filter(e => e.type === 'course');
  assert.deepEqual(rings.map(e => e.index), C.rings.map((g, i) => i)); assert.ok(rings.every(e => e.id === s.id && e.speed > 30 && e.time > 0));
  assert.equal(done.length, 1); assert.equal(done[0].splits.length, 8); assert.equal(done[0].impacts, 2 + seen.filter(e => e.type === 'impact' && e.id === s.id).length, 'and every impact on the way is counted');
  assert.ok(Math.abs(done[0].splits.reduce((a, b) => a + b, 0) - done[0].time) < 1e-9, 'the splits add up to the time');
  assert.ok(Math.abs(done[0].time - rings[rings.length - 1].time) < 1e-12);
});

test('a ring out of order, or flown round instead of through, does not count, and the next stays the next', () => {
  const w = make(), C = w.course; C.t0 = 0;
  assert.deepEqual(through(w, 2).filter(e => e.type === 'ring'), []); assert.equal(C.next, 0);
  assert.deepEqual(through(w, 0, C.rings[0].r + 1).filter(e => e.type === 'ring'), [], 'past its rim'); assert.equal(C.next, 0);
  assert.equal(through(w, 0).filter(e => e.type === 'ring').length, 1); assert.equal(C.next, 1);
  assert.deepEqual(through(w, 0).filter(e => e.type === 'ring'), [], 'the same ring again'); assert.equal(C.next, 1);
});

test('the clock starts as the runner leaves the start pad; takeover puts the runner back on the last pad with a full tank, and the clock runs on', () => {
  const w = make(), C = w.course, s = w.pilots[0].soldier;
  for (let i = 0; i < 20; i++) tick(w); const c = emptyCommand(); c.push = { dir: [0, 1, 0], power: 1 }; tick(w, c); for (let i = 0; i < 10; i++) tick(w);
  assert.ok(C.t0 > 0, 'the clock runs'); for (let i = 0; i < 20; i++) tick(w);
  through(w, 0); assert.equal(C.next, 1); s.gas = 0.5; s.pos.set(30, COURSE.gy + 3, 100); s.vel.set(5, -8, 2);
  const r = emptyCommand(); r.takeover = true; const ev = tick(w, r), back = ev.find(e => e.type === 'coursereset');
  assert.ok(back && back.pad === 1, JSON.stringify(ev.map(e => e.type))); const p1 = C.pads[1];
  assert.ok(Math.abs(s.pos.x - p1.c.x) < 0.2 && Math.abs(s.pos.z - p1.c.z) < 0.2 && s.pos.y > p1.max.y && s.pos.y < p1.max.y + R + 0.2, `on pad 1: ${s.pos.toArray()}`); assert.equal(s.gas, GRAV.gas);
  assert.ok(C.t0 > 0 && C.next === 1 && C.resets === 1);
  // a pad fills the tank: standing on one, an emptied tank is full the next tick
  for (let i = 0; i < 30; i++) tick(w); s.gas = 0; tick(w); assert.equal(s.gas, GRAV.gas);
});

test('a course run replays to the bit, and weightless rooms and the forest hash exactly as before the course', () => {
  const fly = () => { const w = make(); for (let i = 0; i < 600; i++) { const c = emptyCommand(); c.aim = [0, 0.35, -1]; c.line = i % 120 < 40 ? 1 : 0; c.grab = i % 120 > 90; c.takeover = i === 400; tick(w, c); } return w; };
  assert.equal(stateHash(fly()), stateHash(fly()));
  // recorded on origin/main before the course existed (2af3b11)
  const was = [[{ battle: 0, pilots: 0 }, 600, '0a4592e0'], [{ battle: 'duel', pilots: 0, map: 'dojo' }, 600, '6214bb4a'], [{ battle: 'tdm', pilots: 0, map: 'steel' }, 400, '3a1b26d4'], [{ battle: 'duel', pilots: 0, map: 'forest' }, 300, '8c571230']];
  for (const [o, n, h] of was) { const w = createWorld(o); for (let i = 0; i < n; i++) step(w); assert.equal(stateHash(w), h, JSON.stringify(o)); }
});
