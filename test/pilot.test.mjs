import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { pilotParts, triangles, scarfWind, streakOf, gasLeft, PILOT, rangeMark, trimGlow, RANGE } from '../src/client/pilot.js';

// how many of each part a body draws (render.js: one torso, head and visor, two of every limb, glove, finger and boot)
const USE = { torso: 1, head: 1, visor: 1, upper: 2, fore: 2, thigh: 2, shin: 2, hand: 2, fing: 2, boot: 2 };
const perPilot = parts => Object.entries(parts).reduce((n, [k, g]) => n + triangles(g) * USE[k], 0);

test('a pilot at Low costs no more triangles than the old suit plus 15%, and High is the finer of the two', () => {
  const suit = 3604 - 72; // the old suit's body parts (rounded boxes, capsules and balls), without its swords
  const lo = perPilot(pilotParts(true)), hi = perPilot(pilotParts(false));
  assert.ok(lo <= suit * 1.15, `Low: ${lo} triangles`); assert.ok(hi > lo, `High ${hi} is finer than Low ${lo}`);
});

test('every part of a pilot carries the attributes the shared materials read, so the torso can be one merged shape', () => {
  const p = pilotParts(true);
  for (const [k, g] of Object.entries(p)) for (const a of ['position', 'normal', 'color', 'aAcc', 'aTail', 'aGauge']) assert.ok(g.attributes[a], `${k} has ${a}`);
  const t = p.torso.attributes, tail = Array.from(t.aTail.array).filter(v => v > 0).length, lit = Array.from(t.aGauge.array).filter(v => v >= 0).length, acc = Array.from(t.aAcc.array).filter(v => v > 0.5).length;
  assert.ok(tail > 0 && lit > 0 && acc > 0, `the torso holds a scarf (${tail}), a window (${lit}) and the army's colour (${acc})`);
});

test('the scarf lies back from the neck, never down between the legs, when a pilot is still, and streams back from the way it flies when it is fast', () => {
  const down = new THREE.Vector3(0, -1, 0), out = [0, 0, 0, 0];
  scarfWind(new THREE.Vector3(0, 0, 0), down, out); assert.ok(out[1] < -0.6 && out[2] < -0.6 && out[3] === 0, `still, it lies down and back: ${out}`);
  scarfWind(new THREE.Vector3(0, 0, 32), down, out); assert.ok(out[2] < -0.95 && out[3] === 1, `at 32 m/s it streams back: ${out}`);
});

test('the streak shows only over 30 m/s, and the tank reads 0 to 1', () => {
  assert.equal(streakOf(29.9), 0); assert.ok(streakOf(31) > 0 && streakOf(31) < 1); assert.equal(streakOf(60), 1);
  assert.equal(gasLeft(3, 6), 0.5); assert.equal(gasLeft(-1, 6), 0); assert.equal(gasLeft(9, 6), 1);
  assert.ok(PILOT.launch[0].x < 0 && PILOT.launch[1].x > 0, 'the left launcher is on the left hip');
});

test('the side mark over a pilot is absent up to 40 m, full by 60, and keeps its size on the screen past that, while the trim glows brighter only with distance', () => {
  assert.equal(rangeMark(20).k, 0); assert.equal(rangeMark(40).size, 0); assert.ok(rangeMark(50).k > 0 && rangeMark(50).k < 1); assert.equal(rangeMark(60).k, 1);
  assert.ok(Math.abs(rangeMark(120).size / 120 - rangeMark(80).size / 80) < 1e-9, 'past 60 m its size grows with distance, so its size on the screen stays put');
  assert.ok(rangeMark(80).lift > RANGE.lift, 'it is lifted clear of the helmet');
  assert.equal(trimGlow(10), 1); assert.equal(trimGlow(30), 1); assert.equal(trimGlow(100), 3.5); assert.ok(trimGlow(60) > 1 && trimGlow(60) < 3.5);
});
