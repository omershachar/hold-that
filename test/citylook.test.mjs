// What the rooms with a street are drawn with (src/client/citylook.js): which rooms they are, and in the Playground a bare warm wall for every place to run, kick or climb and windows on nothing but the towers.
import test from 'node:test'; import assert from 'node:assert/strict';
import { createWorld, PLAY, CITY, mulberry } from '../src/sim/index.js'; import { cityRoom } from '../src/client/citylook.js'; import { soldierLook } from '../src/client/kitlook.js'; import { CASES } from '../src/sandbox/cases.js';

const drawn = map => { const w = createWorld({ battle: 'duel', map, seed: 11 }), skin = cityRoom(map).skins(mulberry(5)); return w.stars.map(s => ({ s, k: skin(s) })); };
const F = PLAY.floor, up = s => s.max.y - F;

test('the City and the Playground are the rooms drawn with a street, each at its own size', () => {
  assert.deepEqual(['city', 'playground'].map(m => [cityRoom(m).size, cityRoom(m).floor]), [[CITY.size, CITY.floor], [PLAY.size, PLAY.floor]]); for (const m of ['steel', 'forest', 'lab', 'toString', undefined]) assert.equal(cityRoom(m), null, m);
});
test('in the Playground the long wall, the two walls of the alley and the house with the ledges are bare, each its own colour, and only towers have windows', () => {
  const l = drawn('playground'), bare = l.filter(({ k }) => k.look === 'bare'); assert.equal(bare.length, 4); assert.equal(new Set(bare.map(({ k }) => k.col.join())).size, 3);
  const at = (x, z) => bare.find(({ s }) => x > s.min.x && x < s.max.x && z > s.min.z && z < s.max.z), W = PLAY.street.x[0] - 1, A = (PLAY.alley.x[0] + PLAY.alley.x[1]) / 2; assert.ok(at(W, PLAY.street.z[0] - 9)); assert.equal(at(A, PLAY.alley.z[0] - 1).k, at(A, PLAY.alley.z[1] + 1).k); assert.ok(at(PLAY.climb.x[0] + 1, PLAY.climb.z - 9));
  for (const { s, k } of l) if (k.look === 'glass' || k.look === 'stone') assert.equal(s.part, 'tower');
});
test('no top in the Playground is left open: a wall with no roof over it has its own', () => {
  const l = drawn('playground'); for (const { s, k } of l) if (!k.top) assert.ok(l.some(({ s: r }) => r !== s && Math.abs(r.min.y - s.max.y) < 0.01 && r.min.x <= s.min.x && r.max.x >= s.max.x && r.min.z <= s.min.z && r.max.z >= s.max.z), `a ${s.part} ${up(s)} m up`);
});
test('the two parts of a tower have one skin, and the towers beside each other on the street have two', () => {
  const t = drawn('playground').filter(({ s }) => s.part === 'tower'), left = t.filter(({ s }) => s.min.x === -PLAY.size / 2 && s.min.y - F < 0.1).sort((a, b) => a.s.c.z - b.s.c.z); assert.equal(left.length, PLAY.left.length);
  left.forEach(({ s, k }, i) => { assert.ok(!i || left[i - 1].k !== k); assert.ok(t.filter(q => q.s.c.z === s.c.z && q.s.min.x === s.min.x).every(q => q.k === k)); });
});
test('the Playground draws the regular soldier, with gravity and without, and its two moments follow the chase in the list with nobody else in them', () => {
  for (const g of [14, 0]) assert.equal(soldierLook('playground', g, false, 'kit'), 'body'); assert.deepEqual(CASES.slice(0, 3).map(c => c.id), ['chase', 'play-ground', 'play-space']);
  for (const c of CASES.slice(1, 3)) { const w = c.scene.world; assert.deepEqual([w.map, w.arms, w.lines, w.crouch, w.freeHands, w.roll, w.reelRope, w.wallMoves], ['playground', 'all', 'endless', true, true, true, undefined, undefined]); assert.equal(w.gravity, c.id === 'play-space' ? 0 : undefined); }
});
