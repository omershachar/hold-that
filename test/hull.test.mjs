// The Hull: the top of a ship in open space. A round room that holds box pieces (the ship) and octahedral stars (bigger than the Sphere's, in more sizes).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createWorld, step, setCommand, emptyCommand, drainEvents, stateHash, bind, rayEnv, hullLayout, HULL, MAPS, GATE_Z, GATE_R, PUSH_MAX, GRENADE, LINE, R, V3 } from '../src/sim/index.js';
import { createMirror, worldConfig } from '../src/net/protocol.js';
import { sphereLayout, MINOR_STAR } from '../src/sim/battles.js';

const H = 90, GLASS = 99;
// how far p is outside a star or a piece: under 0 is inside it (an octahedron by its faces' planes, which has the right sign)
const outside = (p, st) => st.s ? (Math.abs(p.x - st.c.x) + Math.abs(p.y - st.c.y) + Math.abs(p.z - st.c.z) - st.s) / Math.sqrt(3) : Math.max(Math.abs(p.x - st.c.x) - st.h.x, Math.abs(p.y - st.c.y) - st.h.y, Math.abs(p.z - st.c.z) - st.h.z);
const buried = w => w.soldiers.filter(s => !s.dormant && w.stars.some(st => outside(s.pos, st) < 0));
// one pilot alone in the hull's room, everyone else asleep outside it
function alone(o = {}) {
  const w = createWorld({ battle: 'tdm', seats: [0], map: 'hull', seed: 3, ...o }); bind(w); for (const army of w.armies) army.inert = true; const a = w.pilots[0].soldier;
  for (const s of w.soldiers) { s.grab = false; s.contact = null; s.vel.set(0, 0, 0); s.shieldT = -9; if (s !== a) { s.dormant = true; s.pos.set(500, 500, 500); } }
  return { w, a };
}
const cmd = (w, c) => setCommand(w, 0, { ...emptyCommand(), trim: false, autoCatch: true, q: [0, 0, 0, 1], aim: [0, 0, -1], ...c });
const bots = (o, ticks) => { const w = createWorld({ pilots: 0, map: 'hull', ...o }); for (let i = 0; i < ticks && !w.result; i++) step(w); return w; };

test('the hull is offered, and makes a world with the ship\'s pieces and stars in at least five sizes, the largest bigger than any of the Sphere\'s', () => {
  assert.equal(MAPS.hull, 'The Hull'); const w = createWorld({ battle: 'tdm', pilots: 0, map: 'hull', seed: 1 }); assert.equal(w.map, 'hull'); assert.equal(w.round, true); assert.equal(w.gravity, 0);
  const pieces = w.stars.filter(st => !st.s), stars = w.stars.filter(st => st.s), sizes = new Set(stars.map(st => st.s));
  assert.ok(pieces.length >= 12 && pieces.length <= 20, `${pieces.length} pieces`); assert.ok(pieces.every(p => typeof p.part === 'string')); assert.deepEqual([...new Set(pieces.map(p => p.part))].sort(), ['bridge', 'cargo', 'deck', 'fin', 'hull', 'keel', 'turret']);
  assert.ok(sizes.size >= 5, `${sizes.size} sizes`);
  const sphereMost = Math.max(...['hive', 'training', 'duel', 'forward', 'wall', 'arena', 'balanced'].flatMap(k => sphereLayout(k, 1).map(e => e[3])));
  assert.ok(Math.max(...sizes) > sphereMost, `${Math.max(...sizes)} against ${sphereMost}`); assert.ok(stars.filter(st => st.s > sphereMost - 1).length >= 5, 'several very large ones'); assert.ok(stars.some(st => st.s < MINOR_STAR), 'and handholds');
  const cover = l => l.filter(e => e[3] >= MINOR_STAR).reduce((n, e) => n + e[3] * e[3], 0); assert.ok(cover(hullLayout().stars) > cover(sphereLayout('balanced', 1)), 'more cover than the Sphere\'s standard field');
  assert.ok(w.stars.every((st, i) => st.i === i)); assert.equal(w.stars[0].s, Math.max(...sizes), 'the biggest star is first'); assert.ok(w.cover.some(st => st.part === 'bridge') && !w.cover.some(st => HULL.deck.includes(st.part)), 'an army holds what stands on the deck, not the deck');
});

