// Frozen legs thaw on their own, and on a star Push lets go: a slow drift, no stronger for a hostile command, with no catch back.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createWorld, step, setCommand, sanitizeCommand, emptyCommand, drainEvents, freezePart, bind, canLetGo, nearestSurface, STEP, R, V3, LEGS_THAW, LEGS_DRIFT, LIMB_THAW, PUSH_MIN, MODES } from '../src/sim/index.js';
import { createMirror, worldConfig, encodeSnapshot, applySnapshot } from '../src/net/protocol.js';

const run = (w, secs, each) => { for (let t = 0; t < secs; t += STEP) { if (each) each(); step(w); } };
// a world with nobody else in reach or shooting, and our soldier
function quiet(battle = 0) { const w = createWorld({ battle, seed: 5 }); bind(w); const me = w.pilots[0].soldier; for (const s of w.soldiers) if (s !== me) { s.ai.think = 1e6; s.ai.cd = 1e6; } w.lastWinCheck = 1e9; return { w, me }; }
function onStar(w, me) { const st = w.stars[0]; w.stars = [st]; me.pos.copy(st.c); me.pos.y += (st.s || st.h.y) + R + 0.05; me.vel.set(0, 0, 0); me.grab = true; me.contact = null; me.shieldT = -99; step(w); }
const send = (w, raw) => setCommand(w, 0, sanitizeCommand({ ...emptyCommand(), ...raw }));
const gap = (w, me) => nearestSurface(me.pos, V3(), R).d - R;

test('nobody freezes their own legs: a command that asks for it is not applied, and the field is gone', () => {
  const { w, me } = quiet(); send(w, { freezeLegs: true }); step(w); assert.ok(!me.fr.legs);
  setCommand(w, 0, { ...emptyCommand(), freezeLegs: true }); step(w); assert.ok(!me.fr.legs, 'not past the sanitizer either');
  assert.ok(!('freezeLegs' in sanitizeCommand({ freezeLegs: true })) && !('freezeLegs' in emptyCommand()));
});

test('legs thaw on the timer, and only once', () => {
  const { w, me } = quiet(), foe = w.armies[1].soldiers[0];
  freezePart(foe, 'legs', me); freezePart(me, 'legs', foe); step(w); assert.ok(me.fr.legs);
  run(w, LEGS_THAW - 1); assert.ok(foe.fr.legs && me.fr.legs, 'not early');
  drainEvents(w); run(w, 1.2); assert.ok(!foe.fr.legs && !me.fr.legs, 'thawed');
  const ev = drainEvents(w).filter(e => e.type === 'thaw'); assert.equal(ev.length, 2); assert.ok(ev.every(e => e.part === 'legs'));
  run(w, 1); assert.equal(drainEvents(w).filter(e => e.type === 'thaw').length, 0);
});

test('more shots on the shield do not restart the legs', () => {
  const { w } = quiet(), s = w.armies[1].soldiers[0];
  freezePart(s, 'legs', null); run(w, LEGS_THAW - 2); freezePart(s, 'legs', null);
  run(w, 2.2); assert.ok(!s.fr.legs, 'legs back');
});

test('a locked suit keeps its legs; a timer does not outlive a respawn or follow a pilot in', () => {
  const a = quiet(), s = a.w.armies[1].soldiers[0];
  freezePart(s, 'legs', null); freezePart(s, 'torso', null); run(a.w, LEGS_THAW + 1); assert.ok(s.full && s.fr.legs, 'still locked');
  const w = createWorld({ battle: 'duel', seats: [0], seed: 5 }); bind(w); const me = w.pilots[0].soldier; for (const o of w.soldiers) if (o !== me) { o.ai.think = 1e6; o.ai.cd = 1e6; }
  w.score = [0, 0]; freezePart(me, 'legs', null); run(w, 5); me.shieldT = -99; freezePart(me, 'torso', null); assert.ok(me.respawnAt > w.time);
  run(w, MODES.duel.respawn + 0.2); assert.ok(!me.full && !me.fr.legs, 'thawed whole');
  run(w, LIMB_THAW); me.shieldT = -99; freezePart(me, 'legs', null); run(w, LIMB_THAW - 1); assert.ok(me.fr.legs, 'a new freeze starts a new timer');
  run(w, 1.2); assert.ok(!me.fr.legs);
});

