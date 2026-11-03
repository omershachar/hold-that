// Client: screens and battle flow, input -> per-tick commands, sim events -> sound/particles/HUD, camera.
// The rules live in ../sim; this file only reads the world and sends commands to it.
import * as THREE from 'three';
import '@fontsource/big-shoulders-display/500';
import '@fontsource/big-shoulders-display/700';
import '@fontsource/big-shoulders-display/900';
import '@fontsource/ibm-plex-mono/400';
import '@fontsource/ibm-plex-mono/600';
import {
  createWorld, setCommand, step, drainEvents, emptyCommand, canTakeover, takeoverCandidates, countActive, finishTraining, probe, stateHash, outcome, pushSource, pilotSpread,
  nearestSurface, rayAABB, rayEnv, sweepEnv, pushDir, zoneOf, isActive, bind, enemyGateZ, battleDef,
  BATTLES, TRAINING, OUR_ARMY, DIFF, ORDER_NAMES, H, L, R, EYE, GATE_HALF, CORRIDOR, GATE_Z, STEP, PUSH_MIN, PUSH_MAX, CHARGE_TIME, CRAWL, TUNE, V3, clamp, fmtTime,
} from '../sim/index.js';
import { SET, store, saveSettings } from './settings.js';
import { dlog, enableDiagnostics } from './diag.js';
import { NetClient, probeServer } from './net.js';
import { Audio, Music } from './audio.js';
import {
  canvas, renderer, camera, composer, QUALITY, GFX, applyQuality, setStars, setGateColor, setCornerLit, addBeam, beams, emit, ICE, frostBurst, addImpact,
  updateFx, vmGun, vmLamp, kneeMat, knees, FROZEN_COLOR, renderSoldiers, showPreview, resize, render, clearFx,
} from './render.js';

const $ = id => document.getElementById(id);
// your side decides which gate is whose: side 0 comes in at +z and attacks -z, side 1 the reverse
const ENEMY_GATE = V3(), OWN_GATE = V3();
const mySide = () => { const p = me(); return p ? p.side : 0; };
function setSide(side) { ENEMY_GATE.set(0, 0, enemyGateZ(side)); OWN_GATE.set(0, 0, GATE_Z[side]); }
setSide(0);
const Y_AXIS = V3(0, 1, 0), X_AXIS = V3(1, 0, 0), Z_AXIS = V3(0, 0, 1);
const Y_FLIP = new THREE.Quaternion().setFromAxisAngle(Y_AXIS, Math.PI);
const _q = new THREE.Quaternion(), _v = V3(), _v2 = V3(), _v3 = V3(), _cp = V3(), _cr = V3(), _n = V3();

/* ================= state ================= */
let world = null, net = null, myPilot = 0; // net: the room server connection while a multiplayer battle runs
const state = { mode: 'title', battle: 0, training: false, paused: false, online: false, unlocked: Math.max(1, store.get('unlocked', 1)), attract: false, intro: null, outro: null, score: null, result: null };
// the view and input side of the pilot. The body itself lives in the sim
const P = { bodyQ: new THREE.Quaternion(), pitch: 0, setDown: null, tucked: false, selected: 'all', dragLook: false, lookAcc: 0, crawled: 0, setDowns: 0,
  charge: null, pendingFire: false, pendingPush: null, pendingOrder: null, pendingFreeze: false, pendingTakeover: false, crawlTick: 0 };
const FX = { fovKick: 0, shake: 0, shakeSeed: 0 };
const me = () => world && world.pilots[myPilot];
const mySoldier = () => { const p = me(); return p ? p.soldier : null; };
const ourArmy = () => (me() ? me().army : world.armies[0]);
const keys = new Set();
const isTouch = matchMedia('(pointer: coarse)').matches && !matchMedia('(pointer: fine)').matches;
if (isTouch) document.body.classList.add('touch');
const label = s => s ? `${s.army.short} ${s.toon + 1}-${s.idx + 1}` : 'a wall';

/* ================= battle lifecycle ================= */
const currentDef = () => battleDef(state.training ? 'train' : state.battle);
// opts.online: { world, pilot } from the room server instead of a world of our own
function startBattle(n, opts = {}) {
  state.attract = !!opts.attract; state.training = n === 'train'; state.battle = state.training ? 0 : n; state.online = !!opts.online;
  state.result = null; state.paused = false; state.intro = null; state.outro = null; state.score = null;
  if (opts.online) { world = opts.online.world; myPilot = opts.online.pilot; }
  else { world = createWorld({ battle: n, diff: SET.diff, pilots: state.attract ? 0 : 1 }); myPilot = 0; if (net && !opts.attract) leaveOnline(); }
  clearFx(); setStars(world.stars);
  const def = currentDef(), side = mySide(); setSide(side);
  const foes = world.armies.filter(a => a.side !== side);
  setGateColor(1 - side, foes[0] ? foes[0].color : 0xc8431f); setGateColor(side, ourArmy().color); kneeMat.color.setHex(ourArmy().color);
  $('armyName').textContent = ourArmy().name;
  // the HUD's "ours" and "enemy" colours follow the armies this player is actually in and against
  const css = c => '#' + c.toString(16).padStart(6, '0'), hud = $('hud').style;
  if (state.online) { hud.setProperty('--ours', css(ourArmy().color)); hud.setProperty('--enemy', css(foes[0] ? foes[0].color : 0xc8431f)); } else { hud.removeProperty('--ours'); hud.removeProperty('--enemy'); }
  P.bodyQ.identity(); if (side === 1) P.bodyQ.setFromAxisAngle(Y_AXIS, Math.PI);
  P.pitch = 0; P.setDown = null; P.tucked = false; P.lookAcc = 0; P.crawled = 0; P.setDowns = 0; P.charge = null;
  P.pendingFire = false; P.pendingPush = null; P.pendingOrder = null; P.pendingFreeze = false; P.pendingTakeover = false;
  feed.innerHTML = ''; $('killfeed').innerHTML = '';
  $('cEnemyName').textContent = foes.length > 1 ? 'Enemy' : foes[0].short; $('cOursName').textContent = ourArmy().short;
  renderToons(); updateOrdersUI();
  if (state.attract) { state.mode = 'attract'; Music.setMode('title'); return; }
  state.mode = 'intro'; state.intro = { t: 0, dur: state.training ? 2.4 : 3.4 };
  $('introEyebrow').textContent = state.training ? 'Battle School · Training' : `Battle School · ${def.eyebrow.split('·')[0].trim()}${state.online ? ' · online' : ''}`; $('introName').textContent = def.name; $('introLine').textContent = def.intro;
  $('introcard').hidden = false; $('hud').hidden = false; $('hud').classList.add('dim');
  for (const id of ['cross', 'gatemark', 'frozenbanner', 'prompt', 'lockhint', 'target', 'eta']) $(id).hidden = true;
  $('mute').hidden = false;
  showOnly(null); Audio.whoosh(1); Music.setMode('battle'); Music.setTension(0.15);
  if (state.training) tutorialStart(); else setObjective('Freeze them or take the gate', 'Four helmets on the corners of the enemy gate, then a fifth through.');
  log(`${def.name}. ${foes.map(e => e.name).join(' and ')} in the room.`, 'enemy');
}
function beginPlay() {
  state.mode = 'play'; state.intro = null; focusGame();
  dlog('play', { battle: state.battle, training: state.training, diff: SET.diff, pointerLock: !!document.pointerLockElement, dragLook: P.dragLook });
  $('introcard').hidden = true; $('hud').classList.remove('dim'); $('cross').hidden = false; $('gatemark').hidden = state.training;
  if (isTouch) $('touch').hidden = false; else $('lockhint').hidden = !!document.pointerLockElement || P.dragLook;
  Audio.thud(0.6, 0);
}
function endBattle(how, byId) {
  if (state.mode !== 'play') return;
  const who = byId >= 0 ? world.soldiers[byId] : null, result = outcome(world, mySide());
  state.result = { result, how, who };
  dlog('end', { result, how, time: +world.time.toFixed(1), hash: stateHash(world), online: state.online });
  const campaign = !state.training && !state.online && typeof state.battle === 'number';
  if (campaign && result === 'win' && state.battle + 1 < BATTLES.length) { state.unlocked = Math.max(state.unlocked, state.battle + 2); store.set('unlocked', state.unlocked); }
  try { document.exitPointerLock && document.exitPointerLock(); } catch (e) { }
  state.score = computeScore(result, how);
  if (campaign) saveStanding(state.battle, state.score, result, how);
  Audio.fanfare(result === 'win'); Music.setMode(result === 'win' ? 'title' : 'off');
  state.mode = 'outro'; state.outro = { t: 0, dur: 2.2, focus: (who || mySoldier()).pos.clone() };
  $('hud').classList.add('dim');
  for (const id of ['cross', 'gatemark', 'enemymark', 'touch', 'lockhint', 'prompt', 'target', 'eta', 'charge']) $(id).hidden = true;
  showPreview(null);
}
const RANKS = [['S', 10000], ['A', 8000], ['B', 6000], ['C', 4000], ['D', 0]];
function computeScore(result, how) {
  const st = me().stats, foes = world.soldiers.filter(s => s.army.side !== mySide()), ours = ourArmy().soldiers;
  const enemyFrozen = foes.filter(s => !isActive(s)).length, oursOut = ours.filter(s => !isActive(s)).length;
  const acc = st.shots ? st.hits / st.shots : 0, t = world.time;
  let score = result === 'win' ? 5000 : result === 'draw' ? 2500 : 1000;
  score += Math.max(0, Math.round(3000 - t * 5));
  score += (ours.length - oursOut) * 60 + enemyFrozen * 25 + Math.round(acc * 1000) + st.kills * 40;
  if (how === 'gate') score += 2500;
  if (SET.diff === 2) score = Math.round(score * 1.25); if (SET.diff === 0) score = Math.round(score * 0.8);
  const medals = [
    ['Gate rule', how === 'gate'], ['Clean sweep', how === 'freeze'], ['Under three minutes', result === 'win' && t < 180],
    ['Fewer than ten frozen', result === 'win' && oursOut < 10], ['Sharpshooter', st.shots >= 10 && acc >= 0.4], ['Own shield', st.selfFreeze && !!mySoldier() && !mySoldier().full],
    ['Commander', st.orders >= 4], ['One suit', result === 'win' && st.takeovers === 0],
  ];
  const rank = RANKS.find(([, min]) => score >= min)[0];
  return { score, rank, medals, enemyFrozen, enemyTotal: foes.length, oursOut, acc };
}
function showEnd() {
  const { result, how, who } = state.result; const sc = state.score; const st = me().stats; const called = world.called;
  const side = mySide(), score = c => `${c[side]} ${ourArmy().short} to ${c[1 - side]} enemy`;
  const HOW = {
    gate: result !== 'win' ? `${who ? who.army.short + ' ' + (who.toon + 1) + '-' + (who.idx + 1) : 'The enemy'} went through your gate with four helmets on its corners.`
      : who && who.pilot === myPilot ? 'You went through the enemy gate yourself with four helmets on its corners. The battle was over before most of them noticed.' : `${who ? 'A soldier of toon ' + (who.toon + 1) : 'One of yours'} passed through the enemy gate with four helmets on its corners.`,
    freeze: result === 'win' ? 'Every enemy soldier is frozen or disabled.' : 'Your whole army is frozen or disabled. The enemy mops up the drifters.',
    called: result === 'draw' ? `Eight minutes and nothing decided. The teachers called it a draw, ${called ? score(called) : ''}. Waiting behind a star wins nothing.`
      : `Nothing had been frozen for a minute. The teachers called it, ${called ? score(called) : 'on time'}, ${result === 'win' ? 'in your favour' : 'against you'}.`,
    training: 'Launch Room complete. You can move, hold, shoot and command. Now do it with forty people shooting back.',
  };
  const def = currentDef();
  $('endEyebrow').textContent = state.training ? 'Training · result' : `${def.eyebrow.split('·')[0].trim()} · ${def.name} · ${state.online ? 'online' : DIFF[SET.diff].name}`;
  const v = $('verdict'); v.textContent = result === 'win' ? (how === 'gate' ? 'Gate' : how === 'training' ? 'Cleared' : 'Victory') : result === 'draw' ? 'Draw' : how === 'gate' ? 'Gate lost' : 'Frozen'; v.className = 'verdict ' + result;
  $('endHow').textContent = HOW[how];
  document.querySelector('.rankline').hidden = state.training;
  $('rankBadge').textContent = sc.rank; $('rankBadge').className = 'rankbadge' + (sc.rank === 'C' || sc.rank === 'D' ? ' low' : '');
  $('scoreV').innerHTML = `${sc.score.toLocaleString()}<small>score</small>`;
  $('medals').innerHTML = sc.medals.map(([n, on]) => `<span class="medal${on ? '' : ' off'}">${n}</span>`).join('');
  const rows = [[fmtTime(world.time), 'Battle time'], [`${sc.enemyFrozen}/${sc.enemyTotal}`, 'Enemy frozen'], [`${sc.oursOut}/${ourArmy().soldiers.length}`, `${ourArmy().short} frozen`], [`${st.kills}`, 'Your full freezes'],
    [`${Math.round(sc.acc * 100)}%`, `Accuracy · ${st.shots} shots`], [`${st.parts.legs}/${st.parts.arms}/${st.parts.torso}/${st.parts.head}`, 'Hits legs/arms/torso/head'], [`${st.absorbed}`, 'Shots absorbed by shields'],
    [`${st.orders}`, 'Orders given'], [`${st.pushes}`, `Pushes · best ${st.maxPush.toFixed(0)} m/s`], [`${st.takeovers}`, 'Bodies taken over']];
  $('endStats').innerHTML = rows.map(([v, k]) => `<div class="stat"><div class="v">${v}</div><div class="k">${k}</div></div>`).join('');
  $('nextBtn').hidden = state.online ? true : state.training ? false : !(result === 'win' && state.battle + 1 < BATTLES.length);
  $('nextBtn').textContent = state.training ? 'Drill 1' : 'Next drill';
  $('retryBtn').textContent = state.online ? 'Back to the room' : 'Run it again';
  $('hud').hidden = true; $('frozenbanner').hidden = true;
  state.mode = 'end'; showOnly('end');
}
function saveStanding(b, sc, result, how) {
  const all = store.get('standings', {}); const prev = all[b];
  const entry = { score: sc.score, rank: sc.rank, time: Math.round(world.time), how, result, diff: SET.diff, medals: sc.medals.filter(m => m[1]).map(m => m[0]) };
  if (!prev || entry.score > prev.score) all[b] = entry; all.runs = (all.runs || 0) + 1; store.set('standings', all);
}
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
function renderStandings() {
  const all = store.get('standings', {});
  const won = e => e.result === 'win' ? ({ gate: 'gate rule', freeze: 'clean sweep', called: 'teachers\' call' })[e.how] || 'won' : e.result === 'draw' ? 'draw' : 'not yet';
  $('standings').innerHTML = '<tr><th>Drill</th><th>Best</th><th class="r">Score</th><th class="r">Time</th><th>Won by</th></tr>' + BATTLES.map((b, i) => { const e = all[i];
    return `<tr><td>${i + 1} · ${b.name}</td><td class="rk">${e ? esc(e.rank) : '–'}</td><td class="r">${e ? (+e.score).toLocaleString() : '–'}</td><td class="r">${e ? fmtTime(+e.time) : '–'}</td><td>${e ? esc(won(e)) : 'not yet'}</td></tr>`; }).join('');
}

