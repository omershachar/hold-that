// A room with gravity: a rope bends round a trunk instead of passing through it.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createWorld, step, setCommand, emptyCommand, stateHash, drainEvents, bind, cutRopes, BLADE, EYE, GRAV, FOREST, R, V3 } from '../src/sim/index.js';
import { stillBots } from './helpers.mjs';

const forest = () => stillBots(createWorld({ map: 'forest', battle: 'duel', seats: [0], seed: 7 }));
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

// a rope bent a quarter turn round a trunk's corner: on a point north of the trunk beside its east face, its owner swung west round the south-east corner (a rope only shortens, so it starts well south).
// far: the middle of the run from the anchor to the bend. gone: a point on the straight line from the owner to the anchor, where the rope no longer is
const bent = () => { const w = forest(), s = w.pilots[0].soldier, o = w.soldiers.find(x => x.army.side !== s.army.side), t = trunkOf(w), half = FOREST.thick / 2; o.dormant = true;
  s.grab = false; s.contact = null; s.gas = 0; s.pos.set(t.c.x + half + 1, 0, t.c.z - 12); s.vel.set(-20, 0, 0);
  const l = s.line = { side: 1, at: V3(t.c.x + half + 0.5, 0, t.c.z + 10), body: null, r: 40, u: 0, t: 0, v0: 0 }; s.wasLine = 1; const m = { w, s, o, t, l }, a = V3(), b = V3(); let cos = -1;
  fly(m, 90, () => { if (!s.line || !l.wraps.length) return; const k = l.wraps[0].at; cos = a.subVectors(l.at, k).normalize().dot(b.subVectors(s.pos, k).normalize()); return cos < -0.1; });
  o.dormant = false; assert.ok(s.line && l.wraps.length === 1 && Math.abs(cos) < 0.25, `one bend, near a quarter turn: cos ${cos}`);
  return { ...m, far: V3().lerpVectors(l.at, l.wraps[0].at, 0.5), gone: V3().lerpVectors(s.pos, l.at, 0.7) }; };

test('a rope bent round a trunk is cut by an enemy\'s swing through its far run, and not by one through the straight line it no longer follows', () => {
  const m = bent(), swing = p => { m.o.pos.copy(p).addScaledVector(m.o.up, -EYE); m.o.pos.x -= 1.5; bind(m.w); return cutRopes(m.o, V3(1, 0, 0), BLADE.reach + R); };
  assert.equal(swing(m.gone), 0, 'nothing is there'); assert.ok(m.s.line); assert.equal(swing(m.far), 1); assert.equal(m.s.line, null);
});

test('a stray blade catches on the far run of a bent rope and rides it there, and one on the straight line it no longer follows catches nothing', () => {
  const m = bent(), blade = p => { const b = { id: 90 + m.w.blades.length, owner: 99, army: 1, state: 'loose', t: -9, pos: p.clone(), vel: V3(), dir: V3(0, 1, 0) }; m.w.blades.push(b); return b; };
  const off = blade(m.gone), on = blade(V3(0.4, 0, 0).add(m.far)); m.s.vel.set(0, 0, 0); fly(m, 1);
  assert.notEqual(off.state, 'rope', 'nothing is there'); assert.equal(on.state, 'rope'); assert.ok(on.pos.distanceTo(m.far) < 0.2, `${on.pos.distanceTo(m.far)} m from where it caught`);
  fly(m, 10); const k = m.l.wraps[0].at, run = V3().subVectors(k, m.l.at), u = V3().subVectors(on.pos, m.l.at).dot(run) / run.lengthSq(); assert.ok(u > 0.3 && u < 0.7 && V3().copy(m.l.at).addScaledVector(run, u).distanceTo(on.pos) < 0.05, 'still on that run of the rope');
});

test('a rope that bends replays to the same hash', () => {
  const run = () => { const m = past({ vx: -12, gas: 4 }); fly(m, 150); return stateHash(m.w); }; assert.equal(run(), run());
});
