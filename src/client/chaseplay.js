// The chase (src/sim/chase.js) as it is seen and heard: the lamps on the policemen's helmets, their siren, the line at the top that says how near you are to being held or free, and how it ends.
// It reads the world and changes nothing in it. main.js calls chaseEvent for each 'chase' event and chaseFrame before a frame is drawn.
import * as THREE from 'three';
import { CHASE } from '../sim/index.js';
import { scene, camera, RODS, knifeDrawn } from './render.js';
import { Audio } from './audio.js';
import { WORDS } from './words.js';

const MOST = CHASE.most, V = () => new THREE.Vector3(), _m = new THREE.Matrix4(), _p = V(), _s = V().set(1, 1, 1), _c = new THREE.Color(), _r = V(), _q = new THREE.Quaternion(), HIDE = new THREE.Matrix4().makeScale(0, 0, 0);
let kit = null, bar = null, end = null, ring = null, zap = null, car = null, wail = 0, was = null, shown = '', yaw = 0;
const UP = V().set(0, 1, 0), _d = V();
// two lamps on the helmet, red and blue by turns
function make() {
  const g = new THREE.Group(), of = (geo, mat) => { const m = new THREE.InstancedMesh(geo, mat, MOST); m.frustumCulled = false; g.add(m); return m; }, lit = () => new THREE.MeshBasicMaterial({ color: 0xffffff });
  const lamp = x => new THREE.CylinderGeometry(0.055, 0.065, 0.1, 12).translate(x, 0.36, 0);
  kit = { g, parts: [of(new THREE.BoxGeometry(0.26, 0.04, 0.12).translate(0, 0.295, 0), new THREE.MeshLambertMaterial({ color: 0x0a0d14 }))], lamps: [of(lamp(0.07), lit()), of(lamp(-0.07), lit())],
    // the rod: a dark stick, its far half alive
    rod: [of(new THREE.CylinderGeometry(0.024, 0.03, 0.55, 8).translate(0, 0.275, 0), new THREE.MeshLambertMaterial({ color: 0x10141c })), of(new THREE.CylinderGeometry(0.036, 0.036, 0.45, 8).translate(0, 0.775, 0), lit())] }; scene.add(g);
  // the car: a wedge of a body, a glass cabin, the lamps on its roof, four lit pads under it and its searchlight
  const c = new THREE.Group(), add = (geo, mat, x, y, z) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); c.add(m); return m; }, paint = col => new THREE.MeshLambertMaterial({ color: col }), glow = col => new THREE.MeshBasicMaterial({ color: col });
  add(new THREE.BoxGeometry(2.3, 0.55, 5), paint(0xe9eef5), 0, 0, 0); add(new THREE.BoxGeometry(2.34, 0.2, 5.04), paint(0x1d49c8), 0, -0.05, 0); add(new THREE.BoxGeometry(2.1, 0.3, 1.5), paint(0x10141c), 0, -0.05, -2.2);
  add(new THREE.BoxGeometry(1.9, 0.6, 2.3), new THREE.MeshLambertMaterial({ color: 0x0b1626 }), 0, 0.55, 0.2); add(new THREE.BoxGeometry(1.5, 0.08, 0.3), paint(0x10141c), 0, 0.9, 0.2);
  const red = add(new THREE.BoxGeometry(0.6, 0.16, 0.3), glow(0xff2a1a), 0.42, 1, 0.2), blue = add(new THREE.BoxGeometry(0.6, 0.16, 0.3), glow(0x2a6bff), -0.42, 1, 0.2), pads = [];
  for (const [x, z] of [[1, 1.7], [-1, 1.7], [1, -1.7], [-1, -1.7]]) { add(new THREE.CylinderGeometry(0.62, 0.5, 0.3, 14), paint(0x10141c), x, -0.35, z); pads.push(add(new THREE.CylinderGeometry(0.46, 0.46, 0.06, 14), glow(0x6fe8ff), x, -0.52, z)); }
  const beam = add(new THREE.ConeGeometry(4.5, 1, 20, 1, true).translate(0, -0.5, 0), new THREE.MeshBasicMaterial({ color: 0xbfe4ff, transparent: true, opacity: 0.13, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }), 0, -0.5, 0);
  c.visible = false; scene.add(c); car = { g: c, red, blue, pads, beam };
}
function boxes() {
  bar = document.createElement('div'); bar.id = 'chaseBar'; bar.hidden = true; bar.innerHTML = '<b></b><i><u></u></i>'; ring = document.createElement('div'); ring.id = 'chaseRing'; ring.hidden = true; ring.innerHTML = '<i></i><b></b>'; zap = document.createElement('div'); zap.id = 'chaseZap'; end = document.createElement('div'); end.id = 'chaseEnd'; end.hidden = true; end.innerHTML = '<b></b><span></span>'; document.body.append(bar, ring, zap, end);
}
export function chaseEvent(e) {
  if (e.what === 'cop') Audio.whistle(0.5); else if (e.what === 'shock') { Audio.zap(1, 0, 0.7); if (e.disarmed) Audio.slam(0.5, 0); if (zap) { zap.classList.remove('on'); void zap.offsetWidth; zap.classList.add('on'); } } else if (e.what === 'car') Audio.whoosh(0.8); else if (e.what === 'board') Audio.slam(0.6, 0); else if (e.what === 'caught') { Audio.slam(0.9, 0); say('caught'); } else if (e.what === 'jail') { Audio.cellDoor(1); say('jail'); } else if (e.what === 'free') { Audio.chime(3); say('free'); }
}
function say(k) { if (!end) boxes(); shown = k; const [a, b] = WORDS.chase.end[k]; end.firstChild.textContent = a; end.lastChild.textContent = b; end.dataset.k = k; end.hidden = false; end.classList.remove('in'); void end.offsetWidth; end.classList.add('in'); }
export function chaseFrame(world, dt, now, live) {
  const C = world && world.chase; if (!C) { if (was) { was = null; if (kit) kit.g.visible = car.g.visible = false; bar.hidden = ring.hidden = end.hidden = true; shown = ''; RODS.clear(); document.body.classList.remove('chase-gray', 'chase-held'); } return; }
  if (!kit) make(); if (!bar) boxes(); if (was !== world) { was = world; shown = ''; end.hidden = true; wail = 0; RODS.clear(); } kit.g.visible = true;
  let near = null, nd = Infinity; const beat = Math.floor(now / 170) % 2;
  for (let i = 0; i < MOST; i++) { const s = C.cops[i], on = s && !s.dormant && !s.gone && s.headAt; if (s) RODS.add(s.id); const K = on && !s.full ? knifeDrawn(s.id) : null;
    if (K && K.on) { const l = _d.subVectors(K.tip, K.from).length(); _m.compose(K.from, _q.setFromUnitVectors(UP, _d.divideScalar(l || 1)), _r.set(1, l, 1)); kit.rod[0].setMatrixAt(i, _m); kit.rod[1].setMatrixAt(i, _m); const f = 0.75 + 0.25 * Math.sin(now / 37 + i * 2); kit.rod[1].setColorAt(i, _c.setRGB(0.9 * f, 2.2 * f, 3.4 * f)); } else for (const m of kit.rod) m.setMatrixAt(i, HIDE);
    if (!on) { for (const m of [...kit.parts, ...kit.lamps]) m.setMatrixAt(i, HIDE); continue; }
    _m.compose(s.headAt, s.headQ, _s); for (const m of kit.parts) m.setMatrixAt(i, _m); kit.lamps.forEach((m, k) => { const lit = !s.full && (beat + i + k) % 2; m.setMatrixAt(i, _m); m.setColorAt(i, k ? _c.setRGB(lit ? 0.2 : 0.02, lit ? 0.5 : 0.05, lit ? 4 : 0.35) : _c.setRGB(lit ? 1.5 : 0.35, 0.02, 0.02)); });
    if (!s.full) { const d = s.pos.distanceToSquared(camera.getWorldPosition(_p)); if (d < nd) { nd = d; near = s; } } }
  for (let i = C.cops.length; i < MOST; i++) for (const m of kit.rod) m.setMatrixAt(i, HIDE);
  for (const m of [...kit.parts, ...kit.lamps, ...kit.rod]) { m.instanceMatrix.needsUpdate = true; if (m.instanceColor) m.instanceColor.needsUpdate = true; }
  if (live && near && C.phase === 'run' && (wail -= dt) <= 0) { wail = 1.05; const d = Math.sqrt(nd); camera.getWorldPosition(_p); _r.set(1, 0, 0).applyQuaternion(camera.getWorldQuaternion(_q)); Audio.siren(Math.max(0.05, 0.55 * Math.max(0, 1 - d / 110) ** 1.5), Math.max(-0.9, Math.min(0.9, _r.dot(_p.subVectors(near.pos, _p).normalize())))); }
  // the car: its nose the way it goes, its lamps by turns, its light on him while it looks for him
  const A = C.car, cv = !!A && A.mode !== 'gone'; car.g.visible = cv;
  if (cv) { car.g.position.copy(A.pos); if (A.mode !== 'wait' && A.mode !== 'lift') car.g.position.y += Math.sin(now / 400) * 0.12; const sp = Math.hypot(A.vel.x, A.vel.z); if (sp > 2) { const w = Math.atan2(A.vel.x, A.vel.z); let dy = w - yaw; dy -= Math.round(dy / (2 * Math.PI)) * 2 * Math.PI; yaw += dy * Math.min(1, dt * 3); } car.g.rotation.set(0, yaw, 0);
    car.red.material.color.setRGB(beat ? 4 : 0.5, 0.05, 0.05); car.blue.material.color.setRGB(0.05, beat ? 0.1 : 0.5, beat ? 0.6 : 4); const f = 2 + 0.5 * Math.sin(now / 60); for (const p of car.pads) p.material.color.setRGB(0.4 * f, 0.9 * f, f);
    const me = world.pilots[0] && world.pilots[0].soldier, B = car.beam; B.visible = A.mode === 'follow' && !!me; if (B.visible) { _d.subVectors(me.pos, A.pos); _d.y -= 1; const l = _d.length(); B.quaternion.setFromUnitVectors(_r.set(0, -1, 0), _d.divideScalar(l)).premultiply(_q.copy(car.g.quaternion).invert()); B.scale.set(1, l, 1); } }
  const run = C.phase === 'run' && live, held = C.grip > 0.02, hid = !held && C.hidden > 0.3; bar.hidden = !run || !hid; document.body.classList.toggle('chase-held', run && held); document.body.classList.toggle('chase-gray', C.phase === 'caught');
  // the circle that fills while they hold him: full, he is theirs
  ring.hidden = !live || !(run && held || C.phase === 'caught' && world.time - C.caughtT < CHASE.limp + 0.5); if (!ring.hidden) { ring.style.setProperty('--p', C.phase === 'caught' ? 1 : C.grip); ring.lastChild.textContent = WORDS.chase.held; }
  if (!bar.hidden) { bar.dataset.k = 'hid'; bar.firstChild.textContent = WORDS.chase.hidden; bar.querySelector('u').style.width = Math.round(100 * Math.min(1, C.hidden / CHASE.lose)) + '%'; }
  if (!live) end.hidden = true; else if (shown) end.hidden = false;
}

// how fast time runs: slow in the moment he is caught, and still slowed while they drag him
export const chaseRate = world => { const C = world && world.chase; if (!C || C.phase !== 'caught') return 1; return world.time - C.caughtT < CHASE.limp ? 0.2 : 0.6; };
