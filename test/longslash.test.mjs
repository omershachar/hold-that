// The long slash: in a room with gravity every style sweeps longer (GRAV_STYLES), at an even pace, so where and when the 7.5 m blade lands can be read; weightless rooms keep STYLES.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createWorld, step, setCommand, emptyCommand, drainEvents, bladePose, swordOf, stylesOf, STYLES, GRAV_STYLES, TUNE, STEP } from '../src/sim/index.js';
import { stillBots } from './helpers.mjs';
import { createMirror, applySnapshot, encodeSnapshot, worldConfig, advanceMirror } from '../src/net/protocol.js';

// one swing of `style` (1 fast, 2 medium, 3 strong) by the seat, alone in the air: the arc as it started, and how many ticks it was in the air
function swingIn(w, style) {
  const s = w.pilots[0].soldier; s.pos.set(0, 40, 0); s.vel.set(0, 0, 0); s.grab = false; s.contact = null; s.hand = 'blade'; let arc = null, n = 0;
  for (let i = 0; i < 80; i++) { const c = emptyCommand(); c.aim = [0, 0, -1]; c.q = [0, 1, 0, 0]; c.slash = i === 0; c.style = style; setCommand(w, 0, c); step(w); drainEvents(w); if (s.arc) { arc = arc || s.arc; n++; } else if (arc) break; }
  return { s, arc, n };
}
const forest = () => stillBots(createWorld({ map: 'forest', battle: 'duel', seats: [0], seed: 7 }));

test('in a room with gravity a fast swing takes 18 ticks over 110 degrees, a medium 30 over 160 and a strong 45 over 220', () => {
  for (const [style, name, ticks, deg] of [[1, 'fast', 18, 110], [2, 'medium', 30, 160], [3, 'strong', 45, 220]]) {
    const w = forest(), { arc, n } = swingIn(w, style); assert.equal(stylesOf(w), GRAV_STYLES);
    assert.equal(arc.st, name); assert.equal(arc.ticks, ticks); assert.ok(Math.abs(arc.ang - deg * Math.PI / 180) < 1e-12, name); assert.equal(n, ticks, `${name} was in the air ${n} ticks`);
  }
});

test('a medium swing under gravity sweeps at an even pace: at its middle tick the blade has gone half its arc and points along the look at the press', () => {
  const w = forest(), s = w.pilots[0].soldier, c = emptyCommand(); c.aim = [0, 0, -1]; c.q = [0, 1, 0, 0]; c.slash = true; c.style = 2; s.pos.set(0, 40, 0); s.vel.set(0, 0, 0); s.grab = false; s.contact = null;
  setCommand(w, 0, c); step(w); const a = s.arc, half = a.ticks / 2; assert.ok(a);
  while (w.tick - a.t0 < half) { setCommand(w, 0, emptyCommand()); step(w); }
  const th = [a.th0, a.th]; assert.ok(Math.abs(a.th - a.ang / 2) < 1e-9, `at the middle tick ${a.th} of ${a.ang}`);
  for (let i = 0; i < 3; i++) { setCommand(w, 0, emptyCommand()); step(w); } assert.ok(Math.abs((a.th - a.th0) - (th[1] - th[0])) < 1e-12, 'the same angle every tick');
  const p = bladePose(s, swordOf(w), a.t0 + half), d = p.tip.clone().sub(p.grip).normalize(); assert.ok(d.z < -0.999, `the blade at the middle tick: ${d.toArray()}`);
});

test('weightless rooms keep the swing as it was: the steel cube times every style by STYLES', () => {
  assert.deepEqual([STYLES.fast.ticks, STYLES.medium.ticks, STYLES.strong.ticks], [10, 18, 28]); assert.deepEqual([STYLES.fast.angle, STYLES.medium.angle, STYLES.strong.angle], [100, 140, 200]);
  const was = TUNE.swing; TUNE.swing = 1;
  try { for (const [style, name] of [[1, 'fast'], [2, 'medium'], [3, 'strong']]) { const w = createWorld({ map: 'steel', battle: 'duel', seats: [0] }); stillBots(w); const { arc, n } = swingIn(w, style); assert.equal(stylesOf(w), STYLES); assert.equal(n, STYLES[name].ticks, name); assert.equal(arc.wt, STYLES[name].weight); } }
  finally { TUNE.swing = was; }
  assert.ok(GRAV_STYLES.medium.ticks * STEP >= 0.5, 'half a second under gravity');
});

test('a mirror of a room with gravity times a blade in the air by the long table, so between snapshots it sweeps where the server\'s does', () => {
  const w = forest(), s = w.pilots[0].soldier, c = emptyCommand(); c.aim = [0, 0, -1]; c.q = [0, 1, 0, 0]; c.slash = true; c.style = 3; s.pos.set(0, 40, 0); s.vel.set(0, 0, 0); s.grab = false; s.contact = null;
  setCommand(w, 0, c); step(w); for (let i = 0; i < 6; i++) { setCommand(w, 0, emptyCommand()); step(w); }
  const m = createMirror(JSON.parse(JSON.stringify(worldConfig(w)))); applySnapshot(m, JSON.parse(JSON.stringify(encodeSnapshot(w))), 0); const ma = m.soldiers[s.id].arc;
  assert.equal(ma.ticks, GRAV_STYLES.strong.ticks); assert.ok(Math.abs(ma.th - s.arc.th) < 1e-12, 'where the server\'s is');
  advanceMirror(m, 3 * STEP); for (let i = 0; i < 3; i++) { setCommand(w, 0, emptyCommand()); step(w); } assert.ok(Math.abs(ma.th - s.arc.th) < 1e-9, `three ticks on: ${ma.th} and ${s.arc.th}`);
});
