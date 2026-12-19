// The crouch draft (sim: W.crouch, the sandbox's `crouch` op): Tuck held with something under the body lowers it; in free flight Tuck is the tuck and the roll as ever. Off, nothing differs.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createWorld, step, setCommand, emptyCommand, stateHash, hitR, eyeOf, GRAV, FOREST, R, EYE, CROUCH, V3 } from '../src/sim/index.js';
import { stillBots } from './helpers.mjs';

const mk = o => stillBots(createWorld({ battle: 'duel', seats: [0], seed: 7, ...o }));
const tick = (w, n, f) => { for (let i = 0; i < n; i++) { const c = emptyCommand(); f && f(c, i); setCommand(w, 0, c); step(w); } };
const sbx = (w, on) => tick(w, 1, c => { c.sbx = [{ op: 'crouch', on }]; });
const floor = (o, on) => { const w = mk({ map: 'forest', sandbox: true, ...o }), s = w.pilots[0].soldier; s.pos.set(0, FOREST.floor + R + 0.5, 0); s.vel.set(0, 0, 0); s.grab = false; s.contact = null; sbx(w, !!on); tick(w, 90); return { w, s }; };
const air = (on, map = 'forest') => { const w = mk({ map, sandbox: true }), s = w.pilots[0].soldier; s.pos.set(0, map === 'forest' ? FOREST.floor + R + 12 : 0, 0); s.vel.set(0, 0, 0); s.grab = false; s.contact = null; sbx(w, !!on); return { w, s }; };
const wall = on => { const w = mk({ map: 'steel', sandbox: true }), s = w.pilots[0].soldier; s.pos.set(0, 0, 0); s.vel.set(0, 0, 0); s.grab = false; s.contact = null; sbx(w, !!on); for (let i = 0; i < 2000 && !s.contact; i++) { s.vel.set(0, -6, 0); tick(w, 1, c => { c.grab = true; }); } return { w, s }; };

test('crouch is off unless the sandbox op turns it on: Tuck on a floor tucks and nothing more, and the world has no flag', () => {
  const { w, s } = floor(); tick(w, 20, c => { c.tuck = true; }); assert.equal(w.crouch, undefined); assert.equal(s.tucked, true); assert.equal(s.crouched, false); assert.equal(hitR(w, s), R);
});

test('with it on, Tuck held on a floor crouches: the eye drops, the hit ball is the small one, the walk is slower, and releasing Tuck stands up', () => {
  const { w, s } = floor({}, true); assert.equal(w.crouch, true); const eye = eyeOf(s, V3()).y - s.pos.y; assert.ok(Math.abs(eye - EYE) < 1e-9);
  tick(w, 10, c => { c.tuck = true; }); assert.equal(s.crouched, true); assert.equal(s.tucked, true);
  assert.ok(Math.abs(eyeOf(s, V3()).y - s.pos.y - (EYE - CROUCH.eye)) < 1e-9); assert.equal(hitR(w, s), GRAV.rollR);
  tick(w, 10); assert.equal(s.crouched, false, 'let go: standing'); assert.equal(hitR(w, s), R); assert.ok(Math.abs(eyeOf(s, V3()).y - s.pos.y - EYE) < 1e-9);
  const speed = crouch => { const f = floor({}, true); tick(f.w, 40, c => { c.move = [0, 1]; c.tuck = crouch; }); return f.s.vel.length(); };
  const walk = speed(false), slow = speed(true); assert.ok(slow > 0 && slow < walk * 0.7, `${slow} vs ${walk}`);
});

test('with it on, Tuck held while holding a wall crouches too, and in free flight it does not', () => {
  const { w, s } = wall(true); tick(w, 5, c => { c.grab = true; c.tuck = true; }); assert.equal(s.crouched, true); assert.equal(s.tucked, true);
  const f = air(true, 'steel'); tick(f.w, 30, c => { c.tuck = true; }); assert.equal(f.s.contact, null); assert.equal(f.s.tucked, true); assert.equal(f.s.crouched, false); assert.equal(hitR(f.w, f.s), R);
  const g = air(true); tick(g.w, 5, c => { c.tuck = true; }); assert.equal(g.s.crouched, false, 'in the air under gravity too');
});

test('crouching is a tuck as before: no push-off without gravity, a push-off (the jump) under gravity', () => {
  const { w, s } = wall(true); tick(w, 5, c => { c.grab = true; c.tuck = true; }); tick(w, 3, c => { c.grab = true; c.tuck = true; c.push = { dir: [0, 1, 0], power: 1 }; }); assert.ok(s.vel.length() < 1e-6, 'knees up: no push');
  const f = floor({}, true); tick(f.w, 3, c => { c.tuck = true; c.push = { dir: [0, 1, 0], power: 1 }; }); assert.ok(f.s.vel.y > 5, `jumped crouched: ${f.s.vel.y}`);
});

test('the roll and the tuck in the air are the same with the flag and without it, tick for tick', () => {
  const run = on => { const { w, s } = air(on); const out = []; tick(w, 3, c => { c.tuck = true; c.move = [1, 0]; }); out.push(s.roll && s.roll.kind, s.vel.length().toFixed(4), w.tick < s.smallT); tick(w, 60, (c, i) => { c.tuck = i < 20; }); out.push(s.pos.y.toFixed(4), s.tucked); return out; };
  assert.deepEqual(run(true), run(false)); assert.equal(run(true)[0], 'air');
  const ground = on => { const { w, s } = floor({}, on); tick(w, 3, c => { c.tuck = true; c.move = [0, 1]; }); return [s.roll && s.roll.kind, s.vel.length().toFixed(4)]; };
  assert.deepEqual(ground(true), ground(false)); assert.equal(ground(true)[0], 'ground');
});

test('a world with the switch never turned on hashes as before, and turning it off stands everyone up', () => {
  const play = on => { const { w } = floor({}, on); tick(w, 120, (c, i) => { c.tuck = i % 40 < 15; c.move = [0, i % 70 < 30 ? 1 : 0]; }); return stateHash(w); };
  assert.equal(play(false), play(false)); assert.notEqual(play(true), play(false));
  const { w, s } = floor({}, true); tick(w, 10, c => { c.tuck = true; }); assert.equal(s.crouched, true); sbx(w, false); assert.equal(s.crouched, false); assert.equal(w.crouch, undefined);
  const plain = mk({ map: 'forest' }); tick(plain, 1, c => { c.sbx = [{ op: 'crouch', on: true }]; }); assert.ok(!plain.crouch, 'a world that is not the sandbox does not honour it');
});
