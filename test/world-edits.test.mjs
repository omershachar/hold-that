// The sandbox's ops that change a room's boxes (sim/sandbox.js box, dig, fell): off unless somebody sends one, recorded and replayed as every op, refused online.
import { test, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { createWorld, setCommand, emptyCommand, sanitizeSbx, drainEvents, step, stateHash, playScene, sandboxReset, SCENE, SBX } from '../src/sim/index.js';
import { gridOf, gridOfList, near } from '../src/sim/grid.js';

const ops = (w, list) => { drainEvents(w); setCommand(w, 0, { ...emptyCommand(), sbx: list }); step(w); return drainEvents(w).filter(e => e.type === 'sbx'); };
const idle = (w, s) => { for (let i = 0; i < s * 60; i++) { setCommand(w, 0, emptyCommand()); step(w); } };
let made = []; afterEach(() => { for (const w of made) sandboxReset(w); made = []; });
const keep = w => { made.push(w); return w; };
// the deepwood with nobody in it but the seat: its boxes as the seed lays them, the giants where they stand
const wood = (more = {}) => keep(createWorld({ battle: 'duel', map: 'deepwood', seats: [0], sandbox: true, ...more }));
const inBox = (b, x, z) => x > b.min.x && x < b.max.x && z > b.min.z && z < b.max.z;
const topAt = (w, x, z) => w.stars.reduce((m, b) => b.part === 'ground' && inBox(b, x, z) ? Math.max(m, b.max.y) : m, -Infinity);
// a trunk standing alone near (x, z), on dry ground, nothing but its own boughs within d
const trunkNear = (w, x, z) => w.stars.filter(b => b.part === 'trunk' && !b.felled).sort((a, b) => Math.hypot(a.c.x - x, a.c.z - z) - Math.hypot(b.c.x - x, b.c.z - z))[0];
// every box the grid gives for a rectangle that really meets it, against the full loop over the list
function sameAsLoop(w, rects) {
  const g = gridOf(w), out = []; for (const [ax, az, bx, bz] of rects) {
    const meets = b => b.max.x >= ax && b.min.x <= bx && b.max.z >= az && b.min.z <= bz;
    const got = Array.from(near(g, ax, az, bx, bz, out)).filter(k => meets(w.stars[k])), all = w.stars.filter(meets).map(b => b.i);
    assert.deepEqual(got, all, `rect ${[ax, az, bx, bz]}`);
  }
}

test('box, dig and fell are sanitized to clean ops, the same again when sanitized twice, and nothing malformed is let through', () => {
  const clean = l => sanitizeSbx(l), B = SBX.box, D = SBX.dig;
  assert.deepEqual(clean({ op: 'box', at: [1, 2, 3], r: 1e9 }), [{ op: 'box', at: [1, 2, 3], r: B.r }]);
  assert.deepEqual(clean({ op: 'box', add: [0, 1e9, 0, 0, 2, 1e9], part: 'house' }), [{ op: 'box', add: [0, SBX.far, 0, B.size[0], 2, B.size[1]], part: 'rock' }]);
  assert.deepEqual(clean({ op: 'box', add: [0, 0, 0, 2, 2, 2], part: 'log', at: [1, 1, 1], r: 3 }), [{ op: 'box', add: [0, 0, 0, 2, 2, 2], part: 'log' }], 'one or the other: a box put in');
  assert.deepEqual(clean({ op: 'dig', at: [5, 0, 5], r: 99, depth: 0 }), [{ op: 'dig', at: [5, 0, 5], r: D.r[1], depth: D.depth[0], steps: 3 }]);
  assert.deepEqual(clean({ op: 'dig', at: [5, 0, 5], r: 6, depth: 8, steps: 2 }), [{ op: 'dig', at: [5, 0, 5], r: 6, depth: 8, steps: 2 }]);
  assert.deepEqual(clean({ op: 'fell', at: [1, 0, 1], dir: [0.2, -3] }), [{ op: 'fell', at: [1, 0, 1], dir: [0.2, -3] }]);
  for (const o of [{ op: 'box' }, { op: 'box', at: [1, 2], r: 1 }, { op: 'box', at: [1, 2, 3] }, { op: 'box', add: [1, 2, 3, 4, 5] }, { op: 'box', add: [1, 2, 3, 4, 5, NaN] },
    { op: 'dig', at: [1, 2, 3], r: 4 }, { op: 'dig', r: 4, depth: 2 }, { op: 'fell', at: [1, 2, 3] }, { op: 'fell', at: [1, 2, 3], dir: [0, 0] }, { op: 'fell', at: [1, 2, 3], dir: [1] }]) assert.equal(clean(o), null, JSON.stringify(o));
  for (const o of [{ op: 'box', at: [1, 2, 3], r: 4 }, { op: 'box', add: [1, 2, 3, 4, 5, 6], part: 'wall' }, { op: 'dig', at: [1, 2, 3], r: 4, depth: 2, steps: 5 }, { op: 'fell', at: [1, 2, 3], dir: [1, 0] }]) { const a = clean(o); assert.deepEqual(clean(a), a); }
});

// stateHash every 120 ticks and at the end, 960 ticks past each scene's own start, as the game stepped them before these ops existed (recorded on the code without them; taken again on 2026-12-26, on d769a4f, when they came to the features branch)
const BEFORE = {
  deepwood: ['0fa94200 46f3dd30 13a194a0 4ab9cfd0 82dfa0c0 ceb47ef0 86d66060 beb81b90', 'cea777a8'],
  'deepwood-hunt': ['5d545035 7a325de9 eb576eb0 14ed3ea5 8050997f 9a52f3c6 af8eeee2 bb3df199', '16eb8caf'],
  'forest-hunt': ['9f5aee1c be4e8d50 9bd1684e 30cadf47 d214d4ef b8392013 fd2ec900 1634bcb4', '3995f1e7'],
  'steel-watch': ['b7539f87 90401c38 1bb08f6d 00c49377 c447f83f fa33cf7e c37fe5e9 94443361', 'a7323ccf'],
};
const run = (id, log = []) => { const s = SCENE[id], h = []; const w = keep(playScene(s, log, { tick: s.tick + 960, each: x => { if (x.tick % 120 === 0) h.push(stateHash(x)); } })); return { w, h: h.join(' '), end: stateHash(w) }; };

test('with no box, dig or fell sent, the deepwood (calm, and its hunt), the forest\'s hunt and a public room step 960 ticks exactly as before them', () => {
  for (const id of Object.keys(BEFORE)) { const { w, h, end } = run(id); assert.equal(h, BEFORE[id][0], id); assert.equal(end, BEFORE[id][1], id); assert.equal(w.edits, undefined); assert.equal(w.dig, undefined); }
});

test('the same ops sent where they find nothing to change are refused and change nothing: every hash as before', () => {
  for (const id of ['deepwood-hunt', 'steel-watch']) {
    const s = SCENE[id], sbx = [{ op: 'box', at: [0, 900, 0], r: 2 }, { op: 'fell', at: [0, 900, 0], dir: [1, 0] }, { op: 'dig', at: [0, 0, 0], r: 4, depth: 4 }];
    if (id !== 'steel-watch') sbx.pop(); else sbx.splice(1, 1); // (the deepwood has ground everywhere: a dig there always digs. The steel room has none to dig)
    const { w, h, end } = run(id, [{ t: s.tick + 5, p: 0, sbx }]); assert.equal(h, BEFORE[id][0], id); assert.equal(end, BEFORE[id][1], id); assert.equal(w.edits, undefined);
  }
});

test('box: every box the ball meets is taken out, a trunk with its boughs, the ground never; the grid answers as the full loop does, and nothing is built again', () => {
  const w = wood(), t = trunkNear(w, 0, 0), boughs = w.stars.filter(b => b.part === 'bough' && b.min.x <= t.max.x + 0.5 && b.max.x >= t.min.x - 0.5 && b.min.z <= t.max.z + 0.5 && b.max.z >= t.min.z - 0.5);
  const g0 = gridOf(w), n = w.stars.length, groundBefore = w.stars.filter(b => b.part === 'ground').length, y = t.min.y + 2;
  const [e] = ops(w, [{ op: 'box', at: [t.c.x, y, t.c.z], r: 1 }]); assert.ok(e.ok, e.why); assert.ok(e.n >= 1 + boughs.length, `${e.n}`);
  assert.equal(t.part, 'gone'); for (const b of boughs) assert.equal(b.part, 'gone'); assert.ok(t.max.y < -900, 'sunk far under the room');
  assert.equal(w.stars.filter(b => b.part === 'ground').length, groundBefore, 'the ground stays'); assert.equal(w.stars.length, n); assert.equal(gridOf(w), g0, 'the same grid');
  assert.ok(!w.cover.includes(t), 'no longer cover'); assert.equal(w.edits.length, 1); assert.equal(w.edits[0].kind, 'box');
  sameAsLoop(w, [[t.c.x - 20, t.c.z - 20, t.c.x + 20, t.c.z + 20], [t.c.x - 3, t.c.z - 3, t.c.x + 3, t.c.z + 3]]);
  assert.equal(ops(w, [{ op: 'box', at: [t.c.x, y, t.c.z], r: 0.5 }])[0].ok, false, 'nothing left there');
});

test('box add: a box put in is filed in the grid as one built again would be, it holds a body up, and the world\'s hash says so', () => {
  const w = wood(), s = w.soldiers[0], x = s.pos.x + 30, z = s.pos.z, gy = w.groundAt(x, z), g0 = gridOf(w), h0 = stateHash(w);
  const [e] = ops(w, [{ op: 'box', add: [x, gy + 3, z, 6, 6, 6], part: 'rock' }]); assert.ok(e.ok); const st = w.stars[e.add];
  assert.equal(st.i, w.stars.length - 1); assert.equal(st.part, 'rock'); assert.equal(gridOf(w), g0, 'filed in place, not built again'); assert.equal(g0.n, w.stars.length);
  // the incremental grid answers exactly as a grid built fresh over the same boxes
  const fresh = gridOfList(w.stars.slice()), out1 = [], out2 = [];
  for (let k = 0; k < 60; k++) { const ax = x - 40 + k * 1.37, az = z - 9; assert.deepEqual(Array.from(near(g0, ax, az, ax + 12, az + 18, out1)), Array.from(near(fresh, ax, az, ax + 12, az + 18, out2)), `at ${ax}`); }
  sameAsLoop(w, [[x - 5, z - 5, x + 5, z + 5], [x + 2.9, z - 1, x + 3.1, z + 1]]);
  ops(w, [{ op: 'set', id: s.id, at: [x, gy + 12, z] }]); idle(w, 3); assert.ok(Math.abs(s.pos.y - (gy + 6) - 0.75) < 0.6, `stands on it at ${s.pos.y - gy - 6} m over its top`);
  assert.notEqual(stateHash(w), h0);
});

test('dig: a stepped pit, the ground height read through it to the top of its boxes, the deepest in the middle, what stood there gone with it', () => {
  const w = wood(), s = w.soldiers[0], x = s.pos.x + 40, z = s.pos.z + 2, r = 12, depth = 8, g0 = w.groundAt(x, z), C = SBX.dig.cell;
  const [e] = ops(w, [{ op: 'box', add: [x + 1, g0 + 1, z + 1, 2, 2, 2] }, { op: 'dig', at: [x, 0, z], r, depth, steps: 4 }]).slice(-1); assert.ok(e.ok, e.why); assert.ok(e.columns > 20 && e.boxes > 4, JSON.stringify(e));
  const stood = w.stars[w.stars.findIndex(b => b.part === 'gone' && Math.abs(b.c.x - (x + 1)) < 1e-9)]; assert.ok(stood, 'the box laid on it went with the ground');
  // every column centre round the pit: the height read is the top of the ground's boxes, and lower inside the pit than it was
  let lower = 0, deepest = Infinity; for (let i = Math.floor((x - r - 8) / C); i <= Math.floor((x + r + 8) / C); i++) for (let j = Math.floor((z - r - 8) / C); j <= Math.floor((z + r + 8) / C); j++) {
    const cx = (i + 0.5) * C, cz = (j + 0.5) * C, y = w.groundAt(cx, cz); assert.equal(y, topAt(w, cx, cz), `column ${i}, ${j}`); if (Math.hypot(cx - x, cz - z) >= r) continue; if (y < g0) lower++; deepest = Math.min(deepest, y); }
  assert.ok(lower >= 20, `${lower} columns lower`); assert.ok(Math.abs(deepest - (g0 - depth)) < 1e-9, `the middle ${g0 - deepest} m down`);
  assert.equal(w.groundAt(x + r + 12, z), topAt(w, x + r + 12, z), 'outside, the room\'s own'); assert.equal(w.edits.at(-1).kind, 'dig');
  // a body dropped over the middle comes down to the pit's floor
  ops(w, [{ op: 'set', id: s.id, at: [x, g0 + 6, z] }]); idle(w, 3); assert.ok(s.pos.y < g0, `at ${s.pos.y - g0} m from the old ground`);
  sameAsLoop(w, [[x - r, z - r, x + r, z + r]]);
  // a river's bed is never dug
  const bed = w.stars.find(b => b.part === 'bed' && b.max.x - b.min.x >= 16 && b.max.z - b.min.z >= 16), bx = (bed.min.x + bed.max.x) / 2 + 0.3, bz = (bed.min.z + bed.max.z) / 2 + 0.3, by = bed.max.y;
  ops(w, [{ op: 'dig', at: [bx, 0, bz], r: 2, depth: 4 }]); assert.equal(bed.part, 'bed'); assert.equal(bed.max.y, by);
});

test(`dig: a world holds at most ${SBX.dig.pits} pits, and one more is refused with the first left as they are`, () => {
  const w = wood(), s = w.soldiers[0], D = SBX.dig, at = k => [s.pos.x + 20 + (k % 30) * 12, 0, s.pos.z + 20 + Math.floor(k / 30) * 12];
  for (let k = 0; k < D.pits; k += SBX.most) { const l = []; for (let q = k; q < Math.min(D.pits, k + SBX.most); q++) l.push({ op: 'dig', at: at(q), r: 3, depth: 2 }); assert.ok(ops(w, l).every(e => e.ok)); }
  const pits = () => w.edits.filter(e => e.kind === 'dig').length, first = w.groundAt(at(0)[0], at(0)[2]); assert.equal(pits(), D.pits);
  const [e] = ops(w, [{ op: 'dig', at: at(D.pits + 3), r: 4, depth: 4 }]); assert.equal(e.ok, false); assert.match(e.why, /No more pits/); assert.equal(pits(), D.pits);
  assert.equal(w.groundAt(at(0)[0], at(0)[2]), first);
});

test('fell: the trunk nearest the point falls the way it is sent and lands as a log, in a calm room and in one with no giant at all; with none near it is refused', () => {
  for (const more of [{}, { giants: false }]) {
    const w = wood(more); if (!more.giants) ops(w, [{ op: 'rule', key: 'GIANT.fury', value: 0 }]);
    const t = trunkNear(w, 0, 0), [e] = ops(w, [{ op: 'fell', at: [t.c.x + 1, t.min.y + 2, t.c.z], dir: [0.1, -1] }]);
    assert.ok(e.ok, e.why); assert.equal(e.star, t.i); assert.deepEqual(e.dir, [0, -1]); assert.equal(w.felled.length, 1); assert.equal(w.felled[0].by, -1);
    idle(w, 6); assert.equal(w.felled[0].landed, true, JSON.stringify(more)); assert.equal(t.part, 'log'); assert.ok(t.max.z - t.min.z > t.max.x - t.min.x, 'lying along z');
    assert.equal(ops(w, [{ op: 'fell', at: [t.c.x + 1, t.min.y + 2, t.c.z], dir: [1, 0] }])[0].ok, false, 'felled already');
    assert.equal(ops(w, [{ op: 'fell', at: [0, 0, 990], dir: [1, 0] }])[0].ok, false, 'no trunk there');
  }
});

test('box, dig and fell are recorded with the scene and replay to the same world, and only a world of your own takes them', () => {
  const s = SCENE['deepwood-hunt'], a = keep(playScene(s, [], { tick: s.tick + 1 })), me = a.soldiers[0], t = trunkNear(a, me.pos.x, me.pos.z), gy = a.groundAt(me.pos.x + 30, me.pos.z);
  const sbx = [{ op: 'box', add: [me.pos.x + 30, gy + 2, me.pos.z, 4, 4, 4] }, { op: 'dig', at: [me.pos.x - 30, 0, me.pos.z], r: 8, depth: 6 }, { op: 'fell', at: [t.c.x, t.min.y + 2, t.c.z], dir: [1, 0] }, { op: 'box', at: [t.c.x + 30, t.min.y + 1, t.c.z], r: 4 }];
  const log = [{ t: s.tick + 2, p: 0, sbx }], one = run('deepwood-hunt', log), two = run('deepwood-hunt', log);
  assert.equal(one.h, two.h); assert.equal(one.end, two.end); assert.ok(one.w.edits.length >= 2); assert.notEqual(one.end, BEFORE['deepwood-hunt'][1]);
  const online = keep(createWorld({ battle: 'duel', map: 'deepwood', seats: [0] })); drainEvents(online); setCommand(online, 0, { ...emptyCommand(), sbx }); step(online);
  const evs = drainEvents(online); assert.ok(evs.some(e => e.type === 'deny')); assert.ok(!evs.some(e => e.type === 'sbx')); assert.equal(online.edits, undefined); assert.equal(online.felled, undefined);
});
