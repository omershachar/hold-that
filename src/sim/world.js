// The authoritative game state and its fixed-step update. Runs unchanged in a browser, in Node
// (tests, balance runs) and on a future multiplayer server: no DOM, no renderer, no Math.random.
//
//   const w = createWorld({ battle: 0, diff: 1, pilots: 1 });
//   setCommand(w, 0, cmd);   // once per tick, per human pilot
//   step(w);                 // advances STEP seconds; w.events holds what happened
import * as THREE from 'three';
import { GATE_Z, enemyGateZ, CORNERS, GATE_HALF, R, STEP, PUSH_MIN, PUSH_MAX, CRAWL, FIRE_CD, EYE, TAKEOVER_DELAY, TUNE, V3, mulberry, quatFromUpFwd } from './constants.js';
import { BATTLES, TRAINING, OUR_ARMY, DIFF, starLayout } from './battles.js';
import { W, bind, rand, emit, log } from './ctx.js';
import { physicsStep, push, nearestStar } from './physics.js';
import { isActive, fireRay, freezePart, castShot, eyeOf } from './combat.js';
import { faceBody, soldierThink, commanderStep, initOrders, giveOrder, updateMopUp, coverPointForStar } from './ai.js';

const _v = V3(), _v2 = V3(), _o = V3(), _q = new THREE.Quaternion();
const Y_FLIP = new THREE.Quaternion().setFromAxisAngle(V3(0, 1, 0), Math.PI);

export const emptyCommand = () => ({
  q: [0, 0, 0, 1],      // body orientation (camera frame: -Z forward, +Y head)
  aim: [0, 0, -1],      // unit look direction, world
  crawl: [0, 0, 0],     // desired hand-over-hand direction, world, length 0..1
  grab: false, fire: false, tuck: false,
  push: null,           // { dir: [x,y,z], power: 0..1 } on the tick the push is released
  freezeLegs: false,    // edge
  takeover: false,      // edge: jump into a toonmate once your own suit is out
  order: null,          // { which: 0..4 | 'all', kind, star: index | -1 }
});

function makeSoldier(w, army, toon, idx) {
  return {
    id: w.soldiers.length, army, toon, idx, pilot: null,
    pos: V3(), vel: V3(), q: new THREE.Quaternion(), up: V3(0, 1, 0), fwd: V3(0, 0, -1),
    fr: { head: false, torso: false, arms: false, legs: false }, full: false, disabled: false, outT: null, hitT: -99,
    tucked: false, grab: false, wantGrab: false, crawl: null, contact: null, contactT: 0, pushCd: 0, driftT: 0, fireCd: 0,
    lastSeen: -99, kills: 0, shots: 0, pushes: 0,
    ai: { think: 0, cd: 1, target: null, goal: null, arrive: 2.4, role: 'hold', star: null },
  };
}
function makeArmy(w, def, id, side, commander) {
  const a = { id, side, commander, name: def.name, short: def.short || def.name.replace(' Army', ''), color: def.color, soldiers: [], toons: [[], [], [], [], []],
    accuracy: def.accuracy || 0.6, reaction: def.reaction || 0.8, doctrine: def.doctrine || 'cover', preset: def.preset, inert: def.preset === 'dummy',
    orders: null, lead: null, mopUp: null,
    cmd: { t: 0, intel: V3(), intelN: 0, intelT: -99, guardsOut: false, guardsLogT: -99, toons: [{}, {}, {}, {}, {}] } };
  w.armies.push(a); return a;
}
function spawnArmy(w, a, count) {
  for (let i = 0; i < count; i++) { const toon = Math.floor(i / 8), idx = i % 8; const s = makeSoldier(w, a, toon, idx); a.soldiers.push(s); a.toons[toon].push(s); w.soldiers.push(s); }
}
function placeAtGateWall(s, z, i, spreadScale = 1) {
  const col = i % 8, row = Math.floor(i / 8); const ys = [-8.6, -11.4, 6.4, 9.2, 12.0];
  s.pos.set((col - 3.5) * 2.8 * spreadScale, ys[row] * spreadScale, z - Math.sign(z) * (R + 0.05));
  s.vel.set(0, 0, 0); s.grab = true;
}
const newStats = () => ({ shots: 0, hits: 0, parts: { head: 0, torso: 0, arms: 0, legs: 0 }, kills: 0, absorbed: 0, orders: 0, pushes: 0, selfFreeze: false, friendly: 0, takeovers: 0, maxPush: 0 });

