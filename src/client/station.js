// What makes the police station one (its walls are the rules', sim/playground.js): the sign and the blue lamps over its door, the ring its cars land in, the desk and the one behind it who looks up as you are led past, the board of
// those they are after, painted walls, lights, a number on each cell, and what stands in the cell itself. Drawn only: nothing here stops anybody. chaseplay.js makes it with a chase and calls stationFrame
import * as THREE from 'three';
import { PLAY } from '../sim/index.js';
import { officer, sign, mergeStatic } from './copcar.js';

const J = PLAY.jail, Y = PLAY.floor, V = () => new THREE.Vector3(), ST_MATS = []; let stMatUp = false, stEnv = null;
const ST_SPEC = { paint: [0.3, 0.14], steel: [0.34, 0.62], dark: [0.5, 0.22], wood: [0.36, 0.06], chrome: [0.16, 0.88], mirror: [0.06, 0.92] };
const applyStMat = (m, k) => { const [r, mt] = stMatUp ? ST_SPEC[k] : [1, 0]; m.roughness = r; m.metalness = mt; m.envMap = stMatUp ? stEnv : null; };
export function setStationMatUp(on, env = stEnv) { stMatUp = !!on; stEnv = env; for (const [m, k] of ST_MATS) applyStMat(m, k); }
const paint = (c, k = 'paint') => { const m = new THREE.MeshStandardMaterial({ color: c, roughness: 1, metalness: 0 }); applyStMat(m, k); ST_MATS.push([m, k]); return m; };
const glow = c => new THREE.MeshBasicMaterial({ color: c }), box = (w, h, d) => new THREE.BoxGeometry(w, h, d);
const flat = (map, clear = true) => new THREE.MeshLambertMaterial({ map, transparent: clear, polygonOffset: true, polygonOffsetFactor: -2 });
// a picture drawn by hand: w by h points
function picture(w, h, draw) { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t; }
const FONT = '"Big Shoulders Display", "Arial Narrow", Arial, sans-serif';
// a sheet of the wanted board: a helmet, a price, and a red stamp over the one who is here
const poster = (glass, band, price, caught) => picture(256, 340, (x, w, h) => {
  x.fillStyle = '#efe3c4'; x.fillRect(0, 0, w, h); x.fillStyle = '#1b2233'; x.textAlign = 'center'; x.font = '900 58px ' + FONT; x.fillText('WANTED', w / 2, 58, 230); x.fillStyle = '#c9b98f'; x.fillRect(28, 76, 200, 176);
  x.fillStyle = '#f6f3ea'; x.beginPath(); x.ellipse(128, 160, 62, 68, 0, 0, 7); x.fill(); x.fillRect(74, 222, 108, 30); x.fillStyle = band; x.fillRect(118, 92, 20, 40); x.fillRect(60, 148, 12, 30); x.fillRect(184, 148, 12, 30); x.fillStyle = glass; x.beginPath(); x.ellipse(128, 162, 48, 26, 0, 0, 7); x.fill(); x.strokeStyle = '#1b2233'; x.lineWidth = 5; x.beginPath(); x.ellipse(128, 160, 62, 68, 0, 0, 7); x.stroke();
  x.fillStyle = '#1b2233'; x.font = '900 46px ' + FONT; x.fillText(price, w / 2, 308, 220); if (caught) { x.save(); x.translate(w / 2, 190); x.rotate(-0.32); x.strokeStyle = x.fillStyle = '#d3261a'; x.lineWidth = 9; x.strokeRect(-112, -40, 224, 78); x.font = '900 70px ' + FONT; x.fillText('CAUGHT', 0, 24, 200); x.restore(); } });
// days scratched into a wall, five and five, and what somebody thought of it
const tally = () => picture(512, 256, (x, w, h) => { x.strokeStyle = 'rgba(16,30,38,.85)'; x.lineCap = 'round'; x.lineWidth = 6; let n = 0; for (let r = 0; r < 3; r++) for (let g = 0; g < 5; g++) { if (n++ > 12) break; const a = 20 + g * 98, b = 16 + r * 62; for (let i = 0; i < 4; i++) { x.beginPath(); x.moveTo(a + i * 16 + (i * 7 % 5), b + (i * 3 % 4)); x.lineTo(a + i * 16 - 3, b + 46); x.stroke(); } x.beginPath(); x.moveTo(a - 8, b + 38); x.lineTo(a + 60, b + 8); x.stroke(); } x.fillStyle = 'rgba(16,30,38,.85)'; x.font = '900 46px ' + FONT; x.fillText('I RAN TOO', 30, 246); });

