// Watching a battle with no seat and no pilot: the camera, who it follows, the list, the keys.
import { countActive, sweepEnv, isActive, V3, clamp, fmtTime } from '../sim/index.js';
import { SET } from './settings.js';
import { springTo, bankOf, BANK } from './motion.js';
import { KEY, actionOf, held, input, keyName } from './keys.js'; import { FIXED } from './words.js';
import { Audio, Music } from './audio.js';
import { camera } from './render.js';
import { esc } from './util.js';
import { net } from './lobby.js';
import { $, isTouch } from './page.js';
import { world, state, cameraForward, showOnly, focusGame, keys, LOOK_RAD, _m4, fitFov, Y_AXIS, stickDir, pad, keepInRoom, CAM, _cr, sideForce, gravOn, _q, Z_AXIS, FX, label, currentDef, sideNames, gs } from './main.js'; // (live, and only once the game runs: main.js loads after this file)

/* ================= watching: no seat and no pilot. The camera is the one thing a watcher moves ================= */
const W_BEHIND = 5, W_ABOVE = 1.4, W_AHEAD = 6, W_FLY = 16, W_OUT = 4; // metres behind and above, and how far ahead it looks; m/s flying free; seconds a frozen soldier keeps the camera
const W_SIDES = [0, 0.9, -0.9, 1.7, -1.7, 2.6, -2.6], W_NEAR = 2.6, _ws = V3(), _wr = V3();
export const V = { side: 0, sideTo: 0, id: -1, free: false, yaw: 0, pitch: 0, dir: V3(0, 0, -1), up: V3(0, 1, 0), at: V3(), dist: W_BEHIND, outT: 0, fresh: true, press: null, touch: null, touchT: -9999, hudT: 0, listT: 0 };
const _wa = V3(), _wb = V3(), _wc = V3();
const watchable = s => !s.dormant && !s.orb && isActive(s);
const watchOrder = () => world.soldiers.filter(watchable).sort((a, b) => (a.pilot == null) - (b.pilot == null) || a.id - b.id); // people first
export function follow(s) { V.id = s ? s.id : -1; V.yaw = V.pitch = V.side = V.sideTo = 0; V.outT = 0; V.free = false; syncFree(); }
export function cycleFollow(d) { const l = watchOrder(); if (!l.length) return; const i = l.indexOf(world.soldiers[V.id]), was = V.free; follow(was && i >= 0 ? l[i] : l[i < 0 ? (d > 0 ? 0 : l.length - 1) : (i + d + l.length) % l.length]); Audio.click(); } // from the free camera, back to whoever you were on
const flyKeys = () => { const n = ['forward', 'left', 'back', 'right'].map(id => keyName(KEY[id])); return n.join(n.every(s => s.length === 1) ? '' : ' '); }; // WASD, or what he has
function syncFree() { $('watchFree').textContent = V.free ? 'Follow' : 'Free camera'; $('watchKeys').textContent = input.noMouse ? `${V.free ? 'Move keys fly' : `${keyName(KEY.left)} ${keyName(KEY.right)} next`} · ${FIXED.look} ${V.free ? 'look' : 'orbit'} · V ${V.free ? 'follow' : 'free'} · Tab players · Esc menu` : V.free ? `${flyKeys()} fly · drag look · V follow · Tab players · Esc menu` : '← → next · drag orbit · V free · Tab players · Esc menu'; if (isTouch) $('touch').hidden = !(V.free && state.watching && state.mode === 'play'); }
export function toggleFree() { if (!V.free) cameraForward(V.dir); const free = !V.free; V.free = free; V.yaw = V.pitch = 0; syncFree(); Audio.click(); }
export function toggleWatchList() { const l = $('watchlist'); l.hidden = !l.hidden; if (!l.hidden) renderWatchList(); Audio.click(); }
export function beginWatch() {
  state.mode = 'play'; state.intro = null; showOnly(null); focusGame();
  for (const id of ['introcard', 'charge', 'enemymark', 'lockhint', 'touch', 'turnhint']) $(id).hidden = true;
  $('hud').classList.remove('dim'); Music.setMode('battle'); Music.setTension(0.3);
  V.fresh = true; V.up.set(0, 1, 0); V.dist = W_BEHIND; follow(watchOrder()[0] || null); const s = world.soldiers[V.id]; if (s) V.dir.copy(s.fwd);
}
export function watchKey(e) {
  if (document.activeElement && document.activeElement.tagName === 'BUTTON') focusGame(); // a Space on a button still lit would press it
  Audio.init(); keys.add(e.code);
  const next = e.code === 'ArrowRight' || (!V.free && actionOf(e.code) === 'right'), prev = e.code === 'ArrowLeft' || (!V.free && actionOf(e.code) === 'left');
  if (next) cycleFollow(1); else if (prev) cycleFollow(-1); else if (e.code === 'KeyV') toggleFree(); else if (e.code === 'Tab') toggleWatchList(); else return;
  e.preventDefault();
}
export function watchLook(dx, dy, scale) {
  const k = LOOK_RAD * scale; if (SET.invert) dy = -dy;
  if (!V.free) { V.yaw -= dx * k; V.pitch = clamp(V.pitch - dy * k, -1.3, 1.3); return; }
  _wa.copy(V.dir).applyAxisAngle(V.up, -dx * k); _wb.crossVectors(_wa, V.up).normalize(); _wa.applyAxisAngle(_wb, -dy * k);
  if (Math.abs(_wa.dot(V.up)) < 0.99) V.dir.copy(_wa).normalize();
}
const lookFrom = (eye, target) => { _m4.lookAt(eye, target, V.up); camera.quaternion.setFromRotationMatrix(_m4); };
export function watchCamera(dt) {
  if (camera.fov !== fitFov()) { camera.fov = fitFov(); camera.updateProjectionMatrix(); }
  // theirs went dormant, or has been out a while: on to someone who is in it
  let s = world.soldiers[V.id]; if (s && !s.dormant) V.outT = watchable(s) ? 0 : V.outT + dt;
  if (!s || s.dormant || V.outT > W_OUT) { const n = watchOrder()[0]; if (n) { const free = V.free, dir = V.dir.clone(); follow(n); if (free) { V.free = true; V.dir.copy(dir); syncFree(); } s = n; } }
  // the up it holds is carried along as the view turns and leans back to the room's, slowly and never at the pole, so the picture does not roll
  V.up.addScaledVector(Y_AXIS, dt * 0.4 * (1 - Math.abs(V.dir.y))).addScaledVector(V.dir, -V.up.dot(V.dir)); if (V.up.lengthSq() < 1e-4) V.up.set(V.dir.z, 0, -V.dir.x); if (V.up.lengthSq() < 1e-4) V.up.set(1, 0, 0); V.up.normalize();
  if (V.free) {
    const my = clamp((held(keys, 'forward') ? 1 : 0) - (held(keys, 'back') ? 1 : 0) - stickDir.y - pad.ly, -1, 1), mx = clamp((held(keys, 'right') ? 1 : 0) - (held(keys, 'left') ? 1 : 0) + stickDir.x + pad.lx, -1, 1);
    _wb.crossVectors(V.dir, V.up).normalize(); camera.position.addScaledVector(V.dir, my * W_FLY * dt).addScaledVector(_wb, mx * W_FLY * dt); keepInRoom(camera.position);
    lookFrom(camera.position, _wa.copy(camera.position).add(V.dir)); V.fresh = false; return;
  }
  if (!s) return;
  // their heading, eased, and a tumble is not theirs to pass on: a frozen suit's turning does not reach the view
  if (isActive(s)) { V.dir.lerp(s.fwd, 1 - Math.exp(-dt * 3)); if (V.dir.lengthSq() < 0.01) V.dir.copy(s.fwd); V.dir.normalize(); }
  // the point followed is carried on at the soldier's own velocity and pulled onto it, so a fast flight is followed with no lag and no jitter
  const p = s.rpos || s.pos; if (V.fresh || V.at.distanceToSquared(p) > 900) V.at.copy(p); else V.at.addScaledVector(s.vel, dt).lerp(p, 1 - Math.exp(-dt * 9));
  // a wall at their back: the camera was in their back too. It goes round to the side with room, and home again when there is room behind
  const roomy = side => { _ws.copy(V.dir).applyAxisAngle(V.up, V.yaw + side); _wr.crossVectors(_ws, V.up).normalize(); _ws.applyAxisAngle(_wr, V.pitch).multiplyScalar(-W_BEHIND).addScaledVector(V.up, W_ABOVE); const l = _ws.length(); return Math.min(l, sweepEnv(V.at, _ws.divideScalar(l), 0.3) - 0.2); };
  if (V.sideTo && roomy(0) > W_BEHIND * 0.85) V.sideTo = 0; else { const now = roomy(V.sideTo); if (now < W_NEAR) { let best = now + 0.8; for (const a of W_SIDES) { const r = roomy(a); if (r > best) { best = r; V.sideTo = a; if (r > W_BEHIND * 0.85) break; } } } }
  V.side = V.fresh ? V.sideTo : V.side + (V.sideTo - V.side) * (1 - Math.exp(-dt * 3));
  _wa.copy(V.dir).applyAxisAngle(V.up, V.yaw + V.side); _wb.crossVectors(_wa, V.up).normalize(); _wa.applyAxisAngle(_wb, V.pitch);
  // behind and above them, or as far out as the room lets it: in at once, back out slowly
  _wc.copy(_wa).multiplyScalar(-W_BEHIND).addScaledVector(V.up, W_ABOVE); const far = _wc.length(); _wc.divideScalar(far);
  const room = Math.max(0.8, Math.min(far, sweepEnv(V.at, _wc, 0.3) - 0.2)); V.dist = V.fresh || room < V.dist ? room : V.dist + (room - V.dist) * Math.min(1, dt * 3); V.fresh = false;
  camera.position.copy(V.at).addScaledVector(_wc, V.dist); lookFrom(camera.position, _wb.copy(V.at).addScaledVector(_wa, W_AHEAD));
  // a slight bank into their hard turns (under gravity, the motion setting on), and the hit-pause
  if (CAM.wid !== s.id) { CAM.wid = s.id; CAM.wpv.copy(s.vel); CAM.wbank.x = CAM.wbank.v = 0; }
  _cr.set(1, 0, 0).applyQuaternion(camera.quaternion); const lat = sideForce(s, CAM.wpv, _cr, dt);
  springTo(CAM.wbank, SET.motion && gravOn() && !s.contact && isActive(s) ? bankOf(lat) : 0, BANK.omega, dt); if (Math.abs(CAM.wbank.x) > 1e-4) camera.quaternion.multiply(_q.setFromAxisAngle(Z_AXIS, -CAM.wbank.x));
  const now = performance.now(); if (SET.motion && now < FX.pauseUntil) { camera.position.copy(CAM.p); camera.quaternion.copy(CAM.q); } else { CAM.p.copy(camera.position); CAM.q.copy(camera.quaternion); }
}
const pilotName = s => { const p = s.pilot != null && net && net.room && net.room.players.find(x => x.pilot === s.pilot); return p ? `${p.name} · ${label(s)}` : label(s); };
export function watchHud(dt) {
  V.hudT -= dt; if (V.hudT > 0) return; V.hudT = 0.12;
  const w = world, sv = w.sv, s = w.soldiers[V.id], names = [0, 1].map(i => { const a = w.armies.find(x => x.side === i); return a ? a.short : ''; });
  const [a, b] = sv ? [sv.wave, sv.phase === 'break' ? 0 : sv.left ?? 0] : w.arena ? w.score : [countActive(w, 0), countActive(w, 1)];
  $('clock').textContent = sv ? fmtTime(w.time) : fmtTime(Math.max(0, w.arena ? currentDef().timeLimit - w.time + (w.stopT || 0) : w.timeLimit - w.time)); $('cOurs').textContent = a; $('cEnemy').textContent = b;
  if (sv) { $('cOursName').textContent = 'Wave'; $('cEnemyName').textContent = 'Drift'; }
  $('watchWho').textContent = V.free ? 'Free camera' : s ? `Following ${pilotName(s)} · ${s.vel.length().toFixed(1)} m/s` : 'Nobody to follow';
  $('watchScore').textContent = sv ? `Wave ${a} · ${b} Drifters` : `${names[0]} ${a} – ${b} ${names[1]}`;
  const room = net && net.room, gone = room && room.players.every(p => !p.connected);
  $('watchNote').textContent = gone ? 'Everyone has left. The room closes in a minute unless someone comes back.' : net && net.stale() ? 'Connection to the room is stalling' : '';
  V.listT -= 0.12; if (!$('watchlist').hidden && V.listT <= 0) { V.listT = 0.5; renderWatchList(); }
}
export function renderWatchList() {
  const r = net && net.room, sides = world.versus || world.arena ? [0, 1] : [0], names = sideNames(world.battle);
  const row = p => { const m = world.pilots[p.pilot] && world.pilots[p.pilot].soldier; return `<li><span>${esc(p.name)}${p.connected ? '' : ' (away)'}</span><i>${m ? `${esc(label(m))} · ${isActive(m) ? `${m.vel.length().toFixed(0)} m/s` : gs('frozen')}` : ''}</i></li>`; };
  $('watchlist').innerHTML = `<div class="k">${esc($('watchScore').textContent)} · ${esc($('clock').textContent)}${r && r.watchers ? ` · ${+r.watchers} watching` : ''}</div>` + sides.map(i => `<h3>${esc(world.arena ? names[i] : (world.armies.find(a => a.side === i) || { short: names[i] }).short)}</h3><ul>${(r ? r.players.filter(p => p.side === i) : []).map(row).join('') || '<li><i>bots only</i></li>'}</ul>`).join('');
}
