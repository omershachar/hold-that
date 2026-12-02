// The blade a player sees is the blade the rules test: a swing drawn between two ticks is on its way to the next tick's pose, never behind the last one, and a sword held reaches exactly the sword's length from the rules' grip.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createWorld, step, setCommand, emptyCommand, arcAngle, swordOf, V3 } from '../src/sim/index.js';
import { stillBots } from './helpers.mjs';
import { drawAngle, reachAlong } from '../src/client/bladedraw.js';

const forest = () => stillBots(createWorld({ map: 'forest', battle: 'duel', seats: [0], seed: 7 }));
const press = (w, o = {}) => { const c = emptyCommand(); c.aim = [0, 0, -1]; c.q = [0, 1, 0, 0]; Object.assign(c, o); setCommand(w, 0, c); step(w); };

test('a swing is drawn between this tick\'s angle and the next tick\'s, the rules\' own, through the draw-back and the sweep', () => {
  for (const style of [1, 2, 3]) {
    const w = forest(), s = w.pilots[0].soldier; s.pos.set(0, 40, 0); s.vel.set(0, 0, 0); s.hand = 'blade'; press(w, { slash: true, style }); const a = s.arc; let n = 0;
    while (s.arc && n++ < 60) {
      const th = a.th, next = arcAngle(a, w.tick + 1 - a.t0);
      assert.equal(drawAngle(a, w.tick, 0), th, 'at the tick itself, the angle the rules hold');
      for (const u of [0.25, 0.5, 0.75]) { const d = drawAngle(a, w.tick, u), lo = Math.min(th, next), hi = Math.max(th, next); assert.ok(d >= lo - 1e-12 && d <= Math.min(hi, a.ang) + 1e-12, `style ${style}, tick ${n}: ${d} not between ${th} and ${next}`); }
      press(w);
    }
    assert.ok(n > 10, `style ${style} swung for ${n} ticks`);
  }
});

test('a mirror\'s blade, whose two angles are the same between snapshots, is drawn where it is, and a swing that no longer matches its plan goes on at its pace inside the arc', () => {
  assert.equal(drawAngle({ t0: 0, th0: 1, th: 1, ang: 2, pk: 3, w: 5, bk: 0.3, ticks: 18 }, 9, 0.5), 1);
  const a = { t0: 0, th0: 1.8, th: 1.9, ang: 2, ticks: 10 }; // arcAngle at tick 3 of this plan is 0.6, not 1.9
  assert.ok(Math.abs(drawAngle(a, 3, 0.5) - 1.95) < 1e-12); assert.equal(drawAngle(a, 3, 0.99 + 1), 2, 'never past the end of the arc');
});

test('a held sword\'s point is the sword\'s length from the grip, along the arm from the glove', () => {
  const g = V3(0, 1.5, 0), len = swordOf(forest());
  for (const [h, d] of [[V3(0.3, 1.2, -0.4), V3(0, 0.5, -1).normalize()], [V3(-0.4, 1.1, 0.1), V3(-1, 0.2, 0.3).normalize()], [V3(0.2, 1.3, -0.2), V3(0, -1, 0)]]) {
    const t = reachAlong(h, d, g, len); assert.ok(t > 0); assert.ok(Math.abs(h.clone().addScaledVector(d, t).distanceTo(g) - len) < 1e-9);
  }
  assert.equal(reachAlong(V3(0, 20, 0), V3(0, 1, 0), g, len), null, 'a glove farther off than the sword is long has no such point');
});
