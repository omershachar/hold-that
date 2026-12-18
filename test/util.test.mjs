// The small client helpers written once (src/client/util.js).
import test from 'node:test';
import assert from 'node:assert/strict';
import { esc, clock, canRecord } from '../src/client/util.js';

test('esc escapes the five characters that break markup or a quoted attribute, quotes of both kinds included', () => {
  assert.equal(esc(`<a href="x" title='y'>Tom & Jerry</a>`), '&lt;a href=&quot;x&quot; title=&#39;y&#39;&gt;Tom &amp; Jerry&lt;/a&gt;');
  assert.equal(esc("it's"), 'it&#39;s');
  assert.equal(esc('plain'), 'plain');
});
test('esc takes nothing and numbers', () => {
  assert.equal(esc(null), ''); assert.equal(esc(undefined), ''); assert.equal(esc(7), '7');
});
test('clock is m:ss, the seconds cut and never below zero', () => {
  assert.equal(clock(0), '0:00'); assert.equal(clock(9), '0:09'); assert.equal(clock(75.9), '1:15'); assert.equal(clock(600), '10:00'); assert.equal(clock(-3), '0:00');
});
test('canRecord is false where there is no microphone api', () => {
  assert.equal(typeof canRecord, 'function');
  const had = Object.getOwnPropertyDescriptor(globalThis, 'navigator');
  Object.defineProperty(globalThis, 'navigator', { value: {}, configurable: true });
  try { assert.equal(canRecord(), false); }
  finally { if (had) Object.defineProperty(globalThis, 'navigator', had); else delete globalThis.navigator; }
});