/* ================= training script ================= */
const tutorial = { step: -1, steps: [], done: false, t: 0 };
function setObjective(t, s, done = false) { $('objT').textContent = t; $('objS').textContent = s; $('objective').classList.toggle('done', done); }
function showPrompt(t, s) { const p = $('prompt'); if (!t) { p.hidden = true; return; } p.hidden = false; $('promptT').textContent = t; $('promptS').innerHTML = s; }
function tutorialStart() {
  const st = () => me().stats, s = () => mySoldier();
  tutorial.step = -1; tutorial.done = false; tutorial.t = 0;
  tutorial.steps = [
    { t: 'Look around', s: 'Move the mouse. Your head turns and your body follows. Drag on a phone.', check: () => P.lookAcc > 300 },
    { t: 'Push off the wall', s: 'Tap <kbd>Space</kbd> to push toward where you look. You keep that speed until something stops you.', check: () => st().pushes >= 1 },
    { t: 'Catch a star', s: 'Drift into a star and your hands catch it. The grey cubes are the only cover in the room. (Turn off auto-catch in Settings to ricochet off fast arrivals; then hold <kbd>Shift</kbd> to catch.)', check: () => s().contact && s().contact.kind === 'star' && s().grab },
    { t: 'Crawl along it', s: 'Hold <kbd>W</kbd> <kbd>A</kbd> <kbd>S</kbd> <kbd>D</kbd> to move hand over hand across the surface, round its edges too. Facing it square on, <kbd>W</kbd> climbs toward your head. <kbd>Q</kbd> <kbd>E</kbd> roll.', check: () => P.crawled > 4 },
    { t: 'A long push', s: 'Hold <kbd>Space</kbd> to coil your legs. The ring shows exactly where you will land: there is nothing to curve your flight. Release at full charge.', check: () => st().maxPush > PUSH_MAX - 0.6 },
    { t: 'The enemy\'s gate is down', s: 'Press <kbd>R</kbd>. Your body rolls so the far gate is under your feet. Look down to see the enemy past your knees.', check: () => P.setDowns >= 1 },
    { t: 'Knees up', s: 'Press <kbd>C</kbd>. Your legs tuck in front of your chest and take the hits meant for it.', check: () => P.tucked },
    { t: 'Freeze the dummies', s: 'Five dummies stand on the star ahead. Left click to fire. The crosshair names the part you will hit: legs lock the legs, torso or head the whole suit.', check: () => world.armies[1].soldiers.every(d => d.full),
      start: () => { for (const d of world.armies[1].soldiers) { d.fr = { head: false, torso: false, arms: false, legs: false }; d.full = d.disabled = false; d.outT = null; } } },
    { t: 'Freeze your own legs', s: 'Press <kbd>F</kbd>. You give up pushing and gain a shield and a steady gun.', check: () => st().selfFreeze },
    { t: 'Give an order', s: 'Look at a star and press <kbd>X</kbd>: your toon holds it. <kbd>1</kbd>–<kbd>5</kbd> picks a toon, <kbd>6</kbd> all. <kbd>Z</kbd> follow, <kbd>G</kbd> gate, <kbd>B</kbd> spread. Lit diamonds mark your soldiers.', check: () => st().orders >= 1,
      start: () => { const b = s(); b.fr.legs = false; b.disabled = false; b.outT = null; log('Instructor: suit thawed.', 'gold'); } },
    { t: 'Through the far gate', s: 'Cross the room and go through the enemy gate. Push, catch, crawl. In a real battle four helmets on its corners first. If your suit locks, <kbd>Space</kbd> jumps you into a toonmate.', check: () => s().pos.z < GATE_Z[1] - 0.5 && Math.abs(s().pos.x) < GATE_HALF && Math.abs(s().pos.y) < GATE_HALF, start: () => { $('gatemark').hidden = false; } },
  ];
  tutorialNext();
}
function tutorialNext() {
  tutorial.step++; tutorial.t = 0;
  if (tutorial.step >= tutorial.steps.length) { tutorial.done = true; showPrompt(null); setObjective('Launch Room cleared', '', true); finishTraining(world); return; }
  const st = tutorial.steps[tutorial.step]; if (st.start) st.start();
  setObjective(`${tutorial.step + 1}/${tutorial.steps.length} · ${st.t}`, ''); showPrompt(st.t, st.s);
}
function tutorialStep(dt) {
  if (!state.training || tutorial.done || tutorial.step < 0) return;
  tutorial.t += dt; const st = tutorial.steps[tutorial.step];
  if (tutorial.t > 0.4 && st.check()) { Audio.chime(2); log(`${st.t}: done`, 'gold'); tutorialNext(); }
}

