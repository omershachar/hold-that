// The ghost and Inspect, played: his keys, his hand on a body, time stopped and run back, his camera and his part of the HUD. What he can do, with no page in it, is ghost.js and src/sim/ghost.js.
import { isActive, H, EYE, SPHERE_R, V3, clamp } from '../sim/index.js';
import * as SIM_C from '../sim/index.js';
import { SET } from './settings.js';
import { forget } from './debrief.js';
import { recordBack, replayWorld } from './lastkill.js';
import { held, input } from './keys.js';
import { WORDS, say } from './words.js';
import { Audio } from './audio.js';
import { camera, beams, knees, kneeShins, viewModel } from './render.js';
import { BACK, startBack, runBack, endBack, stillTrue } from './timeback.js';
import { shotCam, subjectOf, middle, SHOTS, SHOT } from './shots.js';
import { roomEnds } from './greatlook.js';
import { leave as ghostLeave, fly as ghostFly, pick as ghostPick, take as ghostTake, handAt, letGo as ghostLetGo, turnTime, TIMES, NORMAL, FLY } from './ghost.js';
import { FP_OFF } from './render.js';
import { $, isTouch } from './page.js';
import { LK } from './lastfreeze.js';
import { world, state, me, LT, GH, mySoldier, aimForward, aimQ, MORE, CB, P, OPS, lineKeys, goLevel, txt, flashStatus, mySide, PAST, JUMP, DB, feed, acc, dressAll, renderToons, onTakeover, quatFromUpFwdCam, myPilot, stickDir, pad, keys, turnView, touchGrab, padGrab, flyNext, MB, flyToMenu, touchFiring, _q, X_AXIS, fitFov, FX, handsView, label, setWorld, setLineKeys, setAcc } from './main.js'; // (live, and only once the game runs: main.js loads after this file)

/* ================= the ghost (ghost.js, src/sim/ghost.js): out of the fight, you leave your body. The watch stays on your wrist =================
   In a battle of your own he has powers, each an op the rules take; in a room with others he only flies, and is back in his body the moment it is back in the fight */
