// Toggle crouch, hold-to-prone, run-cancels-crouch/prone (with get-up slowdown), and crouch-slide while running (`stance: true`).
import test from 'node:test';
import assert from 'node:assert/strict';
import { createWorld, step, setCommand, emptyCommand, drainEvents, bind, stateHash, eyeOf, hitR, PRONE, CROUCH, SLIDE, DIVE, GRAV, EYE, R, STEP, V3 } from '../src/sim/index.js';
import { PLAY } from '../src/sim/playground.js';
import { worldConfig, worldOptions } from '../src/net/config.js';

const F = PLAY.floor, X = (PLAY.street.x[0] + PLAY.street.x[1]) / 2;
const HOLD = Math.round(PRONE.hold / STEP);
const W = [0, 1], FAST = { move: W, sprint: true, grab: true };

function makeRoom(more = {}) {
  const w = createWorld({ battle: 'duel', map: 'playground', moves: 'weight', crouch: true, stance: true, freeHands: true, roll: true, lines: 'endless', seats: [0], seed: 7, noIntro: true, sandbox: true, ...more });
  bind(w);
  for (let i = 0; i < 5; i++) step(w);
  const s = w.pilots[0].soldier, o = w.soldiers.find(x => x !== s);
  o.puppet = true; o.pos.set(100, F + R, 120);
  s.pos.set(X, F + R, 90); s.vel.set(0, 0, 0); s.contact = s.crawl = s.absorb = null;
  const tick = (n, cmd = {}) => {
    const ev = [];
    for (let i = 0; i < n; i++) {
      setCommand(w, 0, { ...emptyCommand(), q: [0, 0, 0, 1], aim: [0, 0, -1], ...(typeof cmd === 'function' ? cmd(i) : cmd) });
      step(w);
      ev.push(...drainEvents(w));
    }
    return ev;
  };
  tick(20);
  return { w, s, tick };
}
const flat = s => Math.hypot(s.vel.x, s.vel.z);

test('one press of C ducks and stays ducked after release; a second short press stands back up', () => {
  const { w, s, tick } = makeRoom();
  assert.equal(s.crouched, false);
  // Tap C (5 ticks held, then release)
  tick(5, { tuck: true }); assert.equal(s.crouched, true);
  tick(20, { tuck: false }); assert.equal(s.crouched, true, 'stays ducked after releasing C');
  assert.equal(hitR(w, s), GRAV.rollR);
  // Second short tap stands back up
  tick(5, { tuck: true }); tick(5, { tuck: false });
  assert.equal(s.crouched, false, 'second press stands up');
  assert.equal(hitR(w, s), R);
});

test('trying to run cancels crouch immediately', () => {
  const { s, tick } = makeRoom();
  tick(5, { tuck: true }); tick(10, { tuck: false }); assert.equal(s.crouched, true);
  tick(10, FAST);
  assert.equal(s.crouched, false, 'sprinting cancels crouch');
  assert.equal(s.sprints, true);
  tick(60, FAST);
  assert.ok(flat(s) > 12, `reached sprint speed: ${flat(s)}`);
});

test('holding C long goes from standing to crouching to lying down, and holding C long from crouching also lies down', () => {
  // From standing
  const a = makeRoom();
  a.tick(5, { tuck: true }); assert.equal(a.s.crouched, true); assert.equal(a.s.prone, false);
  a.tick(HOLD + 2, { tuck: true }); assert.equal(a.s.prone, true, 'held long -> prone');
  a.tick(20, { tuck: false }); assert.equal(a.s.prone, true, 'stays prone after release');
  // From already crouching
  const b = makeRoom();
  b.tick(5, { tuck: true }); b.tick(10, { tuck: false }); assert.equal(b.s.crouched, true); assert.equal(b.s.prone, false);
  b.tick(HOLD + 5, { tuck: true }); assert.equal(b.s.prone, true, 'held long from crouch -> prone');
  b.tick(15, { tuck: false }); assert.equal(b.s.prone, true);
});

test('from lying down, one press of C goes back to crouching; trying to run cancels prone with a stand-up slowdown', () => {
  const { s, tick } = makeRoom();
  tick(HOLD + 5, { tuck: true }); tick(10, { tuck: false }); assert.equal(s.prone, true);
  // One press of C -> back to crouch (and stays crouched on release)
  tick(4, { tuck: true }); assert.equal(s.prone, false); assert.equal(s.crouched, true);
  tick(15, { tuck: false }); assert.equal(s.prone, false); assert.equal(s.crouched, true, 'stays crouched');
  // Lie down again, then try to run -> cancels prone and slows initial acceleration
  tick(HOLD + 5, { tuck: true }); tick(10, { tuck: false }); assert.equal(s.prone, true);
  tick(1, FAST); assert.equal(s.prone, false, 'run cancels prone'); assert.equal(s.crouched, false); assert.ok(s.riseT > 0, 'rise slowdown active');
  tick(15, FAST); const fromProne = flat(s);
  // Compare with starting a sprint from standing
  const b = makeRoom(); b.tick(16, FAST); const fromStand = flat(b.s);
  assert.ok(fromProne < fromStand * 0.75, `rising from prone (${fromProne.toFixed(2)}) should be slower than from standing (${fromStand.toFixed(2)})`);
  // After rise finishes, reaches full sprint speed
  tick(90, FAST); assert.ok(flat(s) > 15, `eventually reaches full sprint: ${flat(s)}`);
});