// battle: 0..2 or 'train'. pilots: how many human pilots (0 = attract mode, everyone AI)
export function createWorld({ battle = 0, diff = 1, pilots = 1, seed } = {}) {
  const training = battle === 'train';
  const def = training ? TRAINING : BATTLES[battle];
  const w = bind({
    battle: training ? 0 : battle, training, def, diff: DIFF[diff], diffIdx: diff,
    time: 0, rng: mulberry(seed ?? def.seed * 7919 + 1), events: [],
    soldiers: [], armies: [], stars: [], enemyCache: new Map(), pilots: [],
    gates: [newGate(), newGate()], lastFreezeT: 0, lastWinCheck: 0, result: null, called: null,
  });
  w.stars = starLayout(def.stars, def.seed).map(([x, y, z, sx, sy, sz], i) => { const c = V3(x, y, z), h = V3(sx / 2, sy / 2, sz / 2); return { i, c, h, min: c.clone().sub(h), max: c.clone().add(h) }; });
  const ours = makeArmy(w, OUR_ARMY, 0, 0, 'human'); spawnArmy(w, ours, training ? 8 : 40);
  const enemies = def.enemies.map((e, i) => { const a = makeArmy(w, e, i + 1, 1, 'ai'); spawnArmy(w, a, e.preset === 'dummy' ? 5 : 40); return a; });
  ours.soldiers.forEach((s, i) => placeAtGateWall(s, GATE_Z[0], i));
  initOrders(ours);
  const n = w.battle;
  enemies.forEach((a, ai) => {
    a.toons.forEach((toon, t) => toon.forEach(s => { s.ai.role = a.preset === 'setup' ? (t === 0 ? 'guard' : t < 4 ? 'hold' : 'advance') : (t === 0 && n > 0 && !training ? 'guard' : 'advance'); }));
    if (a.preset === 'gate') {
      a.soldiers.forEach((s, i) => placeAtGateWall(s, GATE_Z[1], i, 1 + ai * 0.4)); if (ai > 0) a.soldiers.forEach(s => { s.pos.y += 12; });
      a.soldiers.forEach(s => { s.pushCd = 2 + s.toon * 6 + rand(2); }); // toons come off the wall in waves
    } else if (a.preset === 'dummy') {
      // target dummies stand on the face of the star nearest the gate, upright, a few metres apart
      const st = w.stars[3]; a.soldiers.forEach((s, i) => { s.pos.set(st.c.x - 4 + i * 2, st.c.y, st.max.z + R + 0.02); s.vel.set(0, 0, 0); s.grab = true; s.up.set(0, 1, 0); s.fwd.set(0, 0, 1); quatFromUpFwd(s.q, s.up, s.fwd); });
    } else {
      const owned = w.stars.slice().sort((x, y) => x.c.z - y.c.z);
      const forward = w.stars.filter(st => st.c.z < (n === 2 ? 5 : 12)).sort((x, y) => y.c.z - x.c.z);
      a.toons.forEach((toon, t) => {
        const st = t === 0 ? nearestStar(V3(0, 0, GATE_Z[1] + 14)) : t < 3 ? owned[(t * 2) % owned.length] : forward[(t - 3) % forward.length];
        toon.forEach((s, i) => { s.pos.copy(coverPointForStar(st, GATE_Z[0], i)); s.vel.set(0, 0, 0); s.grab = true; s.ai.star = st; });
        a.cmd.toons[t] = { star: st, assignedT: 0, settledT: 0 };
      });
    }
    if (!a.inert) a.soldiers.forEach(s => { s.ai.cd = 1.5 + rand(2.5); s.ai.think = rand(1.5); faceBody(s); });
  });
  ours.soldiers.forEach(s => { s.ai.think = 1.2 + rand(1.5); faceBody(s); });
  // human pilots take toon leaders, starting with toon 1's leader
  for (let p = 0; p < pilots; p++) {
    const s = ours.toons[p % 5][0];
    w.pilots.push({ id: p, soldier: s, army: ours, cmd: emptyCommand(), stats: newStats(), lastOutT: null });
    attach(w.pilots[p], s);
  }
  if (pilots > 0) w.pilots[0].soldier.pos.set(0, -5.6, GATE_Z[0] - R - 0.05);
  physicsStep(0); // settle contacts now, so a push on the very first tick has a wall to push off
  return w;
}
function newGate() { return { corners: [false, false, false, false], dwell: [0, 0, 0, 0], armed: false, lastOn: [-99, -99, -99, -99] }; }

function attach(p, s) {
  if (p.soldier && p.soldier !== s) p.soldier.pilot = null;
  p.soldier = s; s.pilot = p.id; s.ai.goal = null; s.crawl = null; p.army.lead = s;
}

// queue this tick's input for a pilot. Edge actions (push, freezeLegs, takeover, order) are consumed by the next step
export function setCommand(w, pilotId, cmd) { const p = w.pilots[pilotId]; if (p) p.cmd = cmd; }

