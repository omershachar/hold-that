// What your own view may show: your trunk stays behind and under your eye (ownbody.js), a room's far wall shows itself as you near it (roomedge.js), and one line of the feed never stands twice (feedline.js).
import test from 'node:test'; import assert from 'node:assert/strict';
import { clearOfEye } from '../src/client/ownbody.js'; import { ROOM_EDGE, edgeAt, edgeGap } from '../src/client/roomedge.js'; import { sameLine } from '../src/client/feedline.js'; import { cityRoom } from '../src/client/citylook.js';

const V = (x = 0, y = 0, z = 0) => ({ x, y, z }), F = V(0, 0, 1), U = V(0, 1, 0), O = V();
const moved = (pos, eye) => { const o = V(), n = clearOfEye(o, pos, O, eye, F, U); return [n, pos.x + o.x, pos.y + o.y, pos.z + o.z].map(v => +v.toFixed(6) + 0); };

test('folded against a wall straight ahead, your trunk goes back to its place behind the eye and down with the eye', () => { assert.deepEqual(moved(V(0, 0, 0.45), V(0, -0.3, 0)).slice(1), [0, -0.3, 0]); });
test('where the eye itself goes to the wall, as with no gravity, your trunk may go as far and no further', () => { assert.deepEqual(moved(V(0, 0, 0.45), V(0, 0, 0.32)).slice(1), [0, 0, 0.32]); assert.equal(moved(V(0, 0, 0.3), V(0, 0, 0.32))[0], 0); });
test('hips that sink under you, away behind you or to your side are left alone', () => { for (const p of [V(0, -0.45, 0), V(0, 0, -0.45), V(0.4, 0, 0), V(-0.4, -0.2, -0.1), O]) assert.equal(moved(p, O)[0], 0); });
test('the walls of the Playground and the City show nothing from 25 m and are all there at 10, the ceiling too', () => {
  assert.equal(edgeAt(ROOM_EDGE.far), 0); assert.equal(edgeAt(60), 0); assert.equal(edgeAt(ROOM_EDGE.near), 1); assert.equal(edgeAt(0), 1); for (let d = 11; d < 25; d++) assert.ok(edgeAt(d) > edgeAt(d + 1));
  for (const m of ['playground', 'city']) { const r = cityRoom(m), h = r.size / 2; assert.equal(edgeGap(V(0, r.floor, 0), r) > ROOM_EDGE.far, true); assert.equal(edgeGap(V(h - 7, 0, 0), r), 7); assert.equal(edgeGap(V(0, 0, 3 - h), r), 3); assert.equal(edgeGap(V(0, -r.floor - 4, 0), r), 4); }
});
test('a feed line said again is the line that stands, unless its words or its colour are others', () => {
  const l = [{ said: 'Whip on', kind: 'gold' }, { said: 'You took a knife', kind: '' }]; assert.equal(sameLine(l, 'Whip on', 'gold'), l[0]); assert.equal(sameLine(l, 'You took a knife'), l[1]); assert.equal(sameLine(l, 'Whip on'), null); assert.equal(sameLine([], 'Whip on', 'gold'), null);
});
