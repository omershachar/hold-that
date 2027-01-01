// The police's flying car, built from code: one car for every view of it. From outside it is a car (a bonnet, doors, glass, lamps on the roof, four fans under it), and it has an inside: two of them in front behind the glass,
// a cage, and the seat in the back, where the one they caught sits. Its nose is +z, its middle 0; chaseplay.js puts it where the rules have it. SEAT: where his eye is in it, in its own frame. BELT: the height of the doors
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

export const SEAT = [0, 1.06, -0.78], BELT = 0.5;
// collapse static direct-child meshes that share a material into one draw call per material (skip: animated meshes or sub-groups)
export function mergeStatic(group, skip = new Set()) {
  const byMat = new Map();
  for (const m of group.children) if (m.isMesh && !skip.has(m)) { const list = byMat.get(m.material) || []; list.push(m); byMat.set(m.material, list); }
  for (const [mat, list] of byMat) {
    if (list.length < 2) continue;
    const geos = [];
    for (const m of list) {
      m.updateMatrix(); const g = m.geometry.index ? m.geometry.toNonIndexed() : m.geometry.clone(); g.applyMatrix4(m.matrix);
      for (const k of Object.keys(g.attributes)) if (k !== 'position' && k !== 'normal' && !(mat.map && k === 'uv')) g.deleteAttribute(k);
      geos.push(g); group.remove(m);
    }
    group.add(new THREE.Mesh(mergeGeometries(geos), mat));
  }
}
const CAR_MATS = []; let carMatUp = false, carEnv = null;
const CAR_SPEC = { paint: [0.22, 0.18], dark: [0.46, 0.22], trim: [0.32, 0.55], chrome: [0.16, 0.88], rub: [0.74, 0.04], glass: [0.08, 0.28] };
const applyCarMat = (m, k) => { const [r, mt] = carMatUp ? CAR_SPEC[k] : [1, 0]; m.roughness = r; m.metalness = mt; m.envMap = carMatUp ? carEnv : null; if (k === 'glass') m.opacity = carMatUp ? 0.34 : 0.22; };
export function setCarMatUp(on, env = carEnv) { carMatUp = !!on; carEnv = env; for (const [m, k] of CAR_MATS) applyCarMat(m, k); }
const paint = (c, k = 'paint') => { const m = new THREE.MeshStandardMaterial({ color: c, roughness: 1, metalness: 0 }); applyCarMat(m, k); CAR_MATS.push([m, k]); return m; };
const glow = c => new THREE.MeshBasicMaterial({ color: c }), box = (w, h, d) => new THREE.BoxGeometry(w, h, d);
// a side of the car cut out of a drawing of it (z, y) and drawn out to its width
function cut(points, wide) { const s = new THREE.Shape(points.map(([z, y]) => new THREE.Vector2(z, y))), g = new THREE.ExtrudeGeometry(s, { depth: wide - 0.12, bevelEnabled: true, bevelThickness: 0.06, bevelSize: 0.05, bevelSegments: 2, steps: 1 }); g.translate(0, 0, -(wide - 0.12) / 2); g.rotateY(-Math.PI / 2); return g; }
// words on it: white on nothing
export function sign(text, { w = 512, h = 128, size = 104, color = '#f2f6ff', back = null } = {}) {
  const c = document.createElement('canvas'); c.width = w; c.height = h; const x = c.getContext('2d'); if (back) { x.fillStyle = back; x.fillRect(0, 0, w, h); } x.fillStyle = color; x.textAlign = 'center'; x.textBaseline = 'middle'; x.font = `900 ${size}px "Big Shoulders Display", "Arial Narrow", Arial, sans-serif`; x.fillText(text, w / 2, h / 2 + size * 0.05, w * 0.94);
  const t = new THREE.CanvasTexture(c); t.anisotropy = 4; t.colorSpace = THREE.SRGBColorSpace; return t;
}
// one of them: seated in the car, his arms to the wheel (drives), or on his feet (stands: his boots at 0); his helmet on a neck that turns (head)
export function officer(drives, stands = false) {
  const g = new THREE.Group(), add = (geo, mat, x, y, z, to = g) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); to.add(m); return m; }, suit = paint(0x2c4270), vest = paint(0x18233a), shell = paint(0xe9eef5);
  add(new THREE.CapsuleGeometry(0.2, 0.34, 4, 12), suit, 0, 0.56, 0).scale.set(1.15, 1, 0.8); add(box(0.4, 0.42, 0.34), vest, 0, 0.56, 0);
  for (const s of [-1, 1]) { add(new THREE.SphereGeometry(0.105, 10, 8), suit, s * 0.27, 0.74, 0); if (stands) { add(new THREE.CapsuleGeometry(0.066, 0.46, 3, 8), suit, s * 0.31, 0.46, 0.02).rotation.set(-0.08, 0, s * 0.12); add(new THREE.SphereGeometry(0.07, 8, 6), vest, s * 0.34, 0.16, 0.05); add(new THREE.CapsuleGeometry(0.088, 0.62, 3, 10), suit, s * 0.12, -0.16, 0); add(box(0.15, 0.16, 0.3), vest, s * 0.12, -0.6, 0.05); continue; } const a = add(new THREE.CapsuleGeometry(0.062, 0.36, 3, 8), suit, s * (drives ? 0.22 : 0.27), 0.6, 0.2); a.rotation.set(drives ? 1.15 : 0.85, 0, s * (drives ? 0.25 : 0)); add(new THREE.SphereGeometry(0.066, 8, 6), vest, s * (drives ? 0.16 : 0.27), 0.52 + (drives ? 0 : -0.04), 0.4); }
  const head = new THREE.Group(); head.position.set(0, 0.86, 0); g.add(head); add(new THREE.CylinderGeometry(0.1, 0.12, 0.1, 12), vest, 0, -0.02, 0, head); add(new THREE.SphereGeometry(0.17, 18, 14), shell, 0, 0.16, 0, head).scale.set(0.95, 1.06, 1.05);
  add(new THREE.SphereGeometry(0.165, 16, 10, Math.PI * 0.12, Math.PI * 0.76, Math.PI * 0.32, Math.PI * 0.3), paint(0x0a101c), 0, 0.165, 0.018, head); for (const s of [-1, 1]) add(box(0.062, 0.018, 0.012), glow(0xff5a3c), s * 0.055, 0.185, 0.186, head).rotation.set(0, s * 0.3, s * 0.36); add(box(0.355, 0.035, 0.2), paint(0x1d49c8), 0, 0.27, -0.01, head);
  if (stands) { for (const [z, turn] of [[0.175, 0], [-0.175, Math.PI]]) add(new THREE.PlaneGeometry(0.3, 0.075).rotateY(turn), new THREE.MeshBasicMaterial({ map: sign('POLICE'), transparent: true, depthWrite: false }), 0, 0.64, z); }
  mergeStatic(head); mergeStatic(g, new Set([head]));
  if (stands) { const all = new THREE.Group(); all.add(...g.children.slice()); all.position.y = 0.68; g.add(all); g.scale.setScalar(1.06); }
  return { g, head };
}
export function makeCar() {
  const g = new THREE.Group(), body = new THREE.Group(), glass = new THREE.Group(), add = (geo, mat, x, y, z, to = body) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); to.add(m); return m; };
  g.add(body, glass); const white = paint(0xeef2f7, 'paint'), navy = paint(0x23407a, 'paint'), dark = paint(0x33425a, 'dark'), trim = paint(0x4d5e78, 'trim'), bars = paint(0xa9b4c2, 'chrome'), rub = paint(0x1d2636, 'rub');
  // the nose, the tail and what joins them under the doors: drawn from the side
  add(cut([[1.12, -0.32], [2.72, -0.26], [2.86, -0.02], [2.78, 0.22], [1.3, BELT], [1.12, BELT]], 2.2), white, 0, 0, 0); add(cut([[-2.78, -0.1], [-2.5, -0.32], [-1.5, -0.32], [-1.5, BELT], [-2.7, BELT + 0.02], [-2.84, 0.3]], 2.2), white, 0, 0, 0);
  add(box(2.1, 0.12, 2.7), rub, 0, -0.28, -0.18); for (const s of [-1, 1]) { add(box(0.1, 0.82, 2.74), navy, s * 1.06, 0.09, -0.18); add(box(0.07, 0.03, 2.66), white, s * 1.09, 0.34, -0.18); add(box(0.06, 0.72, 0.03), rub, s * 1.09, 0.1, -0.2); for (const z of [0.05, -1.25]) add(box(0.05, 0.045, 0.2), bars, s * 1.13, 0.24, z); }
  const word = sign('POLICE'), side = new THREE.MeshBasicMaterial({ map: word, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 }); for (const s of [-1, 1]) add(new THREE.PlaneGeometry(1.9, 0.44).rotateY(s * Math.PI / 2), side, s * 1.13, 0.06, -0.2);
  { const m = new THREE.MeshBasicMaterial({ map: sign('POLICE', { color: '#1b3f9a' }), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 }); add(new THREE.PlaneGeometry(1.3, 0.3).rotateY(Math.PI), m, 0, 0.24, -2.9).rotation.x = 0; }
  // the bumper that pushes, the lamps before and behind
  add(box(1.5, 0.3, 0.1), rub, 0, -0.06, 2.93); for (const s of [-1, 1]) { add(box(0.1, 0.5, 0.12), rub, s * 0.5, 0.02, 2.95); add(box(0.42, 0.12, 0.08), glow(0xfff6d8), s * 0.8, 0.16, 2.8); add(box(0.4, 0.12, 0.06), glow(0xff3a22), s * 0.82, 0.38, -2.86); }
  // the cabin: posts, the roof, the glass
  const post = (x, y0, z0, y1, z1, w = 0.09) => { const l = Math.hypot(y1 - y0, z1 - z0), m = add(box(w, l, w), navy, x, (y0 + y1) / 2, (z0 + z1) / 2); m.rotation.x = Math.atan2(z1 - z0, y1 - y0); return m; }, TOP = 1.62;
  for (const s of [-1, 1]) { post(s * 1, BELT - 0.05, 1.3, TOP, 0.7); post(s * 1, BELT - 0.05, 0.02, TOP, -0.02, 0.1); post(s * 1, BELT - 0.05, -1.95, TOP, -1.45, 0.14); }
  add(cut([[-1.6, TOP], [0.78, TOP], [0.62, TOP + 0.09], [-1.4, TOP + 0.1]], 2.1), white, 0, 0, 0); add(box(1.94, 0.02, 2.2), dark, 0, TOP - 0.06, -0.42);
  const pane = new THREE.MeshStandardMaterial({ color: 0x8fc6e6, transparent: true, opacity: 0.22, roughness: 1, metalness: 0, depthWrite: false, side: THREE.DoubleSide }); applyCarMat(pane, 'glass'); CAR_MATS.push([pane, 'glass']); const sheet = (w, h, x, y, z, rx, ry) => { const m = add(new THREE.PlaneGeometry(w, h), pane, x, y, z, glass); m.rotation.set(rx, ry, 0); };
  sheet(1.95, 1.25, 0, 1.06, 1.0, -0.49, 0); sheet(1.95, 1.2, 0, 1.06, -1.7, 0.42, 0); for (const s of [-1, 1]) sheet(2.6, 1.1, s * 1, 1.06, -0.4, 0, Math.PI / 2);
  // its lamps: a bar of them over the roof
  add(box(1.5, 0.05, 0.34), rub, 0, TOP + 0.14, -0.1); add(box(0.24, 0.13, 0.3), trim, 0, TOP + 0.21, -0.1); const red = add(box(0.6, 0.15, 0.3), glow(0xff2a1a), 0.44, TOP + 0.23, -0.1), blue = add(box(0.6, 0.15, 0.3), glow(0x2a6bff), -0.44, TOP + 0.23, -0.1), pads = [];
  // what it flies on: four fans, their light under them
  for (const [x, z] of [[1.12, 1.95], [-1.12, 1.95], [1.12, -1.95], [-1.12, -1.95]]) { add(new THREE.CylinderGeometry(0.56, 0.48, 0.34, 18), rub, x, -0.3, z); add(new THREE.TorusGeometry(0.55, 0.06, 6, 20).rotateX(Math.PI / 2), trim, x, -0.14, z); pads.push(add(new THREE.CylinderGeometry(0.42, 0.42, 0.06, 16), glow(0x6fe8ff), x, -0.48, z)); }
  // the inside: the dash with its screens and the wheel, the two in front, the cage, the seat behind
  add(box(1.96, 0.34, 0.4), dark, 0, BELT + 0.02, 1.02); add(box(0.5, 0.16, 0.02), glow(0x59d6ff), -0.05, BELT + 0.12, 0.81); add(box(0.3, 0.05, 0.02), glow(0xffb347), 0.62, BELT + 0.1, 0.81); add(new THREE.TorusGeometry(0.17, 0.02, 6, 18), rub, 0.46, 0.66, 0.74).rotation.x = -0.35;
  for (const s of [-1, 1]) { add(box(0.56, 0.86, 0.14), dark, s * 0.46, 0.42, 0.12).rotation.x = -0.08; add(box(0.56, 0.14, 0.5), dark, s * 0.46, 0.04, 0.4); }
  const A = officer(true), B = officer(false); A.g.position.set(0.46, 0.06, 0.36); B.g.position.set(-0.46, 0.06, 0.36); body.add(A.g, B.g);
  for (const y of [TOP - 0.1, 0.82, BELT - 0.1]) add(box(1.94, 0.04, 0.04), bars, 0, y, -0.04); for (let x = -0.9; x < 0.95; x += 0.15) add(new THREE.CylinderGeometry(0.012, 0.012, TOP - BELT + 0.1, 6), bars, x, (TOP + BELT - 0.2) / 2, -0.04); add(box(1.94, 0.72, 0.05), dark, 0, 0.1, -0.06);
  add(box(1.9, 0.24, 0.6), trim, 0, 0.02, -1.0); add(box(1.9, 0.62, 0.14), trim, 0, 0.42, -1.38).rotation.x = -0.12;
  // a lamp in the roof over each half, red and blue by turns: what flickers on the bars
  const tell = [add(box(0.5, 0.02, 0.07), glow(0xff2a1a), 0.42, TOP - 0.08, 0.35), add(box(0.5, 0.02, 0.07), glow(0x2a6bff), -0.42, TOP - 0.08, 0.35)];
  // the one in the back, as he is seen from outside: bent forward, his hands together before him
  const man = new THREE.Group(), suit = paint(0xf4efe2), blue2 = paint(0x7fb6dc); { const m = (geo, mat, x, y, z) => add(geo, mat, x, y, z, man); m(new THREE.CapsuleGeometry(0.19, 0.32, 4, 12), suit, 0, 0.5, 0).rotation.x = 0.3; m(box(0.36, 0.1, 0.33), blue2, 0, 0.52, 0.02).rotation.x = 0.3; m(new THREE.SphereGeometry(0.17, 18, 14), suit, 0, 0.98, 0.14); m(new THREE.SphereGeometry(0.165, 16, 10, Math.PI * 0.14, Math.PI * 0.72, Math.PI * 0.36, Math.PI * 0.3), paint(0x0a101c), 0, 0.97, 0.16); for (const s of [-1, 1]) { const a = m(new THREE.CapsuleGeometry(0.058, 0.4, 3, 8), suit, s * 0.17, 0.42, 0.24); a.rotation.set(1.0, 0, s * 0.45); } m(box(0.2, 0.07, 0.07), rub, 0, 0.3, 0.44); }
  mergeStatic(man); man.position.set(0, 0.04, -0.95); body.add(man);
  mergeStatic(glass); mergeStatic(body, new Set([red, blue, ...pads, ...tell, A.g, B.g, man]));
  const beam = new THREE.Mesh(new THREE.ConeGeometry(4.5, 1, 20, 1, true).translate(0, -0.5, 0), new THREE.MeshBasicMaterial({ color: 0xbfe4ff, transparent: true, opacity: 0.13, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide })); beam.position.y = -0.5; g.add(beam);
  g.visible = false; g.rotation.order = 'YXZ'; return { g, body, glass, red, blue, pads, beam, tell, man, drives: A, other: B };
}
