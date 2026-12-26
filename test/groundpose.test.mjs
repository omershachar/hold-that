// On his feet in the City: the regular soldier's stand, walk, run, jump and fall (src/client/groundpose.js).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { solveArm, LEG } from '../src/client/rig.js';
import { HIPJ } from '../src/client/figure.js';
import { GROUND, newGround, stepGround, atWall, groundMode, groundTrunk, groundLean, groundFoot, groundHand, groundBlade, groundDown, groundLow, groundLegs } from '../src/client/groundpose.js';

const UP = new THREE.Vector3(0, 1, 0), Q = new THREE.Quaternion(), DT = 1 / 60, DIST = 0.8, V = () => new THREE.Vector3();
// run straight ahead at a speed for some seconds; each frame the callback gets the state, the body's place and the clock (ms)
function run(speed, secs, each, { busy = () => false, G = newGround(), t0 = 0 } = {}) {
  const pos = new THREE.Vector3(3, 1, 0), vel = new THREE.Vector3(0, 0, speed); let now = t0;
  for (let t = 0; t < secs; t += DT) { pos.z += speed * DT; now += DT * 1000; stepGround(G, pos, vel, Q, UP, 'ground', busy(now), 0, DT, now); if (each) each(G, pos, now); } return G;
}
const foot = (G, i) => groundFoot(G, i, UP, DIST, V()), cov = (a, b) => { const ma = a.reduce((x, y) => x + y) / a.length, mb = b.reduce((x, y) => x + y) / b.length; return a.reduce((x, y, j) => x + (y - ma) * (b[j] - mb), 0) / a.length; };

test('the arms swing opposite the legs: a hand is ahead when the foot on its side is behind', () => {
  for (const speed of [2, 6, 12]) { const h = [[], []], f = [[], []];
    run(speed, 4, (G, pos, now) => { if (now < 1000) return; for (let i = 0; i < 2; i++) { h[i].push(groundHand(G, i, false, V()).z); f[i].push(foot(G, i).z); } });
    for (let i = 0; i < 2; i++) { assert.ok(cov(h[i], f[i]) < -1e-4, 'hand ' + i + ' goes with its own foot at ' + speed + ' m/s'); assert.ok(cov(h[i], f[1 - i]) > 1e-4, 'hand ' + i + ' does not go with the other foot at ' + speed + ' m/s'); }
    assert.ok(Math.max(...h[0]) - Math.min(...h[0]) > (speed > 5 ? 0.3 : 0.05), 'the hand hardly swings at ' + speed + ' m/s'); }
});

test('a planted foot does not move along the ground, and stands on it', () => {
  for (const speed of [1.5, 6, 12.5]) { const held = [null, null]; let seen = 0, steps = 0;
    run(speed, 4, (G, pos, now) => { if (now < 1000) return; for (let i = 0; i < 2; i++) { if (!groundDown(G, i)) { held[i] = null; continue; } const p = foot(G, i), z = p.z + pos.z;
      assert.ok(Math.abs(p.y + DIST) < 1e-9, 'a foot that is down is on the ground');
      if (held[i] != null) { seen++; assert.ok(Math.abs(z - held[i]) < 1e-6, 'it slid ' + (z - held[i]) + ' m at ' + speed + ' m/s'); } else { held[i] = z; steps++; } } });
    assert.ok(seen > 20 && steps >= 4, 'feet were down for ' + seen + ' frames in ' + steps + ' steps at ' + speed + ' m/s'); }
});

test('the rear foot leaves the ground behind the hips and the front knee comes up', () => {
  let back = 0, high = 0; run(12, 3, G => { for (let i = 0; i < 2; i++) { const p = foot(G, i); back = Math.min(back, p.z); high = Math.max(high, p.y + DIST); } });
  assert.ok(back < -0.35, 'the rear foot goes ' + -back + ' m behind the hips'); assert.ok(high > 0.25, 'a foot swings through ' + high + ' m up');
});

