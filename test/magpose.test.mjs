// How a change of magazine is drawn (magpose.js), against the stages the rules have (AMMO)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { AMMO } from '../src/sim/index.js';
import { changePose, newPose, litRounds, magTone } from '../src/client/magpose.js';

const CASES = []; for (const kind of ['gun', 'm24']) for (const drop of [false, true]) CASES.push([kind, drop, AMMO[kind][drop ? 'drop' : 'keep']]);
test('A magazine is drawn in the gun exactly while the rules have one there, and the new one slides home as they put it in', () => {
  for (const [kind, drop, C] of CASES) for (let t = 0; t < C.t; t += 1 / 60) { const p = changePose(t, C, drop), no = t >= C.out && t < C.in; assert.equal(p.seated, !no, `${kind} ${drop} ${t}`); if (!no) assert.equal(p.held, null); }
  for (const [, drop, C] of CASES) { const p = changePose(C.in - 1e-4, C, drop); assert.equal(p.held, 'new'); assert.ok(p.slide < 0.01 && p.belt < 0.01, 'at the well, all the way in'); }
});
test('A magazine kept goes to the belt in the hand; one dropped never is in the hand, and the wrist throws it', () => {
  for (const [, drop, C] of CASES) { const seen = new Set(); let flick = 0, belt = 0; for (let t = 0; t < C.t; t += 1 / 120) { const p = changePose(t, C, drop); if (p.held) seen.add(p.held); flick = Math.max(flick, p.flick); if (p.held === 'old') belt = p.belt; }
    assert.deepEqual([...seen], drop ? ['new'] : ['old', 'new']); assert.equal(flick > 0.9, drop); if (!drop) assert.ok(belt > 0.98, 'it reaches the belt before the hand lets it go'); }
});
test('Nothing in a change jumps from one frame to the next, and it begins and ends at rest', () => {
  for (const [kind, drop, C] of CASES) for (const from of [0, C.out]) { let was = null; for (let t = from; t < C.t; t += 1 / 60) { const p = changePose(t, C, drop, from); if (was) for (const k of ['gun', 'hand']) assert.ok(Math.abs(p[k] - was[k]) < 0.2, `${kind} ${k} at ${t}`); if (was && was.held && was.held === p.held) assert.ok(Math.abs(p.belt - was.belt) < 0.15 && Math.abs(p.slide - was.slide) < 0.25, `${kind} ${t}`); was = { ...p }; }
    assert.ok(was.gun < 0.05 && was.hand < 0.05); assert.ok(changePose(from, C, drop, from).gun < 0.01); }
  assert.deepEqual(changePose(null, null, false), newPose());
});
test('The gun lights its new rounds up from none, and warns when few are left', () => {
  const C = AMMO.gun.keep; assert.equal(litRounds(20, changePose(C.in, C, false).light), 0); assert.equal(litRounds(20, changePose(C.t - 1e-3, C, false).light), 20);
  assert.deepEqual([0, 5, 6].map(n => magTone('gun', n)), ['none', 'low', 'ok']); assert.deepEqual([1, 2].map(n => magTone('m24', n)), ['low', 'ok']);
});