/* ================= player view and commands ================= */
function look(dx, dy) {
  if (state.mode !== 'play' || state.paused) return;
  const sens = 0.0022 * SET.sens; if (SET.invert) dy = -dy;
  // during a set-down the turn is added on top of the roll animation instead of cancelling it
  _q.setFromAxisAngle(Y_AXIS, -dx * sens); if (P.setDown) P.setDown.extra.multiply(_q); else P.bodyQ.multiply(_q);
  P.pitch = clamp(P.pitch - dy * sens, -1.9, 1.45);
  P.lookAcc += Math.abs(dx) + Math.abs(dy);
}
function roll(a) { _q.setFromAxisAngle(Z_AXIS, a); if (P.setDown) P.setDown.extra.multiply(_q); else P.bodyQ.multiply(_q); }
const ROLL_RATE = 1.8; // rad/s while Q or E is held
function setDown() {
  // roll and turn so the enemy gate is under your feet, keeping your heading as far as possible
  const up = V3(0, 0, -Math.sign(ENEMY_GATE.z)); const fwd = V3(0, 0, -1).applyQuaternion(P.bodyQ);
  const target = new THREE.Quaternion(); quatFromUpFwdCam(target, up, fwd);
  P.setDown = { from: P.bodyQ.clone(), to: target, extra: new THREE.Quaternion(), t: 0 }; P.setDowns++;
  log('Set down: the enemy gate is down.', 'ours'); Audio.click();
}
const _m4 = new THREE.Matrix4();
function quatFromUpFwdCam(q, up, fwd) { // camera frame: -Z forward
  _v.copy(fwd).addScaledVector(up, -fwd.dot(up)); if (_v.lengthSq() < 1e-6) _v.set(0, 1, 0); _v.normalize();
  _v2.crossVectors(_v, up).normalize(); // right = fwd x up
  _m4.makeBasis(_v2, up, _v3.copy(_v).negate()); return q.setFromRotationMatrix(_m4);
}
const cameraForward = out => out.set(0, 0, -1).applyQuaternion(camera.quaternion);
// the eye and aim the sim should use: the body's eye point and the camera's look direction (camera may shake; aim must not)
const aimQ = new THREE.Quaternion();
function aimForward(out) { aimQ.copy(P.bodyQ).multiply(_q.setFromAxisAngle(X_AXIS, P.pitch)); return out.set(0, 0, -1).applyQuaternion(aimQ); }
const chargeLevel = () => P.charge ? clamp((performance.now() - P.charge.t0) / 1000 / CHARGE_TIME, 0, 1) : 0;

let touchCrawl = false; const stickDir = { x: 0, y: 0 }; const pad = { lx: 0, ly: 0, rx: 0, ry: 0, connected: false, fire: false };
let touchFiring = false, touchGrab = false, padGrab = false;
function buildCommand() {
  const c = emptyCommand(), s = mySoldier();
  c.q = P.bodyQ.toArray(); aimForward(_v); c.aim = _v.toArray(); c.autoCatch = !!SET.autoCatch;
  if (state.mode === 'play' && !state.paused) {
    // hand-over-hand intent in the body's terms: the sim turns it into a direction along the surface
    let mx = 0, my = 0;
    if (keys.has('KeyW')) my += 1; if (keys.has('KeyS')) my -= 1; if (keys.has('KeyD')) mx += 1; if (keys.has('KeyA')) mx -= 1;
    if (touchCrawl) my += 1;
    my += -stickDir.y - pad.ly; mx += stickDir.x + pad.lx;
    c.move = [clamp(mx, -1, 1), clamp(my, -1, 1)];
    c.grab = keys.has('ShiftLeft') || keys.has('ShiftRight') || touchGrab || padGrab || !!P.charge;
    c.tuck = P.tucked;
    c.fire = P.pendingFire || touchFiring || pad.fire; P.pendingFire = false;
    if (P.pendingPush) { c.push = P.pendingPush; P.pendingPush = null; }
    c.freezeLegs = P.pendingFreeze; P.pendingFreeze = false;
    c.takeover = P.pendingTakeover; P.pendingTakeover = false;
    if (P.pendingOrder) { c.order = P.pendingOrder; P.pendingOrder = null; }
    if (s && s.crawl && s.contact) { P.crawled += s.crawl.length() * STEP; P.crawlTick += STEP; if (P.crawlTick > 0.42) { P.crawlTick = 0; Audio.crawlTick(0.8); } }
  }
  return c;
}
// push input: press starts coiling, release pushes. When your suit is out, the same press jumps bodies
function pushDown() {
  if (state.mode !== 'play' || state.paused || !me()) return;
  if (!isActive(mySoldier())) { if (canTakeover(world, myPilot)) P.pendingTakeover = true; return; }
  if (mySoldier().fr.legs) { flashStatus('Legs frozen: no push'); return; }
  if (!P.charge) P.charge = { t0: performance.now(), full: false };
}
function pushUp() {
  if (!P.charge) return; const power = chargeLevel(); P.charge = null;
  if (state.mode !== 'play' || !me()) return;
  const dir = aimForward(V3());
  P.pendingPush = { dir: dir.toArray(), power };
  if (state.online) predictPush(dir, power);
  dlog('push', Object.assign({ power: +power.toFixed(2) }, snap()));
}
// online, the push only takes effect when the server's snapshot comes back. Start moving now, the way the
// server will move us, so the push answers the key instead of a round trip later
function predictPush(dir, power) {
  const s = mySoldier(), src = pushSource(world, myPilot); if (!src) return;
  const v = pushDir(src.n, dir, V3()).multiplyScalar((PUSH_MIN + (PUSH_MAX - PUSH_MIN) * power) * src.share);
  if (src.kind === 'body') s.netVel.add(v); else s.netVel.multiplyScalar(0.15).add(v);
  s.netPos.copy(s.pos); s.netT = performance.now() / 1000; s.vel.copy(s.netVel); s.contact = null; s.grab = false;
}
function playerFire() { if (state.mode === 'play' && !state.paused && me() && isActive(mySoldier())) P.pendingFire = true; }
function selfFreezeLegs() { const s = mySoldier(); if (s && !s.full && !s.fr.legs && state.mode === 'play') P.pendingFreeze = true; }
function toggleTuck(v) { const s = mySoldier(); if (!s || s.full) return; P.tucked = v === undefined ? !P.tucked : v; Audio.click(); }
function orderFromPlayer(kind) {
  if (!me()) return;
  let star = -1;
  if (kind === 'hold') { const o = camera.getWorldPosition(V3()), d = cameraForward(V3()); let bt = Infinity;
    bind(world); for (const st of world.stars) { const t = rayAABB(o, d, st); if (t > 0 && t < bt) { bt = t; star = st.i; } } }
  P.pendingOrder = { which: P.selected, kind, star };
}
function updateOrdersUI() {
  if (!world) return; const o = ourArmy().orders;
  const kinds = new Set((P.selected === 'all' ? o : [o[P.selected]]).map(x => x && x.kind));
  for (const b of $('orders').querySelectorAll('button[data-order]')) b.classList.toggle('on', kinds.size === 1 && kinds.has(b.dataset.order));
}
function snap() { const s = mySoldier(); return s ? { pos: s.pos.toArray().map(v => +v.toFixed(1)), vel: +s.vel.length().toFixed(2), contact: s.contact && s.contact.kind, grab: s.grab, crawl: !!s.crawl, legs: s.fr.legs, full: s.full, mode: state.mode, paused: state.paused, lock: !!document.pointerLockElement } : null; }