test('the hull is the same from either gate: every star and piece has its twin half a turn about the upright axis', () => {
  const { stars, pieces } = hullLayout(), key = e => e.map(v => (Math.round(v * 1000) / 1000 || 0)).join(',');
  for (const list of [stars, pieces]) { const have = new Set(list.map(key)); assert.equal(have.size, list.length, 'no two the same'); for (const e of list) assert.ok(have.has(key([-e[0], e[1], -e[2], ...e.slice(3)])), `${e}`); }
});

test('the hull\'s layout fits its room: nothing through the glass or over a gate, no star in a piece, and no slot between pieces a body could wedge in', () => {
  const w = createWorld({ battle: 'tdm', pilots: 0, map: 'hull', seed: 1 }), pieces = w.stars.filter(st => !st.s), stars = w.stars.filter(st => st.s), wide = 2 * R + 0.5;
  for (const st of stars) { assert.ok(st.c.length() + st.s < GLASS, `star ${st.i} in the glass`); assert.ok(Math.abs(st.c.z) + st.s < H - wide, `star ${st.i} at a hub`); if (Math.hypot(st.c.x, st.c.y) - st.s < GATE_R + wide) assert.ok(Math.abs(st.c.z) + st.s <= H - 6, `star ${st.i} over a gate`); }
  for (const p of pieces) { assert.ok(Math.hypot(p.max.x, p.min.y, p.max.z) < GLASS && Math.abs(p.c.z) + p.h.z < H - 20, `${p.part} in its room`);
    for (const st of stars) { const gx = Math.max(Math.abs(st.c.x - p.c.x) - p.h.x, 0), gy = Math.max(Math.abs(st.c.y - p.c.y) - p.h.y, 0), gz = Math.max(Math.abs(st.c.z - p.c.z) - p.h.z, 0); assert.ok((gx + gy + gz - st.s) / Math.sqrt(3) > wide, `star ${st.i} and the ${p.part} ${p.i}`); }
    for (const q of pieces) if (q.i > p.i) { const g = [0, 1, 2].map(a => Math.abs(p.c.getComponent(a) - q.c.getComponent(a)) - p.h.getComponent(a) - q.h.getComponent(a)), gap = Math.max(...g); assert.ok(gap <= 1e-9 || gap >= wide || g.filter(v => v > 1e-9).length > 1, `${p.part} ${p.i} and ${q.part} ${q.i}: ${gap}`); } }
  for (const a of stars) for (const b of stars) if (b.i > a.i) { const gap = (Math.abs(a.c.x - b.c.x) + Math.abs(a.c.y - b.c.y) + Math.abs(a.c.z - b.c.z) - a.s - b.s) / Math.sqrt(3); assert.ok(gap > wide, `stars ${a.i} and ${b.i}: ${gap.toFixed(2)}`); }
});

test('no start on the hull is inside anything, whatever the battle', () => {
  for (const o of [{ battle: 'tdm', team: 12 }, { battle: 0 }, { battle: 3 }, { battle: 'duel' }, { battle: 'ctf' }, { battle: 'survival' }, { battle: 'versus' }, { battle: 'train' }]) for (const seed of [1, 2]) {
    const w = createWorld({ ...o, seats: [0, 1], map: 'hull', seed }); assert.equal(w.map, 'hull', `${o.battle} is played there`); assert.deepEqual(buried(w).map(s => s.id), [], `${o.battle}`); }
});

test('the line between the hull\'s gates is not a clear shot', () => {
  const w = createWorld({ battle: 'tdm', pilots: 0, map: 'hull', seed: 1 }); bind(w); assert.equal(GATE_Z[0], H);
  const t = rayEnv(V3(0, 0, H - 0.5), V3(0, 0, -1)); assert.ok(t < H, `stopped after ${t.toFixed(1)} m`); assert.ok(rayEnv(V3(0, 0, -H + 0.5), V3(0, 0, 1)) < H);
  assert.ok(2 * H / PUSH_MAX >= 12, 'a crossing takes 12 s at a full push');
});