let desk = null, post = null; const _a = V(), _b = V();
export function makeStation() {
  const s = new THREE.Group(), put = (geo, mat, x, y, z, ry = 0) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, Y + y, z); m.rotation.y = ry; s.add(m); return m; }, W = Math.PI / 2, west = J.x[0], out = west - 0.03, dz = J.door.z, mid = (dz[0] + dz[1]) / 2;
  const navy = paint(0x1f3a72, 'paint'), steel = paint(0x33425a, 'steel'), dark = paint(0x1d2636, 'dark'), pale = paint(0xdfe6ee, 'paint'), wood = paint(0x7a4f2c, 'wood'), chrome = paint(0xb9c6d0, 'chrome'), lampW = glow(0xf6fbff), lampB = glow(new THREE.Color(0.04, 0.2, 1)), red = glow(new THREE.Color(3, 0.2, 0.15));
  // outside: the name over the door, two blue lamps, the frame of the door, and the ring they land in
  put(box(0.24, 1.15, 7.2), navy, out - 0.1, 4.18, mid); put(box(0.28, 0.1, 7.4), pale, out - 0.1, 3.58, mid); put(box(0.28, 0.1, 7.4), pale, out - 0.1, 4.78, mid); put(new THREE.PlaneGeometry(4.6, 1.1), new THREE.MeshBasicMaterial({ map: sign('POLICE', { size: 118 }), transparent: true, polygonOffset: true, polygonOffsetFactor: -3 }), out - 0.24, 4.17, mid, -W);
  for (const z of dz) { put(box(0.5, J.door.h, 0.16), steel, west + 0.2, J.door.h / 2, z); } put(box(0.5, 0.16, dz[1] - dz[0]), steel, west + 0.2, J.door.h, mid);
  for (const z of [dz[0] - 1, dz[1] + 1]) { put(box(0.3, 0.1, 0.16), dark, out - 0.12, 2.35, z); put(new THREE.CylinderGeometry(0.17, 0.17, 0.46, 14), lampB, out - 0.26, 2.66, z); put(new THREE.CylinderGeometry(0.2, 0.2, 0.05, 14), dark, out - 0.26, 2.92, z); put(new THREE.CylinderGeometry(0.2, 0.2, 0.05, 14), dark, out - 0.26, 2.4, z); }
  { const m = new THREE.MeshLambertMaterial({ color: 0xf2f4f8, polygonOffset: true, polygonOffsetFactor: -2 }), b = new THREE.MeshLambertMaterial({ color: 0x2f62c8, polygonOffset: true, polygonOffsetFactor: -2 }); put(new THREE.RingGeometry(4.1, 4.5, 48).rotateX(-W), m, J.pad[0], 0.03, J.pad[1]); put(new THREE.RingGeometry(3.5, 3.75, 48).rotateX(-W), b, J.pad[0], 0.03, J.pad[1]); }
  // the walls of the lobby and the corridor painted to the shoulder, with a line over it
  const wallBlue = new THREE.MeshLambertMaterial({ color: 0x2f5c86, polygonOffset: true, polygonOffsetFactor: -2 }), line = new THREE.MeshLambertMaterial({ color: 0xf0b52c, polygonOffset: true, polygonOffsetFactor: -2 });
  const band = (len, x, z, ry) => { const h = 1.35; put(new THREE.PlaneGeometry(len, h), wallBlue, x, h / 2, z, ry); put(new THREE.PlaneGeometry(len, 0.09), line, x, h + 0.05, z, ry); };
  const L = J.lobby, H = J.hall; band(L.z[1] - L.z[0], L.x[1] - 0.02, (L.z[0] + L.z[1]) / 2, -W); band(L.x[1] - L.x[0], (L.x[0] + L.x[1]) / 2, L.z[1] - 0.02, Math.PI); band(L.z[1] - dz[1], L.x[0] + 0.02, (L.z[1] + dz[1]) / 2, W); band(dz[0] - H.z[0], L.x[0] + 0.02, (dz[0] + H.z[0]) / 2, W); band(H.z[1] - H.z[0], H.x[1] - 0.02, (H.z[0] + H.z[1]) / 2, -W);
  // a yellow line on the floor from the door to his gate
  const GX = (J.gate[0] + J.gate[1]) / 2; put(new THREE.PlaneGeometry(GX - west + 0.07, 0.14).rotateX(-W), line, (GX + west) / 2, 0.02, mid); put(new THREE.PlaneGeometry(0.14, mid - J.z[1] - 0.4).rotateX(-W), line, GX, 0.02, (mid + J.z[1] + 0.4) / 2);
  // lights in the ceiling
  const strip = (x, z, along) => { put(box(along ? 2.4 : 0.34, 0.08, along ? 0.34 : 2.4), lampW, x, J.h - 0.08, z); put(box(along ? 2.6 : 0.5, 0.05, along ? 0.5 : 2.6), steel, x, J.h - 0.03, z); }; strip(81.8, -87.2, false); strip(81.8, -94.6, false); for (let x = 81.8; x < 105; x += 5.8) strip(x, (H.z[0] + H.z[1]) / 2, true); strip((J.x[0] + J.x[1]) / 2 + 0.4, -105.4, true);
  // the desk, and who sits at it
  const [dx0, dx1, dz0, dz1] = J.desk, cx = (dx0 + dx1) / 2, cz = (dz0 + dz1) / 2; put(box(dx1 - dx0 + 0.3, 0.09, dz1 - dz0 + 0.3), wood, cx, 1.14, cz); put(box(dx1 - dx0 + 0.04, 1, dz1 - dz0 + 0.04), navy, cx, 0.52, cz); put(new THREE.PlaneGeometry(1.5, 0.375), new THREE.MeshBasicMaterial({ map: sign('POLICE'), transparent: true, polygonOffset: true, polygonOffsetFactor: -3 }), cx, 0.62, dz0 - 0.04, Math.PI);
  put(box(0.5, 0.34, 0.04), dark, cx + 0.45, 1.42, cz + 0.05); put(box(0.44, 0.28, 0.01), glow(0x59d6ff), cx + 0.45, 1.42, cz + 0.078); put(box(0.1, 0.1, 0.1), dark, cx + 0.45, 1.22, cz + 0.05); put(box(0.34, 0.05, 0.26), pale, cx - 0.3, 1.21, cz - 0.1, 0.2); put(new THREE.CylinderGeometry(0.05, 0.045, 0.12, 12), pale, cx - 0.62, 1.24, cz + 0.25);
  desk = officer(false, true); desk.g.position.set(cx - 0.15, Y, dz1 + 0.55); desk.g.rotation.y = Math.PI; post = officer(false, true); post.g.position.set(J.lobby.x[1] - 0.5, Y, -96.6); post.g.rotation.y = -W; s.add(desk.g, post.g);
  // the board facing the door: who they are after, and him
  { const x = L.x[1] - 0.05, z = mid - 0.2; put(box(0.06, 1.75, 5), wood, x, 2.5, z); put(box(0.04, 1.6, 4.84), paint(0xb98d55), x - 0.02, 2.5, z); [['#0a101c', '#7fb6dc', '5,000', true], ['#0a101c', '#ff7a1a', '900', false], ['#2a0f0c', '#d3261a', '12,000', false], ['#0a101c', '#4fae6a', '40', false]].forEach(([g, b, p, c], i) => { const m = put(new THREE.PlaneGeometry(0.98, 1.3), flat(poster(g, b, p, c), false), x - 0.06, 2.5 + (i % 2 ? 0.05 : -0.04), z - 1.77 + i * 1.18, -W); m.rotation.z = [0.03, -0.04, 0.02, -0.03][i]; }); }
  // the way to the cells, a number over each, an eye with a red light over the corridor
  put(box(3.2, 0.62, 0.1), navy, GX, 4.3, H.z[1] + 0.3); put(new THREE.PlaneGeometry(2.2, 0.55), new THREE.MeshBasicMaterial({ map: sign('CELLS'), transparent: true }), GX, 4.3, H.z[1] + 0.36); put(new THREE.PlaneGeometry(2.2, 0.55), new THREE.MeshBasicMaterial({ map: sign('SILENCE'), transparent: true }), GX, 4.3, H.z[1] + 0.24, Math.PI);
  const num = (t, x, z, ry) => put(new THREE.PlaneGeometry(0.9, 0.9), new THREE.MeshBasicMaterial({ map: sign(t, { w: 128, size: 120, color: '#f0b52c' }), transparent: true, polygonOffset: true, polygonOffsetFactor: -3 }), x, 4.4, z, ry); [[J.x[0] + 0.6, J.x[1]], ...J.cells].forEach(([a, b], i) => num(String(i + 1), (a + b) / 2, J.z[1] + 0.33, 0)); J.cells.forEach(([a, b], i) => num(String(i + 5), (a + b) / 2, J.north[0] - 0.33, Math.PI));
  put(new THREE.SphereGeometry(0.16, 14, 10), dark, H.x[0] + 0.5, J.h - 0.12, H.z[0] + 0.5); put(new THREE.SphereGeometry(0.035, 8, 6), red, H.x[0] + 0.6, J.h - 0.24, H.z[0] + 0.6);
  // a bench in the lobby
  put(box(0.5, 0.09, 3.4), wood, L.x[0] + 0.4, 0.5, -86.6); for (const z of [-88, -85.2]) put(box(0.4, 0.46, 0.1), steel, L.x[0] + 0.38, 0.23, z);
  // his cell: a steel bowl under the window, a basin and a mirror on the back wall, a drain, days scratched over the bed
  { const x = J.x[0] + 0.95, z = J.z[1] - 1; put(new THREE.CylinderGeometry(0.23, 0.16, 0.4, 16), chrome, x + 0.1, 0.2, z); put(new THREE.TorusGeometry(0.2, 0.045, 8, 20).rotateX(W), chrome, x + 0.1, 0.42, z); put(new THREE.CircleGeometry(0.17, 16).rotateX(-W), dark, x + 0.1, 0.41, z); put(box(0.18, 0.75, 0.5), chrome, x - 0.22, 0.4, z); }
  { const x = 82.55, z = J.z[0] + 0.02; put(box(0.5, 0.16, 0.4), chrome, x, 0.92, z + 0.2); put(new THREE.CircleGeometry(0.15, 16).rotateX(-W), dark, x, 1.006, z + 0.22); put(new THREE.CylinderGeometry(0.02, 0.02, 0.16, 8), chrome, x, 1.07, z + 0.06); put(new THREE.CylinderGeometry(0.03, 0.03, 0.8, 8), steel, x, 0.45, z + 0.1); put(box(0.44, 0.56, 0.02), steel, x, 1.78, z + 0.01); put(new THREE.PlaneGeometry(0.38, 0.5), paint(0xa9d2dc, 'mirror'), x, 1.78, z + 0.025); }
  put(new THREE.PlaneGeometry(1.5, 0.75), flat(tally()), 84.05, 2.15, J.z[0] + 0.02); put(new THREE.CircleGeometry(0.16, 16).rotateX(-W), dark, 82, 0.015, -105.2);
  mergeStatic(s, new Set([desk.g, post.g]));
  return s;
}
// the two who only look: at whoever is led past, as far as a neck turns
const NECK = 1.25;
export function stationFrame(dt, eye) {
  const k = Math.min(1, dt * 5); for (const [o, home] of [[desk, Math.PI], [post, -Math.PI / 2]]) { if (!o) continue; _a.copy(eye).sub(o.g.getWorldPosition(_b)); let y = Math.hypot(_a.x, _a.z) < 16 ? Math.atan2(_a.x, _a.z) - home : 0; y -= Math.round(y / (2 * Math.PI)) * 2 * Math.PI; o.head.rotation.y += (Math.max(-NECK, Math.min(NECK, y)) - o.head.rotation.y) * k; }
}