/* ================= sim events -> presentation ================= */
function sfx(fn, pos, vol = 1, extra) {
  camera.getWorldPosition(_cp); const d = _cp.distanceTo(pos); const v = vol * clamp(1 - d / 110, 0, 1) ** 1.6; if (v < 0.015) return;
  _cr.set(1, 0, 0).applyQuaternion(camera.quaternion); _v2.subVectors(pos, _cp); const len = _v2.length() || 1; const pan = len > 1.5 ? _v2.dot(_cr) / len : 0;
  fn(v, pan, extra);
}
const muzzle = V3(), armyColors = new Map(); let lastShot = null; // the pilot's last shot event, for the debug hook
const colorOfArmy = id => { let c = armyColors.get(id); if (!c) { c = new THREE.Color(world.armies[id].color); armyColors.set(id, c); } return c; };
function handleEvents() {
  const live = state.mode === 'play' || state.mode === 'outro'; const mine = mySoldier();
  for (const e of drainEvents(world)) {
    switch (e.type) {
      case 'shot': {
        const shooter = world.soldiers[e.id], from = V3().fromArray(e.from), to = V3().fromArray(e.to), col = colorOfArmy(e.army);
        const own = shooter === mine && state.mode === 'play';
        if (own) { muzzle.set(0.25, -0.18, -0.5).applyQuaternion(camera.quaternion).add(camera.position); addBeam(muzzle, to, col); }
        else addBeam(from, to, col);
        _v.subVectors(to, from).normalize(); emit(from.clone().addScaledVector(_v, 0.3), _v.clone().multiplyScalar(3), col.clone().multiplyScalar(1.4), 0.5, 0.12, 4, 1.5);
        sfx(Audio.zap, from, own ? 1 : 0.8);
        if (e.hit >= 0) addImpact(to);
        if (own) {
          lastShot = e;
          vmGun.position.z = -0.47; FX.shake = Math.max(FX.shake, 0.15); vmLamp.material.color.set(3, 4, 5); setTimeout(() => vmLamp.material.color.set(0.6, 1.4, 2.0), 60);
          if (isTouch) { try { navigator.vibrate && navigator.vibrate(8); } catch (err) { } }
          if (e.hit >= 0) { $('cross').classList.add('hit'); setTimeout(() => $('cross').classList.remove('hit'), 120); const tgt = world.soldiers[e.hit];
            hitLabel(e.absorbed ? 'Absorbed' : e.full ? (tgt.army === mine.army ? 'Friendly frozen' : 'Frozen') : e.part, e.full && !e.absorbed); }
        }
        break;
      }
      case 'freeze': {
        const s = world.soldiers[e.id], at = V3().fromArray(e.at);
        frostBurst(at.addScaledVector(s.up, e.part === 'head' ? 0.8 : e.part === 'legs' ? -0.5 : 0.25), e.full ? 40 : 14);
        sfx(Audio.freeze, s.pos, 1, e.full);
        if (s === mine && live) onPlayerHit(e.part, e.full, e.by >= 0 ? world.soldiers[e.by] : null);
        break;
      }
      case 'absorb': { const s = world.soldiers[e.id]; emit(s.pos.clone().addScaledVector(s.up, e.part === 'legs' ? -0.5 : 0.3), V3(), ICE, 0.2, 0.3, 5, 1.5); if (s === mine) { FX.shake = Math.max(FX.shake, 0.2); hitLabel('Shield', false, true); } break; }
      case 'out': {
        const s = world.soldiers[e.id], by = e.by >= 0 ? world.soldiers[e.by] : null;
        if (live) killLog(`${s === mine ? 'You' : label(s)} ${e.full ? 'frozen' : 'disabled'} by ${by === mine ? 'you' : by === s ? 'themself' : label(by)}`, s.army.side === mySide() ? 'enemy' : 'ours');
        renderToons(); break;
      }
      case 'push': { const s = world.soldiers[e.id]; sfx(Audio.thud, s.pos, s === mine ? 0.9 * (0.7 + e.speed / PUSH_MAX * 0.5) : 0.5); if (s === mine) FX.fovKick = 0.5 + e.speed / PUSH_MAX; break; }
      case 'bump': { const s = world.soldiers[e.id]; sfx(Audio.bump, s.pos, Math.min(1, e.speed / 8)); if (s === mine) FX.shake = Math.max(FX.shake, Math.min(0.6, e.speed / 12)); break; }
      case 'corner': setCornerLit(1 - e.side, e.i, e.on); if (e.loud && live && e.side === mySide()) { Audio.chime(e.i); frostBurst(V3().fromArray(e.at).setZ(e.at[2] - Math.sign(e.at[2]) * 0.5), 20); } break;
      case 'armed': if (e.armed && live && e.side === mySide()) Audio.chime(5); break;
      case 'log': if (live && (e.side == null || e.side === mySide()) && (e.pilot == null || e.pilot === myPilot)) log(e.text, e.cls); break;
      case 'order': if (live && e.side === mySide()) { if (e.pilot === myPilot) Audio.radio(3); renderToons(); updateOrdersUI(); } break;
      case 'deny': if (live && e.pilot === myPilot) flashStatus(e.why); break;
      case 'takeover': if (e.pilot === myPilot) onTakeover(world.soldiers[e.to]); break;
      case 'seat': if (live && state.online && e.pilot !== myPilot) { renderToons(); } break;
      case 'end': if (state.mode === 'play') endBattle(e.how, e.by); break;
    }
  }
}
function onPlayerHit(part, full, shooter) {
  $('hitflash').style.opacity = 1; setTimeout(() => $('hitflash').style.opacity = 0, 60);
  FX.shake = Math.max(FX.shake, full ? 1 : 0.5); if (shooter && shooter !== mySoldier()) damageDir(shooter.pos);
  if (isTouch) { try { navigator.vibrate && navigator.vibrate(full ? [60, 40, 60] : 30); } catch (e) { } }
  if (full) { log('You are frozen. Your toons still take orders.', 'enemy'); Music.setTension(0.4); P.charge = null; }
  else if (part !== 'legs' || !me().stats.selfFreeze) log(`Hit: ${part} frozen`, 'enemy');
}
function onTakeover(s) {
  // look out of the new body: its orientation becomes the view, level, no pitch
  P.bodyQ.copy(s.q).multiply(Y_FLIP); P.pitch = 0; P.setDown = null; P.tucked = !!s.tucked; P.charge = null;
  $('frozenbanner').hidden = true; $('hitflash').style.opacity = 0.6; setTimeout(() => $('hitflash').style.opacity = 0, 120);
  FX.fovKick = 1.6; Audio.whoosh(0.8); Audio.chime(3); Music.setTension(0.5);
  renderToons(); dlog('takeover', { to: s.id, toon: s.toon });
}
let statusFlashT = 0, statusMsg = '';
function flashStatus(m) { statusMsg = m; statusFlashT = 1.2; }
let hitLabelT = null;
function hitLabel(text, big, soft) { const el = $('hitlabel'); el.textContent = text; el.className = 'show' + (big ? ' full' : ''); el.style.color = soft ? 'var(--warn)' : ''; clearTimeout(hitLabelT); hitLabelT = setTimeout(() => el.className = '', big ? 700 : 400); }
function damageDir(from) {
  // which of 8 arcs around the crosshair lights: angle of the shooter in camera space
  _v2.subVectors(from, camera.position).applyQuaternion(_q.copy(camera.quaternion).invert()); const ang = Math.atan2(_v2.x, -_v2.y);
  const idx = ((Math.round(ang / (Math.PI / 4)) % 8) + 8) % 8; const a = $('dmg').children[idx]; if (!a) return;
  $('dmg').hidden = false; a.style.transform = `rotate(${idx * 45 - 90}deg) translateX(70px)`; a.style.opacity = 1; a.style.transition = 'none'; setTimeout(() => { a.style.transition = 'opacity .6s'; a.style.opacity = 0; }, 80);
}

/* ================= input ================= */
const ORDER_KEYS = { KeyZ: 'follow', KeyX: 'hold', KeyG: 'gate', KeyB: 'spread' };
const typing = e => e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'SELECT' || e.target.tagName === 'TEXTAREA');
window.addEventListener('keydown', e => {
  if (typing(e)) return; // the lobby's name and address fields
  if (e.repeat) { if (e.code === 'Space' || e.code === 'Tab') e.preventDefault(); return; }
  if (state.mode === 'intro') { skipIntro(); return; }
  if (e.code === 'Escape') { if (state.mode === 'play') togglePause(); else if (state.mode === 'settings') closeSettings(); return; }
  if (e.code === 'KeyM') { toggleMute(); return; }
  if (e.code === 'Tab' && state.mode === 'play') { e.preventDefault(); $('mapbox').hidden = !$('mapbox').hidden; return; }
  if (state.mode !== 'play' || state.paused) return;
  if (document.activeElement && document.activeElement.tagName === 'BUTTON') focusGame();
  keys.add(e.code); const s = mySoldier();
  dlog('key', { code: e.code, contact: s && s.contact && s.contact.kind, grab: s && s.grab, legs: s && s.fr.legs });
  if (e.code === 'Space') { e.preventDefault(); pushDown(); }
  if (['KeyW', 'KeyA', 'KeyS', 'KeyD'].includes(e.code)) e.preventDefault();
  if (e.code === 'KeyC') toggleTuck();
  if (e.code === 'KeyF') selfFreezeLegs();
  if (e.code === 'KeyR') setDown();
  if (/^Digit[1-6]$/.test(e.code)) { const n = +e.code[5]; P.selected = n === 6 ? 'all' : n - 1; renderToons(); updateOrdersUI(); Audio.click(); }
  if (ORDER_KEYS[e.code]) orderFromPlayer(ORDER_KEYS[e.code]);
});
window.addEventListener('keyup', e => { keys.delete(e.code); if (e.code === 'Space') { pushUp(); if (state.mode === 'play') e.preventDefault(); } });
window.addEventListener('blur', () => { keys.clear(); P.charge = null; });
function focusGame() { try { if (document.activeElement && document.activeElement !== document.body && document.activeElement.blur) document.activeElement.blur(); canvas.focus({ preventScroll: true }); } catch (err) { } }

// pointer lock, with graceful fallback to drag-look
let mouseDown = false, lastMX = 0, lastMY = 0;
canvas.addEventListener('mousedown', e => {
  Audio.init();
  if (state.mode === 'intro') { skipIntro(); return; }
  if (state.mode !== 'play' || state.paused) return;
  if (!document.pointerLockElement && !P.dragLook && !isTouch) {
    try { const r = canvas.requestPointerLock(); if (r && r.catch) r.catch(() => { P.dragLook = true; $('lockhint').textContent = 'Drag to look · click to fire'; }); } catch (err) { P.dragLook = true; }
  }
  if (e.button === 0 && (document.pointerLockElement || P.dragLook)) { if (me() && !isActive(mySoldier())) pushDown(); else playerFire(); }
  mouseDown = true; lastMX = e.clientX; lastMY = e.clientY;
});
window.addEventListener('mouseup', () => { mouseDown = false; });
window.addEventListener('mousemove', e => {
  if (document.pointerLockElement === canvas) look(e.movementX, e.movementY);
  else if (P.dragLook && mouseDown) { look((e.clientX - lastMX) * 2, (e.clientY - lastMY) * 2); lastMX = e.clientX; lastMY = e.clientY; }
});
document.addEventListener('pointerlockchange', () => { const locked = document.pointerLockElement === canvas; dlog('pointerlock', { locked }); $('lockhint').hidden = locked || state.mode !== 'play' || isTouch || P.dragLook; if (!locked && state.mode === 'play' && !state.paused && !P.dragLook && !isTouch) togglePause(true); });
document.addEventListener('pointerlockerror', () => { dlog('pointerlockerror', {}); P.dragLook = true; $('lockhint').textContent = 'Drag to look · click to fire'; });
canvas.addEventListener('contextmenu', e => e.preventDefault());

