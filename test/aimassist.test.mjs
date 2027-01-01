import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  createWorld, step, stateHash, V3, eyeOf,
  cleanAimAssist, aimAssistConfig, newAimAssistState, stepAimAssist,
} from '../src/sim/index.js';

function makePair(aimOpts = {}) {
  const w = createWorld({ battle: 'duel', map: 'dojo', arms: 'standard', seats: [0], seed: 11, sights: true, ranges: true, ...aimOpts });
  const s = w.soldiers[0], foe = w.soldiers[1];
  s.hand = 'gun'; s.stowed = false; s.full = false; s.fr.arms = false;
  foe.full = false; foe.dormant = false;
  s.pos.set(0, 0, 10); s.vel.set(0, 0, 0); s.up.set(0, 1, 0);
  foe.pos.set(0, 0, -10); foe.vel.set(0, 0, 0); foe.up.set(0, 1, 0);
  return { w, s, foe };
}

test('aimReach 0 turns assist completely off', () => {
  const { w, s } = makePair();
  const eye = eyeOf(s, V3());
  const aim = V3(0.05, 0, -1).normalize();
  const out = V3();
  const st = newAimAssistState();
  assert.equal(cleanAimAssist({ reach: 0, hold: 80 }), null);
  assert.equal(cleanAimAssist({ reach: 15, hold: 50 }).reach, 9);
  assert.equal(aimAssistConfig(15, 50).adsDeg, 9);
  const cfg = aimAssistConfig(0, 80);
  assert.equal(cfg.on, false);
  assert.equal(stepAimAssist(st, { w, s, eye, aim, inSight: true, moved: false, dt: 1 / 60, cfg }, out), false);
  assert.equal(st.id, -1);
});

test('ADS entry nudges sight onto enemy, and leaving then re-entering re-arms it', () => {
  const { w, s, foe } = makePair();
  const eye = eyeOf(s, V3());
  // Aim ~4 degrees off to the right of the enemy chest (within 6 deg reach).
  const dirTo = foe.pos.clone().addScaledVector(foe.up, 0.25).sub(eye).normalize();
  const aim = V3(dirTo.x + Math.sin(4 * Math.PI / 180), dirTo.y, dirTo.z).normalize();
  const startDot = aim.dot(dirTo);
  const out = V3();
  const st = newAimAssistState();
  const cfg = aimAssistConfig(6, 50);

  // Fresh ADS entry moves aim closer to enemy.
  assert.equal(stepAimAssist(st, { w, s, eye, aim, inSight: true, moved: false, dt: 1 / 60, cfg }, out), true);
  assert.ok(out.dot(dirTo) > startDot, 'aim moved closer to target on ADS entry');
  assert.equal(st.mode, 'ads');
  assert.equal(st.id, foe.id);

  // Leaving ADS drops lock and clears spent flag; re-entering snaps again.
  assert.equal(stepAimAssist(st, { w, s, eye, aim, inSight: false, moved: false, dt: 1 / 60, cfg }, out), false);
  assert.equal(st.spentSight, false);
  assert.equal(stepAimAssist(st, { w, s, eye, aim, inSight: true, moved: false, dt: 1 / 60, cfg }, out), true);
  assert.equal(st.mode, 'ads');
});

test('moving mouse or stick while in ADS immediately drops lock and does not re-lock until leaving ADS', () => {
  const { w, s, foe } = makePair();
  const eye = eyeOf(s, V3());
  const dirTo = foe.pos.clone().addScaledVector(foe.up, 0.25).sub(eye).normalize();
  const aim = V3(dirTo.x + 0.05, dirTo.y, dirTo.z).normalize();
  const out = V3();
  const st = newAimAssistState();
  const cfg = aimAssistConfig(8, 80);

  assert.equal(stepAimAssist(st, { w, s, eye, aim, inSight: true, moved: false, dt: 1 / 60, cfg }, out), true);
  // Any manual input immediately breaks ADS hold and marks this ADS spent.
  assert.equal(stepAimAssist(st, { w, s, eye, aim: out, inSight: true, moved: true, dt: 1 / 60, cfg }, out), false);
  assert.equal(st.id, -1);
  assert.equal(st.spentSight, true);
  // Staying in ADS with still hand will NOT re-lock.
  assert.equal(stepAimAssist(st, { w, s, eye, aim, inSight: true, moved: false, dt: 1 / 60, cfg }, out), false);
  assert.equal(st.id, -1);
});