test('a body pushed at the hull lands on it, crawls along it and pushes off it', () => {
  const { w, a } = alone(); a.pos.set(12, -4, 0); a.vel.set(0, -4, 0);
  for (let i = 0; i < 180 && !a.contact; i++) { cmd(w, { aim: [0, -1, 0] }); step(w); }
  assert.ok(a.contact && a.contact.star && a.contact.star.part === 'hull', 'on the hull'); const onDeck = () => a.pos.y > -10 + R - 0.05 && a.pos.y < -10 + R + 0.6; assert.ok(onDeck(), `standing at ${a.pos.y.toFixed(2)}`);
  for (let i = 0; i < 30; i++) { cmd(w, {}); step(w); } assert.ok(a.vel.length() < 0.5 && a.contact, 'held');
  const from = a.pos.clone(); for (let i = 0; i < 90; i++) { cmd(w, { move: [0, 1] }); step(w); assert.ok(a.contact, 'still on it'); }
  assert.ok(a.pos.distanceTo(from) > 1, `crawled ${a.pos.distanceTo(from).toFixed(2)} m`); assert.ok(onDeck(), 'along the deck');
  cmd(w, { aim: [0, 1, 0], push: { dir: [0, 1, 0], power: 1, kick: false } }); step(w); for (let i = 0; i < 30; i++) { cmd(w, { aim: [0, 1, 0] }); step(w); }
  assert.ok(a.vel.y > 5, `off at ${a.vel.y.toFixed(1)} m/s`); assert.equal(a.contact, null); assert.deepEqual(buried(w), []);
});

test('a body flying at a tower on the hull from any side stops at its face and never ends inside it', () => {
  for (const [x, y, z] of [[20, -1, 0], [-20, -1, 0], [0, -1, 30], [0, 30, 0], [9, 3, 11]]) { const { w, a } = alone(); a.pos.set(x, y, z); a.vel.set(-x, -1 - y, -z).setLength(12);
    for (let i = 0; i < 240; i++) { cmd(w, { autoCatch: false }); step(w); assert.deepEqual(buried(w), [], `from ${[x, y, z]} at tick ${i}`); } }
});

test('a rope catches on the hull and on a star above it', () => {
  const { w, a } = alone(); a.pos.set(12, 2, 0); cmd(w, { aim: [0, -1, 0], line: 1 }); step(w);
  assert.ok(a.line, 'a rope on the hull'); assert.ok(Math.abs(a.line.at.y + 10) < 0.01 && !a.line.body, `at ${a.line.at.y}`); assert.ok(a.line.r <= LINE.range);
  const b = alone(), big = b.w.stars.find(st => st.s === 9 && st.c.x === 24); b.a.pos.set(24, 14, -4); cmd(b.w, { aim: [0, 0, 1], line: 1 }); step(b.w);
  assert.ok(b.a.line, 'a rope on a star'); assert.ok(Math.abs(outside(b.a.line.at, big)) < 0.01, 'on its face');
});

test('a grenade bounces off the hull', () => {
  const { w, a } = alone({ arms: 'grenadier' }); a.pos.set(12, 0, 0); for (let k = 0; k < 2 && a.hand !== 'grenade'; k++) { cmd(w, { aim: [0, -1, 0], swap: true }); step(w); } assert.equal(a.hand, 'grenade');
  cmd(w, { aim: [0, -1, 0], fire: true }); step(w); const g = w.grenades[0]; assert.ok(g, 'thrown'); let b = null; drainEvents(w);
  for (let i = 0; i < 90 && !b; i++) { cmd(w, { aim: [0, -1, 0] }); step(w); b = drainEvents(w).find(e => e.type === 'bounce'); }
  assert.ok(b, 'it bounced'); assert.ok(Math.abs(b.at[1] - (-10 + GRENADE.size)) < 0.05, `at ${b.at[1]}`); assert.ok(g.vel.y > 0, 'and comes back up');
});

