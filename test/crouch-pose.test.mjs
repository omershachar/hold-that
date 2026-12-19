// The tactical crouch's body (client/rig.js TACT): on a floor with the draft on, the feet stand one ahead of the other, the back leans, and moving is small alternate steps with both feet on the floor.
// The floor is the sandbox's Floor switch: the `gravity` op in the cube. Off, the legs are as they were.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { step, setCommand, emptyCommand, STEP, V3 } from '../src/sim/index.js';
import { playScene } from '../src/sim/scenes.js';
import { poseLegs, TACT, HIP } from '../src/client/rig.js';

const MS = STEP * 1000;
function room(crouch) {
  const w = playScene('sandbox'), s = w.pilots[0].soldier; let now = 1000, held = {};
  const tick = (n, f) => { let r; for (let i = 0; i < n; i++) { const c = { ...emptyCommand(), q: [0, 0, 0, 1], aim: [0, 0, -1], ...(f ? f(i) : {}), ...held }; setCommand(w, 0, c); step(w); now += MS; r = poseLegs(s, s.q, now, STEP); } return r; };
  tick(1, () => ({ sbx: [{ op: 'gravity', g: 14 }, ...(crouch ? [{ op: 'crouch', on: true }] : [])] })); tick(150);
  return { w, s, tick, hold: h => { held = h; } };
}
// (the torso is drawn sunk, and the legs with it)
const floorY = (s, r, i) => { const f = r.feet[i].clone().applyQuaternion(s.q).add(s.pos); return f.y - r.sink; };

test('crouched on a floor: the back leans forward, the feet stand one ahead of the other on the floor, and the body is lower', () => {
  const { s, tick, hold } = room(true); const stand = tick(30).lean; const y0 = s.pos.y; hold({ tuck: true }); const r = tick(60);
  assert.equal(s.crouched, true); assert.ok(Math.abs(r.lean - TACT.lean) < 0.01, `leans ${r.lean}`); assert.equal(stand, 0, 'standing: no lean');
  assert.ok(Math.abs(r.feet[0].z - r.feet[1].z - 2 * TACT.stagger) < 0.06 || Math.abs(r.feet[1].z - r.feet[0].z - 2 * TACT.stagger) < 0.06, `staggered ${r.feet[0].z} ${r.feet[1].z}`);
  for (const i of [0, 1]) assert.ok(Math.abs(floorY(s, r, i) - (y0 - 1.05 + 0.1)) < 0.12, `foot ${i} is on the floor`);
  assert.ok(r.sink > 0.35, 'the torso has sunk');
});

test('crouched and moving: small alternate steps, both feet near the floor, and a stop settles them', () => {
  const { s, tick, hold } = room(true); hold({ tuck: true }); tick(40); hold({ tuck: true, move: [0, 1] }); const lo = [1e9, 1e9], hi = [-1e9, -1e9]; let up = 0, r;
  for (let i = 0; i < 120; i++) { r = tick(1); if (i < 30) continue; for (const k of [0, 1]) { lo[k] = Math.min(lo[k], r.feet[k].z); hi[k] = Math.max(hi[k], r.feet[k].z); } up = Math.max(up, floorY(s, r, 0) - floorY(s, r, 1), floorY(s, r, 1) - floorY(s, r, 0)); }
  assert.ok(s.vel.length() > 1 && s.vel.length() < 7, `a slow pace ${s.vel.length()}`); assert.ok(r.low > 0.9);
  for (const k of [0, 1]) { assert.ok(hi[k] - lo[k] > 0.15, `foot ${k} steps (${hi[k] - lo[k]})`); assert.ok(hi[k] - lo[k] < 0.6, `foot ${k} stays small (${hi[k] - lo[k]})`); }
  assert.ok(up < 0.2, `a foot is never lifted far (${up})`);
  hold({ tuck: true }); r = tick(90); assert.ok(r.low < 0.05); assert.ok(Math.abs(r.feet[0].z - r.feet[1].z) > TACT.stagger, 'stopped: staggered again');
});

test('with the draft off, Tuck on a floor changes nothing: no lean, no stagger, the legs as they were', () => {
  const { s, tick, hold } = room(false); hold({ tuck: true }); const r = tick(60);
  assert.equal(s.crouched, false); assert.equal(r.lean, 0); assert.ok(Math.abs(r.feet[0].z - r.feet[1].z) < 2 * TACT.stagger - 0.1, 'not staggered');
  hold({ move: [0, 1] }); const m = tick(60); assert.equal(m.lean, 0); assert.equal(m.low, 0);
});
