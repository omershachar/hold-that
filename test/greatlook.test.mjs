// The Great Tree as the page sees it (src/client/greatlook.js, roomedge.js): its cloud by the height of the eye, the end of the world round its land, and the way to it
import test from 'node:test'; import assert from 'node:assert/strict';
import { CLOUD, cloudAt, roomEnds, onMapOf } from '../src/client/greatlook.js'; import { RIM, rimAt, sideGap, edgeGap, rimWay } from '../src/client/roomedge.js';
import { GREAT, OPEN, HX, HY, playScene, pastCity } from '../src/sim/index.js'; import { fly, FLY } from '../src/client/ghost.js'; import { pingPlaces, makeGround, makeField, routeTo } from '../src/client/pingway.js';

const at = h => cloudAt(GREAT.floor + h), gap = (x, z) => sideGap({ x, z }, OPEN.size, GREAT), city = playScene('sharedcity');
test('what is under the cloud is changed for what is over it only where all is white, and a fall at sixty metres a second has whole white pictures between the two', () => {
  for (const d of [0.01, 1, 5]) for (const e of [-d, d]) assert.equal(at(CLOUD.swap + e).white, 1); assert.equal(at(CLOUD.swap - 0.01).above, false); assert.equal(at(CLOUD.swap).above, true);
  let was = 0; for (let h = 100; h < 230; h += 0.25) { const { white } = at(h); assert.ok(Math.abs(white - was) < 0.05, `at ${h} m`); was = white; } assert.ok((CLOUD.white[1] - CLOUD.white[0]) / 60 > 4 / 20);
});
test('from the highest roof of the city one sees no cloud round oneself', () => { const roof = Math.max(...city.stars.filter(s => s.part !== 'land' && !pastCity(s)).map(s => s.max.y)) - GREAT.floor; assert.ok(roof > 100 && at(roof + 3).white === 0, `${roof} m`); });
test('where the land joins the city there is no end of the world, and round the land there is', () => {
  for (let x = HX - 90; x < GREAT.tree.at[0] + 50; x += 3) assert.equal(rimAt(gap(x, GREAT.tree.at[1])).dusk, 0, `at ${x}`);
  for (const [x, z] of [[GREAT.x[1] - 1, 0], [560, GREAT.z[0] + 1], [560, GREAT.z[1] - 1], [HX - 1, 300], [1 - HX, 0]]) { assert.equal(rimAt(gap(x, z)).rock, true, `${x}, ${z}`); } assert.ok(gap(GREAT.x[1] + 5, 0) < 0 && gap(HX + 5, 300) < 0);
  let was = gap(HX - 60, GREAT.z[1] - 10); for (let x = HX - 60; x < HX + 60; x += 0.5) { const g = gap(x, GREAT.z[1] - 10); assert.ok(Math.abs(g - was) <= 0.51); was = g; }
});
test('in the city, far from the land, the end of the world is as near as without it, and without it nothing is changed', () => {
  for (const [x, z] of [[-400, 20], [0, 400], [-300, -410], [390, 300]]) assert.equal(gap(x, z), sideGap({ x, z }, OPEN.size)); assert.equal(edgeGap({ x: 0, y: 0, z: 0 }, { size: 100, floor: -20 }), 20); assert.equal(rimWay({ x: 410, z: 0 }, OPEN.size)[0], Math.exp(-6 / 22));
});
test('the evening sun stands off the side one is nearest to', () => { const way = (x, z) => { const [a, b] = rimWay({ x, z }, OPEN.size, GREAT), l = Math.hypot(a, b); return [a / l, b / l]; }; assert.ok(way(690, 0)[0] > 0.95); assert.ok(way(560, -150)[1] < -0.95); assert.ok(way(560, 125)[1] > 0.95); assert.ok(way(-410, 0)[0] < -0.95); });
test('there is no grid of a ceiling over the city or the tree until one is under the top of the sky', () => { const room = { size: OPEN.size, floor: OPEN.floor, great: GREAT }; assert.ok(edgeGap({ x: 0, y: HY - 1, z: 0 }, room) > 200); assert.equal(edgeGap({ x: 560, y: GREAT.top - 3, z: 0 }, room), 3); });
test('a view and a ghost may go over the land to its sides and up to its sky, and nowhere else farther than before', () => { const c = roomEnds({ x: 0, z: 300 }), l = roomEnds({ x: 500, z: 0 }); assert.deepEqual([c.lo[0], c.hi[0], c.lo[1]], [-HX, HX, -HY]); assert.deepEqual([l.hi[0], l.lo[2], l.hi[2], l.hi[1]], [GREAT.x[1], ...GREAT.z, GREAT.top]); });
test('a ghost who stands still beside the land stays where he is, and flying he is never moved by more than he flies', () => {
  const look = { r: [1, 0, 0], u: [0, 1, 0], f: [0, 0, -1] }, go = (p, keys, n) => { const G = { p: [...p], v: [0, 0, 0], t: 0 }; for (let i = 0; i < n; i++) { const was = [...G.p]; fly(G, look, keys, true, 1 / 60, roomEnds({ x: G.p[0], z: G.p[2] }, FLY.out)); assert.ok(Math.hypot(...G.p.map((v, k) => v - was[k])) <= FLY.fast / 60 + 1e-6, `${was} to ${G.p}`); } return G.p; };
  for (const p of [[HX + 1, 0, 300], [500, 0, GREAT.z[1] + 1], [500, 0, GREAT.z[1] + FLY.out], [HX + FLY.out, 0, 300], [HX + FLY.out, 0, GREAT.z[0] - FLY.out]]) assert.deepEqual(go(p, [0, 0, 0], 2), p);
  for (const keys of [[1, 0, 0], [-1, 0, 0], [0, 0, 1], [0, 0, -1], [1, 0, 1], [1, 0, -1], [-1, 0, 1], [-1, 0, -1]]) for (const p of [[300, 0, 300], [300, 0, 0], [600, 0, 100], [600, 0, -150], [HX + 20, 0, 200]]) go(p, keys, 500);
});
test('on the city map one who is up in the tree is at its east side', () => { const p = onMapOf({ x: 560, y: 300, z: -12 }); assert.ok(p.x < HX && p.y <= HY && p.z === -12); });
test('the phone shows the way to the Great Tree from the city and from its land, and the way back, only where there is one', () => {
  const P = pingPlaces(city).find(p => p.id === 'great'), G = makeGround(city), F = makeField(G, P.at); F.go(); const me = city.pilots[0].soldier.pos.clone(); assert.ok(!P.there({ pos: me }));
  let p = me, n = 0; while (!P.there({ pos: p }) && n++ < 60) { const L = routeTo(F, P, p, true); assert.ok(L && L.length > 1); p = L[L.length - 1].clone(); if (L.length > 2 && p.x < HX) p = L[L.length - 2].clone().lerp(p, 0.9); } assert.ok(P.there({ pos: P.sign[0] })); assert.ok(n < 60, `at ${p.toArray()}`);
  const car = { id: 'x', at: [me] }, B = makeField(G, car.at); B.go(); const L = routeTo(B, car, P.sign[0], true); assert.ok(L && L[0].x > HX && L[1].x < HX); const w = { ...city, great: false }; assert.ok(!pingPlaces(w).some(p => p.id === 'great'));
});