function applyPilot(p, dt) {
  const s = p.soldier, c = p.cmd;
  if (c.order) { const o = c.order; giveOrder(p.army, o.which, o.kind, o.star >= 0 ? W.stars[o.star] : null); p.stats.orders++; emit('order', { pilot: p.id, which: o.which, kind: o.kind }); c.order = null; }
  if (c.takeover) { c.takeover = false; tryTakeover(p); }
  if (s.full) { s.crawl = null; s.wantGrab = false; return; }
  // orientation: the soldier's model faces the way the pilot's body does
  s.q.fromArray(c.q).multiply(Y_FLIP);
  s.up.set(0, 1, 0).applyQuaternion(s.q); s.fwd.set(0, 0, 1).applyQuaternion(s.q);
  s.tucked = !!c.tuck;
  s.wantGrab = !!c.grab;
  // holding grab keeps hold of the surface; letting go releases it (a stop after crawling also holds, without grab)
  if (c.grab && s.contact) s.grab = true; else if (!c.grab && p.wasGrab) s.grab = false;
  p.wasGrab = !!c.grab;
  if (c.freezeLegs) { c.freezeLegs = false; if (!s.fr.legs) { freezePart(s, 'legs', s); p.stats.selfFreeze = true; log('You froze your own legs. A shield now, and a steady gun.', 'ours', 0); } }
  if (c.push) {
    const pw = c.push; c.push = null;
    if (s.fr.legs) emit('deny', { pilot: p.id, why: 'Legs frozen: no push' });
    else if (!s.contact) emit('deny', { pilot: p.id, why: 'Nothing to push off' });
    else { const speed = PUSH_MIN + (PUSH_MAX - PUSH_MIN) * Math.max(0, Math.min(1, pw.power)); if (push(s, _v.fromArray(pw.dir), speed)) { p.stats.pushes++; p.stats.maxPush = Math.max(p.stats.maxPush, speed); } }
  }
  // crawling, or a push-off when pressing mostly away from the surface (W with your back to the wall)
  if (!s.contact) s.crawl = null;
  else if (!c.push) {
    const dir = _v2.fromArray(c.crawl); const n = s.contact.n; const away = dir.dot(n); const rawLen = dir.length(); dir.addScaledVector(n, -away);
    if (rawLen > 0.3 && away > 0.7 * rawLen && dir.length() < 0.5 * rawLen) {
      if (s.pushCd <= 0 && !s.fr.legs) { if (push(s, dir.addScaledVector(n, away).normalize(), PUSH_MIN)) p.stats.pushes++; }
    } else if (dir.lengthSq() < 1e-3) { if (s.crawl) { s.crawl = null; s.vel.set(0, 0, 0); s.grab = true; } }
    else { const sp = Math.min(1, rawLen) * (s.fr.arms ? CRAWL * 0.5 : s.fr.legs ? CRAWL * 0.8 : CRAWL); s.crawl = dir.normalize().multiplyScalar(sp); s.grab = false; }
  }
  // flash gun
  if (s.fireCd > 0) s.fireCd -= dt;
  if (c.fire && !s.fr.arms && s.fireCd <= 0) { s.fireCd = FIRE_CD; fireRay(s, eyeOf(s, _o), _v.fromArray(c.aim)); }
}

// candidates a pilot can jump into: active, unpiloted soldiers of the same army, own toon first, then nearest
export function takeoverCandidates(w, pilotId) {
  bind(w); const p = w.pilots[pilotId]; if (!p) return [];
  const from = p.soldier.pos;
  return p.army.soldiers.filter(m => isActive(m) && m.pilot == null)
    .sort((a, b) => ((a.toon !== p.soldier.toon) - (b.toon !== p.soldier.toon)) || a.pos.distanceToSquared(from) - b.pos.distanceToSquared(from));
}
export const canTakeover = (w, pilotId) => { const p = w.pilots[pilotId]; return !!p && !isActive(p.soldier) && p.soldier.outT != null && w.time - p.soldier.outT >= TAKEOVER_DELAY; };
function tryTakeover(p) {
  if (!canTakeover(W, p.id)) return;
  const next = takeoverCandidates(W, p.id)[0]; if (!next) return;
  const from = p.soldier; attach(p, next); p.stats.takeovers++;
  emit('takeover', { pilot: p.id, from: from.id, to: next.id });
  log(`You take over ${p.army.short} ${next.toon + 1}-${next.idx + 1}.`, 'ours', 0);
}