test('aimHold scales hold duration and target cross-speed break threshold', () => {
  const { w, s, foe } = makePair();
  const eye = eyeOf(s, V3());
  const dirTo = foe.pos.clone().addScaledVector(foe.up, 0.25).sub(eye).normalize();
  const aim = V3(dirTo.x + 0.04, dirTo.y, dirTo.z).normalize();
  const out = V3();

  // Low hold (0%) expires much sooner than high hold (100%).
  const stLow = newAimAssistState(), cfgLow = aimAssistConfig(8, 0);
  const stHigh = newAimAssistState(), cfgHigh = aimAssistConfig(8, 100);
  assert.ok(cfgHigh.holdTime > cfgLow.holdTime);
  assert.ok(cfgHigh.maxAngSpeed > cfgLow.maxAngSpeed);

  assert.equal(stepAimAssist(stLow, { w, s, eye, aim, inSight: true, moved: false, dt: 1 / 60, cfg: cfgLow }, out), true);
  let lowActive = true;
  for (let i = 0; i < 12; i++) lowActive = stepAimAssist(stLow, { w, s, eye, aim: out.clone(), inSight: true, moved: false, dt: 1 / 60, cfg: cfgLow }, out);
  assert.equal(lowActive, false, '0% hold expires after initial snap');

  const outH = V3();
  assert.equal(stepAimAssist(stHigh, { w, s, eye, aim, inSight: true, moved: false, dt: 1 / 60, cfg: cfgHigh }, outH), true);
  let highActive = true;
  for (let i = 0; i < 12; i++) highActive = stepAimAssist(stHigh, { w, s, eye, aim: outH.clone(), inSight: true, moved: false, dt: 1 / 60, cfg: cfgHigh }, outH);
  assert.equal(highActive, true, '100% hold stays on target');

  // Fast target breaks low-hold threshold while high-hold keeps following briefly.
  foe.vel.set(12, 0, 0); // 12 m/s at 20 m = 0.6 rad/s
  assert.equal(stepAimAssist(stHigh, { w, s, eye, aim: outH.clone(), inSight: true, moved: false, dt: 1 / 60, cfg: cfgHigh }, outH), true);
  const stMid = newAimAssistState(), cfgMid = aimAssistConfig(8, 20);
  const outM = V3();
  assert.equal(stepAimAssist(stMid, { w, s, eye, aim, inSight: true, moved: false, dt: 1 / 60, cfg: cfgMid }, outM), true);
  let midActive = true;
  for (let i = 0; i < 8; i++) midActive = stepAimAssist(stMid, { w, s, eye, aim: outM.clone(), inSight: true, moved: false, dt: 1 / 60, cfg: cfgMid }, outM);
  assert.equal(midActive, false, 'fast-moving target breaks lower hold threshold');
});

test('hip-fire uses tighter cone, nudges gently, and cancels when moving', () => {
  const { w, s, foe } = makePair();
  const eye = eyeOf(s, V3());
  const dirTo = foe.pos.clone().addScaledVector(foe.up, 0.25).sub(eye).normalize();
  const out = V3();
  const cfg = aimAssistConfig(6, 50); // hipDeg = 2.1 deg

  // Outside hip cone (~4 deg off, inside ADS 6 deg cone) -> no hip-fire pull.
  const st = newAimAssistState();
  const farAim = V3(dirTo.x + Math.sin(4 * Math.PI / 180), dirTo.y, dirTo.z).normalize();
  assert.equal(stepAimAssist(st, { w, s, eye, aim: farAim, inSight: false, moved: true, dt: 1 / 60, cfg }, out), false);

  // Moving closer inside hip cone (~1.5 deg then ~1.0 deg) -> gentle nudge activates.
  const near1 = V3(dirTo.x + Math.sin(1.5 * Math.PI / 180), dirTo.y, dirTo.z).normalize();
  const near2 = V3(dirTo.x + Math.sin(1.0 * Math.PI / 180), dirTo.y, dirTo.z).normalize();
  assert.equal(stepAimAssist(st, { w, s, eye, aim: near1, inSight: false, moved: true, dt: 1 / 60, cfg }, out), false);
  assert.equal(stepAimAssist(st, { w, s, eye, aim: near2, inSight: false, moved: true, dt: 1 / 60, cfg }, out), true);
  assert.equal(st.mode, 'hip');
  assert.ok(out.dot(dirTo) > near2.dot(dirTo), 'hip-fire nudges sight toward enemy');
  assert.ok(out.dot(dirTo) < 0.99999, 'hip-fire is gentle, never an instant hard snap');

  // Continuing to move after the brief initial nudge immediately drops hip-fire lock.
  let active = true;
  for (let i = 0; i < 6; i++) active = stepAimAssist(st, { w, s, eye, aim: out.clone(), inSight: false, moved: true, dt: 1 / 60, cfg }, out);
  assert.equal(active, false, 'moving drops hip-fire nudge');
  assert.equal(st.hipBlockedId, foe.id);
});

