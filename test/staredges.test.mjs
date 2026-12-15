// An octahedral star is held by its edges: a hand on it works the body onto the nearest edge, a crawl follows that edge, and a corner is a hand change (#3).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createWorld, step, setCommand, emptyCommand, bind, drainEvents, octaEdgeNear, octaCorner, EDGE, R, STEP, V3 } from '../src/sim/index.js';
import { run, stillBots } from './helpers.mjs';

const cmd = (w, extra) => { const c = emptyCommand(); Object.assign(c, extra); setCommand(w, 0, c); };
// a sphere room with one star of half-diagonal 6 in its middle and nothing else in it
function lone() {
  const w = stillBots(createWorld({ battle: 'train', map: 'sphere' })); bind(w);
  const st = w.stars.find(x => x.s === 6); st.c.set(0, 0, 0); st.min.set(-6, -6, -6); st.max.set(6, 6, 6); w.stars = [st]; w.cover = [st];
  for (const o of w.soldiers) if (o !== w.pilots[0].soldier) o.pos.set(40, 0, 0);
  return { w, st, s: w.pilots[0].soldier };
}
const put = (s, x, y, z) => { s.pos.set(x, y, z); s.vel.set(0, 0, 0); s.contact = null; s.crawl = null; s.grab = true; s.edge = null; };
const WANT = R + 0.02;
// the body on the edge from +x to +y, a share k of the way along it, hanging off it between the two faces
const onEdge = (s, k) => { const n = V3(1, 1, 0).normalize(); put(s, 6 * (1 - k) + n.x * WANT, 6 * k + n.y * WANT, 0); };
const along = V3(-1, 1, 0).normalize(); // from +x toward +y

test('the nearest edge helper agrees with a search of all twelve edges', () => {
  const { st } = lone(), A = V3(), B = V3(), q = V3(), e = { a: 0, b: 0, t: 0, d: 0, p: V3() };
  let seed = 7; const r = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647 * 2 - 1; };
  for (let i = 0; i < 300; i++) {
    const p = V3(r() * 10, r() * 10, r() * 10); let best = Infinity;
    for (let a = 0; a < 6; a++) for (let b = a + 1; b < 6; b++) { if ((a >> 1) === (b >> 1)) continue;
      octaCorner(st, a, A); octaCorner(st, b, B); const u = V3().subVectors(B, A), t = Math.max(0, Math.min(1, V3().subVectors(p, A).dot(u) / u.lengthSq()));
      best = Math.min(best, p.distanceTo(q.copy(A).addScaledVector(u, t))); }
    octaEdgeNear(p, st, e);
    assert.ok(Math.abs(e.d - best) < 1e-9 && Math.abs(e.p.distanceTo(p) - e.d) < 1e-9, `at ${p.toArray().map(v => v.toFixed(2))}: ${e.d} vs ${best}`);
    assert.ok(e.a < e.b && (e.a >> 1) !== (e.b >> 1) && e.t >= 0 && e.t <= 1);
  }
});

test('a held hand on an octahedral star ends on an edge, a body\'s radius off it between the two faces, pulled there over a moment', () => {
  const { w, st, s } = lone(), k = 0.577 * WANT; put(s, 2.6 + k, 2 + k, 1.4 + k); // on the +x+y+z face, nearest its edge from +x to +y
  const p0 = s.pos.clone(); cmd(w, {}); step(w);
  assert.ok(s.grab && s.contact.star === st, 'holding the star'); assert.ok(s.pos.distanceTo(p0) < 0.2, `not snapped: ${s.pos.distanceTo(p0).toFixed(2)} m in a tick`);
  run(w, 1, () => cmd(w, {}));
  const e = octaEdgeNear(s.pos, st); assert.deepEqual([e.a, e.b], [0, 2], 'the edge from +x to +y');
  assert.ok(Math.abs(e.d - WANT) < 0.01, `a body's radius off the edge: ${e.d.toFixed(3)}`);
  assert.ok(Math.abs(s.pos.z) < 0.01, `between the two faces: z ${s.pos.z.toFixed(3)}`);
  assert.ok(s.vel.length() < 1e-9, 'and still');
});

test('a crawl along an octahedral star follows the edge it holds, whatever part of the keys points off it', () => {
  const { w, st, s } = lone(); onEdge(s, 0.3); cmd(w, {}); step(w);
  const aim = V3().copy(along).multiplyScalar(0.7).add(V3(0, 0, 0.7)).normalize(), p0 = s.pos.clone();
  run(w, 0.5, () => cmd(w, { move: [0, 1], q: [0, 0, 0, 1], aim: aim.toArray() }));
  const e = octaEdgeNear(s.pos, st); assert.deepEqual([e.a, e.b], [0, 2], 'still on its edge');
  assert.ok(Math.abs(e.d - WANT) < 0.02 && Math.abs(s.pos.z) < 0.02, `on the edge: ${e.d.toFixed(3)} off it, z ${s.pos.z.toFixed(3)}`);
  assert.ok(s.pos.clone().sub(p0).dot(along) > 1, `went along it toward +y: ${s.pos.clone().sub(p0).dot(along).toFixed(2)} m`);
});

