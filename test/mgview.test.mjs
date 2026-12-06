// The machine gun's prompt and its HUD wording, against a real Hull world.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createWorld, MG } from '../src/sim/index.js';
import { mountable, gunOf, gunState, heatWord, tracerSpan, TRACER } from '../src/client/mgview.js';

const hull = () => createWorld({ map: 'hull', seed: 3 });

test('the gun is offered only to a soldier within reach of its seat whose hands are free', () => {
  const w = hull(), g = w.guns[0], s = w.soldiers[0];
  assert.equal(mountable(w, s), null, 'at the gate the gun is far away');
  s.pos.copy(g.seat).x += MG.reach - 0.2; assert.equal(mountable(w, s), g);
  s.pos.copy(g.seat).x += MG.reach + 0.2; assert.equal(mountable(w, s), null);
  s.pos.copy(g.seat); s.fr.arms = true; assert.equal(mountable(w, s), null, 'frozen arms cannot take it');
  s.fr.arms = false; g.by = 5; assert.equal(mountable(w, s), null, 'a gun somebody is on is not offered');
});

test('a world with no guns offers none and names none', () => {
  const w = createWorld({ seed: 3 }); assert.equal(w.guns, undefined);
  assert.equal(mountable(w, w.soldiers[0]), null); assert.equal(gunOf(w, w.soldiers[0]), null);
});

test('the gun a soldier is on is the one his mount names', () => {
  const w = hull(), s = w.soldiers[0]; assert.equal(gunOf(w, s), null); s.mount = 0; assert.equal(gunOf(w, s), w.guns[0]);
});

test('heat reads cool, warm, then hot in the last third, and a jam counts down in tenths', () => {
  assert.equal(heatWord(0), 'cool'); assert.equal(heatWord(0.4), 'warm'); assert.equal(heatWord(0.7), 'hot');
  assert.deepEqual(gunState({ heat: 0.5, jam: 0 }), { jam: 0, pct: 50, word: 'warm', warn: false });
  assert.deepEqual(gunState({ heat: 1, jam: 1.31 }), { jam: 1.4, pct: 100, word: 'hot', warn: true });
  assert.equal(gunState({ heat: 0.9, jam: 0 }).warn, true);
});

test('a tracer is a short piece of the shot and never longer than it', () => {
  assert.deepEqual(tracerSpan(50, 0), [0, TRACER]); assert.deepEqual(tracerSpan(50, 1), [50 - TRACER, 50]); assert.deepEqual(tracerSpan(3, 0.5), [0, 3]);
});