test('bots on both sides share the aim assist rule symmetrically without changing worlds without it', () => {
  const baseA = createWorld({ battle: 'tdm', map: 'sphere', arms: 'standard', seed: 42, seats: [], sights: true, ranges: true });
  const baseB = createWorld({ battle: 'tdm', map: 'sphere', arms: 'standard', seed: 42, seats: [], sights: true, ranges: true });
  for (let i = 0; i < 120; i++) { step(baseA); step(baseB); }
  assert.equal(stateHash(baseA), stateHash(baseB));
  assert.equal(baseA.aimAssist, undefined);

  const w = createWorld({ battle: 'tdm', map: 'sphere', arms: 'standard', seed: 42, seats: [], sights: true, ranges: true, aimAssist: { reach: 9, hold: 70 } });
  const seenSides = new Set();
  for (let i = 0; i < 360; i++) {
    step(w);
    for (const s of w.soldiers) if (s.assist && s.assist.id >= 0) seenSides.add(s.army.side);
    if (seenSides.size === 2) break;
  }
  assert.deepEqual(w.aimAssist, { reach: 9, hold: 70 });
  assert.equal(seenSides.size > 0, true, 'bots use the shared aim assist state');
});

test('third-person uses camera crosshair eye for aim angle and soldier eye for line-of-sight', () => {
  const { w, s, foe } = makePair();
  // Place enemy 10 m ahead of the soldier.
  foe.pos.set(0, 0, 0);
  const losEye = eyeOf(s, V3()); // (0, 0.62, 10)
  // Over-the-right-shoulder camera offset: (+1.05, +0.78, 0) from soldier eye.
  const crossEye = losEye.clone().add(V3(1.05, 0.78, 0));
  const foePt = foe.pos.clone().addScaledVector(foe.up, 0.25);
  // Aim straight along the 3P crosshair ray slightly off (1.5 deg left) from the enemy chest.
  const true3pDir = foePt.clone().sub(crossEye).normalize();
  const aim = V3(true3pDir.x - Math.sin(1.5 * Math.PI / 180), true3pDir.y, true3pDir.z).normalize();
  const cfg = aimAssistConfig(4, 50); // 4 deg reach: angle from losEye to foe is ~7.5 deg off true3pDir!
  const out = V3();

  // From losEye alone, target is outside the 4 deg cone relative to the 3P crosshair direction.
  const stLos = newAimAssistState();
  assert.equal(stepAimAssist(stLos, { w, s, eye: losEye, losEye, aim, inSight: true, moved: false, dt: 1 / 60, cfg }, out), false);

  // With eye = crossEye and losEye = soldier eye, assist locks and steers the 3P ray onto foe's chest.
  const st3p = newAimAssistState();
  assert.equal(stepAimAssist(st3p, { w, s, eye: crossEye, losEye, aim, inSight: true, moved: false, dt: 1 / 60, cfg }, out), true);
  assert.ok(out.dot(true3pDir) > aim.dot(true3pDir), '3P ray nudges onto enemy chest');

  // If a wall star blocks the soldier eye's line of sight while camera eye peeks around it, refuse to lock.
  w.stars.push({ c: V3(0, 0.5, 5), h: V3(0.3, 1.5, 0.3), min: V3(-0.3, -1, 4.7), max: V3(0.3, 2, 5.3) });
  const stBlocked = newAimAssistState();
  assert.equal(stepAimAssist(stBlocked, { w, s, eye: crossEye, losEye, aim, inSight: true, moved: false, dt: 1 / 60, cfg }, out), false);
});

