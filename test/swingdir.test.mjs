import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createWorld, step, setCommand, emptyCommand, bladePose, swordOf, ARC } from '../src/sim/index.js';
import { stillBots } from './helpers.mjs';
import { flickBuffer, noteLook, flickOf, swingMove, FLICK } from '../src/client/swingdir.js';

const way = (dx, dy) => { const b = flickBuffer(); for (let i = 0; i < 5; i++) noteLook(b, dx, dy, 1000 + i * 16); return flickOf(b, 1000 + 4 * 16); };
const near = (a, b) => assert.ok(Math.abs(a[0] - b[0]) < 1e-9 && Math.abs(a[1] - b[1]) < 1e-9, `${a} is not ${b}`);
const D = Math.SQRT1_2;

test('a mouse flicked up swings up, down down, left left and right right', () => {
  near(way(0, -10), [0, 1]); near(way(0, 10), [0, -1]); near(way(-10, 0), [-1, 0]); near(way(10, 0), [1, 0]);
});

test('a mouse flicked on a diagonal swings on that diagonal', () => {
  near(way(10, -10), [D, D]); near(way(-10, -10), [-D, D]); near(way(10, 10), [D, -D]); near(way(-10, 10), [-D, -D]);
});

test('a hand that is still, or moved too long ago, leaves the swing to the movement keys', () => {
  const b = flickBuffer(); noteLook(b, 1, 0, 1000); noteLook(b, 0, 1, 1010); assert.equal(flickOf(b, 1010), null);
  const c = flickBuffer(); noteLook(c, 0, -40, 1000); assert.equal(flickOf(c, 1000 + FLICK.ms + 1), null);
  assert.deepEqual(swingMove([0, 1], null), [0, 1]); assert.deepEqual(swingMove([0, -1], null), [0, -1]);
});

test('the movement keys keep their way: forward swings up, back down, right right, left left', () => {
  for (const m of [[0, 1], [0, -1], [1, 0], [-1, 0], [1, 1], [-1, -1]]) assert.deepEqual(swingMove(m, null), m);
});

test('a flick wins over the keys held at the press', () => { assert.deepEqual(swingMove([0, 1], [0, -1]), [0, -1]); });

// against the rules: the pilot hangs looking down -Z (right is +X, up +Y); a flick is read as main.js reads it, sent with the press, and the blade's point is followed through the swing
function sweptBy(dx, dy) {
  const w = stillBots(createWorld({ giants: true, map: 'forest', battle: 'duel', seats: [0], seed: 7 })), s = w.pilots[0].soldier;
  for (const g of w.giants || []) g.down = true;
  s.vel.set(0, 0, 0); s.spin.set(0, 0, 0); s.contact = null; s.blade = true; s.hand = 'blade'; s.guard = false; s.pos.set(0, 40, 0); s.aim.set(0, 0, -1);
  const b = flickBuffer(); noteLook(b, dx, dy, 1000); noteLook(b, dx, dy, 1016); const pts = [];
  for (let i = 0; i < ARC.wind + 8; i++) { const c = emptyCommand(); c.aim = [0, 0, -1]; c.q = [0, 0, 0, 1]; c.style = 1; c.slash = i === 0; if (c.slash) c.move = swingMove(c.move, flickOf(b, 1016)); setCommand(w, 0, c); step(w); const p = s.arc && s.arc.out && bladePose(s, swordOf(w)); if (p) pts.push(p.tip.clone().sub(s.pos)); } // (from the body: under gravity it falls a little meanwhile)
  // (the points are taken once the blade has left its wind-up)
  assert.ok(pts.length >= 2, 'the press started a swing'); const a = pts[0], z = pts[pts.length - 1]; return [z.x - a.x, z.y - a.y];
}

test('in the rules, the blade\'s point travels the way the mouse was flicked: up, down, left, right and a diagonal', () => {
  const [ux, uy] = sweptBy(0, -12); assert.ok(uy > 0.3 && Math.abs(ux) < 0.05, `up: ${ux}, ${uy}`);
  const [dx, dy] = sweptBy(0, 12); assert.ok(dy < -0.3 && Math.abs(dx) < 0.05, `down: ${dx}, ${dy}`);
  const [lx, ly] = sweptBy(-12, 0); assert.ok(lx < -0.3 && Math.abs(ly) < 0.05, `left: ${lx}, ${ly}`);
  const [rx, ry] = sweptBy(12, 0); assert.ok(rx > 0.3 && Math.abs(ry) < 0.05, `right: ${rx}, ${ry}`);
  const [qx, qy] = sweptBy(12, -12); assert.ok(qx > 0.2 && qy > 0.2, `up and right: ${qx}, ${qy}`);
});