test('twelve a side fight on the hull on three seeds: each ends inside its time with freezes on both sides and no suit ever inside a piece or a star', () => {
  for (const seed of [5, 6, 7]) { const w = createWorld({ battle: 'tdm', pilots: 0, map: 'hull', seed, team: 12 }); assert.equal(w.soldiers.length, 24);
    while (!w.result && w.time < w.timeLimit) { step(w); if (w.tick % 20 === 0) assert.deepEqual(buried(w).map(s => s.id), [], `seed ${seed} tick ${w.tick}`); }
    assert.ok(w.result, `seed ${seed} ended`); assert.ok(w.time < w.timeLimit, `in ${w.time.toFixed(0)} s`); assert.ok(w.score[0] > 0 && w.score[1] > 0, `seed ${seed}: ${w.score}`); }
});

test('a duel on the hull ends, and a drill of full armies there is still fought after a minute with nobody inside anything', () => {
  const d = bots({ battle: 'duel', seed: 4 }, 60 * 480); assert.equal(d.map, 'hull'); assert.ok(d.result, 'the duel ended'); assert.deepEqual(buried(d), []);
  const w = bots({ battle: 0, seed: 9 }, 3600); assert.equal(w.soldiers.length, 80); assert.deepEqual(buried(w).map(s => s.id), []); assert.ok(w.soldiers.some(s => Object.values(s.fr).some(Boolean)), 'shots landed');
});

test('a battle on the hull replays to the same hash from its seed, and a mirror made from its config has the same stars and pieces', () => {
  const go = () => stateHash(bots({ battle: 'tdm', seed: 8, team: 8 }, 900)); assert.equal(go(), go());
  const w = createWorld({ battle: 'ctf', seats: [0, 1], map: 'hull', seed: 2 }), m = createMirror(JSON.parse(JSON.stringify(worldConfig(w)))), flat = x => x.stars.map(st => [st.c.x, st.c.y, st.c.z, st.s || 0, st.h.x, st.h.y, st.h.z, st.part || '', !!st.minor]);
  assert.equal(m.map, 'hull'); assert.deepEqual(flat(m), flat(w)); assert.equal(m.cover.length, w.cover.length);
});

test('the Sphere, the Steel Cube and the Deep hash after 600 ticks exactly as they did before the hull', () => {
  // (the two drills and the Sphere's fight taken again when weapons came loose (loose.js) and a frozen bot to stay out 60 s (BOT_RESPAWN.out): they were e35eb0a6, ffc8aeea and ad1d4e8b. The Sphere's drill was taken again when a shot stopped by tucked legs came to shove their holder, it was 3aa63283. taken again when every shot came to kick the body it hits, constants.SHOT: the Sphere's and the Steel Cube's drills and fights and the Deep's fight were 0c3848f9, 2eca0216, 2da91cec, 0936b41a, ce3fbe93. The two drills taken again when frozen arms stopped being an Out and took the weapons instead, combat.freezePart: they were 3cb8c45c and 6dc1c999. The Sphere's drill and fight and the Deep's fight taken again when an octahedral star came to be held by its edges (physics.js: edgeGlue, #3): they were 87c70aad, dd0fc42d and 380dd4b6; the Steel Cube's drill when a crawl came to stop driving into a body it touches (physics.js crawlTouch): it was e86b377b. The Sphere's drill and fight taken again when a frozen suit's turn came to be capped (SPIN.frozen) and a frozen bot to stay out 20 s (BOT_RESPAWN.out): they were 1265d612 and 2a07a4fb)
  for (const [o, want] of [[{ battle: 0, seed: 11, map: 'sphere' }, 'fc0362c5'], [{ battle: 0, seed: 11, map: 'steel' }, '59f83be1'], [{ battle: 'tdm', team: 6, seed: 5, map: 'sphere' }, '8e417e09'], [{ battle: 'tdm', team: 6, seed: 5, map: 'steel' }, '4d13f60f'], [{ battle: 'tdm', team: 6, seed: 5, map: 'deep' }, '6e4643fd']]) { // (six a side: the team fight's size when these were taken) (Taken again when a thrown blade came to weigh 5 kg, BLADE.mass: it was 07d8e7c8)
    const w = createWorld({ ...o, pilots: 0 }); for (let i = 0; i < 600; i++) step(w); assert.equal(stateHash(w), want, `${o.map} ${o.battle}`); }
});