// touch: drag on the canvas to look; a stick to crawl; buttons for actions
let touchLook = null;
canvas.addEventListener('touchstart', e => { Audio.init(); if (state.mode === 'intro') { skipIntro(); return; } for (const t of e.changedTouches) if (!touchLook) touchLook = { id: t.identifier, x: t.clientX, y: t.clientY }; }, { passive: true });
canvas.addEventListener('touchmove', e => { for (const t of e.changedTouches) if (touchLook && t.identifier === touchLook.id) { look((t.clientX - touchLook.x) * 2.2, (t.clientY - touchLook.y) * 2.2); touchLook.x = t.clientX; touchLook.y = t.clientY; } e.preventDefault(); }, { passive: false });
canvas.addEventListener('touchend', e => { for (const t of e.changedTouches) if (touchLook && t.identifier === touchLook.id) touchLook = null; }, { passive: true });
const holdBtn = (id, down, up) => { const b = $(id); b.addEventListener('touchstart', e => { e.preventDefault(); b.classList.add('on'); down(); }, { passive: false }); b.addEventListener('touchend', e => { e.preventDefault(); b.classList.remove('on'); up && up(); }, { passive: false }); b.addEventListener('touchcancel', () => { b.classList.remove('on'); up && up(); }); };
holdBtn('tFire', () => { touchFiring = true; if (me() && !isActive(mySoldier())) pushDown(); }, () => { touchFiring = false; });
holdBtn('tPush', pushDown, pushUp);
holdBtn('tGrab', () => { touchGrab = true; }, () => { touchGrab = false; });
holdBtn('tTuck', () => toggleTuck());
holdBtn('tFreeze', () => selfFreezeLegs());
holdBtn('tDown', () => setDown());
holdBtn('tOrders', () => document.body.classList.toggle('orders-open'));
holdBtn('tPause', () => togglePause());
{
  const st = $('stick'), knob = st.querySelector('i'); let sid = null, cx = 0, cy = 0;
  st.addEventListener('touchstart', e => { e.preventDefault(); const t = e.changedTouches[0]; sid = t.identifier; const r = st.getBoundingClientRect(); cx = r.left + r.width / 2; cy = r.top + r.height / 2; }, { passive: false });
  st.addEventListener('touchmove', e => { for (const t of e.changedTouches) if (t.identifier === sid) { const dx = clamp((t.clientX - cx) / 40, -1, 1), dy = clamp((t.clientY - cy) / 40, -1, 1); stickDir.x = dx; stickDir.y = dy; knob.style.transform = `translate(${dx * 30}px,${dy * 30}px)`; } e.preventDefault(); }, { passive: false });
  const end = () => { sid = null; stickDir.x = stickDir.y = 0; knob.style.transform = ''; };
  st.addEventListener('touchend', end); st.addEventListener('touchcancel', end);
}
$('orders').addEventListener('click', e => { const b = e.target.closest('button[data-order]'); if (!b) return; orderFromPlayer(b.dataset.order); document.body.classList.remove('orders-open'); });
$('toons').addEventListener('click', e => { const t = e.target.closest('.toon'); if (!t) return; P.selected = t.dataset.t === 'all' ? 'all' : +t.dataset.t; renderToons(); updateOrdersUI(); Audio.click(); });
// gamepad: left stick crawl, right stick look, RT fire, A push (hold to charge), LB grab, X tuck, Y set down, B freeze legs, d-pad orders, RB cycles toons
const padPrev = {};
function pollGamepad() {
  const gps = navigator.getGamepads ? navigator.getGamepads() : []; const gp = gps && [...gps].find(g => g && g.connected); pad.connected = !!gp;
  if (!gp) { pad.lx = pad.ly = 0; pad.fire = false; padGrab = false; return; }
  const dz = v => Math.abs(v) < 0.18 ? 0 : v; pad.lx = dz(gp.axes[0] || 0); pad.ly = dz(gp.axes[1] || 0); pad.rx = dz(gp.axes[2] || 0); pad.ry = dz(gp.axes[3] || 0);
  if (state.mode === 'play' && !state.paused) look(pad.rx * 14, pad.ry * 14);
  const b = i => !!(gp.buttons[i] && (gp.buttons[i].pressed || gp.buttons[i].value > 0.5));
  const edge = (i, down, up) => { const now = b(i); if (now && !padPrev[i]) down(); else if (!now && padPrev[i] && up) up(); padPrev[i] = now; };
  if (state.mode === 'intro' && (b(0) || b(9))) skipIntro();
  if (state.mode !== 'play') { edge(9, () => { if (state.mode === 'pause') togglePause(false); }); return; }
  pad.fire = b(7); padGrab = b(4);
  edge(0, pushDown, pushUp); edge(2, () => toggleTuck()); edge(3, setDown); edge(1, selfFreezeLegs); edge(9, () => togglePause());
  edge(5, () => { P.selected = P.selected === 'all' ? 0 : P.selected === 4 ? 'all' : P.selected + 1; renderToons(); updateOrdersUI(); });
  edge(12, () => orderFromPlayer('follow')); edge(13, () => orderFromPlayer('hold')); edge(14, () => orderFromPlayer('spread')); edge(15, () => orderFromPlayer('gate'));
}

/* ================= HUD ================= */
const feed = $('feed');
function log(text, cls = '') { const d = document.createElement('div'); d.textContent = text; d.className = cls; feed.appendChild(d); while (feed.children.length > 4) feed.firstChild.remove(); setTimeout(() => d.classList.add('fade'), 5000); setTimeout(() => d.remove(), 5800); }
function killLog(text, cls = '') { const kf = $('killfeed'); const d = document.createElement('div'); d.textContent = text; d.className = cls; kf.appendChild(d); while (kf.children.length > 5) kf.firstChild.remove(); setTimeout(() => d.classList.add('fade'), 4500); setTimeout(() => d.remove(), 5200); }
function renderToons() {
  if (!world) return;
  const a = ourArmy(); let html = '';
  for (let t = 0; t < 5; t++) { const members = a.toons[t]; const alive = members.filter(isActive).length; const o = a.orders[t]; const sel = P.selected === t || P.selected === 'all';
    const here = mySoldier() && mySoldier().toon === t && members.length;
    html += `<div class="toon${sel ? ' sel' : ''}${here ? ' me' : ''}${alive === 0 && members.length ? ' dead' : ''}" data-t="${t}" role="button" tabindex="0" title="${here ? 'your toon' : ''}"><b>${members.length ? alive : '–'}</b>toon ${t + 1}<i>${o && members.length ? ORDER_NAMES[o.kind].split(' ')[0] : ''}</i></div>`; }
  $('toons').innerHTML = html;
  $('selLabel').textContent = `Orders to: ${P.selected === 'all' ? 'all toons' : 'toon ' + (P.selected + 1)} · 1-5 select · 6 all`;
}
const gm = $('gatemark'), gd = $('gatedist');
function edgeClamp(pr, W, Hh, m) { let vx = pr.x, vy = pr.y; if (pr.z > 1) { vx = -vx; vy = -vy; } const ang = Math.atan2(vy, vx); const kx = Math.cos(ang), ky = Math.sin(ang); const sx = kx !== 0 ? (W / 2 - m) / Math.abs(kx) : Infinity, sy = ky !== 0 ? (Hh / 2 - m) / Math.abs(ky) : Infinity; const k = Math.min(sx, sy); return [W / 2 + kx * k, Hh / 2 - ky * k]; }
function placeMarker(el, worldPos, distEl, text) {
  const W = window.innerWidth, Hh = window.innerHeight; const pr = worldPos.clone().project(camera); let x = (pr.x + 1) / 2 * W, y = (1 - pr.y) / 2 * Hh;
  if (pr.z > 1 || x < 0 || x > W || y < 0 || y > Hh) { [x, y] = edgeClamp(pr, W, Hh, 36); el.classList.add('edge'); } else el.classList.remove('edge');
  el.style.transform = `translate(${x.toFixed(0)}px,${y.toFixed(0)}px) translate(-50%,-50%)`; distEl.textContent = `${text} ${worldPos.distanceTo(mySoldier().pos).toFixed(0)} m`;
}
const compassEl = $('compass');
function updateCompass() {
  const s = mySoldier(), f = cameraForward(V3()), r = V3(1, 0, 0).applyQuaternion(camera.quaternion); const W = compassEl.clientWidth || 400;
  const items = [['Enemy gate', ENEMY_GATE, 'gate'], ['Own gate', OWN_GATE, 'own']];
  for (let t = 0; t < 5; t++) { const alive = ourArmy().toons[t].filter(m => !m.full && m !== s); if (alive.length) { const c = V3(); alive.forEach(m => c.add(m.pos)); c.divideScalar(alive.length); items.push([`T${t + 1}`, c, 'toon']); } }
  const mop = ourArmy().mopUp; if (mop && isActive(mop.enemy)) items.push(['Drifter', mop.enemy.pos, 'enemy']);
  let html = ''; for (let i = -4; i <= 4; i++) html += `<span class="tick" style="left:${50 + i * 11}%"></span>`;
  for (const [name, p, cls] of items) { _v2.subVectors(p, s.pos); const ang = Math.atan2(_v2.dot(r), _v2.dot(f)); if (Math.abs(ang) > Math.PI * 0.55) continue; const x = W / 2 + ang / (Math.PI * 0.55) * (W / 2); html += `<span class="mk ${cls}" style="left:${x.toFixed(0)}px">${name}</span>`; }
  compassEl.innerHTML = html;
}
const mapC = $('map'), mapG = mapC.getContext('2d');
function updateMap() {
  if ($('mapbox').hidden) return;
  const g = mapG, S = 300, s = mySoldier(); g.clearRect(0, 0, S, S); g.fillStyle = 'rgba(15,18,21,0.9)'; g.fillRect(0, 0, S, S);
  const f = mySide() === 1 ? -1 : 1, sx = x => (x * f + H) / L * S, sz = z => (z * f + H) / L * S; // x across, z vertical with the enemy gate at the top
  g.strokeStyle = '#3d474f'; g.lineWidth = 2; g.strokeRect(1, 1, S - 2, S - 2);
  g.fillStyle = '#4a545c'; for (const st of world.stars) { const x0 = sx(f > 0 ? st.min.x : st.max.x), z0 = sz(f > 0 ? st.min.z : st.max.z); g.fillRect(x0, z0, (st.max.x - st.min.x) / L * S, (st.max.z - st.min.z) / L * S); }
  const hex = c => '#' + c.toString(16).padStart(6, '0'), foe = world.armies.find(a => a.side !== mySide());
  g.fillStyle = hex(foe ? foe.color : 0xc8431f); g.fillRect(S / 2 - 12, 0, 24, 5); g.fillStyle = hex(ourArmy().color); g.fillRect(S / 2 - 12, S - 5, 24, 5);
  for (const m of world.soldiers) { if (m.full) continue; const depth = clamp((m.pos.y + H) / L, 0, 1); const rad = 2 + depth * 3; g.globalAlpha = m.disabled ? 0.4 : 0.9;
    g.fillStyle = m === s ? '#ffffff' : m.army.side === mySide() && m.fr.legs ? '#8fc6ea' : hex(m.army.color); g.beginPath(); g.arc(sx(m.pos.x), sz(m.pos.z), rad, 0, 6.3); g.fill(); }
  g.globalAlpha = 1;
  const fw = cameraForward(V3()); g.strokeStyle = '#fff'; g.lineWidth = 1.5; g.beginPath(); g.moveTo(sx(s.pos.x), sz(s.pos.z)); g.lineTo(sx(s.pos.x + fw.x * 12), sz(s.pos.z + fw.z * 12)); g.stroke();
  const mop = ourArmy().mopUp; if (mop && isActive(mop.enemy)) { const e = mop.enemy; g.strokeStyle = '#c8431f'; g.beginPath(); g.arc(sx(e.pos.x), sz(e.pos.z), 8, 0, 6.3); g.stroke(); }
}

