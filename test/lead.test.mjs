// Drawing others ahead by the ping: a mirror online shows each other soldier where the server has him by the time a shot from here arrives
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createMirror, applySnapshot, advanceMirror, encodeSnapshot, worldConfig } from '../src/net/protocol.js';
import { createWorld, bind, step, setCommand, emptyCommand, nearestSurface, V3, HX, R, STEP } from '../src/sim/index.js';

// two seats in an empty steel room, the second flying at 20 m/s, and a fresh mirror that has had one snapshot at time 0
function flying() {
  const w = createWorld({ battle: 'tdm', pilots: 2, seats: [0, 1], map: 'steel', seed: 3 }); bind(w); w.stars = []; w.cover = [];
  const a = w.pilots[0].soldier, b = w.pilots[1].soldier;
  for (const s of w.soldiers) if (s !== a && s !== b) { s.dormant = true; s.pos.set(500, 500, 500); }
  for (const s of [a, b]) { s.grab = false; s.contact = null; s.shieldT = -9; } a.pos.set(0, 0, -30); a.vel.set(0, 12, 0); b.pos.set(-40, 0, 0); b.vel.set(20, 0, 0);
  const m = createMirror(worldConfig(w)); m.stars = []; m.cover = []; applySnapshot(m, JSON.parse(JSON.stringify(encodeSnapshot(w))), 0);
  return { m, a: m.soldiers[a.id], b: m.soldiers[b.id] };
}
const drawn = (lead, self, who = 'b') => { const r = flying(); advanceMirror(r.m, 0.05, 1, lead, self); return r[who].pos.clone(); };

test('a lead of a tenth of a second draws another soldier a tenth of a second further along his velocity', () => {
  const d = drawn(0.1).sub(drawn(0)); assert.ok(d.distanceTo({ x: 2, y: 0, z: 0 }) < 1e-9, `moved ${d.x}, ${d.y}, ${d.z}`);
});

test('a lead of nothing draws everyone exactly where the mirror drew them before there was a lead', () => {
  const r = flying(); advanceMirror(r.m, 0.05, 1); const old = r.m.soldiers.map(s => s.pos.toArray());
  const n = flying(); advanceMirror(n.m, 0.05, 1, 0, 0); assert.deepEqual(n.m.soldiers.map(s => s.pos.toArray()), old);
});

test('the player\'s own soldier is never drawn ahead, whatever the lead', () => {
  assert.deepEqual(drawn(0.1, 0, 'a').toArray(), drawn(0, 0, 'a').toArray()); assert.ok(drawn(0.1, 0, 'b').x > drawn(0, 0, 'b').x, 'the other one still is');
});

test('a lead longer than 0.15 s draws no further than 0.15 s ahead', () => {
  assert.deepEqual(drawn(1).toArray(), drawn(0.15).toArray());
});

test('between snapshots nobody is drawn through a wall or a star: a flight ends at the surface and goes on along it, and the next word finds him near where he was drawn', () => {
  const w = createWorld({ battle: 'tdm', pilots: 2, seats: [0, 1], map: 'steel', seed: 3 }); bind(w); const a = w.pilots[0].soldier, b = w.pilots[1].soldier, st = w.stars[0], n = V3(); for (const s of w.soldiers) if (s !== a && s !== b) { s.dormant = true; }
  for (const loose of [true, false]) { a.pos.set(HX - 6, 4, 0); a.vel.set(15, 0, 3); b.pos.set(st.min.x - 5, st.c.y, st.c.z); b.vel.set(15, 0, 0); for (const s of [a, b]) { s.grab = false; s.contact = null; s.absorb = null; s.crawl = null; s.shieldT = 1e9; }
    const m = createMirror(worldConfig(w)), ma = m.soldiers[a.id], mb = m.soldiers[b.id], old = []; let now = 0, jump = 0, was = null; const wire = () => JSON.parse(JSON.stringify(encodeSnapshot(w)));
    // each snapshot lands 80 ms late and everybody is drawn 150 ms ahead of it, as a page with that much lag does
    for (let i = 0; i < 90; i++) { for (const p of [0, 1]) setCommand(w, p, { ...emptyCommand(), trim: false, loose, autoCatch: !loose }); step(w); now += STEP; if (i % 3 === 0) old.push(wire()); if (i % 3 === 0 && old.length > 2) applySnapshot(m, old.shift(), now); if (!ma.netPos) continue; advanceMirror(m, now, 0.35, 0.15);
      for (const s of [ma, mb]) { const d = nearestSurface(s.pos, n, R).d; assert.ok(d > R - 0.1, `drawn ${(R - d).toFixed(2)} m into it`); } if (was) jump = Math.max(jump, was.distanceTo(ma.pos)); was = ma.pos.clone(); bind(w); }
    assert.ok(jump < 0.6, `moved ${jump.toFixed(2)} m in one frame`); }
});