export const GHOST_KEYS = ['push', 'tuck', 'nade', 'stow', 'throw', 'lineL', 'lineR', 'use', 'last', 'lay', 'detonate', 'reload', 'slot1', 'slot2', 'slot3', 'slot4', 'slot5', 'slot6'];
const ghostPower = () => !!world && !state.online && !!(world.own || world.sandbox) && !state.training && !!me();
const entered = () => { const p = me(); return !!p && p.home != null && !p.ghost; }; // in somebody else's body
export const ghostMay = () => state.mode === 'play' && !LT.on && !state.paused && !state.training && !state.watching && !LK.play && !!me() && !GH.on && (!isActive(mySoldier()) || entered());
const _gr = V3(), _gu = V3(), _gf = V3(), _gp = V3();
function ghostLook() { aimForward(_gf); _gu.set(0, 1, 0).applyQuaternion(aimQ); _gr.set(1, 0, 0).applyQuaternion(aimQ); return { f: _gf.toArray(), u: _gu.toArray(), r: _gr.toArray() }; }
export function ghostOut() {
  if (!ghostMay()) return; MORE.close(); CB.stop(); const s = mySoldier(), power = ghostPower(); _gu.set(0, 1, 0).applyQuaternion(P.bodyQ); _gp.copy(s.rpos || s.pos).addScaledVector(_gu, EYE);
  ghostLeave(GH, _gp.toArray(), _gu.toArray(), power); if (power) OPS.push({ op: 'ghost', into: null }); document.body.classList.add('ghost');
  P.charge = null; P.bladeHold = null; P.scope = false; P.tucked = false; setLineKeys(0); P.pendingLine = 0; $('frozenbanner').hidden = true; goLevel(); Audio.whoosh(0.7);
}
// Inspect: inside the ghost, a camera of the shots (shots.js) on your own body, the same path the filming tools take (__holdthat.shot). It only looks and films: it sends nothing, online too
export const HOOKSHOT = { prev: null, was: null }, INS = { on: false, shot: 'orbit', dist: SHOT.orbit.dist, prev: null, was: null, hide: null, rec: null };
export function inspectKey(e, act) {
  if (!GH.on || state.mode !== 'play' || state.paused) return false;
  if (act === 'inspect') { if (!e.repeat) { if (INS.on) inspectOff(); else { INS.on = true; INS.prev = INS.was = null; inspectHud(); } } return true; }
  if (!INS.on) return false; const n = /^Digit[1-9]$/.test(e.code) ? +e.code[5] : 0;
  if (n && n <= SHOTS.length) { e.preventDefault(); if (!e.repeat) { INS.shot = SHOTS[n - 1]; inspectHud(); } return true; }
  if (act === 'film') { if (!e.repeat) inspectFilm(); return true; }
  return false;
}
export function inspectOff() { if (INS.rec) INS.rec.stop(); INS.on = false; INS.hide = null; document.body.classList.remove('inspect'); $('inspect').hidden = true; }
export const inspectZoom = dy => { INS.dist = clamp(INS.dist * Math.pow(1.15, Math.sign(dy)), SHOT.orbit.near, SHOT.orbit.far); };
function inspectHud() { const el = $('inspect'); el.hidden = !INS.on; txt(el.firstChild, WORDS.hud.inspect.shots[INS.shot]); el.lastChild.hidden = !INS.rec; }
export function inspectCamera() {
  const s = homeBody() || mySoldier(); if (!s) { inspectOff(); return; } const shown = state.mode === 'play' && !state.paused; if (document.body.classList.contains('inspect') !== shown) document.body.classList.toggle('inspect', shown);
  const c = shotCam(INS.shot, subjectOf(s), { t: performance.now() / 1000, center: middle(world.soldiers.filter(m => !m.gone && !m.dormant).map(m => (m.rpos || m.pos).toArray())), look: ghostLook().f, dist: INS.dist, prev: INS.prev, was: INS.was });
  INS.prev = c.p; INS.was = INS.shot; INS.hide = c.hide ? s : null; camera.position.fromArray(c.p); if (c.up) camera.up.fromArray(c.up); camera.lookAt(c.t[0], c.t[1], c.t[2]); camera.up.set(0, 1, 0); viewModel.visible = false;
}
// filming: what the canvas shows, to a .webm this browser downloads. Nothing is uploaded
function inspectFilm() {
  if (INS.rec) { INS.rec.stop(); return; } const cv = $('c'); if (!cv.captureStream || typeof MediaRecorder === 'undefined') { flashStatus(WORDS.hud.inspect.cannot); return; }
  const type = ['video/webm;codecs=vp9', 'video/webm;codecs=vp8', 'video/webm'].find(t => MediaRecorder.isTypeSupported(t)), parts = [], r = new MediaRecorder(cv.captureStream(60), type ? { mimeType: type, videoBitsPerSecond: 8e6 } : {});
  r.ondataavailable = ev => { if (ev.data && ev.data.size) parts.push(ev.data); };
  r.onstop = () => { INS.rec = null; inspectHud(); if (!parts.length) return; const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob(parts, { type: 'video/webm' })); a.download = `hold-that-${new Date().toISOString().slice(0, 19).replace(/[:T]/g, '-')}.webm`; document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 10000); };
  r.start(1000); INS.rec = r; inspectHud();
}
export function ghostOff() { if (INS.on) inspectOff(); GH.on = false; GH.hold = null; GH.time = GH.was = NORMAL; document.body.classList.remove('ghost'); $('ghostbar').hidden = true; }
const ghostBodies = () => world.soldiers.filter(m => !m.gone && !m.dormant && !m.orb && m.pilot == null).map(m => ({ id: m.id, at: (m.rpos || m.pos).toArray() }));
export const ghostSees = () => { const b = ghostPick(GH.p, ghostLook().f, ghostBodies()); return b ? { ...b, s: world.soldiers[b.id] } : null; };
const homeBody = () => { const p = me(); return p && p.home != null ? world.soldiers[p.home] : null; };
export function ghostTakeHold() { if (!GH.on || !GH.power || GH.hold) return; const b = ghostSees(); if (b) { ghostTake(GH, b); Audio.lineFire(0.6, 0); } }
export function ghostDrop() { if (!GH.hold) return; const id = GH.hold.id, vel = ghostLetGo(GH); OPS.push({ op: 'set', id, vel }); Audio.whoosh(0.5); }
export function ghostIce() { if (!GH.on || !GH.power) return; const s = GH.hold ? world.soldiers[GH.hold.id] : (ghostSees() || {}).s; if (!s) return; OPS.push(isActive(s) ? { op: 'set', id: s.id, ice: 'torso' } : { op: 'set', id: s.id, whole: true }); Audio.chime(isActive(s) ? 1 : 3); }
// what a key, a thumb or a pad's button does while he is out. False when he is not: the button is the body's
export function ghostAct(act) { if (!GH.on) return false; if (act === 'push') ghostEnter(); else if (act === 'blade') ghostIce(); else if (act === 'tuck') ghostTime(0); else if (act === 'lineL') ghostTime(-1); else if (act === 'lineR') ghostTime(1); return true; }
// into whoever is under the crosshair; nobody there, back to your own body if it is up again, else into the nearest teammate who is
export function ghostEnter() {
  if (!GH.on || !GH.power) return; if (GH.hold) ghostDrop(); const b = ghostSees(), home = homeBody(); let to = b && b.s;
  if (!to && home && isActive(home)) to = home;
  if (!to) { let bd = Infinity; _gp.fromArray(GH.p); for (const m of world.soldiers) if (m.army.side === mySide() && m.pilot == null && !m.dormant && !m.gone && isActive(m)) { const d = m.pos.distanceToSquared(_gp); if (d < bd) { bd = d; to = m; } } }
  if (to) OPS.push({ op: 'ghost', into: to.id });
}
export function ghostTime(d) { if (!GH.power) return; if (PAST.B) { backKey(d); return; } if (GH.time === 0 && d < 0) { backStart(); return; } const was = GH.time, x = turnTime(GH, d); if ((was === 0) !== (x === 0)) OPS.push({ op: 'still', on: x === 0 }); Audio.tick(0.5); }
// time backwards: one step slower than stopped. The ghost flies on while the battle runs back; go (stop and go) or faster ends it there, and the battle goes on from that second, or stands at it
const taleNow = () => JUMP ? JUMP.tale : PAST.tale;
function backStart() {
  const T = taleNow(), R = LK.rec, B = T && R.on && !world.result && !world.sbxWas && !GH.hold ? startBack(T, R, world, replayWorld(R, world.soldiers)) : null; if (!B) { flashStatus(WORDS.hud.ghost.noBack); Audio.tick(0.3); return; }
  for (const a of B.world.armies) a.color = world.armies[a.id]?.color ?? a.color; PAST.B = B; PAST.real = world; PAST.how = null; setWorld(B.world); beams.length = 0; OPS.length = 0; Audio.whoosh(0.9);
}
function backKey(d) { const B = PAST.B; if (PAST.how) return; if (d < 0) { B.rate = Math.min(BACK.rates.length - 1, B.rate + 1); Audio.tick(0.5); } else if (d > 0 && B.rate) { B.rate--; Audio.tick(0.5); } else PAST.how = d > 0 ? 'stop' : 'go'; }
export function backFrame(dt) {
  const B = PAST.B; if (state.paused) return; if (!PAST.how) { runBack(B, Math.min(dt, 0.1)); return; } const r = endBack(B); if (r === null) return;
  const how = PAST.how; PAST.B = PAST.how = null; if (!r) { setWorld(PAST.real); PAST.real = null; flashStatus(WORDS.hud.ghost.noBack); return; }
  PAST.real = null; setWorld(r.world); forget(DB.T, r.tick, id => world.soldiers[id] ? world.soldiers[id].army.side : -1); for (const box of [feed, $('killfeed')]) { const all = [...box.children], keep = stillTrue(all, r.tick); for (const d of all) if (!keep.includes(d)) d.remove(); } // (the lines of what was undone go)
  if (JUMP) JUMP.tale = r.tale; else PAST.tale = r.tale; recordBack(LK.rec, r.tick); setAcc(0); beams.length = 0; OPS.length = 0; GH.hold = null; dressAll(); renderToons(); Audio.chime(2); const p = me(), s = p.soldier;
  if (p.ghost) { const stop = how === 'stop'; if (stop !== !!world.still) OPS.push({ op: 'still', on: stop }); GH.time = stop ? 0 : NORMAL; GH.was = NORMAL; return; }
  // before he left his body, perhaps before he was hit: he is in it
  ghostOff(); onTakeover(s); if (isActive(s)) { quatFromUpFwdCam(P.bodyQ, s.up, s.aim); if (JUMP) JUMP.still(); else PAST.wait = true; }
}
// with every tick of the rules while he is out: where his hand has the body it holds
export function ghostCommand() { if (!GH.power || !GH.hold) return; const s = world.soldiers[GH.hold.id]; if (!s || s.gone || s.pilot != null) { GH.hold = null; return; } if (GH.hold.at && OPS.length < 7) OPS.push({ op: 'hand', id: s.id, to: GH.hold.at }); }
export function ghostEvents(events) {
  for (const e of events) if (e.type === 'sbx' && e.op === 'ghost' && e.pilot === myPilot) { if (!e.ok) { if (GH.on) ghostOff(); flashStatus(e.why); continue; }
    if (e.into != null) { const t = GH.time, home = e.home == null; GH.on = false; GH.hold = null; if (INS.on) inspectOff(); document.body.classList.remove('ghost'); if (home) { if (t === 0) OPS.push({ op: 'still', on: false }); GH.time = NORMAL; } onTakeover(world.soldiers[e.into]); } }
}
export function ghostCamera(dt) {
  const L = ghostLook(), up = 0; let x = stickDir.x + pad.lx, f = -stickDir.y - pad.ly; if (held(keys, 'forward')) f++; if (held(keys, 'back')) f--; if (held(keys, 'right')) x++; if (held(keys, 'left')) x--;
  turnView(null, dt);
  const R0 = world.round ? SPHERE_R : 0, half = world.round ? [R0, R0, R0] : [SIM_C.HX, SIM_C.HY, H], was = [...GH.p]; if (!state.paused && state.mode === 'play') ghostFly(GH, L, [clamp(x, -1, 1), up, clamp(f, -1, 1)], held(keys, 'grab') || touchGrab || padGrab, dt, world.great ? roomEnds({ x: GH.p[0], z: GH.p[2] }, FLY.out) : half);
  if (state.late && state.mode === 'play' && half.some((h, i) => Math.abs(GH.p[i]) > h + FLY.out - 0.5)) { flyNext(GH.p.map((p, i) => -Math.sign(p) * Math.min(Math.abs(p), half[i]) * 0.9)); return; } // out through the wall of a battle flown into from the title: the next one, coming in from the far side
  if (state.late && state.mode === 'play' && !state.paused && MB.crossed(was, GH.p, dt)) { flyToMenu(); return; } // through the back of the menu: the title
  if (GH.hold && !state.paused) handAt(GH, L.f, dt);
  // a thumb on Fire or a pad's trigger takes hold for as long as it is down, as the left button does
  const thumb = touchFiring || pad.fire; if (thumb !== !!GH.thumb) { GH.thumb = thumb; if (thumb) ghostTakeHold(); else ghostDrop(); }
  camera.position.fromArray(GH.p); camera.quaternion.copy(P.bodyQ).multiply(_q.setFromAxisAngle(X_AXIS, P.pitch));
  const v = Math.hypot(...GH.v), fov = fitFov() + (SET.motion ? Math.min(14, v * 0.2) : 0); if (Math.abs(camera.fov - fov) > 0.05) { camera.fov += (fov - camera.fov) * Math.min(1, dt * 5); camera.updateProjectionMatrix(); } FX.wind = Math.min(1, v / 90);
  knees.forEach((k, i) => { k.visible = false; kneeShins[i].visible = false; }); const s = mySoldier(); FP_OFF.set(0, 0, 0); if (s) handsView(s, dt, 0);
  // a room with others: back in your body the moment it is in the fight again
  if (!GH.power && s && isActive(s)) { ghostOff(); onTakeover(s); }
}
// (the map reads where its own soldier is: while he is out that is where he flies)
export const ghostOnMap = s => Object.create(s, { pos: { value: V3(...GH.p) }, rpos: { value: null } });
export function ghostHud() {
  if (!PAST.B && GH.time === 0 && world && !world.still && !OPS.length) GH.time = GH.was || NORMAL; // (the watch let everyone go)
  const el = $('ghostbar'), s = mySoldier(), play = state.mode === 'play' && !state.paused && !state.watching && !LK.play && !!s, may = play && ghostMay() && !entered(), inside = play && !GH.on && entered(); el.hidden = !(play && (GH.on || may || inside || PAST.wait)); if (el.hidden) return;
  const W = WORDS.hud.ghost, dev = isTouch ? 'touch' : input.pad ? 'pad' : 'key', b = GH.on && GH.power ? (GH.hold ? { s: world.soldiers[GH.hold.id] } : ghostSees()) : null, who = $('ghostWho'), home = homeBody();
  txt(who, PAST.wait ? W.alive : b && !PAST.B ? label(b.s) : ''); who.className = b ? (b.s.army.side === mySide() ? 'ours' : 'enemy') : '';
  const line = PAST.wait ? W.waits : PAST.B ? say(W.backKeys, {}, dev) : may ? say(W.leave, {}, dev) : inside ? say(W.inside, { who: label(s) }, dev) : !GH.power ? say(W.online) : say(W.keys, { who: !!b, hold: !!GH.hold, out: !!b && !isActive(b.s), back: !!home && isActive(home) }, dev); if ($('ghostKeys').innerHTML !== line) $('ghostKeys').innerHTML = line;
  $('ghostOut').hidden = !(isTouch && (may || inside)); txt($('ghostOut'), may ? W.btn.ghost : W.btn.out);
  txt($('ghostTime'), PAST.B ? W.back({ s: (PAST.real.tick - PAST.B.t) / 60, x: BACK.rates[PAST.B.rate], end: PAST.B.t <= PAST.B.first, busy: !!PAST.how }) : GH.on || inside ? W.time({ x: TIMES[GH.time] }) : '');
}

// what listens on the page, hooked up by main.js where these lines stood: who hears a key or a press first is the order they are added in
export function wireGhost() {
  { const go = e => { if (!PAST.wait || state.mode !== 'play' || state.paused || e.type === 'keydown' && (e.repeat || /^(Escape|Tab|F\d+|Alt|Control|Meta|OS)/.test(e.code))) return; PAST.wait = false; }; for (const t of ['keydown', 'mousedown', 'touchend']) window.addEventListener(t, go, true); }
}
