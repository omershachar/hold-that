// The chase (src/sim/chase.js) as it is seen and heard: the lamps on the policemen's helmets, their siren, the line at the top that says how near you are to being held or free, and how it ends.
// It reads the world and changes nothing in it. main.js calls chaseEvent for each 'chase' event and chaseFrame before a frame is drawn.
import * as THREE from 'three';
import { CHASE, PLAY } from '../sim/index.js';
import { scene, camera, RODS, FILMS, knifeDrawn } from './render.js';
import { Audio } from './audio.js';
import { WORDS } from './words.js';
import { SET } from './settings.js';

const MOST = CHASE.most, V = () => new THREE.Vector3(), _m = new THREE.Matrix4(), _p = V(), _s = V().set(1, 1, 1), _c = new THREE.Color(), _r = V(), _q = new THREE.Quaternion(), HIDE = new THREE.Matrix4().makeScale(0, 0, 0);
let kit = null, bar = null, end = null, ring = null, zap = null, hit = null, dark = null, cam = null, car = null, cell = null, wail = 0, was = null, shown = '', yaw = 0, slid = 0, hurt = 0, shots = 0, snap = 0;
// somebody caught stays caught: this browser keeps it ('1' in the cell, '2' with his hands broken) until he takes it out of its storage himself
const KEPT = 'hold-that.caught', kept = () => { try { return localStorage.getItem(KEPT); } catch { return null; } }, keep = v => { try { if ((kept() || '0') < v) localStorage.setItem(KEPT, v); } catch { /* (no storage: he is free next time) */ } };
export const caughtAs = () => { const k = kept(); return k === '2' ? 'hurt' : k === '1' ? 'jail' : null; };
const UP = V().set(0, 1, 0), _d = V(), INS_E = 1.1; /* INS_E: how high over the car's middle its inside is built for an eye to be */
// two lamps on the helmet, red and blue by turns
function make() {
  const g = new THREE.Group(), of = (geo, mat) => { const m = new THREE.InstancedMesh(geo, mat, MOST); m.frustumCulled = false; g.add(m); return m; }, lit = () => new THREE.MeshBasicMaterial({ color: 0xffffff });
  const lamp = x => new THREE.CylinderGeometry(0.055, 0.065, 0.1, 12).translate(x, 0.36, 0);
  kit = { g, parts: [of(new THREE.BoxGeometry(0.26, 0.04, 0.12).translate(0, 0.295, 0), new THREE.MeshLambertMaterial({ color: 0x0a0d14 }))], lamps: [of(lamp(0.07), lit()), of(lamp(-0.07), lit())],
    // the rod: a dark stick, its far half alive
    rod: [of(new THREE.CylinderGeometry(0.024, 0.03, 0.55, 8).translate(0, 0.275, 0), new THREE.MeshLambertMaterial({ color: 0x10141c })), of(new THREE.CylinderGeometry(0.036, 0.036, 0.45, 8).translate(0, 0.775, 0), lit())] }; scene.add(g);
  // the phone one of them films with: its back is what the filmed man sees, a lens, a lamp and a red light
  { const p = new THREE.Group(), add = (geo, mat, x, y, z) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); p.add(m); return m; }; add(new THREE.BoxGeometry(0.085, 0.17, 0.012).scale(1.5, 1.5, 1.5), new THREE.MeshLambertMaterial({ color: 0x1a1f2a }), 0, 0, 0); add(new THREE.CylinderGeometry(0.014, 0.014, 0.006, 12).rotateX(Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0x05070a }), 0.02, 0.055, 0.008);
    const lampM = add(new THREE.SphereGeometry(0.011, 8, 6), lit(), -0.012, 0.055, 0.008), rec = add(new THREE.SphereGeometry(0.008, 8, 6), new THREE.MeshBasicMaterial({ color: new THREE.Color(4, 0.05, 0.05) }), 0.02, 0.03, 0.008); p.visible = false; scene.add(p); for (const m of p.children.slice(1)) m.position.multiplyScalar(1.5);
    /* its lamp glares in the face of the one it films: a soft white round it, drawn over the dark */
    const cv = document.createElement('canvas'); cv.width = cv.height = 64; const x = cv.getContext('2d'), gr = x.createRadialGradient(32, 32, 0, 32, 32, 32); gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.18, 'rgba(255,250,235,.75)'); gr.addColorStop(0.5, 'rgba(255,240,210,.18)'); gr.addColorStop(1, 'rgba(255,240,210,0)'); x.fillStyle = gr; x.fillRect(0, 0, 64, 64);
    const glare = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(cv), blending: THREE.AdditiveBlending, depthWrite: false, transparent: true })); glare.position.copy(lampM.position); glare.position.z += 0.02; p.add(glare); cam = { g: p, lamp: lampM, rec, glare }; }
  // the car: a wedge of a body, a glass cabin, the lamps on its roof, four lit pads under it and its searchlight
  const c = new THREE.Group(), add = (geo, mat, x, y, z) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); c.add(m); return m; }, paint = col => new THREE.MeshLambertMaterial({ color: col }), glow = col => new THREE.MeshBasicMaterial({ color: col });
  add(new THREE.BoxGeometry(2.3, 0.55, 5), paint(0xe9eef5), 0, 0, 0); add(new THREE.BoxGeometry(2.34, 0.2, 5.04), paint(0x1d49c8), 0, -0.05, 0); add(new THREE.BoxGeometry(2.1, 0.3, 1.5), paint(0x10141c), 0, -0.05, -2.2);
  add(new THREE.BoxGeometry(1.9, 0.6, 2.3), new THREE.MeshLambertMaterial({ color: 0x0b1626 }), 0, 0.55, 0.2); add(new THREE.BoxGeometry(1.5, 0.08, 0.3), paint(0x10141c), 0, 0.9, 0.2);
  const red = add(new THREE.BoxGeometry(0.6, 0.16, 0.3), glow(0xff2a1a), 0.42, 1, 0.2), blue = add(new THREE.BoxGeometry(0.6, 0.16, 0.3), glow(0x2a6bff), -0.42, 1, 0.2), pads = [];
  for (const [x, z] of [[1, 1.7], [-1, 1.7], [1, -1.7], [-1, -1.7]]) { add(new THREE.CylinderGeometry(0.62, 0.5, 0.3, 14), paint(0x10141c), x, -0.35, z); pads.push(add(new THREE.CylinderGeometry(0.46, 0.46, 0.06, 14), glow(0x6fe8ff), x, -0.52, z)); }
  const beam = add(new THREE.ConeGeometry(4.5, 1, 20, 1, true).translate(0, -0.5, 0), new THREE.MeshBasicMaterial({ color: 0xbfe4ff, transparent: true, opacity: 0.13, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }), 0, -0.5, 0);
  const top = c.children.filter(m => m !== beam && m.position.y > 0.4);
  /* its inside, seen only by the one who rides in the back (his eye is E over its middle): the roof and the doors round him, a cage between him and the two in front, their seats and helmets, the dash under the glass and the frame of the glass */
  const ins = new THREE.Group(), E = INS_E, inn = (geo, mat, x, y, z) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); ins.add(m); return m; }, box = (w, h, d) => new THREE.BoxGeometry(w, h, d), dark = paint(0x2a3442), trim = paint(0x46546a), bars = paint(0x9aa6b5), shell = paint(0xe9eef5);
  inn(box(2.08, 0.08, 3), dark, 0, E + 0.44, 0.15); inn(box(2.08, 0.8, 0.08), dark, 0, E - 0.72, -1.2); inn(box(2.08, 0.08, 0.08), dark, 0, E + 0.38, -1.2); inn(box(2, 0.3, 0.45), trim, 0, E - 0.52, 1.5); inn(box(0.7, 0.025, 0.02), glow(0x6fe8ff), 0.45, E - 0.4, 1.27);
  for (const s of [-1, 1]) { inn(box(0.08, 0.8, 2.7), dark, s * 1.02, E - 0.72, 0.15); inn(box(0.08, 0.08, 2.7), dark, s * 1.02, E + 0.38, 0.15); inn(box(0.1, 0.95, 0.1), trim, s * 1, E + 0.03, 1.4).rotation.x = 0.42;
    inn(box(0.52, 0.72, 0.12), trim, s * 0.45, E - 0.6, 0.98); inn(new THREE.SphereGeometry(0.17, 14, 10), shell, s * 0.45, E - 0.1, 1.1); inn(box(0.26, 0.04, 0.12), paint(0x0a0d14), s * 0.45, E + 0.08, 1.1); for (const z of [-1.2, 0.55]) inn(box(0.09, 0.78, 0.1), trim, s * 1.02, E + 0.02, z); }
  for (const y of [E + 0.38, E - 0.46]) inn(box(1.96, 0.035, 0.035), bars, 0, y, 0.55); for (let x = -0.9; x < 0.95; x += 0.15) inn(new THREE.CylinderGeometry(0.011, 0.011, 0.84, 6), bars, x, E - 0.04, 0.55);
  const tell = [inn(box(0.5, 0.03, 0.06), glow(0xff2a1a), 0.42, E + 0.39, 1.05), inn(box(0.5, 0.03, 0.06), glow(0x2a6bff), -0.42, E + 0.39, 1.05)]; ins.visible = false; c.add(ins);
  c.visible = false; scene.add(c); car = { g: c, red, blue, pads, beam, top, ins, tell };
  // the station's inside: his cell's gate, the beds, and the books of those who read
  const J = PLAY.jail, y0 = PLAY.floor, s = new THREE.Group(), steel = paint(0x1b2a33), cloth = paint(0xb9c4c9), put = (geo, mat, x, y, z, to = s) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); to.add(m); return m; };
  const gateG = new THREE.Group(), gw = J.gate[1] - J.gate[0]; for (let x = 0.15; x < gw; x += 0.42) put(new THREE.BoxGeometry(0.1, J.head, 0.1), steel, x, J.head / 2, 0, gateG); put(new THREE.BoxGeometry(gw, 0.14, 0.14), steel, gw / 2, 0.07, 0, gateG); put(new THREE.BoxGeometry(gw, 0.14, 0.14), steel, gw / 2, J.head - 0.07, 0, gateG); put(new THREE.BoxGeometry(gw, 0.14, 0.14), steel, gw / 2, 1.3, 0, gateG);
  gateG.position.set(J.gate[0], y0, J.z[1]); s.add(gateG);
  for (const [x, z] of J.bunks) { for (const top of [0.7, 2.1]) { put(new THREE.BoxGeometry(2.3, 0.14, 1), cloth, x, y0 + top - 0.07, z); put(new THREE.BoxGeometry(2.4, 0.1, 1.1), steel, x, y0 + top - 0.19, z); } for (const dx of [-1.15, 1.15]) for (const dz of [-0.5, 0.5]) put(new THREE.BoxGeometry(0.1, 2.5, 0.1), steel, x + dx, y0 + 1.25, z + dz); put(new THREE.BoxGeometry(0.5, 0.12, 0.7), paint(0xe9eef5), x - 0.8, y0 + 0.76, z); }
  const books = J.inmates.map(() => { const b = new THREE.Group(); put(new THREE.BoxGeometry(0.17, 0.02, 0.24), paint(0x8c2f24), -0.09, 0, 0, b).rotation.z = 0.22; put(new THREE.BoxGeometry(0.17, 0.02, 0.24), paint(0x8c2f24), 0.09, 0, 0, b).rotation.z = -0.22; put(new THREE.BoxGeometry(0.3, 0.012, 0.22), paint(0xf2ead8), 0, 0.02, 0, b); b.visible = false; s.add(b); return b; });
  // (a box has no underside drawn: the ceiling is its own sheet)
  put(new THREE.PlaneGeometry(J.hall.x[1] - PLAY.east.x + 1, J.lobby.z[1] - J.z[0] + 1).rotateX(Math.PI / 2), new THREE.MeshLambertMaterial({ color: 0x8fb3ad, side: THREE.DoubleSide }), (J.hall.x[1] + PLAY.east.x) / 2, y0 + J.h - 0.02, (J.lobby.z[1] + J.z[0]) / 2);
  s.visible = false; scene.add(s); cell = { g: s, gate: gateG, books };
}
function boxes() {
  bar = document.createElement('div'); bar.id = 'chaseBar'; bar.hidden = true; bar.innerHTML = '<b></b><i><u></u></i>'; ring = document.createElement('div'); ring.id = 'chaseRing'; ring.hidden = true; ring.innerHTML = '<i></i><b></b>'; zap = document.createElement('div'); zap.id = 'chaseZap'; end = document.createElement('div'); end.id = 'chaseEnd'; end.hidden = true; end.innerHTML = '<b></b><span></span>'; hit = document.createElement('div'); hit.id = 'chaseHit'; hit.innerHTML = '<i></i>'; dark = document.createElement('div'); dark.id = 'chaseDark'; document.body.append(bar, ring, zap, hit, dark, end);
}
const flash = () => { if (zap) { zap.classList.remove('on'); void zap.offsetWidth; zap.classList.add('on'); }
}
// a blow lands on him in the cell (a rod, a boot once he is down, the last one): red over everything, the picture thrown aside, and (blood on) a splash that stays on the glass and runs. Each one leaves him seeing worse; the last puts the light out
const SPL = 9, rnd = (a, b) => a + Math.random() * (b - a), f1 = v => v.toFixed(1);
// one splash: a blot with an uneven edge, drops thrown out one way from it, and a line or two that runs down
function splat(big) {
  const N = 13, p = [], dir = rnd(0, 6.283), drops = [], runs = []; for (let i = 0; i < N; i++) { const a = i / N * 6.283, r = 24 + rnd(-8, 9) + (Math.random() < 0.3 ? rnd(8, 22) : 0); p.push([50 + Math.cos(a) * r, 50 + Math.sin(a) * r]); }
  let d = `M${f1((p[N - 1][0] + p[0][0]) / 2)} ${f1((p[N - 1][1] + p[0][1]) / 2)}`; for (let i = 0; i < N; i++) { const q = p[(i + 1) % N]; d += `Q${f1(p[i][0])} ${f1(p[i][1])} ${f1((p[i][0] + q[0]) / 2)} ${f1((p[i][1] + q[1]) / 2)}`; }
  for (let i = 0, n = 6 + Math.floor(rnd(0, 7)); i < n; i++) { const a = dir + rnd(-0.55, 0.55), l = rnd(36, 92), r = rnd(1.2, 5.5) * (1 - l / 150); drops.push(`<ellipse cx="${f1(50 + Math.cos(a) * l)}" cy="${f1(50 + Math.sin(a) * l)}" rx="${f1(r * rnd(1, 1.9))}" ry="${f1(r)}" transform="rotate(${f1(a * 57.3)} ${f1(50 + Math.cos(a) * l)} ${f1(50 + Math.sin(a) * l)})"/>`); }
  for (let i = 0, n = 1 + Math.floor(rnd(0, 2.6)); i < n; i++) { const x = rnd(34, 66), w = rnd(2.2, 4.6), h = rnd(40, 130); runs.push(`<rect class="run" x="${f1(x)}" y="58" width="${f1(w)}" height="${f1(h)}" rx="${f1(w / 2)}" style="animation-duration:${f1(rnd(2.5, 6))}s"/><circle class="bead" cx="${f1(x + w / 2)}" cy="${f1(58 + h)}" r="${f1(w * 0.85)}" style="animation-duration:${f1(rnd(2.5, 6))}s"/>`); }
  const e = document.createElement('b'), w = rnd(13, 24) * big; e.innerHTML = `<svg viewBox="0 0 100 100"><path d="${d}Z"/>${drops.join('')}${runs.join('')}<path class="wet" d="${d}Z" transform="translate(50 50) scale(.62) translate(-56 -58)"/></svg>`;
  e.addEventListener('animationend', ev => { if (ev.target === e) e.remove(); }); const side = Math.random() < 0.5; /* (most of them round the edges of the glass: what they do stays in sight) */
  e.style.cssText = `left:${Math.random() < 0.25 ? rnd(18, 70) : side ? (Math.random() < 0.5 ? rnd(-4, 14) : rnd(72, 90)) : rnd(-4, 90)}%;top:${Math.random() < 0.25 ? rnd(10, 60) : side ? rnd(-6, 80) : (Math.random() < 0.5 ? rnd(-8, 10) : rnd(62, 80))}%;width:${f1(w)}vmin;height:${f1(w)}vmin;rotate:${f1(rnd(-25, 25))}deg`; return e;
}
function struck(e) {
  if (!hit) boxes(); const boot = e.how === 'boot', last = e.how === 'last', big = last ? 2.2 : e.legs ? 1.7 : boot ? 1.3 : 1, c = document.getElementById('c'); hurt = Math.min(1, hurt + 0.07 * big);
  Audio.slam(Math.min(1, (boot ? 1 : 0.75) * big), rnd(-0.7, 0.7)); if (!boot && (e.n % 2 || e.legs || last)) Audio.pop(0.9, rnd(-0.5, 0.5)); if (e.legs || last) Audio.slam(1, 0); Audio.hurt(Math.min(1, 0.8 * big), rnd(-0.4, 0.4), !!e.legs || last); /* (the blow on his body, dull; lower again at the one that takes his legs and at the last) */
  hit.classList.remove('on'); void hit.offsetWidth; hit.classList.add('on');
  if (last) { hurt = 1; dark.classList.remove('on'); void dark.offsetWidth; dark.classList.add('on'); } /* (the light goes out, and comes back slowly on an empty cell) */
  if (SET.motion && c) { c.style.setProperty('--jx', rnd(-34, 34) * big + 'px'); c.style.setProperty('--jy', (boot ? rnd(-46, -22) : rnd(10, 30)) * big + 'px'); c.style.setProperty('--jr', rnd(-4, 4) * big + 'deg'); c.classList.remove('jolt'); void c.offsetWidth; c.classList.add('jolt'); }
  if (SET.gore) { for (let i = 0, n = last ? 3 : e.legs ? 2 : 1; i < n; i++) hit.append(splat(big > 1.5 ? 1.4 : big)); while (hit.children.length > SPL + 1) hit.children[1].remove(); }
}
export function chaseEvent(e) {
  if (e.what === 'blow') struck(e); else if (e.what === 'left') Audio.whistle(0.3); else if (e.what === 'cop') Audio.whistle(0.5); else if (e.what === 'shock') { Audio.zap(1, 0, 0.7); if (e.disarmed) Audio.slam(0.5, 0); flash(); } else if (e.what === 'zap') { Audio.zap(0.8, 0, 0.9); flash(); } else if (e.what === 'gate') Audio.cellDoor(0.8); else if (e.what === 'thrown') Audio.slam(0.8, 0); else if (e.what === 'warn') Audio.whistle(0.4); else if (e.what === 'angry') { Audio.whistle(0.9); if (e.gang) Audio.siren(0.5, 0); } else if (e.what === 'hands') { Audio.slam(1, 0); Audio.hurt(1, 0, true); flash(); keep('2'); say('hands'); } else if (e.what === 'stage' && e.stage === 'fly') Audio.whoosh(0.9); else if (e.what === 'car') Audio.whoosh(0.8); else if (e.what === 'board') Audio.slam(0.6, 0); else if (e.what === 'caught') { Audio.slam(0.9, 0); say('caught'); } else if (e.what === 'jail') { if (!e.put) Audio.cellDoor(1); keep('1'); say(e.put ? 'still' : 'jail'); } else if (e.what === 'free') { Audio.chime(3); say('free'); }
}
function say(k) { if (!end) boxes(); shown = k; const [a, b] = WORDS.chase.end[k]; end.firstChild.textContent = a; end.lastChild.textContent = b; end.dataset.k = k; end.hidden = false; end.classList.remove('in'); void end.offsetWidth; end.classList.add('in'); }
export function chaseFrame(world, dt, now, live) {
  const C = world && world.chase; if (!C) { if (was) { was = null; if (kit) kit.g.visible = car.g.visible = cell.g.visible = cam.g.visible = false; hurt = 0; document.body.classList.remove('chase-beat'); bar.hidden = ring.hidden = end.hidden = true; shown = ''; RODS.clear(); document.body.classList.remove('chase-gray', 'chase-held', 'chase-taken'); FILMS.id = -1; if (dark) dark.classList.remove('on'); } return; }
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
  // the one who films: no rod in his hand but a phone held up before his face, its back to the beaten man, a red light that blinks and a lamp that glares
  const F = C.filmer && C.filmer.cop.film && !C.filmer.dormant && C.filmer.headAt ? C.filmer : null; cam.g.visible = !!F; FILMS.id = F ? F.id : -1; /* (render.js lifts his hand before his face for it) */
  if (cam.g.visible) { const i = C.cops.indexOf(F); if (i >= 0 && i < MOST) { for (const m of kit.rod) { m.setMatrixAt(i, HIDE); m.instanceMatrix.needsUpdate = true; } } const me = world.pilots[0] && world.pilots[0].soldier, H = F.anim && F.anim.hand, h = H ? (H[0].y > H[1].y ? H[0] : H[1]) : null; if (me) _p.copy(me.pos); else camera.getWorldPosition(_p); _d.subVectors(_p, F.headAt).setY(0).normalize(); if (h && h.distanceToSquared(F.headAt) < 0.6) { cam.g.position.copy(h).addScaledVector(_d, 0.03); cam.g.position.y += 0.085; } else { cam.g.position.copy(F.headAt).addScaledVector(_d, 0.36); cam.g.position.y -= 0.03; } cam.g.lookAt(_p.x, cam.g.position.y - 0.25 * (cam.g.position.y - _p.y), _p.z); /* (in the hand he holds up before his visor, its back to the one he films) */ cam.rec.visible = Math.floor(now / 420) % 2 === 0; const f = 2.6 + 0.5 * Math.sin(now / 45); cam.lamp.material.color.setRGB(f, f, f * 0.95); const k = 0.55 + 0.06 * Math.sin(now / 45); cam.glare.scale.set(k, k, 1); }
  // the one who films: his phone's shutter, now and then, for as long as they beat him
  if (C.angry === 'beat' && C.filmer && live) { snap -= dt; if (snap <= 0) { Audio.click(); snap = rnd(0.8, 2.1); } } else snap = 0.6;
  // beaten, he sees worse with every blow, and it clears slowly once they are gone
  if (!C.angry && hurt > 0) hurt = Math.max(0, hurt - dt * 0.05); if (C.phase !== 'jail') hurt = 0; document.body.classList.toggle('chase-beat', hurt > 0.002); if (hit) { hit.style.setProperty('--hurt', hurt.toFixed(3)); if (!hurt && hit.children.length > 1) while (hit.children.length > 1) hit.lastChild.remove(); } document.documentElement.style.setProperty('--hurt', hurt.toFixed(3));
  // the car: its nose the way it goes, its lamps by turns, its light on him while it looks for him
  const A = C.car, cv = !!A && A.mode !== 'gone'; car.g.visible = cv;
  if (cv) { const riding = C.stage === 'load' || C.stage === 'fly'; for (const m of car.top) m.visible = !riding; car.ins.visible = riding; if (riding) car.ins.position.y = camera.getWorldPosition(_p).y - A.pos.y - INS_E; /* (built round his eye, wherever the rules seat him) */ /* (in it, he sees its inside, and out over its nose) */ car.g.position.copy(A.pos); if (A.mode !== 'wait' && A.mode !== 'lift') car.g.position.y += Math.sin(now / 400) * 0.12; const sp = Math.hypot(A.vel.x, A.vel.z); if (sp > 2) { const w = Math.atan2(A.vel.x, A.vel.z); let dy = w - yaw; dy -= Math.round(dy / (2 * Math.PI)) * 2 * Math.PI; yaw += dy * Math.min(1, dt * 3); } car.g.rotation.set(0, yaw, 0);
    car.tell[0].material.color.setRGB(beat ? 3 : 0.3, 0.04, 0.04); car.tell[1].material.color.setRGB(0.04, beat ? 0.08 : 0.4, beat ? 0.4 : 3); car.red.material.color.setRGB(beat ? 4 : 0.5, 0.05, 0.05); car.blue.material.color.setRGB(0.05, beat ? 0.1 : 0.5, beat ? 0.6 : 4); const f = 2 + 0.5 * Math.sin(now / 60); for (const p of car.pads) p.material.color.setRGB(0.4 * f, 0.9 * f, f);
    const me = world.pilots[0] && world.pilots[0].soldier, B = car.beam; B.visible = A.mode === 'follow' && !!me; if (B.visible) { _d.subVectors(me.pos, A.pos); _d.y -= 1; const l = _d.length(); B.quaternion.setFromUnitVectors(_r.set(0, -1, 0), _d.divideScalar(l)).premultiply(_q.copy(car.g.quaternion).invert()); B.scale.set(1, l, 1); } }
  // the station: the gate slides, a book for each who reads
  cell.g.visible = true; slid += ((C.gate ? 1 : 0) - slid) * Math.min(1, dt * 5); cell.gate.position.x = PLAY.jail.gate[0] + slid * (PLAY.jail.gate[1] - PLAY.jail.gate[0] - 0.1);
  C.inmates.forEach((s, i) => { const b = cell.books[i], m = s.inmate; if (!b) return; b.visible = m.pose === 'read' && !s.full && !m.watch; /* (he has put it down to look) */ if (!b.visible) return; const l = Math.hypot(m.face[0], m.face[2]) || 1, fx = m.face[0] / l, fz = m.face[2] / l; b.position.set(s.pos.x + fx * 0.46, s.pos.y - 0.12, s.pos.z + fz * 0.46); b.rotation.set(-0.5, Math.atan2(fx, fz), 0, 'YXZ'); });
  const run = C.phase === 'run' && live, held = C.grip > 0.02, hid = !held && C.hidden > 0.3; bar.hidden = !run || !hid; document.body.classList.toggle('chase-held', run && held); document.body.classList.toggle('chase-gray', C.stage === 'hold'); document.body.classList.toggle('chase-taken', live && (C.phase === 'caught' || !!C.angry)); // (taken: no crosshair, no name plate, no hint and no weapons, style.css)
  // the circle that fills while they hold him: full, he is theirs. Once he is, it is there only while he pulls
  const took = C.phase === 'caught' && C.stage !== 'thrown'; ring.hidden = !live || !(run && held || took && C.strain > 0.02); ring.classList.toggle('low', took && C.stage !== 'hold'); if (!ring.hidden) { ring.style.setProperty('--p', took ? 1 - 0.4 * C.strain : C.grip); ring.lastChild.textContent = WORDS.chase.held; } // (pulled at, it gives a little; never enough)
  if (!bar.hidden) { bar.dataset.k = 'hid'; bar.firstChild.textContent = WORDS.chase.hidden; bar.querySelector('u').style.width = Math.round(100 * Math.min(1, C.hidden / CHASE.lose)) + '%'; }
  if (!live) end.hidden = true; else if (shown) end.hidden = false;
}

// how fast time runs: slow in the moment he is caught, and still slowed while they drag him
export const chaseRate = world => { const C = world && world.chase; if (!C || C.phase !== 'caught') return 1; return C.stage === 'hold' ? 0.2 : 1; };
