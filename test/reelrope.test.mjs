// The rope that reels (createWorld's reelRope, gravity.reelRope): under gravity, the weightless rooms' rope. The City asks for it.
import test from 'node:test';
import assert from 'node:assert/strict';
import { Vector3 } from 'three';
import { createWorld, step, setCommand, emptyCommand, bind, stateHash, LINE, STEP } from '../src/sim/index.js';
import { SCENES } from '../src/sim/scenes.js';
import { CASES } from '../src/sandbox/cases.js';

const PINNED = 'ce3c9000'; // (stateHash of this very flight on the commit before reelRope)
const AIM = new Vector3(0, 0.55, -1).normalize().toArray();
// the test room's swing: in the air over the street, flying down it
const world = (more = {}) => { const w = createWorld({ battle: 'duel', map: 'city', crouch: true, lines: 'endless', seats: [0], seed: 11, sandbox: true, reelRope: true, ...more }); bind(w); for (let i = 0; i < 60; i++) step(w);
  const s = w.pilots[0].soldier; for (const o of w.soldiers) if (o !== s) { o.pos.set(150, -70, 150); o.puppet = true; } s.pos.set(22, -44, 138); s.vel.set(0, 4, -20); s.contact = null; s.grab = false; return { w, s }; };
const hold = (w, n, line = 1, move = [0, 0], each) => { for (let i = 0; i < n; i++) { const c = emptyCommand(); c.aim = AIM; c.line = line; c.move = move; setCommand(w, 0, c); step(w); if (each) each(); } };

test('in a City world with reelRope a rope reels its soldier in by itself, and W or S change nothing', () => {
  const { w, s } = world(); s.vel.set(0, 0, 0); hold(w, 1); const r0 = s.line.r; hold(w, 30); assert.ok(s.line.u > LINE.reel * 0.9 && s.line.u <= LINE.reel, 'the reel: ' + s.line.u); assert.ok(s.line.r < r0 - 4, r0 + ' to ' + s.line.r);
  for (const my of [1, -1]) { const o = world(); o.s.vel.set(0, 0, 0); hold(o.w, 31, 1, [0, my]); assert.equal(o.s.line.u, s.line.u, 'the reel with the move key ' + my); } // (the keys still steer the trim jets, so only the reel is compared)
});
test('with reelRope the angular momentum about the anchor is kept while the rope shortens, but for what gravity turns', () => {
  const { w, s } = world(); hold(w, 1); const at = s.line.at.clone(), L = () => new Vector3().subVectors(s.pos, at).cross(s.vel), L0 = L(), turned = new Vector3(), r0 = s.line.r;
  hold(w, 60, 1, [0, 0], () => turned.add(new Vector3().subVectors(s.pos, at).cross(new Vector3(0, -w.gravity * STEP, 0))));
  assert.ok(s.line && !s.line.wraps.length && !s.contact && s.line.r < r0 - 2, 'a clean second on the rope');
  assert.ok(L().sub(turned).distanceTo(L0) < L0.length() * 0.04, L().sub(turned).toArray() + ' against ' + L0.toArray());
});
test('with reelRope letting go leaves on the tangent: the rope adds nothing as it comes off, and gravity goes on', () => {
  const { w, s } = world(); hold(w, 50); const v = s.vel.clone(), out = new Vector3().subVectors(s.pos, s.line.at).normalize();
  assert.ok(Math.abs(v.dot(out)) < v.length() * 0.5, 'mostly across the rope'); hold(w, 1, 0); assert.ok(!s.line);
  assert.ok(s.vel.distanceTo(v.add(new Vector3(0, -w.gravity * STEP, 0))) < 1e-9); const y = s.vel.y; hold(w, 1, 0); assert.ok(s.vel.y < y);
});
test('with reelRope the rope catches with no kick, and gravity still acts on a soldier who hangs', () => {
  const { w, s } = world(); const v = s.vel.clone(); hold(w, 1); assert.ok(s.line && s.vel.distanceTo(v) < w.gravity * STEP + 1e-6, 'no kick');
  s.vel.set(0, 0, 0); hold(w, 300); assert.ok(s.line && s.line.u === 0 && s.pos.y < s.line.at.y - 1 && s.pos.distanceTo(s.line.at) < LINE.min + 0.01 && s.vel.length() < 2, 'wound in, he hangs under what the rope is on, still: ' + s.pos.toArray());
});
test('a City world without reelRope replays as it did before there was one', () => {
  const { w } = world({ reelRope: false }); hold(w, 180); assert.equal(w.reelRope, undefined); assert.equal(stateHash(w), PINNED);
  const o = createWorld({ battle: 'duel', map: 'dojo', seats: [0], reelRope: true }); assert.equal(o.reelRope, undefined, 'a weightless room has its own rope already');
});
test('the Training City asks for reelRope, the test room\'s City for a body with weight by its name, and the old scene stays as recordings of it need it', () => {
  const by = id => SCENES.find(x => x.id === id); assert.equal(by('city2').world.reelRope, true); assert.equal(by('city').world.reelRope, undefined);
  for (const c of CASES.filter(c => c.room === 'City')) { assert.equal(c.scene.world.moves, 'weight', c.id); assert.ok(!c.scene.world.reelRope && !c.scene.world.wallMoves, c.id); }
});