test('at the street\'s speed he takes under three long steps a second with both feet off the ground between them, and a walk always has a foot down', () => {
  const count = speed => { let steps = 0, flight = 0, n = 0; const was = [true, true]; run(speed, 5, (G, pos, now) => { if (now < 1000) return; n++; const d = [groundDown(G, 0), groundDown(G, 1)]; for (let i = 0; i < 2; i++) { if (d[i] && !was[i]) steps++; was[i] = d[i]; } if (!d[0] && !d[1]) flight++; }); return { rate: steps / 4, flight: flight / n }; };
  const sprint = count(12.5); assert.ok(sprint.rate >= 2.5 && sprint.rate <= 3.1, sprint.rate + ' steps a second'); assert.ok(sprint.flight > 0.6, 'in flight ' + sprint.flight + ' of the time');
  for (const speed of [2, 3, 4]) { const walk = count(speed); assert.ok(walk.flight < 0.02, 'a walk at ' + speed + ' m/s flies ' + walk.flight); assert.ok(walk.rate > 2.5 && walk.rate < 4.2, walk.rate + ' steps a second at ' + speed + ' m/s'); }
});

test('at a run the heel kicks up behind the hips, the foot reaches out ahead of where it lands, and the hips rise in flight and sink at the landing', () => {
  let heel = 0, ahead = 0, land = 0; const was = [true, true];
  run(12.5, 3, (G, pos, now) => { if (now < 1000) return; for (let i = 0; i < 2; i++) { const p = foot(G, i), d = groundDown(G, i); if (p.z < -0.3) heel = Math.max(heel, p.y + DIST); ahead = Math.max(ahead, p.z); if (d && !was[i]) land = p.z; was[i] = d; } });
  assert.ok(heel > 0.4, 'the heel comes ' + heel + ' m up behind him'); assert.ok(land > 0.15 && ahead > land + 0.15, 'the foot reaches ' + ahead + ' m and lands at ' + land);
  const sinks = []; run(12.5, 2, G => { const r = { sink: 0.15, feet: [V(), V()], vel: [V(), V()], poles: [V(), V()], stride: 0 }; groundLegs(G, r, UP, DIST); sinks.push([groundDown(G, 0) || groundDown(G, 1), r.sink]); });
  const mean = on => { const a = sinks.slice(60).filter(x => x[0] === on).map(x => x[1]); return a.reduce((x, y) => x + y) / a.length; }; assert.ok(mean(true) > mean(false) + 0.02, 'the hips are ' + mean(true) + ' m down on a foot and ' + mean(false) + ' in flight');
});

test('in the flight of a run he never kneels in the air: while one shin lies flat behind, the other does not hang straight down', () => {
  const deg = 180 / Math.PI, shin = (G, r, i) => { const kn = V(), an = V(); solveArm(HIPJ[i], r.feet[i], r.poles[i], LEG.thigh, LEG.shin, kn, an); return { turn: Math.atan2(an.z - kn.z, kn.y - an.y) * deg, reach: an.distanceTo(HIPJ[i]), z: an.z }; };
  for (const speed of [9, 12.5]) { let n = 0, folded = 9, long = 0, late = 0; const was = [true, true];
    run(speed, 4, (G, pos, now) => { const r = { sink: 0.15, feet: [V(), V()], vel: [V(), V()], poles: [V(0, 0, 1), V(0, 0, 1)], stride: 0 }; groundLegs(G, r, UP, DIST); if (now < 1000) return; const L = [shin(G, r, 0), shin(G, r, 1)], down = [groundDown(G, 0), groundDown(G, 1)];
      for (let i = 0; i < 2; i++) { if (was[i] && !down[i]) long = Math.max(long, L[i].reach); if (down[i] && !was[i]) late = Math.max(late, L[i].reach); was[i] = down[i]; } if (down[0] || down[1]) return; n++;
      for (let i = 0; i < 2; i++) { const back = L[i], front = L[1 - i]; folded = Math.min(folded, back.reach); assert.ok(!(back.turn < -60 && Math.abs(front.turn) < 20), 'kneeling at ' + speed + ' m/s: the rear shin ' + back.turn + ', the front one ' + front.turn); } });
    assert.ok(n > 50); assert.ok(folded < 0.4, 'the heel folds to ' + folded + ' m from the hip'); assert.ok(long > 0.75 && late > 0.75, 'the leg is long as it leaves (' + long + ') and as it lands (' + late + ')'); }
});

test('the trunk leans forward more the faster he goes, 15 to 20 degrees at a run, and stands all but upright', () => {
  const lean = speed => groundLean(run(speed, 3)) * 180 / Math.PI, stand = lean(0), walk = lean(3), jog = lean(6), sprint = lean(12.5);
  assert.ok(stand >= 0 && stand < 4 && stand < walk && walk < jog && jog < sprint, [stand, walk, jog, sprint].join(' < ')); assert.ok(sprint >= 15 && sprint <= 20, 'at a run he leans ' + sprint + ' degrees'); assert.ok(walk < 8);
});

