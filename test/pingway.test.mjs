// The way a ping shows (src/client/pingway.js): every place of the city has one, it goes over what stands between, and it changes nothing in the world
import test from 'node:test';
import assert from 'node:assert/strict';
import { step, stateHash, OPEN, V3 } from '../src/sim/index.js';
import { playScene } from '../src/sim/scenes.js';
import { pingPlaces, makeGround, makeField, routeFrom, dashes, nearDoor, bend } from '../src/client/pingway.js';
import { WORDS } from '../src/client/words.js';
import { ICONS } from '../src/client/watchicons.js';

const city = playScene('opencity', [], { tick: 90 }), G = makeGround(city), me = city.pilots[0].soldier, places = pingPlaces(city);
test('every game, every giant building and the police car is a place to ping, with a name and a picture', () => {
  assert.deepEqual(places.map(p => p.id), [...city.games.spots.map(S => S.id), ...OPEN.halls.map(S => S.map), 'ride']);
  for (const p of places) { assert.ok(WORDS.watch.apps.pings[p.id] || p.name, p.id); assert.ok(ICONS[p.icon || 'ping-' + p.id], p.id); }
  assert.deepEqual(pingPlaces(playScene('duel-swing', [], { tick: 10 })), []);
});
test('from where he starts there is a way to each of them, and followed to its end it is there', () => {
  for (const p of places) { const F = makeField(G, p.at); assert.ok(F.go()); let at = me.pos.clone(), n = 0;
    while (nearDoor(p.at, at).distanceTo(at) > 0.1 && n++ < 60) { const L = routeFrom(F, at, 60); assert.ok(L && L.length > 1, p.id); at = L[L.length - 1].clone(); } assert.ok(n < 60, `${p.id}: the line never got there`); }
});
test('the line goes over the roofs and round the walls, never through one', () => {
  for (const p of places) { const F = makeField(G, p.at); F.go(); const L = routeFrom(F, me.pos, 1e4);
    for (let i = 0; i + 1 < L.length; i++) { const l = L[i].distanceTo(L[i + 1]); for (let d = 3; d < l - 3; d++) { const q = L[i].clone().lerp(L[i + 1], d / l), c = G.cell(q); if (Math.abs(G.x(c) - q.x) > 0.6 || Math.abs(G.z(c) - q.z) > 0.6) continue; for (const s of city.stars) assert.ok(!(s.min && q.x > s.min.x && q.x < s.max.x && q.y > s.min.y && q.y < s.max.y && q.z > s.min.z && q.z < s.max.z), `${p.id} at ${q.toArray().map(Math.round)}`); } } }
});
test('looking for the way changes nothing in the battle', () => {
  const run = ping => { const w = playScene('opencity', [], { tick: 90 }); let F = null; for (let i = 0; i < 120; i++) { if (ping) { F ||= makeField(makeGround(w), pingPlaces(w)[0].at); F.go(1); routeFrom(F, w.pilots[0].soldier.pos); } step(w); } return stateHash(w); };
  assert.equal(run(true), run(false));
});
test('the search is done in slices, and a line runs from him in pieces', () => {
  let t = 0; const F = makeField(G, places[0].at, () => t += 1); let n = 0; while (!F.go(3)) n++; assert.ok(n > 5); assert.equal(routeFrom(makeField(G, places[0].at), me.pos), null);
  const D = dashes([V3(0, 0, 0), V3(10, 0, 0), V3(10, 10, 0)], 0.5); assert.ok(D.length >= 5); for (const [a, b] of D) assert.ok(a.distanceTo(b) <= 1.61); assert.ok(D[0][0].x >= 1.2);
});
test('with the way behind him the line still leaves before his eyes, and ends where it did', () => {
  const P = [V3(0, 0, 0), V3(0, 0, 40)], B = bend(P, V3(0, 0, -1)); assert.ok(B.some(p => p.z < -1)); assert.ok(B[B.length - 1].equals(P[1])); assert.equal(bend(P, V3(0, 0, 1)), P);
});