// aiming aids: who is under the crosshair and which part you would hit; where a push or a drift ends
const _eye = V3(), _aim = V3(), _hitP = V3(), _pv = V3();
function updateAim() {
  const s = mySoldier(), out = !isActive(s);
  camera.getWorldPosition(_eye); aimForward(_aim);
  // target readout
  const tg = $('target'), cross = $('cross');
  const c = out ? { hit: null } : probe(world, _eye, _aim, myPilot);
  if (c.hit && c.t < 90) {
    const friend = c.hit.army === s.army; _hitP.copy(_eye).addScaledVector(_aim, c.t);
    const zone = zoneOf(c.hit, _hitP), state_ = c.hit.full ? 'frozen' : zone + (c.hit.fr[zone] ? ' · shielded' : '');
    tg.className = friend ? 'friend' : 'enemy'; tg.innerHTML = `<b>${label(c.hit)}</b> · ${c.t.toFixed(0)} m · ${friend ? 'friendly' : state_}`; tg.hidden = false;
    cross.classList.toggle('enemy', !friend && !c.hit.full); cross.classList.toggle('friend', friend);
  } else { tg.hidden = true; cross.classList.remove('enemy', 'friend'); }
  if (!out) { const px = Math.tan(pilotSpread(s) * 2 * Math.PI / 180) / Math.tan(camera.fov * Math.PI / 360) * innerHeight / 2; cross.style.setProperty('--spread', `${Math.round(px * 2)}px`); }
  // push / drift preview
  const ch = $('charge'), eta = $('eta'); const lvl = chargeLevel();
  ch.classList.toggle('on', !!P.charge); ch.classList.toggle('full', lvl >= 1); ch.style.setProperty('--c', lvl.toFixed(3));
  if (P.charge && lvl >= 1 && !P.charge.full) { P.charge.full = true; Audio.click(); }
  if (out || !SET.preview) { showPreview(null); eta.hidden = true; return; }
  let speed = 0, warn = false, mode = '';
  const src = pushSource(world, myPilot);
  if (src && (s.contact || P.charge)) {
    // a surface, or (while coiling) another soldier within reach: they share the push
    pushDir(src.n, _aim, _pv); speed = (PUSH_MIN + (PUSH_MAX - PUSH_MIN) * lvl) * src.share;
    _pv.multiplyScalar(speed); if (src.kind !== 'body' && !s.grab && !s.crawl) _pv.addScaledVector(s.vel, 0.15); else if (src.kind === 'body') _pv.add(s.vel);
    mode = P.charge ? 'push' : 'aim';
  } else if (!s.contact && s.vel.length() > 0.3) { _pv.copy(s.vel); mode = 'drift'; }
  if (!mode || mode === 'aim' && !P.charge) { showPreview(null); eta.hidden = true; return; }
  speed = _pv.length(); _v.copy(_pv).divideScalar(speed);
  const t = Math.max(0, sweepEnv(s.pos, _v, R)); _hitP.copy(s.pos).addScaledVector(_v, t);
  const res = nearestSurface(_hitP, _n, R);
  const secs = t / speed; warn = secs > 12;
  showPreview(_v3.copy(s.pos).addScaledVector(s.up, 0.2), _hitP.addScaledVector(_n, -R + 0.02), _n, mode === 'drift' ? 0.35 : 0.65 + 0.35 * lvl, warn);
  eta.hidden = false; eta.classList.toggle('warn', warn);
  const catchHint = SET.autoCatch ? '' : ` · hold ${isTouch ? 'grab' : 'shift'} to catch`;
  eta.textContent = mode === 'drift' ? `${res.kind || 'wall'} in ${secs.toFixed(1)} s${catchHint}` : `${speed.toFixed(0)} m/s${src && src.kind === 'body' ? ' off ' + label(src.other) : ''} · ${res.kind || 'wall'} in ${secs.toFixed(1)} s`;
}

let hudTick = 0;
function updateHud(dt) {
  const s = mySoldier(); if (!s) return;
  $('clock').textContent = fmtTime(Math.max(0, TUNE.timeLimit - world.time));
  $('cOurs').textContent = countActive(world, mySide()); $('cEnemy').textContent = countActive(world, 1 - mySide());
  const map = { sHead: 'head', sTorso: 'torso', sArmL: 'arms', sArmR: 'arms' };
  for (const id in map) $(id).classList.toggle('fz', s.fr[map[id]]);
  const legs = $('sLegs'); legs.classList.toggle('fz', s.fr.legs); legs.classList.toggle('tk', P.tucked && !s.fr.legs);
  legs.setAttribute('y', P.tucked ? '30' : '44'); legs.setAttribute('height', P.tucked ? '18' : '32');
  if (statusFlashT > 0) { statusFlashT -= dt; $('contactK').textContent = statusMsg; $('contactV').textContent = ''; }
  else { const spd = s.vel.length(); $('contactK').textContent = s.contact ? (s.crawl ? 'Crawling on ' + s.contact.kind : s.grab ? 'Holding ' + s.contact.kind : 'Touching ' + s.contact.kind) : 'Drifting'; $('contactV').textContent = spd.toFixed(1) + ' m/s'; }
  $('contactV').className = s.contact ? '' : 'w'; $('cross').classList.toggle('contact', !!s.contact);
  $('legsV').textContent = s.fr.legs ? 'Frozen shield' : P.tucked ? 'Tucked' : 'Free'; $('legsV').className = s.fr.legs ? 'f' : '';
  const down = V3(0, -1, 0).applyQuaternion(P.bodyQ); const toGate = V3().subVectors(ENEMY_GATE, s.pos).normalize(); const dd = down.dot(toGate);
  $('downV').textContent = dd > 0.85 ? 'Enemy gate' : dd < -0.85 ? 'Own gate (!)' : Math.abs(down.y) > 0.85 ? (down.y < 0 ? 'Floor' : 'Ceiling') : 'A wall'; $('downV').className = dd > 0.85 ? '' : 'w';
  const g = world.gates[mySide()];
  for (let i = 0; i < 4; i++) $('cn' + i).classList.toggle('on', g.corners[i]);
  const nOn = g.corners.filter(Boolean).length; $('ritualState').textContent = g.armed ? 'Go through' : `${nOn} / 4`; $('ritual').classList.toggle('armed', g.armed);
  if (!$('gatemark').hidden) placeMarker(gm, ENEMY_GATE, gd, 'Gate');
  const em = $('enemymark'), mop = ourArmy().mopUp;
  if (mop && isActive(mop.enemy)) { em.hidden = false; placeMarker(em, mop.enemy.pos, $('enemydist'), 'Drifter'); } else em.hidden = true;
  // out of the fight: the banner, and the way back in
  const out = !isActive(s); const fb = $('frozenbanner');
  fb.hidden = !out; $('cross').hidden = out;
  if (out) {
    fb.firstChild.textContent = s.full ? 'FROZEN' : 'ARMS FROZEN';
    const ready = canTakeover(world, myPilot), next = ready && takeoverCandidates(world, myPilot)[0];
    $('takeHint').hidden = !next; if (next) $('takeHint').textContent = `${isTouch ? 'Tap fire' : 'Space'} · take over ${label(next)}`;
  }
  updateAim();
  hudTick += dt; if (hudTick > 0.12) { hudTick = 0; updateCompass(); updateMap(); }
  let near = 0; for (const m of world.soldiers) if (m.army.side !== mySide() && isActive(m) && m.pos.distanceToSquared(s.pos) < 45 * 45) near++;
  Music.setTension(clamp(0.2 + near * 0.07 + (s.fr.legs ? 0.1 : 0) + nOn * 0.1, 0, 1));
}

/* ================= camera ================= */
function updateCamera(dt) {
  const s = mySoldier(); if (!s) return;
  if (state.mode === 'play' && !state.paused) { const r = (keys.has('KeyE') ? 1 : 0) - (keys.has('KeyQ') ? 1 : 0); if (r) roll(r * ROLL_RATE * dt); }
  if (P.setDown) { P.setDown.t = Math.min(1, P.setDown.t + dt / 0.6); const e = 1 - Math.pow(1 - P.setDown.t, 3); P.bodyQ.copy(P.setDown.from).slerp(P.setDown.to, e).multiply(P.setDown.extra); if (P.setDown.t >= 1) P.setDown = null; }
  const up = _v.set(0, 1, 0).applyQuaternion(P.bodyQ);
  camera.position.copy(s.rpos || s.pos).addScaledVector(up, EYE);
  camera.quaternion.copy(P.bodyQ).multiply(_q.setFromAxisAngle(X_AXIS, P.pitch));
  if (SET.motion) {
    FX.fovKick = Math.max(0, FX.fovKick - dt * 2.2); FX.shake = Math.max(0, FX.shake - dt * 2.5);
    const sh = FX.shake * FX.shake * 0.02; if (sh > 0) { FX.shakeSeed += dt * 40; camera.quaternion.multiply(_q.setFromAxisAngle(X_AXIS, Math.sin(FX.shakeSeed * 1.3) * sh)).multiply(_q.setFromAxisAngle(Y_AXIS, Math.cos(FX.shakeSeed * 1.7) * sh)); }
    const fov = SET.fov + FX.fovKick * 7 - (P.charge ? chargeLevel() * 4 : 0); if (Math.abs(camera.fov - fov) > 0.01) { camera.fov = fov; camera.updateProjectionMatrix(); }
  } else { FX.fovKick = 0; FX.shake = 0; if (camera.fov !== SET.fov) { camera.fov = SET.fov; camera.updateProjectionMatrix(); } }
  knees.forEach(k => { k.visible = P.tucked || s.fr.legs || !!P.charge; const ty = P.tucked || P.charge ? -0.44 : -0.8; k.position.y += (ty - k.position.y) * Math.min(1, dt * 10); });
  kneeMat.color.copy(s.fr.legs ? FROZEN_COLOR : colorOfArmy(0));
  vmGun.position.z += (-0.55 - vmGun.position.z) * Math.min(1, dt * 12);
  vmGun.position.x = 0.3 + Math.sin(performance.now() / 900) * 0.004 + (s.crawl ? Math.sin(performance.now() / 180) * 0.012 : 0);
  vmGun.visible = !s.fr.arms;
}
function introCamera(dt) {
  const it = state.intro; it.t += dt; const u = clamp(it.t / it.dur, 0, 1); const e = u < 0.5 ? 4 * u * u * u : 1 - Math.pow(-2 * u + 2, 3) / 2;
  const start = V3(0, 0, GATE_Z[0] + CORRIDOR - 1.2); const end = mySoldier().pos.clone().addScaledVector(Y_AXIS, EYE);
  camera.position.lerpVectors(start, end, e); camera.quaternion.copy(P.bodyQ); camera.fov = SET.fov + (1 - e) * 10; camera.updateProjectionMatrix();
  if (u > 0.55) $('hud').classList.remove('dim');
  if (u >= 1) beginPlay();
}
function skipIntro() { if (state.mode === 'intro') { state.intro.t = state.intro.dur; introCamera(0); } }
function outroCamera(dt) {
  const o = state.outro; o.t += dt; const u = clamp(o.t / o.dur, 0, 1);
  const ang = u * 1.6 + 0.4; const r = 9 + u * 6; const f = o.focus;
  camera.position.set(f.x + Math.cos(ang) * r, f.y + 3 + u * 3, f.z + Math.sin(ang) * r);
  for (const st of world.stars) { const p = camera.position; if (p.x > st.min.x - 1 && p.x < st.max.x + 1 && p.y > st.min.y - 1 && p.y < st.max.y + 1 && p.z > st.min.z - 1 && p.z < st.max.z + 1) p.y = st.max.y + 2; }
  camera.position.clamp(V3(-H + 2, -H + 2, -H + 2), V3(H - 2, H - 2, H - 2));
  camera.lookAt(f); camera.fov = SET.fov; camera.updateProjectionMatrix();
  if (u >= 1) showEnd();
}
function attractCamera(now) {
  const t = now / 1000; const c = V3(); let n = 0; for (const s of world.soldiers) if (!s.full) { c.add(s.pos); n++; } if (n) c.divideScalar(n);
  camera.position.set(Math.sin(t * 0.07) * 46, 14 + Math.sin(t * 0.05) * 12, Math.cos(t * 0.07) * 46); camera.lookAt(c); camera.fov = 70; camera.updateProjectionMatrix();
}

