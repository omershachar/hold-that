// A room with gravity: a rope bends round a trunk instead of passing through it.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createWorld, step, setCommand, emptyCommand, stateHash, drainEvents, GRAV, FOREST, R, V3 } from '../src/sim/index.js';

const forest = () => createWorld({ map: 'forest', battle: 'duel', seats: [0], seed: 7 });
const trunkOf = w => w.stars.filter(st => st.part === 'trunk').sort((a, b) => Math.hypot(a.c.x, a.c.z) - Math.hypot(b.c.x, b.c.z))[0];
// a pilot beside a trunk with a rope on a point beyond it, flying across; the tank is empty unless gas is asked for, so that only the rope's length is at work
const past = (o = {}) => { const w = forest(), s = w.pilots[0].soldier, t = trunkOf(w), half = FOREST.thick / 2, y = 0;
  s.grab = false; s.contact = null; s.gas = o.gas || 0; s.pos.set(t.c.x + half + 2.5, y, t.c.z - 8); s.vel.set(o.vx || 0, 0, o.vz || 0);
  const at = V3(t.c.x + half + 2.5, y, t.c.z + 9); s.line = { side: 1, at, body: null, r: 17, u: 0, t: 0, v0: 0 }; s.wasLine = 1; return { w, s, t, l: s.line }; };
const fly = (m, n, each) => { for (let i = 0; i < n; i++) { const c = emptyCommand(); c.line = 1; setCommand(m.w, 0, c); step(m.w); drainEvents(m.w); if (each && each(i) === false) break; } };
const inside = (a, b, t) => { for (let k = 1; k < 100; k++) { const p = V3().lerpVectors(a, b, k / 100); if (p.x > t.min.x + 0.1 && p.x < t.max.x - 0.1 && p.z > t.min.z + 0.1 && p.z < t.max.z - 0.1 && p.y < t.max.y) return true; } return false; };
const points = (s, l) => [s.pos, ...(l.wraps || []).slice().reverse().map(w => w.at), l.at];

test('a rope flown past a trunk bends round its edge, never through it, and keeps its whole length', () => {
  const m = past({ vx: -12 }); let most = 0;
  fly(m, 120, () => { if (!m.s.line) return false; const p = points(m.s, m.l); most = Math.max(most, m.l.wraps.length); let len = m.l.r; for (const w of m.l.wraps) len += w.span; assert.ok(len <= 17.05, `the rope is ${len} m`);
    for (let k = 0; k < p.length - 1; k++) assert.ok(!inside(p[k], p[k + 1], m.t), 'through the trunk'); });
  assert.ok(most >= 1, 'it bent');
});

test('flown back the other way the bend comes off and the rope has its length again', () => {
  const m = past({ vx: -12 }); let bent = -1; fly(m, 60, i => { if (m.l.wraps && m.l.wraps.length) { bent = i; return false; } }); assert.ok(bent >= 0);
  const before = m.l.r + m.l.wraps.reduce((a, w) => a + w.span, 0);
  fly(m, 40, () => { m.s.vel.set(25, 0, 0); if (!m.s.line || !m.l.wraps.length) return false; }); assert.ok(m.s.line && m.l.wraps.length === 0, 'straight again'); assert.ok(m.l.r > before - 0.5 && m.l.r < before + 0.5, `${m.l.r} of ${before}`);
});

test('a rope that bends replays to the same hash', () => {
  const run = () => { const m = past({ vx: -12, gas: 4 }); fly(m, 150); return stateHash(m.w); }; assert.equal(run(), run());
});
