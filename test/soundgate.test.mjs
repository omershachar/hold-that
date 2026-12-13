// What is made of a fight's sounds (soundgate.js): a few at once, a steady machine gun, and none laid down too late to be heard whole.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { makeGate, GATE, leadOf, mgAt, MG_STEP } from '../src/client/soundgate.js';

test('a moment has room for so many sounds and fewer of one kind, the next moment has room again, and a loud one always passes', () => {
  const g = makeGate(); let n = 0; for (let i = 0; i < 20; i++) if (g.ask('bump', 0.2, 1)) n++; assert.equal(n, GATE.same);
  for (let i = 0; i < 20; i++) if (g.ask('kind' + i, 0.2, 1)) n++; assert.equal(n, GATE.most); assert.ok(g.ask('bump', 1, 1)); assert.ok(g.ask('bump', 0.2, 1 + GATE.window + 0.001)); assert.ok(g.stats.refused > 0);
});
test('a machine gun fired 14 times a second sounds every shot, evenly, whatever steps the audio clock and the frames come in', () => {
  for (const step of [0.01, 0.0427]) { let last = -1, dropped = 0; const at = []; for (let i = 0; i < 140; i++) { const shot = i * 0.0714, frame = Math.ceil(shot * 60) / 60, clock = Math.floor(frame / step) * step, t = mgAt(clock, last); if (t < 0) { dropped++; continue; } at.push(t); last = t; }
    assert.equal(dropped, 0, `clock steps of ${step}`); for (let i = 1; i < at.length; i++) assert.ok(at[i] - at[i - 1] >= MG_STEP - 1e-9 && at[i] - at[i - 1] < 0.13); }
});
test('two guns at once do not pile up into an ever later rattle', () => { let last = -1; for (let i = 0; i < 200; i++) { const t = i * 0.0357, x = mgAt(t, last); if (x >= 0) { assert.ok(x - t <= 0.0701); last = x; } } });
test('a sound is laid ahead of the clock by more than one of the sound card\'s buffers, and by no more than a twentieth of a second', () => { for (const b of [0.003, 0.01, 0.02, 0.0427]) assert.ok(leadOf(b) > b && leadOf(b) <= 0.05); assert.ok(leadOf(undefined) >= 0.012); });
test('a far sound that has you in it is never refused, and loud ones take no room from the quiet', () => { const g = makeGate(); for (let i = 0; i < 20; i++) { assert.ok(g.ask('mgHit', 0.1, 1, true)); assert.ok(g.ask('zap', 1, 1)); } assert.ok(g.ask('bump', 0.1, 1)); });