/* ================= main loop ================= */
let last = performance.now(), acc = 0, manual = false, fpsN = 0, fpsT = 0, fps = 0, fpsLog = 0; renderer.info.autoReset = false;
function simStep() {
  if (me()) setCommand(world, myPilot, buildCommand());
  for (const m of world.soldiers) (m.ppos || (m.ppos = V3())).copy(m.pos);
  step(world);
  handleEvents();
  if (state.mode === 'play') tutorialStep(STEP);
}
function frame(now) {
  requestAnimationFrame(frame);
  const dt = Math.min((now - last) / 1000, 0.1); last = now;
  fpsN++; fpsT += dt; if (fpsT > 1) { fps = fpsN / fpsT; fpsN = 0; fpsT = 0; if ((++fpsLog % 5) === 0) dlog('fps', { fps: +fps.toFixed(1), calls: renderer.info.render.calls, q: GFX.level, ...(me() && state.mode === 'play' ? snap() : {}) });
    // auto quality: three slow seconds in a row while something is on screen -> one step down, never back up on its own
    if (GFX.auto && !document.hidden && (state.mode === 'play' || state.mode === 'attract' || state.mode === 'title')) { if (fps < 42 && GFX.level > 0) { if (++GFX.lowStreak >= 3) { GFX.lowStreak = 0; const q = applyQuality(GFX.level - 1, `fps ${fps.toFixed(0)}`); GFX.stepped = true; if (state.mode === 'play') log(`Graphics set to ${q.name} to keep the frame rate up (Settings to change)`, 'gold'); } } else GFX.lowStreak = 0; } }
  pollGamepad();
  const simRate = state.mode === 'outro' ? 0.18 : 1;
  const simulating = state.mode === 'play' || state.mode === 'outro' || state.attract;
  renderer.info.reset();
  if (state.online) {
    // the server steps the world; we send input and draw the mirror it keeps in step
    if (net && net.world === world) { net.frame(me() && state.mode === 'play' ? buildCommand() : null); handleEvents(); if (net.stale()) flashStatus('Connection to the room is stalling'); }
    for (const m of world.soldiers) m.rpos = null;
  } else {
    if (simulating && !state.paused && !manual) { acc += dt * simRate; let n = 0; while (acc >= STEP && n < 6) { simStep(); acc -= STEP; n++; } if (n === 6) acc = 0; }
    // draw between the last two ticks, so motion is smooth on a display faster than the 60 Hz sim
    const alpha = clamp(acc / STEP, 0, 1);
    for (const m of world.soldiers) { if (!m.ppos || m.ppos.distanceToSquared(m.pos) > 9) { m.rpos = null; continue; } (m.rpos || (m.rpos = V3())).lerpVectors(m.ppos, m.pos, alpha); }
  }
  if (state.attract && (world.result || world.time > 400)) startBattle(0, { attract: true });
  const s = mySoldier();
  renderSoldiers(world, state.mode === 'play' || state.mode === 'intro' ? s : null, state.attract ? null : mySide(), P.selected, dt);
  if (state.mode === 'intro') introCamera(dt);
  else if (state.mode === 'outro') outroCamera(dt);
  else if (state.attract || !s) attractCamera(now);
  else { updateCamera(dt); if (state.mode === 'play') updateHud(dt); }
  if (state.mode !== 'play') showPreview(null);
  updateFx(dt);
  render();
}
applyQuality(SET.quality < 0 ? 2 : SET.quality, 'startup');
window.addEventListener('resize', resize); resize();

/* ================= screens ================= */
const screens = ['title', 'brief', 'pause', 'end', 'settings', 'mp'];
function showOnly(id) { for (const s of screens) $(s).hidden = s !== id; }
function togglePause(force) {
  if (state.mode !== 'play' && state.mode !== 'pause') return;
  state.paused = force === undefined ? !state.paused : force;
  state.mode = state.paused ? 'pause' : 'play'; P.charge = null; keys.clear();
  $('pauseLine').textContent = state.online ? 'The battle goes on without you: your soldier holds still until you are back.' : 'Your body keeps drifting. The battle does not.';
  // a pause that did not come from Esc (gamepad Start, a lost tab) must still free the mouse, or Resume cannot be clicked
  if (state.paused && document.pointerLockElement) { try { document.exitPointerLock(); } catch (e) { } }
  showOnly(state.paused ? 'pause' : null);
  if (!state.paused && !isTouch && !P.dragLook && !document.pointerLockElement) $('lockhint').hidden = false;
}
function toggleMute() { const m = Audio.toggleMute(); $('mute').textContent = m ? 'Sound off' : 'Sound on'; }
$('mute').addEventListener('click', toggleMute);
let chosen = 0;
function renderChips() {
  $('battleChips').innerHTML = BATTLES.map((b, i) => { const e = store.get('standings', {})[i]; return `<button class="chip${i >= state.unlocked ? ' locked' : ''}" data-i="${i}" aria-pressed="${i === chosen}">Drill ${i + 1} · ${b.name}${e ? `<span class="rank">${esc(e.rank)}</span>` : ''}</button>`; }).join('');
  $('diffNote').textContent = `Difficulty: ${DIFF[SET.diff].name}. ${state.unlocked < 3 ? 'Win a drill to unlock the next; any drill can be practised.' : 'All drills unlocked.'}`;
}
$('battleChips').addEventListener('click', e => { const b = e.target.closest('.chip'); if (!b) return; chosen = +b.dataset.i; renderChips(); Audio.init(); Audio.click(); });
function showBrief(i) {
  chosen = i; const b = BATTLES[i]; $('briefEyebrow').textContent = b.eyebrow; $('briefName').textContent = b.name;
  $('briefEnemy').innerHTML = b.enemies.map(e => `<span class="enemy-tag" style="background:#${e.color.toString(16).padStart(6, '0')}"></span>${e.name}`).join(' · ') + ` · 40 each · <span class="enemy-tag" style="background:#4f9fd8"></span>Kestrel Army, 40, you lead toon 1 · ${DIFF[SET.diff].name}`;
  $('briefText').textContent = b.text; $('briefTip').textContent = b.tip; state.mode = 'brief'; showOnly('brief');
}
function lockMouse() { if (!isTouch && !P.dragLook) { try { const r = canvas.requestPointerLock(); if (r && r.catch) r.catch(() => { }); } catch (e) { } } }
function toTitle() {
  state.paused = false; if (state.online || net) leaveOnline();
  for (const id of ['hud', 'cross', 'gatemark', 'enemymark', 'touch', 'lockhint', 'frozenbanner', 'introcard', 'prompt', 'target', 'eta']) $(id).hidden = true;
  renderChips(); renderStandings(); showOnly('title'); startBattle(0, { attract: true }); state.mode = 'title'; Music.setMode('title');
}
$('startBtn').addEventListener('click', () => { Audio.init(); Audio.click(); showBrief(chosen); });
$('trainBtn').addEventListener('click', () => { Audio.init(); Audio.click(); startBattle('train'); lockMouse(); });
$('briefBack').addEventListener('click', () => { Audio.click(); state.mode = 'title'; renderChips(); renderStandings(); showOnly('title'); }); // may come from an end screen: standings changed
$('launchBtn').addEventListener('click', () => { Audio.init(); Audio.click(); startBattle(chosen); lockMouse(); });
$('resumeBtn').addEventListener('click', () => { togglePause(false); lockMouse(); });
$('quitBtn').addEventListener('click', () => { Audio.click(); toTitle(); });
$('nextBtn').addEventListener('click', () => { Audio.click(); showBrief(state.training ? 0 : Math.min(state.battle + 1, BATTLES.length - 1)); });
$('retryBtn').addEventListener('click', () => { Audio.click(); if (state.online) { backToLobby(); return; } if (state.training) { startBattle('train'); lockMouse(); } else showBrief(state.battle); });
$('menuBtn').addEventListener('click', () => { Audio.click(); toTitle(); });
let settingsReturn = 'title';
function openSettings(from) { settingsReturn = from; state.mode = 'settings'; syncSettingsUI(); showOnly('settings'); }
function closeSettings() { saveSettings(); Audio.applyVolumes(); renderChips(); if (settingsReturn === 'pause') { state.mode = 'pause'; showOnly('pause'); } else { state.mode = 'title'; showOnly('title'); } }
function syncSettingsUI() {
  $('sSens').value = SET.sens; $('sSensV').textContent = SET.sens.toFixed(1); $('sFov').value = SET.fov; $('sFovV').textContent = SET.fov; $('sMusic').value = SET.music; $('sMusicV').textContent = SET.music; $('sSfx').value = SET.sfx; $('sSfxV').textContent = SET.sfx;
  for (const [id, key] of SEGS) for (const b of $(id).querySelectorAll('button')) b.setAttribute('aria-pressed', String(+b.dataset.v === SET[key]));
  $('qualityNote').textContent = `Now rendering ${QUALITY[GFX.level].name} at ${QUALITY[GFX.level].scale.toFixed(2)}x scale${GFX.auto ? ' (auto)' : ''}.`;
}
const SEGS = [['sInvert', 'invert'], ['sDiff', 'diff'], ['sQuality', 'quality'], ['sMotion', 'motion'], ['sPreview', 'preview'], ['sAutoCatch', 'autoCatch']];
$('sSens').addEventListener('input', e => { SET.sens = +e.target.value; $('sSensV').textContent = SET.sens.toFixed(1); });
$('sFov').addEventListener('input', e => { SET.fov = +e.target.value; $('sFovV').textContent = SET.fov; camera.fov = SET.fov; camera.updateProjectionMatrix(); });
$('sMusic').addEventListener('input', e => { SET.music = +e.target.value; $('sMusicV').textContent = SET.music; Audio.applyVolumes(); });
$('sSfx').addEventListener('input', e => { SET.sfx = +e.target.value; $('sSfxV').textContent = SET.sfx; Audio.applyVolumes(); Audio.click(); });
for (const [id, key] of SEGS) $(id).addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; SET[key] = +b.dataset.v; if (key === 'quality') { GFX.auto = SET.quality < 0; GFX.lowStreak = 0; applyQuality(SET.quality < 0 ? 2 : SET.quality, 'settings'); } syncSettingsUI(); Audio.click(); });
$('settingsBtn').addEventListener('click', () => { Audio.init(); Audio.click(); openSettings('title'); });
$('pauseSettings').addEventListener('click', () => { Audio.click(); openSettings('pause'); });
$('settingsClose').addEventListener('click', () => { Audio.click(); closeSettings(); });
$('resetStandings').addEventListener('click', () => { store.set('standings', {}); store.set('unlocked', 1); state.unlocked = 1; renderStandings(); renderChips(); Audio.click(); });
$('introcard').addEventListener('click', skipIntro);