/* ================= gate rule ================= */
// side attacks enemyGateZ(side); four of its helmets on the corners light them, then a fifth through wins
function gateStep(side, dt) {
  const g = W.gates[side], cz = enemyGateZ(side), sg = Math.sign(cz);
  const army = W.armies.find(a => a.side === side && a.commander === 'human'); if (!army) return;
  for (let i = 0; i < 4; i++) {
    const [cx, cy] = CORNERS[i]; let on = false;
    for (const s of army.soldiers) { if (s.full) continue; const dx = s.pos.x - cx, dy = s.pos.y - cy, dz = s.pos.z - cz; if (dx * dx + dy * dy + dz * dz < 2.6 * 2.6) { on = true; break; } }
    g.dwell[i] = on ? Math.min(g.dwell[i] + dt, 1) : Math.max(g.dwell[i] - dt * 2, 0);
    const was = g.corners[i]; g.corners[i] = g.dwell[i] >= 0.4;
    if (g.corners[i] !== was) {
      const loud = g.corners[i] && W.time - g.lastOn[i] > 6; if (loud) { g.lastOn[i] = W.time; log(`Helmet on corner ${i + 1}`, 'gate', side); }
      emit('corner', { side, i, on: g.corners[i], loud, at: [cx, cy, cz] });
    }
  }
  const armed = g.corners.every(Boolean);
  if (armed !== g.armed) { g.armed = armed; emit('armed', { side, armed }); if (armed) log('Four corners held. Send the fifth through.', 'gate', side); }
  if (!armed) return;
  for (const s of army.soldiers) {
    if (s.full || (s.pos.z - cz) * sg < 0.6 || Math.abs(s.pos.x) >= GATE_HALF || Math.abs(s.pos.y) >= GATE_HALF) continue;
    const isCorner = CORNERS.some(([cx, cy]) => (s.pos.x - cx) ** 2 + (s.pos.y - cy) ** 2 + (s.pos.z - cz) ** 2 < 2.6 * 2.6);
    if (!isCorner) { finish(side === 0 ? 'win' : 'loss', 'gate', s); return; }
  }
}

/* ================= win conditions ================= */
function finish(result, how, who) {
  if (W.result) return;
  W.result = { result, how, winner: who ? who.id : -1, time: W.time };
  emit('end', W.result);
}
export const countActive = (w, side) => { let n = 0; for (const s of w.soldiers) if (s.army.side === side && isActive(s)) n++; return n; };
function checkWin() {
  if (W.training) return;
  const ours = countActive(W, 0), foes = countActive(W, 1);
  if (foes === 0) return finish('win', 'freeze');
  if (ours === 0) return finish('loss', 'frozen');
  if (W.time > TUNE.timeLimit) { W.called = [ours, foes]; return finish(ours >= foes + TUNE.callMargin ? 'win' : 'draw', 'called'); } // a stalemate wins nothing
  const lull = W.time - W.lastFreezeT;
  if (lull > 60 && W.time > 90) {
    if (foes <= 8 && ours >= 2 * foes) { W.called = [ours, foes]; return finish('win', 'called'); }
    if (ours <= 8 && foes >= 2 * ours) { W.called = [ours, foes]; return finish('loss', 'called'); }
  }
}
export function finishTraining(w) { bind(w); finish('win', 'training', w.pilots[0] && w.pilots[0].soldier); }

/* ================= the tick ================= */
export function step(w, dt = STEP) {
  bind(w);
  w.time += dt;
  for (const p of w.pilots) applyPilot(p, dt);
  physicsStep(dt);
  for (const s of w.soldiers) soldierThink(s, dt);
  for (const a of w.armies) if (a.commander === 'ai' && !a.inert) commanderStep(a, dt);
  if (w.result) return w;
  if (!w.training) gateStep(0, dt);
  if (Math.floor(w.time) !== Math.floor(w.time - dt) && !w.training) for (const a of w.armies) if (a.commander === 'human') updateMopUp(a);
  if (w.time - w.lastWinCheck > 0.5) { w.lastWinCheck = w.time; checkWin(); }
  return w;
}
export function drainEvents(w) { const e = w.events; w.events = []; return e; }

// for aiming UI: what is under a ray from a pilot's eye
export function probe(w, origin, dir) { bind(w); const p = w.pilots[0]; return castShot(p ? p.soldier : null, origin, dir); }
export function pilotEye(w, pilotId, out) { bind(w); return eyeOf(w.pilots[pilotId].soldier, out); }

// a compact fingerprint of the physical state, for determinism checks and desync detection
export function stateHash(w) {
  let h = 2166136261 >>> 0;
  const mix = x => { const v = Math.round(x * 1000) | 0; h = Math.imul(h ^ v, 16777619) >>> 0; };
  for (const s of w.soldiers) { mix(s.pos.x); mix(s.pos.y); mix(s.pos.z); mix(s.vel.x); mix(s.vel.y); mix(s.vel.z); mix((s.full ? 1 : 0) + (s.fr.legs ? 2 : 0) + (s.fr.arms ? 4 : 0)); }
  mix(w.time);
  return h.toString(16).padStart(8, '0');
}

export { isActive, EYE, enemyGateZ };