test('pressing C while running starts a crouch-slide with lowered eye and slide event', () => {
  const { s, tick } = makeRoom();
  tick(60, FAST); const before = flat(s); assert.ok(before >= SLIDE.minSpeed);
  const ev = tick(1, { ...FAST, tuck: true });
  assert.ok(s.slide, 'slide started');
  assert.equal(s.crouched, true);
  assert.ok(flat(s) >= before, 'slide keeps or boosts momentum');
  assert.ok(ev.some(e => e.type === 'slide' && e.id === s.id), 'emitted slide event');
  assert.ok(Math.abs((eyeOf(s, V3()).y - s.pos.y) - (EYE - SLIDE.eye)) < 1e-6, 'lowered slide eye height');
});

test('holding C through the whole slide ends lying down (prone)', () => {
  const { s, tick } = makeRoom();
  tick(50, { move: W }); // running at ~9 m/s
  tick(1, { move: W, tuck: true }); assert.ok(s.slide);
  for (let i = 0; i < 120 && s.slide; i++) tick(1, { move: W, tuck: true });
  assert.equal(s.slide, null, 'slide finished');
  assert.equal(s.prone, true, 'holding C through slide -> prone');
  tick(15, { tuck: false }); assert.equal(s.prone, true, 'stays prone after release');
});

test('releasing C early before the slide finishes stands you up at the end', () => {
  const { s, tick } = makeRoom();
  tick(50, { move: W });
  tick(1, { move: W, tuck: true }); assert.ok(s.slide);
  // Release C right away (early)
  for (let i = 0; i < 120 && s.slide; i++) tick(1, { move: W, tuck: false });
  assert.equal(s.slide, null, 'slide finished');
  assert.equal(s.prone, false);
  assert.equal(s.crouched, false, 'released early -> stood up');
});

test('releasing C right when the slide stops keeps you crouched (duck)', () => {
  const { s, tick } = makeRoom();
  tick(50, { move: W });
  tick(1, { move: W, tuck: true }); assert.ok(s.slide);
  // Keep holding C until close to endSpeed, then release right before stopping
  for (let i = 0; i < 120 && s.slide; i++) {
    const hold = s.slide.speed > SLIDE.endSpeed + 1.5;
    tick(1, { move: W, tuck: hold });
  }
  assert.equal(s.slide, null, 'slide finished');
  assert.equal(s.prone, false);
  assert.equal(s.crouched, true, 'released right at stop -> stays crouched');
});

test('running, jumping, and holding C long in the air dives into full lying down (prone) on landing', () => {
  const { s, tick } = makeRoom();
  tick(60, FAST); // build running speed
  tick(1, { ...FAST, charge: 0.2 }); // jump (weight jump leaves on press)
  assert.equal(s.contact, null, 'airborne after jump');
  const diveTicks = Math.ceil(DIVE.hold / STEP) + 2;
  const ev = tick(diveTicks, { move: W, tuck: true });
  assert.equal(s.dive, true, 'entered dolphin dive mid-air');
  assert.equal(s.prone, true, 'body is flat mid-air');
  assert.ok(ev.some(e => e.type === 'dive' && e.id === s.id), 'emitted dive event');
  // Wait until landing, releasing C mid-air
  for (let i = 0; i < 120 && !s.contact; i++) tick(1, { tuck: false });
  assert.ok(s.contact, 'landed on the street');
  assert.equal(s.dive, false, 'dive finished on landing');
  assert.equal(s.roll, null, 'landed flat, not a standing roll');
  assert.equal(s.prone, true, 'stayed lying down after landing');
  tick(20, { tuck: false });
  assert.equal(s.prone, true, 'remains lying down');
});

test('stance replays deterministically to the same hash and round-trips through worldConfig', () => {
  const run = () => {
    const { w, tick } = makeRoom();
    tick(40, FAST);
    tick(10, { move: W, tuck: true });
    tick(50, { move: W, tuck: false });
    tick(HOLD + 5, { tuck: true });
    tick(10, { tuck: false });
    tick(30, FAST);
    return stateHash(w);
  };
  assert.equal(run(), run());
  const w = createWorld({ battle: 'duel', map: 'playground', crouch: true, stance: true, seats: [0] });
  assert.equal(worldConfig(w).stance, true);
  assert.equal(worldOptions(worldConfig(w)).stance, true);
});
