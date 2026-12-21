import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createMirror, applySnapshot, encodeSnapshot, worldConfig } from '../src/net/protocol.js';
import { createWorld, step, stateHash } from '../src/sim/index.js';

const BAD = ['__proto__', 'constructor', 'prototype'];
const WRITTEN = ['look', 'scale', 'hp', 'mount', 'respawnAt', 'reviveT', 'pilot', 'outT', 'trim', 'trimming', 'lines', 'contact', 'arc', 'windup'];
const clean = () => WRITTEN.every(k => !(k in Object.prototype) && !(k in Array.prototype) && !(k in Function.prototype));

test('a snapshot that names a soldier __proto__, constructor or prototype writes nothing onto any prototype and leaves the mirror as the honest snapshot would', () => {
  const w = createWorld({ battle: 'tdm', pilots: 1, seed: 3 }); for (let i = 0; i < 30; i++) step(w);
  const snap = JSON.parse(JSON.stringify(encodeSnapshot(w))), bad = JSON.parse(JSON.stringify(snap));
  for (const k of BAD) { bad.arena.timers.push([k, 5, 1]); (bad.arcs ||= []).push([k, 0, 0, 0, 0, 0, 0, 1, 0]); (bad.windups ||= []).push([k, 0, 0, 9, 0, 0, 1]); (bad.xs ||= []).push([k, 'abc', 1, 5]); }
  const a = createMirror(worldConfig(w)), b = createMirror(worldConfig(w)); applySnapshot(a, snap, 0); applySnapshot(b, bad, 0);
  assert.ok(clean(), 'no prototype gained a field'); assert.equal(stateHash(b), stateHash(a), 'the mirror is the same as with the honest snapshot');
  for (const k of BAD) { const p = JSON.parse(JSON.stringify(snap)); p.pilots[0][1] = k; p.pilots[0][4] = 0; applySnapshot(b, p, 0); }
  assert.ok(clean(), 'nor through a pilot row');
});
