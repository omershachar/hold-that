// Knees up is a shield, not a spring: no push of any power while tucked. Frozen legs leave the hands, which let go of any surface, weakly.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createWorld, step, setCommand, sanitizeCommand, emptyCommand, drainEvents, freezePart, bind, canLetGo, nearestSurface, STEP, R, H, V3, LEGS_DRIFT, PUSH_MIN } from '../src/sim/index.js';

const run = (w, secs) => { for (let t = 0; t < secs; t += STEP) step(w); };
function quiet() { const w = createWorld({ battle: 0, seed: 5 }); bind(w); const me = w.pilots[0].soldier; for (const s of w.soldiers) if (s !== me) { s.ai.think = 1e6; s.ai.cd = 1e6; } w.lastWinCheck = 1e9; return { w, me }; }
function onStar(w, me) { const st = w.stars[0]; w.stars = [st]; me.pos.copy(st.c); me.pos.y += (st.s || st.h.y) + R + 0.05; me.vel.set(0, 0, 0); me.grab = true; me.contact = null; me.shieldT = -99; step(w); }
function onWall(w, me) { w.stars = []; let lo = 0, hi = 2 * H; for (let i = 0; i < 40; i++) { const m = (lo + hi) / 2; if (nearestSurface(V3(m, 0, 0), V3(), R).kind === 'wall' && nearestSurface(V3(m, 0, 0), V3(), R).d > R + 0.02) lo = m; else hi = m; } me.pos.set(lo, 0, 0); me.vel.set(0, 0, 0); me.grab = true; me.contact = null; me.shieldT = -99; step(w); }
const send = (w, raw) => setCommand(w, 0, sanitizeCommand({ ...emptyCommand(), ...raw }));
const push = { dir: [-1, 0, 0], power: 1 };
const denied = w => drainEvents(w).some(e => e.type === 'deny' && /Knees up/.test(e.why));

for (const [name, place] of [['a star', onStar], ['a wall', onWall]]) {
  test(`knees up on ${name}: a tapped, a full and a kicked push all do nothing; knees down, the same push goes`, () => {
    for (const p of [{ dir: [-1, 0, 0], power: 0 }, { dir: [-1, 0, 0], power: 1 }, { dir: [-1, 0, 0], power: 1, kick: true }]) {
      const { w, me } = quiet(); place(w, me); assert.ok(me.contact, 'touching'); drainEvents(w);
      send(w, { tuck: true, push: p }); step(w);
      assert.ok(me.vel.length() < 1e-6, `stayed, at ${me.vel.length()}`); assert.equal(me.pushes, 0); assert.ok(denied(w), 'says why');
    }
    const { w, me } = quiet(); place(w, me); send(w, { tuck: false, push }); step(w); assert.ok(me.vel.length() >= PUSH_MIN - 1e-6, `goes, at ${me.vel.length()}`);
  });
}

test('knees up in the air: a kick does nothing, and a kick waiting for something to land on is dropped by the tuck', () => {
  const { w, me } = quiet(); w.stars = []; me.pos.set(0, 0, 0); me.vel.set(0, 0, 0); me.grab = false; me.contact = null; step(w);
  send(w, { push: { dir: [-1, 0, 0], power: 1, kick: true } }); step(w); assert.ok(me.kickBuf, 'waits for something in reach');
  send(w, { tuck: true }); step(w); assert.equal(me.kickBuf, null, 'tucking drops it');
  onWall(w, me); drainEvents(w); send(w, { tuck: true, push: { dir: [0, 0, -1], power: 1, kick: true } }); step(w); assert.ok(me.vel.length() < 1e-6, 'tucked, nothing to kick off either');
});

test('tucking during a charge cancels it: the charge is read as nothing, and a push after unfolding is a fresh press', () => {
  const { w, me } = quiet(); onWall(w, me);
  send(w, { charge: 0.8 }); step(w); assert.ok(me.charge > 0.7, 'coiling');
  send(w, { charge: 0.8, tuck: true }); step(w); assert.equal(me.charge, 0, 'folding ends the coil');
  send(w, { tuck: true, push }); step(w); assert.ok(me.vel.length() < 1e-6, 'the release of a cancelled charge pushes nothing');
  send(w, { tuck: false }); step(w); send(w, { push: { dir: [-1, 0, 0], power: 0.5 } }); step(w); assert.ok(me.vel.length() >= PUSH_MIN - 1e-6, 'unfolded, it goes');
});

test('letting go of the tuck makes Push work at once', () => {
  const { w, me } = quiet(); onWall(w, me); send(w, { tuck: true, push }); step(w); assert.equal(me.pushes, 0);
  send(w, { tuck: false, push }); step(w); assert.equal(me.pushes, 1); assert.ok(me.vel.length() >= PUSH_MIN - 1e-6);
});

for (const [name, place] of [['a star', onStar], ['a wall', onWall]]) {
  test(`frozen legs, off ${name}: the hands let go slowly, tucked or not, and never faster than the let-go always was`, () => {
    for (const tuck of [false, true]) {
      const { w, me } = quiet(); place(w, me); freezePart(me, 'legs', null); step(w); assert.ok(canLetGo(me), 'the hands can');
      send(w, { tuck, push: { dir: [-1, 0, 0], power: 1 } }); step(w);
      assert.ok(Math.abs(me.vel.length() - LEGS_DRIFT.speed) < 1e-6, `drifts at ${me.vel.length()}`); assert.equal(me.pushes, 0, 'not a push');
      for (let i = 0; i < 5; i++) { send(w, { tuck, push: { dir: [-1, 0, 0], power: 1, kick: true } }); step(w); assert.ok(me.vel.length() <= LEGS_DRIFT.speed + 1e-6, 'spamming it adds nothing'); }
    }
  });
  test(`frozen legs and frozen arms, on ${name}: nothing`, () => {
    const { w, me } = quiet(); place(w, me); freezePart(me, 'legs', null); freezePart(me, 'arms', null); step(w);
    send(w, { tuck: true, push }); step(w); assert.ok(me.vel.length() < 1e-6);
  });
}

test('a bot that folds its knees unfolds for its push, goes off at full speed, and folds again', () => {
  const { w } = quiet(); const bot = w.armies[1].soldiers[0]; bot.ai.think = 1e6; bot.ai.cd = 1e6; w.stars = []; w.lastWinCheck = 1e9;
  onWall(w, bot); bot.vel.set(0, 0, 0); bot.contact = null; bot.shieldT = -99; step(w);
  assert.ok(bot.contact, 'on the wall'); bot.ai.cmd.tuck = true; bot.ai.coil = { dir: V3(-1, 0, 0), power: 1, T: 0.1, go: null, t: 0 };
  let tuckedAtPush = null; for (let i = 0; i < 90 && !bot.pushes; i++) { step(w); }
  assert.ok(bot.pushes >= 1, 'it pushed'); assert.ok(bot.vel.length() >= PUSH_MIN - 1e-6, `at ${bot.vel.length()}`);
  step(w); step(w); assert.equal(bot.ai.cmd.tuck, true, 'folded again after');
});
