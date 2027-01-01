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

test('pressing C while sprinting starts a controlled crouch-slide with lowered eye and slide event', () => {
  const { s, tick } = makeRoom();
  tick(60, FAST); const before = flat(s); assert.ok(before >= SLIDE.minSpeed);
  const startZ = s.pos.z;
  const ev = tick(1, { ...FAST, tuck: true });
  assert.ok(s.slide, 'slide started');
  assert.equal(s.crouched, true);
  assert.ok(flat(s) >= before, 'slide keeps or boosts momentum');
  assert.ok(ev.some(e => e.type === 'slide' && e.id === s.id), 'emitted slide event');
  assert.ok(Math.abs((eyeOf(s, V3()).y - s.pos.y) - (EYE - SLIDE.eye)) < 1e-6, 'lowered slide eye height');
  for (let i = 0; i < 120 && s.slide; i++) tick(1, { ...FAST, tuck: false });
  const dist = Math.abs(s.pos.z - startZ);
  assert.ok(dist > 3 && dist < 8.5, `controlled sprint slide distance: ${dist.toFixed(2)} m`);
});

test('holding C through the whole slide ends lying down (prone) even if still holding Shift+W', () => {
  const { s, tick } = makeRoom();
  tick(60, FAST);
  tick(1, { ...FAST, tuck: true }); assert.ok(s.slide);
  for (let i = 0; i < 120 && s.slide; i++) tick(1, { ...FAST, tuck: true });
  assert.equal(s.slide, null, 'slide finished');
  assert.equal(s.prone, true, 'holding C through slide -> prone');
  // Still holding Shift+W without releasing Shift keeps you prone
  tick(20, { ...FAST, tuck: false });
  assert.equal(s.prone, true, 'stays prone while Shift is still held');
  // Releasing Shift, then pressing Shift+W again after stopping cancels prone
  tick(5, { move: W, sprint: false });
  tick(5, FAST);
  assert.equal(s.prone, false, 'fresh Shift press after release cancels prone');
});

test('releasing C early before the slide finishes stands you up at the end', () => {
  const { s, tick } = makeRoom();
  tick(60, FAST);
  tick(1, { ...FAST, tuck: true }); assert.ok(s.slide);
  // Release C right away (early)
  for (let i = 0; i < 120 && s.slide; i++) tick(1, { ...FAST, tuck: false });
  assert.equal(s.slide, null, 'slide finished');
  assert.equal(s.prone, false);
  assert.equal(s.crouched, false, 'released early -> stood up');
});

test('releasing C right when the slide stops keeps you crouched (duck) even if still holding Shift+W', () => {
  const { s, tick } = makeRoom();
  tick(60, FAST);
  tick(1, { ...FAST, tuck: true }); assert.ok(s.slide);
  // Keep holding C until close to endSpeed, then release right before stopping
  for (let i = 0; i < 120 && s.slide; i++) {
    const hold = s.slide.speed > SLIDE.endSpeed + 2.5;
    tick(1, { ...FAST, tuck: hold });
  }
  assert.equal(s.slide, null, 'slide finished');
  assert.equal(s.prone, false);
  assert.equal(s.crouched, true, 'released right at stop -> stays crouched');
  // Still holding Shift+W does not pop you out of crouch
  tick(15, { ...FAST, tuck: false });
  assert.equal(s.crouched, true, 'stays crouched while Shift is still held');
  // Releasing Shift and pressing Shift+W again cancels crouch
  tick(3, { move: W, sprint: false });
  tick(3, FAST);
  assert.equal(s.crouched, false, 'fresh Shift press cancels crouch');
});

test('without the running (sprint) button, pressing C never slides and instead rapidly crouch-brakes to a stop even at very high speed', () => {
  // Normal run without sprint (~9 m/s): no slide, rapid brake into crouch
  const a = makeRoom();
  a.tick(50, { move: W }); assert.ok(flat(a.s) > 8);
  const startA = a.s.pos.z;
  a.tick(1, { tuck: true });
  assert.equal(a.s.slide, null, 'never slides without sprint button');
  assert.equal(a.s.crouched, true, 'immediately crouches');
  assert.equal(a.s.braking, true, 'rapid brake engaged');
  a.tick(15, { tuck: false }); // 0.25 s
  assert.ok(flat(a.s) < 0.2, `stopped almost immediately: ${flat(a.s).toFixed(2)} m/s`);
  assert.ok(Math.abs(a.s.pos.z - startA) < 1.5, `short brake skid: ${Math.abs(a.s.pos.z - startA).toFixed(2)} m`);
  assert.equal(a.s.crouched, true, 'stays crouched after stopping');

  // Extreme speed (30 m/s without sprint): still never slides, stops very fast with a short skid
  const b = makeRoom();
  b.s.vel.set(0, 0, -30); b.s.crawl = V3(0, 0, -30);
  const startB = b.s.pos.z;
  b.tick(1, { tuck: true });
  assert.equal(b.s.slide, null, 'never slides at 30 m/s without sprint');
  assert.equal(b.s.crouched, true);
  b.tick(22, { tuck: false }); // 0.37 s
  assert.ok(flat(b.s) < 0.2, `stopped fast from 30 m/s: ${flat(b.s).toFixed(2)} m/s`);
  assert.ok(Math.abs(b.s.pos.z - startB) < 4.5, `short skid from 30 m/s: ${Math.abs(b.s.pos.z - startB).toFixed(2)} m`);
  assert.equal(b.s.crouched, true);
});

test('running, jumping, and holding C long in the air dives into prone and stays prone even while still holding Shift+W', () => {
  const { s, tick } = makeRoom();
  tick(60, FAST); // build running speed
  tick(1, { ...FAST, charge: 0.2 }); // jump
  assert.equal(s.contact, null, 'airborne after jump');
  const diveTicks = Math.ceil(DIVE.hold / STEP) + 2;
  const ev = tick(diveTicks, { ...FAST, tuck: true });
  assert.equal(s.dive, true, 'entered dolphin dive mid-air');
  assert.equal(s.prone, true, 'body is flat mid-air');
  assert.ok(ev.some(e => e.type === 'dive' && e.id === s.id), 'emitted dive event');
  // Land while STILL holding Shift+W (and releasing C)
  for (let i = 0; i < 120 && !s.contact; i++) tick(1, { ...FAST, tuck: false });
  assert.ok(s.contact, 'landed on the street');
  assert.equal(s.dive, false, 'dive finished on landing');
  assert.equal(s.roll, null, 'landed flat, not a standing roll');
  assert.equal(s.prone, true, 'stayed lying down on landing');
  // Keep holding Shift+W for 30 ticks -> MUST stay prone!
  tick(30, { ...FAST, tuck: false });
  assert.equal(s.prone, true, 'stays prone even while still holding Shift+W');
  // Releasing Shift and pressing Shift+W again once stopped gets up into a run
  tick(5, { move: W, sprint: false });
  tick(5, FAST);
  assert.equal(s.prone, false, 'fresh Shift press after stopping cancels prone');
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
