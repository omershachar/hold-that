// The chase (src/sim/chase.js) as it is seen and heard: the lamps on the policemen's helmets, their siren, the line at the top that says how near you are to being held or free, and how it ends.
// It reads the world and changes nothing in it. main.js calls chaseEvent for each 'chase' event and chaseFrame before a frame is drawn.
import * as THREE from 'three';
import { CHASE } from '../sim/index.js';
import { scene, camera } from './render.js';
import { Audio } from './audio.js';
import { WORDS } from './words.js';

const MOST = CHASE.most, V = () => new THREE.Vector3(), _m = new THREE.Matrix4(), _p = V(), _s = V().set(1, 1, 1), _c = new THREE.Color(), _r = V(), _q = new THREE.Quaternion(), HIDE = new THREE.Matrix4().makeScale(0, 0, 0);
let kit = null, bar = null, end = null, wail = 0, was = null, shown = '';
// two lamps on the helmet, red and blue by turns
function make() {
  const g = new THREE.Group(), of = (geo, mat) => { const m = new THREE.InstancedMesh(geo, mat, MOST); m.frustumCulled = false; g.add(m); return m; }, lit = () => new THREE.MeshBasicMaterial({ color: 0xffffff });
  const lamp = x => new THREE.CylinderGeometry(0.055, 0.065, 0.1, 12).translate(x, 0.36, 0);
  kit = { g, parts: [of(new THREE.BoxGeometry(0.26, 0.04, 0.12).translate(0, 0.295, 0), new THREE.MeshLambertMaterial({ color: 0x0a0d14 }))], lamps: [of(lamp(0.07), lit()), of(lamp(-0.07), lit())] }; scene.add(g);
}
function boxes() {
  bar = document.createElement('div'); bar.id = 'chaseBar'; bar.hidden = true; bar.innerHTML = '<b></b><i><u></u></i>'; end = document.createElement('div'); end.id = 'chaseEnd'; end.hidden = true; end.innerHTML = '<b></b><span></span>'; document.body.append(bar, end);
}
export function chaseEvent(e) {
  if (e.what === 'cop') Audio.whistle(0.5); else if (e.what === 'caught') { Audio.slam(0.9, 0); say('caught'); } else if (e.what === 'jail') { Audio.cellDoor(1); say('jail'); } else if (e.what === 'free') { Audio.chime(3); say('free'); }
}
function say(k) { if (!end) boxes(); shown = k; const [a, b] = WORDS.chase.end[k]; end.firstChild.textContent = a; end.lastChild.textContent = b; end.dataset.k = k; end.hidden = false; end.classList.remove('in'); void end.offsetWidth; end.classList.add('in'); }
export function chaseFrame(world, dt, now, live) {
  const C = world && world.chase; if (!C) { if (was) { was = null; if (kit) kit.g.visible = false; bar.hidden = end.hidden = true; shown = ''; } return; }
  if (!kit) make(); if (!bar) boxes(); if (was !== world) { was = world; shown = ''; end.hidden = true; wail = 0; } kit.g.visible = true;
  let near = null, nd = Infinity; const beat = Math.floor(now / 170) % 2;
  for (let i = 0; i < MOST; i++) { const s = C.cops[i], on = s && !s.dormant && !s.gone && s.headAt; if (!on) { for (const m of [...kit.parts, ...kit.lamps]) m.setMatrixAt(i, HIDE); continue; }
    _m.compose(s.headAt, s.headQ, _s); for (const m of kit.parts) m.setMatrixAt(i, _m); kit.lamps.forEach((m, k) => { const lit = !s.full && (beat + i + k) % 2; m.setMatrixAt(i, _m); m.setColorAt(i, k ? _c.setRGB(lit ? 0.2 : 0.02, lit ? 0.5 : 0.05, lit ? 4 : 0.35) : _c.setRGB(lit ? 1.5 : 0.35, 0.02, 0.02)); });
    if (!s.full) { const d = s.pos.distanceToSquared(camera.getWorldPosition(_p)); if (d < nd) { nd = d; near = s; } } }
  for (const m of [...kit.parts, ...kit.lamps]) { m.instanceMatrix.needsUpdate = true; if (m.instanceColor) m.instanceColor.needsUpdate = true; }
  if (live && near && C.phase === 'run' && (wail -= dt) <= 0) { wail = 1.05; const d = Math.sqrt(nd); camera.getWorldPosition(_p); _r.set(1, 0, 0).applyQuaternion(camera.getWorldQuaternion(_q)); Audio.siren(Math.max(0.05, 0.55 * Math.max(0, 1 - d / 110) ** 1.5), Math.max(-0.9, Math.min(0.9, _r.dot(_p.subVectors(near.pos, _p).normalize())))); }
  const run = C.phase === 'run' && live, held = C.grip > 0.02, hid = !held && C.hidden > 0.3; bar.hidden = !run || !(held || hid); document.body.classList.toggle('chase-held', run && held);
  if (!bar.hidden) { bar.dataset.k = held ? 'held' : 'hid'; bar.firstChild.textContent = held ? WORDS.chase.held : WORDS.chase.hidden; bar.querySelector('u').style.width = Math.round(100 * Math.min(1, held ? C.grip : C.hidden / CHASE.lose)) + '%'; }
  if (!live) end.hidden = true; else if (shown) end.hidden = false;
}
