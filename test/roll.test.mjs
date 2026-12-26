// The landing roll (createWorld's `roll`, gravity.landRoll): Tuck held as a body meets a surface fast, in a room with gravity
import test from 'node:test';
import assert from 'node:assert/strict';
import { createWorld, step, setCommand, emptyCommand, drainEvents, bind, stateHash, rollOf, GRAV, STEP, H } from '../src/sim/index.js';

// a pilot h metres over the street (or the forest's floor), going 8 m/s along it; `cmd(c, k)` writes each tick's command, k the ticks since the fall was stopped (-1 until then)
const drop = (h, cmd, o = {}) => {
  const { map = 'city', vx = 8, ticks = 150, ...more } = o, w = createWorld({ battle: 'duel', map, crouch: true, freeHands: true, roll: true, lines: 'endless', seats: [0], seed: 7, noIntro: true, sandbox: true, ...more }); bind(w); for (let i = 0; i < 5; i++) step(w);
  const s = w.pilots[0].soldier; for (const b of w.soldiers) if (b !== s) { b.pos.set(150, s.pos.y + 10, 150); b.puppet = true; }
  s.pos.set(-10, s.pos.y + h, 20); s.vel.set(vx, 0, 0); s.grab = false; s.contact = null; s.crawl = null; drainEvents(w);
  const ev = [], along = [], prog = []; let at = -1, into = 0;
  for (let i = 0; i < 600 && (at < 0 || i - at < ticks); i++) { const c = emptyCommand(); c.aim = [0, 0, 1]; cmd(c, at < 0 ? -1 : i - at); setCommand(w, 0, c); const vy = s.vel.y; step(w);
    if (at < 0 && s.vel.y > vy) { at = i; into = -vy; } if (at >= 0) { along.push(Math.hypot(s.vel.x, s.vel.z)); prog.push(rollOf(w, s)); } ev.push(...drainEvents(w).filter(e => e.id === s.id)); }
  return { w, s, ev, along, prog, into, rolls: ev.filter(e => e.type === 'roll') };
};
const tuck = c => { c.tuck = true; }, none = () => {};

test('with Tuck held a 5 m drop onto the street is a roll, one event and 0.6 s of it, and without Tuck it is the landing it always was', () => {
  const a = drop(5, tuck), b = drop(5, none);
  assert.equal(a.rolls.length, 1); assert.equal(a.rolls[0].kind, 'land'); assert.ok(Math.abs(a.rolls[0].speed - a.into) < 0.5, 'the event says how fast he came in');
  assert.equal(a.prog.filter(p => p >= 0).length, GRAV.rollLand); assert.ok(a.prog[1] < a.prog[10] && a.prog[10] < a.prog[GRAV.rollLand - 1] && a.prog[GRAV.rollLand - 1] <= 1, 'its progress runs from 0 to 1');
  assert.equal(a.prog[GRAV.rollLand + 2], -1); assert.equal(a.s.roll, null);
  assert.equal(b.rolls.length, 0); assert.ok(b.prog.every(p => p === -1)); assert.ok(b.s.grab && b.along[40] === 0, 'no Tuck: the fold, and standing still');
});

test('the roll carries the fall along the street: 15 m down at 8 m/s is 18 m/s along it, where the plain landing has 8 and is slowing', () => {
  const a = drop(15, tuck), b = drop(15, none), all = Math.hypot(8, a.into);
  assert.ok(Math.abs(a.along[12] - all * GRAV.rollKeep) < 0.5, `${a.along[12]} of ${all}`); assert.ok(a.along[12] > 18 && b.along[12] <= 8.01);
  assert.ok(a.s.vel.x >= 0 && Math.abs(a.s.vel.z) < 1e-6, 'the way he was going, not the way he looks');
  assert.ok(Math.abs(drop(60, tuck).along[12] - GRAV.rollTop) < 1e-6, 'and no more than rollTop, however far the fall');
});

test('a fall straight down rolls the way he looks', () => {
  const a = drop(15, tuck, { vx: 0 }); assert.equal(a.rolls.length, 1); assert.ok(a.s.pos.z > 21 && Math.abs(a.s.pos.x + 10) < 1e-6);
});

test('he comes out of the roll on his feet: with the walk key held and Tuck let go he walks on at the walk speed, and with no key he stops', () => {
  const a = drop(15, (c, k) => { c.tuck = k < 5; c.move = [0, 1]; });
  assert.ok(a.along[GRAV.rollLand + 3] > GRAV.walk, 'faster than a walk as he comes up'); assert.ok(a.s.crawl && Math.abs(a.along[149] - GRAV.walk) < 0.01 && a.s.contact, `${a.along[149]}`);
  const b = drop(15, (c, k) => { c.tuck = k < 5; }); assert.ok(b.s.grab && b.along[149] === 0);
});