/* ================= multiplayer lobby ================= */
// The page talks to the server it was loaded from when that is a Battle Room server; the desktop app (or a
// static host) asks for an address instead. Nothing about any particular host is built in
const MP = { info: null, here: null, battle: 'versus', diff: 1, listTimer: 0 };
const mpView = v => { for (const id of ['mpConnect', 'mpLobby', 'mpRoom']) $(id).hidden = id !== v; };
const mpStatus = (t, bad) => { const el = $('mpStatus'); el.textContent = t || ''; el.style.color = bad ? 'var(--enemy)' : ''; };
const BATTLE_NAMES = { versus: 'Versus', 0: 'Co-op · Drill 1', 1: 'Co-op · Drill 2', 2: 'Co-op · Drill 3' };
const battleName = b => BATTLE_NAMES[b] || String(b);
async function openMp() {
  state.mode = 'mp'; showOnly('mp');
  $('mpName').value = store.get('netName', '') || ''; $('mpServer').value = store.get('netServer', '');
  if (net && net.ws) { if (net.room) renderRoom(net.room); else showLobby(); return; }
  mpView('mpConnect'); mpStatus('');
  MP.here = location.protocol.startsWith('http') ? await probeServer(null) : null;
  $('mpServerNote').textContent = MP.here && MP.here.multiplayer ? 'Leave empty to play on this server' : 'The address of a Battle Room server, as host:port';
  $('mpServer').placeholder = MP.here && MP.here.multiplayer ? 'this server' : 'host:8790';
}
async function mpConnect() {
  const name = $('mpName').value.trim() || 'Launchie', address = $('mpServer').value.trim();
  store.set('netName', name); store.set('netServer', address);
  mpStatus('Connecting…');
  const info = await probeServer(address || null);
  if (!info) return mpStatus(address ? 'No Battle Room server answers at that address.' : 'This page was not served by a Battle Room server: enter one’s address.', true);
  if (!info.multiplayer) return mpStatus('That server has multiplayer turned off.', true);
  net = new NetClient({ rooms: renderRooms, room: onRoom, start: onNetStart, end: onNetEnd, error: m => { mpStatus(m, true); flashStatus(m); }, closed: onNetClosed });
  try { await net.connect(address || null, name); } catch (e) { net = null; return mpStatus(e.message, true); }
  MP.info = info; mpStatus(''); showLobby();
}
function showLobby() {
  mpView('mpLobby'); net.send({ t: 'list' });
  $('mpServerLine').textContent = `${MP.info ? 'Server ' + MP.info.version : ''}${net.rtt ? ` · ${Math.round(net.rtt)} ms` : ''}`;
  clearInterval(MP.listTimer); MP.listTimer = setInterval(() => { if (state.mode === 'mp' && !$('mpLobby').hidden && net) net.send({ t: 'list' }); else clearInterval(MP.listTimer); }, 3000);
}
function renderRooms(list) {
  $('mpRooms').innerHTML = '<tr><th>Room</th><th>Battle</th><th>Host</th><th class="r">Players</th><th></th></tr>' + (list.length ? list.map(r =>
    `<tr><td class="rk">${esc(r.code)}</td><td>${esc(battleName(r.battle))}${r.state === 'live' ? ' · live' : ''}</td><td>${esc(r.host)}</td><td class="r">${+r.players}</td><td><button data-code="${esc(r.code)}">Join</button></td></tr>`).join('')
    : '<tr><td colspan="5" class="small-note">No open rooms. Create one.</td></tr>');
}
function onRoom(r) {
  if (!r) { if (state.mode === 'mp') showLobby(); return; }
  if (state.mode === 'mp') renderRoom(r);
}
function renderRoom(r) {
  mpView('mpRoom'); const meId = net.id, mine = r.players.find(p => p.id === meId), host = r.host === meId, versus = r.config.battle === 'versus';
  $('mpRoomCode').textContent = r.code; $('mpRoomMode').textContent = battleName(r.config.battle);
  $('mpRoomNote').textContent = r.state === 'live' ? 'Battle in progress: joining puts you into it.' : host ? 'You host this room. Start when everyone is in. Others join with the code.' : 'Waiting for the host to start.';
  const sides = versus ? [0, 1] : [0];
  $('mpSides').innerHTML = sides.map(side => `<div class="stat"><div class="k">${side === 0 ? 'Kestrel' : 'Condor'}</div><ul class="side-list">${r.players.filter(p => p.side === side).map(p => `<li class="${p.connected ? '' : 'away'}">${esc(p.name)}${p.id === meId ? ' (you)' : ''}${p.id === r.host ? '<span class="host">host</span>' : ''}</li>`).join('') || '<li class="away">nobody yet</li>'}</ul></div>`).join('');
  $('mpStart').hidden = !host || r.state !== 'lobby'; $('mpSwitch').hidden = !versus || r.state !== 'lobby' || !mine;
}
function onNetStart(m) {
  clearInterval(MP.listTimer);
  startBattle(m.config.battle, { online: { world: net.world, pilot: m.pilot } });
}
function onNetEnd(m) {
  // the mirror never counted our shots: the server's totals replace them for the end screen
  if (m.stats && me()) { me().stats = m.stats; if (state.result) state.score = computeScore(state.result.result, state.result.how); }
}
function onNetClosed() {
  const was = state.online; net = null;
  if (was && (state.mode === 'play' || state.mode === 'pause')) { toTitle(); log('Lost the connection to the room.', 'enemy'); }
  else if (state.mode === 'mp') { mpView('mpConnect'); mpStatus('Disconnected from the server.', true); }
}
function leaveOnline() { const n = net; net = null; state.online = false; if (n) n.close(); }
function backToLobby() { state.online = false; startBattle(0, { attract: true }); state.mode = 'mp'; if (net && net.ws) { net.world = null; net.room = null; showOnly('mp'); showLobby(); } else openMp(); for (const id of ['hud', 'frozenbanner']) $(id).hidden = true; }
$('mpBtn').addEventListener('click', () => { Audio.init(); Audio.click(); openMp(); });
$('mpConnectBtn').addEventListener('click', () => { Audio.click(); mpConnect(); });
$('mpServer').addEventListener('keydown', e => { if (e.key === 'Enter') mpConnect(); });
$('mpName').addEventListener('keydown', e => { if (e.key === 'Enter') mpConnect(); });
$('mpBack').addEventListener('click', () => { Audio.click(); toTitle(); });
$('mpDisconnect').addEventListener('click', () => { Audio.click(); leaveOnline(); mpView('mpConnect'); mpStatus(''); });
for (const [id, key] of [['mpBattle', 'battle'], ['mpDiff', 'diff']]) $(id).addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; MP[key] = key === 'battle' && b.dataset.v === 'versus' ? 'versus' : +b.dataset.v; for (const x of $(id).querySelectorAll('button')) x.setAttribute('aria-pressed', String(x === b)); Audio.click(); });
$('mpCreate').addEventListener('click', () => { Audio.click(); net && net.send({ t: 'create', battle: MP.battle, diff: MP.diff, public: true }); });
const joinCode = code => { if (/^[a-z]{4}$/i.test(code)) net && net.send({ t: 'join', code: code.toUpperCase() }); else mpStatus('A room code is four letters.', true); };
$('mpJoin').addEventListener('click', () => { Audio.click(); joinCode($('mpCode').value.trim()); });
$('mpCode').addEventListener('keydown', e => { if (e.key === 'Enter') joinCode($('mpCode').value.trim()); });
$('mpRooms').addEventListener('click', e => { const b = e.target.closest('button[data-code]'); if (b) { Audio.click(); joinCode(b.dataset.code); } });
$('mpStart').addEventListener('click', () => { Audio.click(); net && net.send({ t: 'start' }); });
$('mpSwitch').addEventListener('click', () => { Audio.click(); const mine = net && net.room && net.room.players.find(p => p.id === net.id); if (mine) net.send({ t: 'side', side: 1 - mine.side }); });
$('mpLeave').addEventListener('click', () => { Audio.click(); net && net.send({ t: 'leave' }); });
// installed or not, the game keeps working offline once it has loaded (single player; multiplayer needs the server)
if (import.meta.env.PROD && 'serviceWorker' in navigator && location.protocol.startsWith('http')) navigator.serviceWorker.register('sw.js').catch(() => { });
// the page's own server decides whether diagnostics are collected: off unless its operator turned them on
if (location.protocol.startsWith('http')) probeServer(null).then(info => { if (info && info.diagnostics) enableDiagnostics(); });
renderChips(); renderStandings(); showOnly('title'); startBattle(0, { attract: true }); state.mode = 'title';
requestAnimationFrame(frame);
window.addEventListener('visibilitychange', () => { if (document.hidden && state.mode === 'play') togglePause(true); });

/* ================= debug hook (used by the headless browser tests) ================= */
window.__battleroom = {
  THREE, state, P, FX, SET, GFX, QUALITY, applyQuality, BATTLES, TRAINING, tutorial, DIFF, store,
  get world() { return world; }, get player() { return mySoldier(); }, get pilot() { return me(); }, get fps() { return fps; },
  startBattle, endBattle, showEnd, skipIntro, look, togglePause, computeScore, renderStandings, tutorialNext, openSettings, closeSettings, toTitle,
  pushDown, pushUp, playerFire, selfFreezeLegs, toggleTuck, setDown, orderFromPlayer, keys,
  step(n = 1) { for (let i = 0; i < n; i++) simStep(); },
  setManual(v) { manual = !!v; },
  camera, renderer, composer, Music, stateHash: () => stateHash(world), get lastShot() { return lastShot; },
};
