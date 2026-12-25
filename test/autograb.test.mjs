import test from 'node:test';
import assert from 'node:assert/strict';
import { PREFIX } from '../src/client/saves.js';

// settings.js reads the browser's storage as it loads, so each visit here is a fresh copy of the module over the same storage
const kept = new Map();
globalThis.localStorage = { get length() { return kept.size; }, key: i => [...kept.keys()][i] ?? null, getItem: k => kept.has(k) ? kept.get(k) : null, setItem: (k, v) => { kept.set(k, String(v)); }, removeItem: k => { kept.delete(k); } };
let n = 0; const visit = () => import(`../src/client/settings.js?visit=${++n}`);

test('Auto grab is on for a new player', async () => {
  kept.clear(); assert.equal((await visit()).SET.autoCatch, 1);
});

test('Auto grab comes back on once for a player it was turned off for, and turning it off after that sticks', async () => {
  kept.clear(); kept.set(PREFIX + 'settings', JSON.stringify({ autoCatch: 0, fov: 95 })); kept.set(PREFIX + 'autoGrabOff', 'true');
  const a = await visit(); assert.equal(a.SET.autoCatch, 1); assert.equal(a.SET.fov, 95, 'the rest is as it was');
  a.SET.autoCatch = 0; a.store.set('settings', a.SET);
  assert.equal((await visit()).SET.autoCatch, 0);
});