test('in the roll the hands are busy: no shot, no cut, no rope and no jump, and all of them work again after it', () => {
  const acts = (c, k) => { c.tuck = k < 5; if (k < 0) return; if (k % 12 === 2) { c.fire = true; c.slash = k % 24 === 2; c.push = { dir: [0, 1, 0], power: 1 }; } c.line = k % 12 < 6 ? 1 : 0; c.aim = [0, 0.3, 0.95]; };
  const a = drop(15, acts, { ticks: GRAV.rollLand - 1 }), kinds = [...new Set(a.ev.map(e => e.type))];
  assert.deepEqual(kinds.filter(k => k !== 'roll' && k !== 'step'), []); assert.ok(!a.s.line && a.s.contact, 'still on the street');
  const b = drop(15, acts, { ticks: GRAV.rollLand + 40 }), after = new Set(b.ev.map(e => e.type)); assert.ok(after.has('push') || after.has('jump'), [...after].join()); assert.ok(after.has('line') || after.has('linemiss'), [...after].join());
});

test('a hop that lands slower than rollFrom does not roll: Tuck there is the crouch', () => {
  const a = drop(0.25, tuck); assert.ok(a.into < GRAV.rollFrom); assert.equal(a.rolls.length, 0); assert.ok(a.s.crouched && a.s.grab && !a.s.roll);
});

test('a world made without roll never rolls, and lands the same with Tuck as a world with it lands without', () => {
  const a = drop(15, tuck, { roll: false }), b = drop(15, none, { roll: false }), c = drop(15, none);
  assert.equal(a.rolls.length, 0); assert.ok(a.prog.every(p => p === -1)); assert.deepEqual(a.along.slice(0, 40), b.along.slice(0, 40)); assert.equal(stateHash(b.w), stateHash(c.w));
});

test('in the forest a roll takes the stagger off a 40 m fall, and a fall that takes the legs is not rolled', () => {
  const a = drop(40, tuck, { map: 'forest' }), b = drop(40, none, { map: 'forest' }), c = drop(55, tuck, { map: 'forest' });
  assert.equal(a.rolls.length, 1); assert.ok(!a.ev.some(e => e.type === 'impact') && a.s.stunT < 0); assert.equal(b.ev.find(e => e.type === 'impact').tier, 'stagger');
  assert.ok(c.into >= GRAV.hurtLegs); assert.equal(c.rolls.length, 0); assert.ok(c.s.fr.legs);
});

test('a room with no gravity never rolls: Tuck into a wall at 12 m/s is what it always was', () => {
  const fly = roll => { const w = createWorld({ battle: 0, map: 'steel', crouch: true, freeHands: true, roll, seats: [0], seed: 7 }); bind(w); const s = w.pilots[0].soldier; s.pos.set(0, 0, 0); s.vel.set(12, 0, 0); s.grab = false; s.contact = null; s.crawl = null; const ev = [];
    for (let i = 0; i < 60 * (H / 12 + 1); i++) { const c = emptyCommand(); c.tuck = true; setCommand(w, 0, c); step(w); ev.push(...drainEvents(w).filter(e => e.type === 'roll')); assert.equal(rollOf(w, s), -1); } return { w, s, ev }; };
  const a = fly(true), b = fly(false); assert.ok(a.s.contact || a.s.vel.x < 12, 'he met the wall'); assert.deepEqual(a.ev, []); assert.equal(stateHash(a.w), stateHash(b.w));
});

test('a bot that holds Tuck at a fast landing rolls by the same rule, and the battle replays to the same hash', () => {
  const run = () => { const w = createWorld({ battle: 'duel', map: 'forest', crouch: true, freeHands: true, roll: true, pilots: 0, seed: 7 }); bind(w); const b = w.soldiers[0]; b.pos.y += 15; b.vel.set(6, 0, 0); b.grab = false; b.contact = null; b.crawl = null; let rolls = 0;
    for (let i = 0; i < 240; i++) { b.ai.cmd.tuck = true; step(w); rolls += drainEvents(w).filter(e => e.type === 'roll' && e.id === b.id).length; } return { rolls, hash: stateHash(w) }; };
  const a = run(), b = run(); assert.ok(a.rolls >= 1); assert.deepEqual(a, b);
});