test('turning a corner of an octahedral star emits starCorner, pauses the body for the hand change, then goes on along the new edge', () => {
  const { w, st, s } = lone(); onEdge(s, 0.8); cmd(w, {}); step(w); drainEvents(w);
  // toward the +y corner, leaning to +z: at the corner the hand takes the edge from +y to +z
  const aim = V3().copy(along).multiplyScalar(0.6).add(V3(0, 0, 0.8)).normalize(), go = () => cmd(w, { move: [0, 1], q: [0, 0, 0, 1], aim: aim.toArray() });
  let ev = null, at = null, tEv = 0;
  for (let i = 0; i < 120 && !ev; i++) { go(); step(w); ev = drainEvents(w).find(x => x.type === 'starCorner'); if (ev) { at = s.pos.clone(); tEv = w.time; } }
  assert.ok(ev, 'a starCorner event'); assert.deepEqual([ev.id, ev.star, ev.corner, ev.from, ev.to], [s.id, st.i, 2, [0, 2], [2, 4]]);
  const c = octaCorner(st, 2, V3()); assert.ok(at.distanceTo(c) < WANT + EDGE.end + 0.05, `at the corner: ${at.distanceTo(c).toFixed(2)} m from it`);
  while (w.time + STEP < tEv + EDGE.turn - STEP / 2) { go(); step(w); assert.ok(s.pos.distanceTo(at) < 1e-9, 'the body waits while the hand changes'); }
  run(w, 1, go);
  const e = octaEdgeNear(s.pos, st); assert.deepEqual([e.a, e.b], [2, 4], 'on the new edge'); assert.ok(Math.abs(e.d - WANT) < 0.02, `off it by a body's radius: ${e.d.toFixed(3)}`);
  assert.ok(s.pos.z > 1.5, `and going along it toward +z: z ${s.pos.z.toFixed(2)}`);
});

test('a crawl straight at a corner of an octahedral star goes over it, onto the edge beyond the bend', () => {
  const { w, st, s } = lone(); onEdge(s, 0.8); cmd(w, {}); step(w); drainEvents(w);
  const evs = []; run(w, 1.5, () => { cmd(w, { move: [0, 1], q: [0, 0, 0, 1], aim: along.toArray() }); evs.push(...drainEvents(w).filter(x => x.type === 'starCorner')); });
  assert.ok(evs.length >= 1, 'turned the corner'); assert.deepEqual([evs[0].corner, evs[0].to], [2, [1, 2]], 'over the +y corner onto the edge to -x');
  const e = octaEdgeNear(s.pos, st); assert.ok(e.d < WANT + 0.05, `still holding an edge: ${e.d.toFixed(3)} off it`);
});

test('an analog crawl on an octahedral star goes along the edge at the share of the pace the stick asks for', () => {
  const pace = m => { const { w, s } = lone(); onEdge(s, 0.2); cmd(w, {}); step(w); const p0 = s.pos.clone(); run(w, 0.4, () => cmd(w, { move: [0, m], q: [0, 0, 0, 1], aim: along.toArray() })); return s.pos.clone().sub(p0).dot(along); };
  const full = pace(1), half = pace(0.5);
  assert.ok(full > 1, `full stick: ${full.toFixed(2)} m`); assert.ok(Math.abs(half / full - 0.5) < 0.05, `half stick goes half as far: ${(half / full).toFixed(3)}`);
});

test('a box star is held as before: no edge, resting a body\'s radius off the face where the hand closed', () => {
  const w = stillBots(createWorld({ battle: 'train', map: 'steel' })); bind(w); const s = w.pilots[0].soldier, st = w.stars.find(x => x.h.x > 2 && x.h.y > 2);
  s.pos.set(st.c.x + 0.7, st.c.y + 0.4, st.max.z + R + 0.02); s.vel.set(0, 0, 0); s.contact = null; s.crawl = null; s.grab = true; const p0 = s.pos.clone();
  run(w, 1, () => cmd(w, {}));
  assert.ok(s.contact && s.contact.star === st && s.grab, 'holding the box'); assert.equal(s.edge, null, 'no edge on a box');
  assert.ok(s.pos.distanceTo(p0) < 1e-6, `where it took hold: moved ${s.pos.distanceTo(p0).toFixed(4)} m`);
});

