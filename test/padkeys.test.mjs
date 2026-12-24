import { test } from 'node:test';
import assert from 'node:assert/strict';
import { cleanPad, rebindPad, setPad, padButton, padButtonName, padName, input, PAD_ACTS, PAD_PRESETS } from '../src/client/keys.js';

test('a controller button given to another act swaps with it, so none is left without one, and the words follow', () => {
  setPad('standard'); assert.equal(padName('push'), 'A'); assert.ok(rebindPad(0, 1)); assert.equal(padButton(0), 1); assert.equal(padButton(1), 0); assert.equal(padName('push'), 'B'); assert.equal(padName('use'), 'A'); assert.equal(padName('reload'), 'hold A');
  assert.equal(new Set(PAD_ACTS.map(padButton)).size, PAD_ACTS.length); assert.ok(!rebindPad(0, 9) && !rebindPad(0, 12)); assert.equal(padButton(0), 1); setPad('standard');
});
test('on a PlayStation controller every button in a line has its own name, and out of the body is always both sticks', () => {
  input.ps = true; try { assert.equal(padName('throw'), 'L2 + Triangle'); assert.equal(padButtonName(2), 'Square'); rebindPad(10, 0); assert.equal(padName('ghost'), 'L3 + R3'); assert.equal(padName('last'), 'Cross'); } finally { input.ps = false; setPad('standard'); }
});
test('Shooter puts Reload on X and Tuck on B, and a broken saved map is the standard one', () => {
  setPad('shooter'); assert.equal(padName('reload'), 'hold X'); assert.equal(padName('tuck'), 'B'); setPad('standard'); const made = cleanPad(null);
  for (const v of [4, { 0: 1 }, { ...made, 0: 9 }, { ...made, 0: 1 }]) assert.deepEqual(cleanPad(v), made); for (const p of Object.keys(PAD_PRESETS)) assert.equal(new Set(Object.values(cleanPad({ ...made, ...PAD_PRESETS[p] }))).size, PAD_ACTS.length);
});