test('while he runs without attacking the sword hand is below the shoulder and the blade does not point forward', () => {
  run(12, 3, (G, pos, now) => { if (now < 500) return; const h = groundHand(G, 0, true, V()), b = groundBlade(G, 0, V());
    assert.ok(h.y < GROUND.shoulder - 0.15, 'the sword hand is at ' + h.y); assert.ok(b.z < 0 && b.y < 0, 'the blade points ' + b.toArray()); assert.ok(groundLow(G) > 0.95); });
});

test('a weapon comes up at once when it is used and goes back down about a second after', () => {
  const G = newGround(), low = []; run(6, 4, (g, pos, now) => low.push([now, groundLow(g)]), { G, t0: 5000, busy: now => now > 6000 && now < 6500 });
  const at = t => low.find(x => x[0] >= 5000 + t)[1]; assert.ok(at(900) > 0.9, 'down before'); assert.ok(at(1200) < 0.05, 'up 0.2 s into the swing: ' + at(1200)); assert.ok(at(2300) < 0.05, 'still up 0.8 s after'); assert.ok(at(3400) > 0.9, 'down again 1.9 s after: ' + at(3400));
});

test('in the air the trunk stays within 30 degrees of upright, the knees tuck on the way up and the legs reach down on the way down', () => {
  const dive = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), 1.4), out = new THREE.Quaternion(), feet = {};
  for (const vy of [6, -9]) { const G = newGround(), pos = new THREE.Vector3(0, 5, 0), vel = new THREE.Vector3(0, vy, 8);
    for (let t = 0; t < 0.6; t += DT) { pos.addScaledVector(vel, DT); stepGround(G, pos, vel, dive, UP, 'air', false, 0, DT, t * 1000); }
    const q = groundTrunk(G, dive, UP, out).clone().multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), groundLean(G))), tilt = V().set(0, 1, 0).applyQuaternion(q).angleTo(UP) * 180 / Math.PI;
    assert.ok(tilt < 30, 'the trunk is ' + tilt + ' degrees from upright at ' + vy + ' m/s'); feet[vy] = [0, 1].map(i => groundFoot(G, i, null, 0, V()));
    for (let i = 0; i < 2; i++) assert.ok(Math.abs(groundHand(G, i, false, V()).x) > 0.4, 'the arms are out for balance'); }
  for (let i = 0; i < 2; i++) { assert.ok(feet[6][i].y > feet[-9][i].y + 0.1, 'foot ' + i + ' is tucked on the way up'); assert.ok(feet[-9][i].y < -0.7 && feet[-9][i].z > -0.1 && feet[-9][i].z < 0.35, 'foot ' + i + ' is under him on the way down, not behind'); }
});

test('nothing of it is in a room without gravity, on a wall, on a rope or in a roll', () => {
  const s = { fr: {}, up: UP, contact: { n: new THREE.Vector3(0, 1, 0) } };
  assert.equal(groundMode(s, 0), null); assert.equal(groundMode(s, 14), 'ground'); assert.equal(groundMode({ ...s, contact: null }, 14), 'air');
  assert.equal(groundMode({ ...s, contact: { n: new THREE.Vector3(1, 0, 0) } }, 14), null); assert.equal(groundMode({ ...s, contact: null, line: {} }, 14), null); assert.equal(groundMode({ ...s, roll: {} }, 14), null);
  const G = newGround(); assert.equal(groundTrunk(G, Q, UP, new THREE.Quaternion()), Q);
});

test('pushing against a wall on his feet he stands; on the wall, off the street or climbing he does not', () => {
  const s = { fr: {}, up: UP, vel: V(), crawl: {}, grab: false, contact: { n: new THREE.Vector3(0, 0, 1) } }, near = () => 1.05, far = () => 1.3;
  assert.equal(atWall(s, 14, near), true); assert.equal(groundMode(s, 14, true), 'ground'); assert.equal(atWall(s, 0, near), false); assert.equal(atWall(s, 14, far), false);
  assert.equal(atWall({ ...s, grab: true }, 14, near), false); assert.equal(atWall({ ...s, vel: new THREE.Vector3(0, 7, 0) }, 14, near), false); assert.equal(atWall({ ...s, crawl: null }, 14, near), false);
  assert.equal(groundMode({ ...s, up: new THREE.Vector3(1, 0, 0) }, 14, true), null, 'and only upright');
});
