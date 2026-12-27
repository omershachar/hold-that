// The Playground (src/sim/playground.js): the loop with a place for every move. What it is made of, that every fall in it has a way on, and that it is one room with gravity and without.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createWorld, step, setCommand, emptyCommand, bind, mulberry, GRAV, HX, HY, R, MAPS, DEV_MAPS } from '../src/sim/index.js';
import { PLAY, playgroundLayout } from '../src/sim/playground.js';

const SEEDS = [1, 7, 99], F = PLAY.floor, S = PLAY.street, A = PLAY.alley, C = PLAY.climb, stop = id => PLAY.stops.find(s => s.id === id).at;
const boxesOf = seed => playgroundLayout(seed).boxes.map(([x, y, z, sx, sy, sz, part]) => ({ x0: x - sx / 2, x1: x + sx / 2, y0: y - sy / 2 - F, y1: y + sy / 2 - F, z0: z - sz / 2, z1: z + sz / 2, part }));
// (heights are over the ground) is there no box in this air; is every metre of this upright face the side of a box
const clear = (B, x0, x1, y0, y1, z0, z1) => !B.some(b => b.x1 > x0 + 1e-6 && b.x0 < x1 - 1e-6 && b.y1 > y0 + 1e-6 && b.y0 < y1 - 1e-6 && b.z1 > z0 + 1e-6 && b.z0 < z1 - 1e-6);
const inside = (B, x, y, z) => B.some(b => x > b.x0 && x < b.x1 && y > b.y0 && y < b.y1 && z > b.z0 && z < b.z1);
const face = (B, high, from, to, at) => { for (let y = 0.5; y < high; y++) for (let u = from + 0.5; u < to; u++) if (!inside(B, ...at(u, y))) return false; return true; };
const away = (b, [x, y, z]) => Math.hypot(Math.max(b.x0 - x, 0, x - b.x1), Math.max(b.y0 + F - y, 0, y - b.y1 - F), Math.max(b.z0 - z, 0, z - b.z1));
const world = (more = {}) => { const w = createWorld({ battle: 'duel', map: 'playground', crouch: true, freeHands: true, roll: true, lines: 'endless', seats: [0], seed: 7, noIntro: true, sandbox: true, ...more }); bind(w); for (let i = 0; i < 5; i++) step(w); const s = w.pilots[0].soldier; for (const o of w.soldiers) if (o !== s) { o.pos.set(-88, F + R, 0); o.puppet = true; } return { w, s }; };
const put = (s, x, y, z) => { s.pos.set(x, y, z); s.vel.set(0, 0, 0); s.contact = null; s.grab = false; s.crawl = null; };
const tick = (w, more = {}) => { setCommand(w, 0, { ...emptyCommand(), ...more }); step(w); };