test('a mirror sees legs thaw, and its pilot knows a star when it holds one', () => {
  const { w, me } = quiet(); onStar(w, me); freezePart(me, 'legs', null); step(w);
  const m = createMirror(worldConfig(w)); applySnapshot(m, encodeSnapshot(w), 0); const mine = m.soldiers[me.id]; mine.contact = null; applySnapshot(m, encodeSnapshot(w), 0); assert.equal(mine.contact.kind, 'star', 'a snapshot tells a pilot what it touches');
  assert.ok(mine.fr.legs);
  assert.ok(canLetGo(mine));
  run(w, LEGS_THAW + 0.2); applySnapshot(m, encodeSnapshot(w), 1); assert.ok(!mine.fr.legs);
});

test('Push on a star with frozen legs: a slow drift where you aim, whatever the command claims', () => {
  for (const push of [{ dir: [0.6, 0.8, 0], power: 0 }, { dir: [0.6, 0.8, 0], power: 1 }, { dir: [0.6, 0.8, 0], power: 1e9, kick: true }]) {
    const { w, me } = quiet(); onStar(w, me); freezePart(me, 'legs', null); step(w); assert.ok(me.grab && me.contact.kind === 'star');
    const pushes = me.pushes; send(w, { push }); step(w);
    assert.ok(Math.abs(me.vel.length() - LEGS_DRIFT.speed) < 1e-6, `drifts at ${me.vel.length()}`); assert.ok(LEGS_DRIFT.speed < PUSH_MIN / 2); assert.ok(me.vel.x > 0, 'toward the aim');
    assert.ok(!me.grab); assert.equal(me.pushes, pushes, 'not a push');
    for (let i = 0; i < 5; i++) { send(w, { push }); step(w); assert.ok(me.vel.length() <= LEGS_DRIFT.speed + 1e-6, 'spamming it adds nothing'); }
  }
});

test('frozen legs refuse a push anywhere but a star, and off a star nothing is gained', () => {
  const { w, me } = quiet(); me.pos.set(0, 20, 10); me.vel.set(0, 0, 0); me.grab = false; me.contact = null; freezePart(me, 'legs', null);
  send(w, { push: { dir: [0, 0, -1], power: 1 } }); step(w); assert.ok(me.vel.length() < 1e-6, 'in the air, nothing');
  assert.ok(drainEvents(w).some(e => e.type === 'deny' && /only lets go/.test(e.why)));
  const b = quiet(); onStar(b.w, b.me); freezePart(b.me, 'legs', null); freezePart(b.me, 'arms', null); step(b.w);
  send(b.w, { push: { dir: [0, 1, 0], power: 1 } }); step(b.w); assert.ok(b.me.vel.length() < 1e-6, 'no hands, no letting go');
});

for (const grab of [false, true])
  test(`no free brake: flying fast past a star with frozen legs, Push does nothing${grab ? ', Grab held' : ''}`, () => {
    const { w, me } = quiet(); onStar(w, me); freezePart(me, 'legs', null); me.grab = false; me.vel.set(15, 0, 0); assert.ok(me.contact && me.contact.kind === 'star');
    send(w, { push: { dir: [0, 1, 0], power: 0 }, grab, trim: false }); step(w);
    assert.ok(me.vel.length() > 10, `kept its speed, at ${me.vel.length()}`);
  });

test('a hand let off the star, at rest beside it, can still leave: that is no brake', () => {
  const { w, me } = quiet(); onStar(w, me); freezePart(me, 'legs', null); me.grab = false; me.vel.set(0, 0, 0);
  send(w, { push: { dir: [1, 0, 0], power: 0 } }); step(w); assert.ok(Math.abs(me.vel.length() - LEGS_DRIFT.speed) < 1e-6);
});

for (const grab of [false, true])
  test(`no catch back after letting go, aim along the star${grab ? ', Grab held' : ''}`, () => {
    const { w, me } = quiet(); onStar(w, me); freezePart(me, 'legs', null); step(w);
    send(w, { push: { dir: [1, 0, 0], power: 0 }, autoCatch: true, grab, trim: false, move: [1, 0] }); step(w); const start = gap(w, me);
    run(w, LEGS_DRIFT.clear - 0.1, () => send(w, { autoCatch: true, grab, trim: false, move: [1, 0] }));
    assert.ok(!me.grab && !me.crawl, 'not back on it'); assert.ok(gap(w, me) > start + 0.3, 'moving off');
    assert.ok(!me.contact, 'clear of the star by the time anything could catch it');
  });
