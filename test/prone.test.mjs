// The prone (sim: s.prone, PRONE; the experiment): a long press of Tuck on a floor with gravity lies the body flat and it stays, a short press is the crouch, a press with a move key never lies him down, a press again or a jump gets up;
// lying flat is slow, a small ball on the floor, an eye on the floor, and a smaller sight for bots. Off, none of it.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createWorld, bind, step, setCommand, emptyCommand, stateHash, eyeOf, hitR, zoneOf, castShot, GRAV, PRONE, CROUCH, EYE, R, STEP, V3 } from '../src/sim/index.js';
import { playScene } from '../src/sim/scenes.js';
import { acquireTarget } from '../src/sim/mind/sense.js';
import { onBody } from '../src/sim/touch.js';
import { worldConfig } from '../src/net/config.js';

const HOLD = Math.round(PRONE.hold / STEP);
function room(draft = true) {
  const w = playScene('sandbox'), s = w.pilots[0].soldier; let held = {};
  const tick = (n, f) => { for (let i = 0; i < n; i++) { setCommand(w, 0, { ...emptyCommand(), q: [0, 0, 0, 1], aim: [0, 0, -1], ...held, ...(f ? f(i) : {}) }); step(w); } };
  tick(1, () => ({ sbx: [{ op: 'gravity', g: 14 }, ...(draft ? [{ op: 'crouch', on: true }, { op: 'prone', on: true }] : [])] })); tick(150);
  return { w, s, tick, hold: h => { held = h; } };
}

test('a long press of Tuck on a floor lies the body flat, and it stays flat with the key let go', () => {
  const { s, tick, hold } = room(); hold({ tuck: true }); tick(HOLD - 6); assert.equal(s.prone, false); assert.equal(s.crouched, true, 'still the crouch'); tick(10); assert.equal(s.prone, true);
  hold({}); tick(60); assert.equal(s.prone, true, 'key or no key'); assert.equal(s.crouched, true);
});
test('a short press stays the crouch, and a press with a move key never lies him down', () => {
  const a = room(); a.hold({ tuck: true }); a.tick(HOLD - 10); a.hold({}); a.tick(5); assert.equal(a.s.prone, false); assert.equal(a.s.crouched, false);
  const b = room(); b.hold({ tuck: true, move: [1, 0] }); b.tick(HOLD + 20); assert.equal(b.s.prone, false, 'still on his feet');
});
test('a press again stands him to the crouch and, let go, to his feet; a jump gets up too', () => {
  const { s, tick, hold } = room(); hold({ tuck: true }); tick(HOLD + 5); hold({}); tick(5); assert.equal(s.prone, true);
  hold({ tuck: true }); tick(3); assert.equal(s.prone, false); assert.equal(s.crouched, true, 'the crouch while held'); tick(HOLD + 30); assert.equal(s.prone, false, 'held on, he is not sent down again'); hold({}); tick(5); assert.equal(s.crouched, false);
  hold({ tuck: true }); tick(HOLD + 5); hold({}); tick(5); assert.equal(s.prone, true); tick(1, () => ({ push: { dir: [0, 1, 0], power: 1 } })); assert.equal(s.prone, false);
});
test('lying flat: a very slow crawl, a small ball on the floor, the eye on the floor, every other body as it was', () => {
  const { s, w, tick, hold } = room(); hold({ tuck: true }); tick(HOLD + 5); hold({}); tick(10);
  hold({ move: [0, 1] }); tick(90); const sp = s.vel.length(); assert.ok(sp > 0.5 && sp <= GRAV.walk * PRONE.walk + 0.2, `crawl ${sp}`);
  assert.equal(hitR(w, s), PRONE.r); const eye = eyeOf(s, V3()); assert.ok(Math.abs((eye.y - s.pos.y) - (EYE - PRONE.eye)) < 1e-9); assert.ok(s.pos.y + (EYE - PRONE.eye) - (s.pos.y - R) < 0.4, 'the eye is within 0.4 m of the floor');
  // a shot along the floor at his body meets him; the same shot at his old height goes over
  const floorY = s.pos.y - R, lowO = V3(s.pos.x, floorY + R - PRONE.drop, s.pos.z + 8), highO = V3(s.pos.x, s.pos.y, s.pos.z + 8), d = V3(0, 0, -1);
  assert.equal(castShot(null, lowO, d).hit, s, 'at the body on the floor'); assert.notEqual(castShot(null, highO, d).hit, s, 'over it');
  assert.ok(['head', 'torso', 'legs'].includes(zoneOf(s, lowO.clone().setZ(s.pos.z - 0.2))));
});
test('with the experiment off a long press is only the tuck: no prone, no flat body', () => {
  const { s, tick, hold } = room(false); hold({ tuck: true }); tick(HOLD * 3); assert.equal(s.prone, false); assert.equal(s.crouched, true, 'the crouch, as ever'); assert.equal(hitR(s.army ? { tick: 0 } : null, s) > 0, true);
});
test('losing the floor, or the legs, stands him up', () => {
  const a = room(); a.hold({ tuck: true }); a.tick(HOLD + 5); a.hold({}); a.tick(5); assert.equal(a.s.prone, true); a.tick(1, () => ({ sbx: [{ op: 'set', id: a.s.id, ice: 'legs' }] })); a.tick(2); assert.equal(a.s.prone, false);
});
test('bots see a man lying flat from a shorter way off', () => {
  const w = createWorld({ battle: 'tdm', map: 'steel', seats: [0], seed: 3, sandbox: true }); bind(w);
  const me = w.pilots[0].soldier, bot = w.soldiers.find(x => x.army.side !== me.army.side && !x.orb);
  for (const s of w.soldiers) { s.vel.set(0, 0, 0); s.ai.think = 1e6; }
  assert.ok(w.soldiers.filter(x => !x.orb && !x.full).length <= 8, 'the mop-up range (200 m) is the one in force'); bot.pos.set(-50, -50, -55); const at = d => { me.pos.set(-50, -50, -55 + d); w.enemyCache.clear(); };
  const seen = flat => { me.prone = flat; w.enemyCache.clear(); return acquireTarget(bot) === me; };
  const far = 110, near = 200 * PRONE.notice - 20; // (the mop-up's sight is 200 m, 80 for a man lying flat)
  at(far); assert.equal(seen(false), true, 'standing: seen'); assert.equal(seen(true), false, 'flat: not yet'); at(near); assert.equal(seen(true), true, 'flat, nearer: seen');
});
test('a world with the experiment on replays to the same hash through a prone', () => {
  const run = () => { const { w, tick, hold } = room(); hold({ tuck: true }); tick(HOLD + 5); hold({}); tick(5); hold({ move: [0, 1] }); tick(60); return stateHash(w); };
  assert.equal(run(), run());
});
test('a sword along the floor meets a man lying flat, and one swung at chest height passes over him', () => {
  const { s, tick, hold } = room(); hold({ tuck: true }); tick(HOLD + 5); hold({}); tick(5); assert.equal(s.prone, true);
  const at = y => onBody(s, V3(s.pos.x - 1, s.pos.y + y, s.pos.z), V3(1, 0, 0), 2); assert.ok(at(-PRONE.drop)); assert.equal(at(0.3), null);
});
test('the experiment goes with the battle: its config carries it, and a world that never asked has none', () => {
  const w = createWorld({ battle: 'tdm', seats: [0], prone: true }); assert.equal(worldConfig(w).prone, true); assert.equal('prone' in worldConfig(createWorld({ battle: 'tdm', seats: [0] })), false);
});
