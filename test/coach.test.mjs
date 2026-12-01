// The gravity rooms' lessons (src/client/coach.js): when a rope into a trunk is the moment for Grab's, and each lesson once a battle until it is learned.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createWorld, GRAV, V3 } from '../src/sim/index.js';
import { makeCoach, coachBattle, coachLearn, coachOffer, coachTrack, coachNow, ropeRush, brakeMost, LESSON_MS } from '../src/client/coach.js';

const rushing = () => {
  const w = createWorld({ map: 'forest', battle: 'duel', seats: [0], seed: 7 }), s = w.soldiers[0], trunk = w.stars.find(st => st.part === 'trunk');
  s.contact = null; s.line = { at: V3(trunk.max.x, trunk.c.y, trunk.c.z), body: null }; s.pos.set(trunk.max.x + 20, trunk.c.y, trunk.c.z); return { w, s, cache: new WeakMap() };
};

test('a rope pulling you fast into a trunk is the moment for Grab, once a battle and never again once you have braked', () => {
  const { w, s, cache } = rushing();
  s.vel.set(-(GRAV.hurt - 1), 0, 0); assert.equal(ropeRush(s, w.stars, cache), null, 'slower than a landing hurts');
  s.vel.set(-GRAV.hurt * 1.5, 0, 0); assert.equal(ropeRush(s, w.stars, cache), 'brake');
  s.vel.set(GRAV.hurt * 1.5, 0, 0); assert.equal(ropeRush(s, w.stars, cache), null, 'flying away from it');
  const c = makeCoach(); assert.equal(coachOffer(c, 'rush'), true); assert.equal(coachNow(c, 0, true), 'rush'); assert.equal(coachNow(c, LESSON_MS, true), null);
  assert.equal(coachOffer(c, 'rush'), false, 'not twice a battle'); coachBattle(c); coachLearn(c, 'rush'); assert.equal(coachOffer(c, 'rush'), false, 'not once learned');
});

test('the Grab lesson is offered only when Grab would brake you to a catch: gas, arms free, no stagger, under the brake\'s limit', () => {
  const { w, s, cache } = rushing(), go = v => { s.vel.set(-v, 0, 0); return ropeRush(s, w.stars, cache, false); };
  assert.equal(go(brakeMost(20) - 0.5), 'brake'); assert.equal(go(brakeMost(20) + 0.5), null, 'too fast for the brake');
  s.gas = 0; assert.equal(go(GRAV.hurt + 1), null, 'no gas'); s.gas = GRAV.gas;
  s.fr.arms = true; assert.equal(go(GRAV.hurt + 1), null, 'frozen arms'); s.fr.arms = false;
  s.vel.set(-(GRAV.hurt + 1), 0, 0); assert.equal(ropeRush(s, w.stars, cache, true), null, 'staggered');
});

test('a lesson ends with its moment, and the Grab lesson is learned by a catch, not by a press', () => {
  const c = makeCoach();
  coachTrack(c, { hang: true }); assert.equal(coachNow(c, 0, true), 'hang'); coachTrack(c, { hang: false }); assert.equal(coachNow(c, 1, true), null, 'let go: gone');
  coachTrack(c, { rush: 'brake', grab: false, rope: true }); assert.equal(coachNow(c, 2, true), 'rush'); coachTrack(c, { rope: false }); assert.equal(coachNow(c, 3, true), null, 'the rope gone: gone');
  assert.equal(coachTrack(c, { rush: 'brake', grab: true, rope: true }), null, 'a press is not a catch'); assert.equal(coachTrack(c, { rope: true, hang: true }), 'rush');
});