test('the playground is made from its seed alone, stands inside its room, and no battle offers it', () => {
  assert.deepEqual(playgroundLayout(3).boxes, playgroundLayout(3).boxes); assert.notDeepEqual(playgroundLayout(3).boxes, playgroundLayout(4).boxes); assert.ok(DEV_MAPS.playground && !MAPS.playground);
  const { w, s } = world(); assert.equal(w.map, 'playground'); assert.ok(HX * 2 === PLAY.size && PLAY.size < 260 && HY === -F && HY * 2 === PLAY.tall); assert.ok(Math.hypot(s.pos.x - stop('street')[0], s.pos.z - stop('street')[2]) < 0.5, 'he starts at the first stop');
  assert.notEqual(createWorld({ battle: 'tdm', map: 'playground', seed: 1 }).map, 'playground');
  for (const seed of SEEDS) for (const b of boxesOf(seed)) assert.ok(b.x1 > b.x0 && b.z1 > b.z0 && b.y1 > b.y0 && Math.max(-b.x0, b.x1, -b.z0, b.z1) <= PLAY.size / 2 + 1e-6 && b.y0 > -1e-6 && b.y1 < PLAY.tall, JSON.stringify(b));
});
test('no stop is inside a box, and each has two metres of clear air round it but for what he stands on', () => {
  assert.deepEqual(PLAY.stops.map(s => s.id), ['street', 'wall', 'alley', 'ledges', 'roof', 'drop', 'back']);
  for (const seed of SEEDS) for (const { id, at } of PLAY.stops) { const feet = at[1] - R - F, B = boxesOf(seed); for (const b of B) if (b.y1 > feet + 1e-6) assert.ok(away(b, at) >= 2, id + ' ' + JSON.stringify(b)); assert.ok(feet < 1e-6 || inside(B, at[0], feet - 0.1, at[2]), id + ' has something under it'); }
});
test('the street, the wall, the alley, the ledges and the drop have their sizes, measured on the boxes', () => {
  for (const seed of SEEDS) { const B = boxesOf(seed), W0 = PLAY.wall, up = B.filter(b => b.part === 'tower' && b.y0 > 1 && b.z1 > S.z[0] && b.z0 < S.z[1] && (b.x1 <= S.x[0] || b.x0 >= S.x[1]) && b.x1 < S.x[1] + PLAY.deep + 1);
    assert.ok(S.x[1] - S.x[0] === 14 && S.z[1] - S.z[0] >= 150 && clear(B, ...S.x, 0, 36, ...S.z), 'street'); assert.equal(up.length, PLAY.left.length + PLAY.right.length); for (const b of up) assert.ok(b.y1 + 1 >= 60 && b.y1 + 1 <= 100, 'tower ' + b.y1);
    assert.ok(S.z[0] - W0.end >= 60 && W0.h >= 25 && face(B, W0.h, W0.end, S.z[0], (u, y) => [S.x[0] - 0.1, y, u]) && clear(B, S.x[0], S.x[0] + 14, 0, 36, W0.end, S.z[0]), 'wall');
    assert.ok(A.z[1] - A.z[0] === 5 && A.x[1] - A.x[0] >= 20 && A.h >= 30 && clear(B, ...A.x, 0, 60, ...A.z), 'alley'); for (const z of [A.z[0] - 0.1, A.z[1] + 0.1]) assert.ok(face(B, A.h, ...A.x, (u, y) => [u, y, z]), 'alley wall ' + z);
    const steps = B.filter(b => b.part === 'roof' && b.x1 === C.x[0]).map(b => b.y1); assert.deepEqual([...steps, C.top].map((y, i, a) => Math.round(y - (a[i - 1] || 0))), [6, 6, 6, 7], 'ledges');
    assert.ok(C.top === 25 && inside(B, stop('drop')[0], C.top - 0.1, C.z - 0.1) && clear(B, stop('drop')[0] - 10, stop('drop')[0] + 10, 0, 60, C.z + PLAY.lip[0], C.z + 20), 'drop'); }
});
test('on foot, over the low things, every stop on the ground can be reached from the start', () => {
  const low = Math.max(...PLAY.low.kinds.map(k => k[1])) * PLAY.low.rise, half = PLAY.size / 2 - 1; assert.ok((R - PLAY.low.rise) / R >= GRAV.footing, 'a step is footing');
  for (const seed of SEEDS) { const B = boxesOf(seed).filter(b => b.y0 < 2 * R && b.y1 > low + 1e-6), n = 2 * half + 1, free = (x, z) => Math.abs(x) <= half && Math.abs(z) <= half && !B.some(b => Math.hypot(Math.max(b.x0 - x, 0, x - b.x1), Math.max(b.z0 - z, 0, z - b.z1)) < R - 1e-6);
    const key = (x, z) => (x + half) * n + z + half, seen = new Set(), todo = [[stop('street')[0], stop('street')[2]]]; seen.add(key(...todo[0])); while (todo.length) { const [x, z] = todo.pop(); for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const k = key(x + a, z + b); if (!seen.has(k) && free(x + a, z + b)) { seen.add(k); todo.push([x + a, z + b]); } } }
    for (const { id, at } of PLAY.stops) if (at[1] < F + R + 0.1) assert.ok(seen.has(key(Math.round(at[0]), Math.round(at[2]))), seed + ' ' + id);
    // and no yard is shut: every free metre of the ground is one of them
    for (let x = -half; x <= half; x++) for (let z = -half; z <= half; z++) if (free(x, z)) assert.ok(seen.has(key(x, z)), seed + ' shut in at ' + x + ', ' + z); }
});
test('dropped from anywhere in the air with no key held, a soldier ends standing on something, whole, and can walk on from there', () => {
  const r = mulberry(3), H = PLAY.size / 2 - 2; let fell = 0, high = 0;
  for (let i = 0; i < 200; i++) { const { w, s } = world({ seed: SEEDS[i % 3] }), B = boxesOf(SEEDS[i % 3]); let p; do p = [(r() * 2 - 1) * H, F + 2 + r() * (PLAY.tall - 4), (r() * 2 - 1) * H]; while (B.some(b => away(b, p) < R + 0.1)); put(s, ...p);
    let fast = 0; for (let k = 0; k < 900; k++) { fast = Math.max(fast, s.vel.length()); tick(w); } const at = s.pos.toArray(), where = JSON.stringify([p, at].map(a => a.map(Math.round))); if (p[1] > F + 60) high++;
    assert.ok(s.vel.length() < 0.1, 'still moving ' + where); assert.ok(at[1] - R - F < 0.1 || B.some(b => Math.abs(b.y1 + F + R - at[1]) < 0.6 && away(b, at) < R + 0.1), 'on nothing ' + where);
    if (fast >= GRAV.hurtLegs) fell++; assert.ok(!s.full && !s.fr.legs && !s.fr.arms, 'frozen ' + where);
    let far = 0; for (const [x, z] of [[1, 0], [0, 1], [-1, 0], [0, -1]]) { if (far > 3) break; const o = world({ seed: SEEDS[i % 3] }); put(o.s, ...at); for (let k = 0; k < 60; k++) tick(o.w, { aim: [x, 0, z], move: [0, 1] }); far = Math.max(far, Math.hypot(o.s.pos.x - at[0], o.s.pos.z - at[2])); } assert.ok(far > 3, 'stuck ' + where); }
  assert.ok(fell > 20 && high > 60, fell + ' fast enough to freeze legs elsewhere, ' + high + ' from high up');
});
test('from the drop he runs back to the start over the low things with one key, and is never stopped', () => {
  for (const seed of [...SEEDS, 4, 5, 6]) { const { w, s } = world({ seed }), [X, , Z] = stop('back'); put(s, stop('drop')[0], F + R, C.z + 5); let k = 0, slow = 0; for (; k < 1500; k++) { const x = X - s.pos.x, z = Z - s.pos.z, d = Math.hypot(x, z); if (d < 3) break; tick(w, { aim: [x / d, 0, z / d], move: [0, 1] }); slow = k > 60 && Math.hypot(s.vel.x, s.vel.z) < 2 ? slow + 1 : 0; assert.ok(slow < 15, seed + ' stopped at ' + s.pos.toArray()); } assert.ok(k < 1500, seed + ' got back'); }
});
test('up the wall of ledges with Grab and one key held he comes out on the roof', () => {
  const { w, s } = world(), h = Math.SQRT1_2, z = stop('ledges')[2]; put(s, C.x[0] - R - 0.02, F + R, z); let k = 0; for (; k < 1500 && !(s.pos.y > F + C.top && s.pos.x > C.x[0]); k++) tick(w, { q: [0, -h, 0, h], aim: [1, 0, 0], move: [0, 1], grab: true }); assert.ok(k < 1500, s.pos.toArray().join());
  for (let i = 0; i < 60; i++) tick(w); assert.ok(Math.abs(s.pos.y - F - C.top - R) < 0.05 && s.vel.length() < 0.01, 'standing on it: ' + s.pos.toArray());
});
test('the single edges stand on the way from the last stop to the first, each with 12 m of clear ground to run up and to land on, and nothing over them', () => {
  const E = PLAY.edges; assert.deepEqual(E.h, [0.5, 1, 1.5, 2]); assert.ok(stop('back')[2] > E.z[0] + 1 && stop('back')[2] < E.z[1] - 1, 'in the way of who runs on from the last stop');
  for (const seed of SEEDS) { const B = boxesOf(seed); E.h.forEach((h, i) => { const x = E.x - i * E.apart; assert.equal(B.filter(b => b.x1 === x && b.x0 === x - E.deep && b.z0 === E.z[0] && b.z1 === E.z[1] && b.y0 === 0 && b.y1 === h).length, 1, seed + ' ' + h); assert.ok(clear(B, x, x + 12, 0, 60, ...E.z) && clear(B, x - E.deep - 12, x - E.deep, 0, 60, ...E.z) && clear(B, x - E.deep, x, h, 60, ...E.z), seed + ' round ' + h); }); }
});
test('at a run and at a sprint, with bare hands and one key, he walks up the lowest edge and climbs the other three', () => {
  const E = PLAY.edges, h = Math.SQRT1_2, look = { q: [0, h, 0, h], aim: [-1, 0, 0] }; for (const sprint of [false, true]) for (const z of [stop('back')[2], 119]) E.h.forEach((top, i) => { const { w, s } = world({ moves: 'weight' }), x = E.x - i * E.apart, say = [sprint, z, top].join(); put(s, x + 11, F + R, z); let climbed = false, walked = false, on = false;
    for (let k = 0; k < 240 && s.pos.x > x - E.deep - 5; k++) { tick(w, { ...look, move: [0, 1], sprint }); climbed ||= !!s.ledge; walked ||= !!s.kerb; if (s.contact && Math.abs(s.pos.y - F - R - top) < 0.05) on = true; } assert.ok(on && s.pos.x <= x - E.deep - 5, say + ' got over'); assert.ok(top > 0.5 ? climbed && !walked : walked && !climbed, say + ' in his way'); });
});
test('from the last stop one key at a sprint takes him over all four edges and on past the first stop', () => {
  const { w, s } = world({ moves: 'weight' }), h = Math.SQRT1_2, E = PLAY.edges, tops = new Set(); put(s, ...stop('back')); for (let k = 0; k < 600 && s.pos.x > -120; k++) { tick(w, { q: [0, h, 0, h], aim: [-1, 0, 0], move: [0, 1], sprint: true }); if (s.contact) tops.add(+(s.pos.y - F - R).toFixed(1)); } assert.ok(s.pos.x <= -120, 'at ' + s.pos.x); for (const y of E.h) assert.ok(tops.has(y), 'stood on ' + y);
});
test('the same room is made with no gravity too, and a soldier let go in it stays where he is', () => {
  const { w, s } = world({ gravity: 0 }); assert.ok(w.map === 'playground' && w.gravity === 0); put(s, -88, F + 40, 60); for (let i = 0; i < 120; i++) tick(w); assert.ok(Math.abs(s.pos.y - F - 40) < 0.01 && !s.full);
});
