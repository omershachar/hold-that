// The climb: the body on a wall where there is gravity, posed like a climber (src/client/climbpose.js).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { CLIMB, newClimb, stepClimb, climbLimb, climbGap, climbCycle, climbs } from '../src/client/climbpose.js';

const N = new THREE.Vector3(0, 0, 1), DT = 1 / 60;
// climb straight up at a speed for some seconds; each frame the callback gets the state and the body's height
function climb(speed, secs, each, C = newClimb()) { const pos = new THREE.Vector3(3, 0, 1.05); for (let t = 0; t < secs; t += DT) { pos.y += speed * DT; stepClimb(C, pos, N, DT); if (each) each(C, pos); } return C; }
const limb = (C, kind, i) => climbLimb(C, kind, i, climbGap(C), new THREE.Vector3());

test('the hands take turns, and each reaches above the head', () => {
  const top = [-9, -9], ups = []; let was = [true, true];
  climb(2, 4, C => { for (let i = 0; i < 2; i++) { const on = C.pair[i].on; if (on && !was[i]) { ups.push(i); top[i] = Math.max(top[i], limb(C, 'hand', i).y); } was[i] = on; } });
  assert.ok(ups.length >= 6, 'he reached ' + ups.length + ' times'); for (let j = 1; j < ups.length; j++) assert.notEqual(ups[j], ups[j - 1], 'the same hand twice');
  for (const y of top) assert.ok(y > 0.9, 'a hand is put down ' + y.toFixed(2) + ' m above the hips, over the head (0.8)');
});

test('a hand that is down, and the foot that pushes with it, stay on their place on the wall while the body goes past', () => {
  for (const speed of [1, 3, 7]) { const held = [null, null]; let seen = 0;
    climb(speed, 3, (C, pos) => { for (let i = 0; i < 2; i++) { if (!C.pair[i].on) { held[i] = null; continue; } const h = limb(C, 'hand', i).y + pos.y, f = limb(C, 'foot', 1 - i).y + pos.y;
      if (held[i]) { seen++; assert.ok(Math.abs(h - held[i][0]) < 1e-6 && Math.abs(f - held[i][1]) < 1e-6, 'it slid at ' + speed + ' m/s'); } else held[i] = [h, f]; } });
    assert.ok(seen > 10); }
});

test('the opposite foot is down with the hand, and both are on the wall, not in it', () => {
  climb(2, 2, C => { const g = climbGap(C); for (let i = 0; i < 2; i++) { const h = limb(C, 'hand', i), f = limb(C, 'foot', i); assert.ok(h.z <= g - CLIMB.wrist + 1e-9 && f.z <= g - CLIMB.sole + 1e-9);
    if (C.pair[i].on) { assert.equal(h.z, g - CLIMB.wrist); assert.equal(limb(C, 'foot', 1 - i).z, g - CLIMB.sole); } } });
});

test('the hips are within 0.3 m of the wall, climbing and holding still', () => {
  climb(4, 1, C => assert.ok(climbGap(C) <= 0.3)); const C = climb(4, 1); const pos = C.last.clone(); for (let i = 0; i < 200; i++) { stepClimb(C, pos, N, DT); assert.ok(climbGap(C) <= 0.3 && climbGap(C) > 0.2); }
});

test('the pace follows the speed: twice as fast is more reaches a second, and never a blur', () => {
  const count = speed => { let n = 0, was = true; climb(speed, 4, C => { const on = C.pair[0].on; if (on && !was) n++; was = on; }); return n / 4; };
  const slow = count(1.5), fast = count(3), run = count(7); assert.ok(fast > slow * 1.2 && run > fast, slow + ' ' + fast + ' ' + run); assert.ok(run < 3.2, 'at 7 m/s a hand comes down ' + run + ' times a second');
  assert.ok(Math.abs(slow - 1.5 / climbCycle(1.5)) < 0.3);
});

test('holding still, every hand and foot comes down and stays, and the hips breathe', () => {
  const C = climb(3, 1.03), pos = C.last.clone(); for (let i = 0; i < 40; i++) stepClimb(C, pos, N, DT); assert.ok(C.pair[0].on && C.pair[1].on);
  const a = limb(C, 'hand', 0).y, g0 = climbGap(C); for (let i = 0; i < 30; i++) stepClimb(C, pos, N, DT); assert.equal(limb(C, 'hand', 0).y, a); assert.notEqual(climbGap(C), g0);
});

test('at the top both hands are on the edge and stay there as he pulls up, and the pose eases in and out', () => {
  const C = newClimb(), pos = new THREE.Vector3(0, 0, 1.05); let edge = 1;
  for (let i = 0; i < 30; i++) { pos.y += 2 * DT; edge -= 2 * DT; stepClimb(C, pos, N, DT, edge); if (edge < 0.8) for (let h = 0; h < 2; h++) assert.ok(Math.abs(limb(C, 'hand', h).y - edge - 0.03) < 1e-9); }
  assert.ok(C.k > 0.9 && C.k < 1); const k = C.k; assert.ok(stepClimb(C, pos, null, DT)); assert.ok(C.k < k); for (let i = 0; i < 120; i++) stepClimb(C, pos, null, DT); assert.equal(stepClimb(C, pos, null, DT), null);
});

test('only a wall where there is gravity is climbed: a floor, a ceiling and the floating room are not', () => {
  const s = n => ({ contact: { n: new THREE.Vector3(...n) }, crawl: {}, grab: false });
  assert.ok(climbs(s([0, 0, 1]), true)); assert.ok(!climbs(s([0, 0, 1]), false)); assert.ok(!climbs(s([0, 1, 0]), true)); assert.ok(!climbs(s([0, -1, 0]), true)); assert.ok(!climbs({ contact: null }, true));
});