test('a crawl along an octahedral star\'s edge that meets a body on it bumps it once and then rests against it, the hands no longer driving into it', () => {
  const { w, s } = lone(), o = w.soldiers.find(x => x !== s); onEdge(s, 0.3); cmd(w, {}); step(w);
  const n = V3(1, 1, 0).normalize(); o.pos.set(6 * 0.5 + n.x * WANT, 6 * 0.5 + n.y * WANT, 0); o.vel.set(0, 0, 0); o.grab = true; o.contact = null; o.edge = null;
  const bumps = []; run(w, 1, () => { cmd(w, { move: [0, 1], q: [0, 0, 0, 1], aim: along.toArray() }); bumps.push(...drainEvents(w).filter(e => e.type === 'bump')); });
  const gap = s.pos.distanceTo(o.pos); assert.ok(gap > 1.1 - 0.01 && gap < 1.15, `against it: ${gap.toFixed(2)} m apart`); assert.ok(bumps.length <= 2, `one meeting, one bump each: ${bumps.length} bumps`);
  assert.ok(s.vel.length() < 1e-9, 'and waits there');
});

// up to the corner of the +x to +y edge, leaning to +z, until the hand change starts; then `keys` for a second
function atCorner(keys, wait = 0) {
  const { w, st, s } = lone(); onEdge(s, 0.8); cmd(w, {}); step(w); drainEvents(w);
  const aim = V3().copy(along).multiplyScalar(0.6).add(V3(0, 0, 0.8)).normalize(), go = m => cmd(w, { move: [0, m], q: [0, 0, 0, 1], aim: aim.toArray() });
  let ev = null; for (let i = 0; i < 120 && !ev; i++) { go(1); step(w); ev = drainEvents(w).find(x => x.type === 'starCorner'); }
  assert.ok(ev, 'a hand change'); run(w, wait, () => go(1)); const p0 = s.pos.clone(), evs = []; run(w, 1, () => { go(keys); evs.push(...drainEvents(w).filter(x => x.type === 'starCorner')); });
  return { w, st, s, p0, evs };
}

test('S in the middle of a hand change at a corner calls it off: the body goes straight back down the edge it held', () => {
  const { st, s, p0, evs } = atCorner(-1);
  const e = octaEdgeNear(s.pos, st); assert.deepEqual([e.a, e.b], [0, 2], 'still on the edge it came along'); assert.equal(evs.length, 0, 'no other hand change');
  assert.ok(s.pos.clone().sub(p0).dot(along) < -1.5, `back toward +x: ${s.pos.clone().sub(p0).dot(along).toFixed(2)} m`);
});

test('S just after a hand change at a corner takes the body back round onto the edge it came along', () => {
  const { st, s, evs } = atCorner(-1, EDGE.turn + 0.3);
  assert.ok(evs.length >= 1 && evs[0].corner === 2 && evs[0].to.join() === '0,2', `back onto the edge from +x to +y: ${JSON.stringify(evs[0])}`);
  const e = octaEdgeNear(s.pos, st); assert.deepEqual([e.a, e.b], [0, 2]); assert.ok(s.pos.y < 6 - 0.5, `and down it toward +x: y ${s.pos.y.toFixed(2)}`);
});

test('a body put somewhere else on a star while it holds an edge holds the edge nearest where it is now', () => {
  const { w, st, s } = lone(); onEdge(s, 0.5); run(w, 0.2, () => cmd(w, {})); assert.deepEqual([s.edge.a, s.edge.b], [0, 2]);
  const n = V3(-1, 0, -1).normalize(); s.pos.set(-3 + n.x * WANT, 0, -3 + n.z * WANT); run(w, 0.5, () => cmd(w, {}));
  assert.deepEqual([s.edge.a, s.edge.b], [1, 5], 'the edge from -x to -z'); assert.ok(Math.abs(octaEdgeNear(s.pos, st).d - WANT) < 0.01 && s.pos.distanceTo(V3(-3 + n.x * WANT, 0, -3 + n.z * WANT)) < 0.01, 'and stays where it was put');
});

test('two bots on one edge of an octahedral star do not stay pressed against each other: within two and a half seconds one gives way', () => {
  for (const map of ['sphere', 'deep']) for (const seed of [1, 2, 3, 4, 5, 6, 7, 8]) {
    const w = createWorld({ battle: 'tdm', map, seats: [], seed }); const t = new Map();
    for (let i = 0; i < 120 * 60 && !w.result; i++) { step(w); bind(w);
      for (const s of w.soldiers) { const stuck = !!(s.crawl && s.edge && !s.edge.turn && s.vel.lengthSq() < 0.09) && w.soldiers.some(o => o !== s && !o.dormant && o.pos.distanceTo(s.pos) < 1.12);
        const v = stuck ? (t.get(s) || 0) + STEP : 0; t.set(s, v); assert.ok(v < 2.5, `${map} seed ${seed}: suit ${s.id} pressed against another on an edge for ${v.toFixed(1)} s at ${w.time.toFixed(1)} s`); } }
  }
});
