// The penthouse as it is drawn (src/sim/penthouse.js has its walls): oak, plaster, walnut and dark metal, the light homelight.js worked out laid on them, and the city of homeview.js outside. A piece of furniture is a function here, by its name there
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { HOME, FURNITURE, pieceBox } from '../sim/penthouse.js';
import { mulberry } from '../sim/constants.js';
import { LAMPS, lightAt } from './homelight.js';
import { buildHomeView, SKY_GLSL, VIEW } from './homeview.js';
import { canvasTex } from './sphere.js';

const [X0, X1] = HOME.x, [Z0, Z1] = HOME.z, H = HOME.h, T = LAMPS.tray, COL = { plaster: [0.78, 0.73, 0.66], ceiling: [0.82, 0.79, 0.74], metal: [0.045, 0.04, 0.037], skirt: [0.7, 0.66, 0.6], door: [0.2, 0.108, 0.058], brass: [0.75, 0.5, 0.24], couch: [0.5, 0.43, 0.35], deep: [0.4, 0.34, 0.27], rust: [0.42, 0.13, 0.055] };
const DIVIDE = 3; // (metres of glass between two posts)
/* ---- cloths, painted once: each as wide as it says, in metres ---- */
const PAINT = {
  // oak boards, 0.2 m wide and a few metres long, lying from the door to the view
  oak: [4, 4, () => canvasTex(1024, 1024, g => { const r = mulberry(71), W = 1024 / 20;
    for (let i = 0; i < 20; i++) { const a0 = r() * 1024, cuts = [0, 300 + r() * 110, 660 + r() * 90, 1024]; for (let b = 0; b < 3; b++) { const y = a0 + cuts[b], h = cuts[b + 1] - cuts[b], k = 0.9 + r() * 0.17, warm = r() * 10; for (const at of [y, y - 1024]) { g.fillStyle = `rgb(${(164 + warm) * k | 0},${(122 + warm * 0.4) * k | 0},${84 * k | 0})`; g.fillRect(i * W, at, W, h); g.fillStyle = 'rgba(38,22,12,.55)'; g.fillRect(i * W, at, W, 1.6); } }
      for (let n = 0; n < 46; n++) { const x = i * W + r() * W, a = r() * 0.13; g.strokeStyle = r() < 0.7 ? `rgba(70,42,22,${a})` : `rgba(255,226,180,${a * 0.7})`; g.lineWidth = 0.6 + r() * 1.6; g.beginPath(); g.moveTo(x, 0); g.bezierCurveTo(x + (r() - 0.5) * 7, 340, x + (r() - 0.5) * 7, 690, x, 1024); g.stroke(); }
      g.fillStyle = 'rgba(30,17,9,.6)'; g.fillRect(i * W, 0, 1.5, 1024); } })],
  // walnut battens, 0.12 m from one to the next, with a dark gap between
  walnut: [0.96, 2.4, () => canvasTex(512, 512, g => { const r = mulberry(33), W = 64; for (let i = 0; i < 8; i++) { const k = 0.85 + r() * 0.3, s = g.createLinearGradient(i * W, 0, i * W + W, 0); const c = v => `rgb(${122 * k * v | 0},${84 * k * v | 0},${60 * k * v | 0})`; s.addColorStop(0, '#0c0705'); s.addColorStop(0.2, '#0c0705'); s.addColorStop(0.24, c(1.2)); s.addColorStop(0.34, c(1)); s.addColorStop(0.9, c(0.92)); s.addColorStop(1, c(0.5)); g.fillStyle = s; g.fillRect(i * W, 0, W, 512);
      for (let n = 0; n < 16; n++) { const x = i * W + 16 + r() * 46; g.strokeStyle = `rgba(30,15,8,${r() * 0.3})`; g.lineWidth = 0.7 + r(); g.beginPath(); g.moveTo(x, 0); g.bezierCurveTo(x + 3 - r() * 6, 170, x + 3 - r() * 6, 340, x, 512); g.stroke(); } } })],
  // a thick weave
  cloth: [0.5, 0.5, () => canvasTex(256, 256, g => { const r = mulberry(5); g.fillStyle = '#e6e6e6'; g.fillRect(0, 0, 256, 256); for (let i = 0; i < 7000; i++) { const v = 200 + r() * 55 | 0, x = r() * 256, y = r() * 256; g.strokeStyle = `rgba(${v},${v},${v},.55)`; g.lineWidth = 1.4; g.beginPath(); g.arc(x, y, 1.5 + r() * 2.5, r() * 6, r() * 6 + 2); g.stroke(); } for (let i = 0; i < 2600; i++) { g.fillStyle = `rgba(70,66,60,${r() * 0.22})`; g.fillRect(r() * 256, r() * 256, 1.6, 1.6); } })],
};
/* ---- what the floor and the glass give back of the room: seen in a thin sheen, so a few plain shapes do ---- */
const num = v => v.toFixed(3), SHEEN = `${SKY_GLSL}
uniform vec3 uCouch[2];
float inside(float v, float a, float b, float s) { return smoothstep(a - s, a + s, v) * smoothstep(b + s, b - s, v); }
vec3 roomWay(vec3 p, vec3 r, float soft) { // the colour that is met from p on the way r
  vec3 t = vec3((r.x > 0.0 ? ${num(X1)} - p.x : ${num(X0)} - p.x) / r.x, (r.y > 0.0 ? ${num(H)} - p.y : -p.y) / r.y, (r.z > 0.0 ? ${num(Z1)} - p.z : ${num(Z0)} - p.z) / r.z); float k = min(t.x, min(t.y, t.z)), s = 0.02 + soft * k; vec3 q = p + r * k;
  if (uCouch[1].x > 0.0) { vec3 a = (uCouch[0] - uCouch[1] - p) / r, b = (uCouch[0] + uCouch[1] - p) / r, lo = min(a, b), hi = max(a, b); float n = max(lo.x, max(lo.y, lo.z)), f = min(hi.x, min(hi.y, hi.z)); if (n > 0.0 && n < f) return vec3(0.14, 0.1, 0.07); }
  if (k == t.y) { if (r.y < 0.0) return vec3(0.16, 0.09, 0.045); return mix(vec3(0.2, 0.155, 0.12), vec3(2.1, 1.35, 0.75), inside(q.x, ${num(T.x[0])}, ${num(T.x[1])}, s) * inside(q.z, ${num(T.z[0])}, ${num(T.z[1])}, s)); }
  bool east = k == t.x && r.x > 0.0, north = k == t.z && r.z < 0.0; if (east || north) { float u = east ? q.z - ${num(Z0)} : q.x - ${num(X0)}, post = abs(fract(u / ${num(DIVIDE)} + 0.5) - 0.5) * ${num(DIVIDE)}; return duskSky(r) * smoothstep(0.03, 0.05 + s, post) + vec3(0.02); }
  return vec3(0.34, 0.24, 0.16) * (0.75 + 0.9 * smoothstep(1.2, 3.4, q.y)) * (r.z > 0.0 && k == t.z && q.x < -3.4 ? 0.3 : 1.0); }`;

// the room for these boxes: { group, tick(camera), dispose(), cold, far }, as cityroom.js gives one
export function buildPenthouse(stars) {
  const group = new THREE.Group(), view = buildHomeView(), mats = { ...view.mats }, has = Object.keys(FURNITURE).filter(k => stars.some(s => s.part === k)), maps = []; group.add(view.group);
  const made = {}, cloth = k => made[k] || (made[k] = (() => { const t = PAINT[k][2](); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 16; maps.push(t); return t; })());
  // what stands in the room, as it shades: every box a piece is drawn of
  const shapes = has.flatMap(k => DRAWN[k].map(b => ({ ...b, piece: k, box: pieceBox(FURNITURE[k], b.at) }))), solid = shapes.map(s => s.box);
  /* a flat piece of the room, its light a small picture of its own: from the corner o along u and v, w by h metres */
  const flat = (o, u, v, w, h, { look, col = [1, 1, 1], sheen, n, step = 0.22, swap = false }) => {
    const nx = Math.max(2, Math.ceil(w / step)), ny = Math.max(2, Math.ceil(h / step)), px = new Uint16Array(nx * ny * 4), half = THREE.DataUtils.toHalfFloat, near = Math.abs(n[1]) > 0.5 && n[1] > 0 ? solid : [];
    for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) { const a = (i + 0.5) / nx * w, b = (j + 0.5) / ny * h, c = lightAt(o.map((q, k) => q + u[k] * a + v[k] * b), n, near), at = (j * nx + i) * 4; for (let k = 0; k < 3; k++) px[at + k] = half(c[k] * Math.PI); px[at + 3] = half(1); }
    const light = new THREE.DataTexture(px, nx, ny, THREE.RGBAFormat, THREE.HalfFloatType); light.minFilter = light.magFilter = THREE.LinearFilter; light.channel = 1; light.needsUpdate = true; maps.push(light);
    const mat = new THREE.MeshBasicMaterial({ color: new THREE.Color(...col), lightMap: light, ...(look && { map: cloth(look) }) }), [tw, th] = look ? PAINT[look] : [1, 1], g = new THREE.BufferGeometry(), P = (a, b) => o.map((q, k) => q + u[k] * a + v[k] * b), uv = (a, b) => swap ? [b / tw, a / th] : [a / tw, b / th];
    g.setAttribute('position', new THREE.Float32BufferAttribute([...P(0, 0), ...P(w, 0), ...P(w, h), ...P(0, h)], 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute([...n, ...n, ...n, ...n], 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute([...uv(0, 0), ...uv(w, 0), ...uv(w, h), ...uv(0, h)], 2)); g.setAttribute('uv1', new THREE.Float32BufferAttribute([0, 0, 1, 0, 1, 1, 0, 1], 2)); g.setIndex([0, 1, 2, 0, 2, 3]);
    if (sheen) { mat.customProgramCacheKey = () => 'home-floor'; mat.onBeforeCompile = p => { p.uniforms.uCouch = uCouch; p.vertexShader = p.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vAt;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvAt = (modelMatrix * vec4(position, 1.0)).xyz;');
      p.fragmentShader = p.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vAt;${SHEEN}`).replace('#include <opaque_fragment>', 'vec3 hV = normalize(vAt - cameraPosition), hR = reflect(hV, vec3(0.0, 1.0, 0.0)); outgoingLight += roomWay(vAt + vec3(0.0, 0.002, 0.0), hR, 0.07) * (0.03 + 0.5 * pow(1.0 - max(0.0, -hV.y), 4.0)) * (0.75 + 0.5 * diffuseColor.g);\n#include <opaque_fragment>'); }; }
    mats['flat' + group.children.length] = mat; const m = new THREE.Mesh(g, mat); group.add(m); return m; };
  const cb = FURNITURE.couch && has.includes('couch') ? pieceBox(FURNITURE.couch, [0, 0.42, 0.5, 3.06, 0.84, 0.98]) : null, uCouch = { value: cb ? [new THREE.Vector3(...cb.slice(0, 3)), new THREE.Vector3(...cb.slice(3)).multiplyScalar(0.5)] : [new THREE.Vector3(), new THREE.Vector3()] };
  const W = X1 - X0, D = Z1 - Z0, panel = -3.4 - X0;
  flat([X0, 0, Z1], [1, 0, 0], [0, 0, -1], W, D, { look: 'oak', n: [0, 1, 0], sheen: true, step: 0.16 });
  flat([X0, 0, Z1], [0, 0, -1], [0, H, 0].map(v => v / H), D, H, { col: COL.plaster, n: [1, 0, 0] });
  flat([X1, 0, Z1], [-1, 0, 0], [0, 1, 0], W - panel, H, { col: COL.plaster, n: [0, 0, -1] }); flat([X0 + panel, 0, Z1 - 0.03], [-1, 0, 0], [0, 1, 0], panel, H, { look: 'walnut', n: [0, 0, -1] });
  // the ceiling, with a hole in it, and in the hole a recess lit from its edges
  const ceil = (ax, bx, az, bz) => flat([ax, H, az], [1, 0, 0], [0, 0, 1], bx - ax, bz - az, { col: COL.ceiling, n: [0, -1, 0], step: 0.35 }); ceil(X0, X1, Z0, T.z[0]); ceil(X0, X1, T.z[1], Z1); ceil(X0, T.x[0], ...T.z); ceil(T.x[1], X1, ...T.z);
  mats.tray = new THREE.MeshBasicMaterial({ vertexColors: true }); { const g = new THREE.PlaneGeometry(T.x[1] - T.x[0], T.z[1] - T.z[0], 54, 37).rotateX(Math.PI / 2), p = g.attributes.position, c = []; const hx = (T.x[1] - T.x[0]) / 2, hz = (T.z[1] - T.z[0]) / 2; for (let i = 0; i < p.count; i++) { const e = Math.min(hx - Math.abs(p.getX(i)), hz - Math.abs(p.getZ(i))), k = 0.42 + 1.5 * Math.exp(-e / 0.5); c.push(...LAMPS.warm.map((v, n) => (v * 0.75 + 0.25 * [1, 0.9, 0.8][n]) * k)); } g.setAttribute('color', new THREE.Float32BufferAttribute(c, 3)); const m = new THREE.Mesh(g, mats.tray); m.position.set((T.x[0] + T.x[1]) / 2, H + T.up, (T.z[0] + T.z[1]) / 2); group.add(m); }
  /* boxes with soft edges, the light on every corner of them: [x, y, z, sx, sy, sz] */
  const heap = {}, put = (look, box, col, { r = 0, cut = 0.5, self = -1, glow = 0 } = {}) => {
    const [x, y, z, sx, sy, sz] = box, g = r ? new RoundedBoxGeometry(sx, sy, sz, 4, Math.min(r, sx / 2.01, sy / 2.01, sz / 2.01)) : new THREE.BoxGeometry(sx, sy, sz, Math.ceil(sx / cut), Math.ceil(sy / cut), Math.ceil(sz / cut)).toNonIndexed(); g.translate(x, y, z);
    const p = g.attributes.position, n = g.attributes.normal, c = [], uv = [], t = look ? PAINT[look][0] : 1, kept = new Map();
    for (let i = 0; i < p.count; i++) { const P = [p.getX(i), p.getY(i), p.getZ(i)], N = [n.getX(i), n.getY(i), n.getZ(i)], key = P.concat(N).map(v => v.toFixed(2)).join(); let l = kept.get(key); if (!l) kept.set(key, l = glow ? [glow, glow, glow] : lightAt(P, N, solid, self)); c.push(...l.map((v, k) => v * col[k])); const a = N.map(Math.abs); uv.push(...(a[1] >= a[0] && a[1] >= a[2] ? [P[0] / t, P[2] / t] : a[0] > a[2] ? [P[2] / t, P[1] / t] : [P[0] / t, P[1] / t])); }
    g.setAttribute('color', new THREE.Float32BufferAttribute(c, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); (heap[look || ''] || (heap[look || ''] = [])).push(g); };
  const bar = (ax, bx, ay, by, az, bz, col, o) => put(null, [(ax + bx) / 2, (ay + by) / 2, (az + bz) / 2, bx - ax, by - ay, bz - az], col, o);
  for (const [a, b, c, d] of [[T.x[0], T.x[1], T.z[0] - 0.02, T.z[0]], [T.x[0], T.x[1], T.z[1], T.z[1] + 0.02], [T.x[0] - 0.02, T.x[0], ...T.z], [T.x[1], T.x[1] + 0.02, ...T.z]]) bar(a, b, H, H + T.up, c, d, COL.ceiling.map((v, i) => v * LAMPS.warm[i]), { glow: 0.75 });
  // the glass: posts, a sill and a head of dark metal
  for (let x = X0; x < X1 - 0.5; x += DIVIDE) bar(x + (x === X0 ? 0 : -0.03), x + 0.03, 0, H, Z0 - 0.12, Z0 + 0.03, COL.metal); for (let z = Z1 - DIVIDE; z > Z0 + 0.5; z -= DIVIDE) bar(X1 - 0.03, X1 + 0.12, 0, H, z - 0.03, z + 0.03, COL.metal); bar(X1 - 0.05, X1 + 0.12, 0, H, Z0 - 0.12, Z0 + 0.05, COL.metal); bar(X1 - 0.03, X1 + 0.12, 0, H, Z1 - 0.05, Z1, COL.metal);
  for (const [a, b] of [[0, 0.07], [H - 0.1, H]]) { bar(X0, X1, a, b, Z0 - 0.12, Z0 + 0.04, COL.metal); bar(X1 - 0.04, X1 + 0.12, a, b, Z0, Z1, COL.metal); }
  // the walls' foot, and the strips of light along their tops
  bar(X0, X0 + 0.018, 0, 0.09, Z0, Z1, COL.skirt); bar(X0 + panel, X1, 0, 0.09, Z1 - 0.018, Z1, COL.skirt); bar(X0, X0 + 0.05, H - 0.035, H, Z0, Z1, LAMPS.warm, { glow: 2.6 }); bar(X0, X1, H - 0.035, H, Z1 - 0.07, Z1, LAMPS.warm, { glow: 2.6 });
  for (const [x, z] of LAMPS.spots) { const ring = new THREE.CylinderGeometry(0.055, 0.055, 0.012, 24).toNonIndexed(), lamp = new THREE.CylinderGeometry(0.038, 0.038, 0.014, 20).toNonIndexed(); for (const [g, c] of [[ring, COL.metal], [lamp, LAMPS.warm.map(v => v * 4)]]) { g.translate(x, H - 0.004, z); g.setAttribute('color', new THREE.Float32BufferAttribute(Array.from({ length: g.attributes.position.count }, () => c).flat(), 3)); (heap[''] || (heap[''] = [])).push(g); } }
  // the front door: shut. A flat leaf in the battens with a dark line round it, and a long handle
  { const { x, w, h } = HOME.door, z = Z1 - 0.03; bar(x - w / 2 - 0.05, x + w / 2 + 0.05, 0, h + 0.05, z - 0.02, z, COL.metal); bar(x - w / 2, x + w / 2, 0.012, h, z - 0.05, z - 0.02, COL.door, { cut: 0.25 }); put(null, [x - w / 2 + 0.11, 1.1, z - 0.1, 0.024, 0.9, 0.024], COL.brass, { r: 0.011 }); for (const k of [-0.36, 0.36]) bar(x - w / 2 + 0.1, x - w / 2 + 0.12, 1.1 + k - 0.01, 1.1 + k + 0.01, z - 0.1, z - 0.05, COL.brass); }
  shapes.forEach((s, i) => put(s.look === undefined ? 'cloth' : s.look, s.box, COL[s.col], { r: s.r || 0, cut: 0.15, self: i }));
  for (const k in heap) { const mat = mats['heap' + k] = new THREE.MeshBasicMaterial({ vertexColors: true, ...(k && { map: cloth(k) }) }), all = heap[k].map(g => { const q = g.index ? g.toNonIndexed() : g; for (const a of Object.keys(q.attributes)) if (!['position', 'color', 'uv'].includes(a)) q.deleteAttribute(a); return q; }); group.add(new THREE.Mesh(mergeGeometries(all), mat)); }
  // the glass itself: nothing but the room in it, faint
  mats.glass = new THREE.ShaderMaterial({ uniforms: { uCouch }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, vertexShader: 'varying vec3 vAt, vFace; void main() { vAt = (modelMatrix * vec4(position, 1.0)).xyz; vFace = normal; gl_Position = projectionMatrix * viewMatrix * vec4(vAt, 1.0); }',
    fragmentShader: `varying vec3 vAt, vFace;${SHEEN}\nvoid main() { vec3 v = normalize(vAt - cameraPosition); float c = max(0.0, -dot(v, vFace)); vec3 r = reflect(v, vFace); gl_FragColor = vec4(roomWay(vAt + vFace * 0.01, r, 0.004) * (0.045 + 0.5 * pow(1.0 - c, 5.0)), 1.0);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}` });
  for (const [o, n, w] of [[[(X0 + X1) / 2, H / 2, Z0 - 0.02], 0, W], [[X1 + 0.02, H / 2, (Z0 + Z1) / 2], -Math.PI / 2, D]]) { const g = new THREE.PlaneGeometry(w, H).rotateY(n).translate(...o), m = new THREE.Mesh(g, mats.glass); m.renderOrder = 12; group.add(m); }
  return { group, rim: null, air: null, vines: null, far: VIEW.far, cold: [], tick: () => view.tick(performance.now() / 1000), dispose: () => { group.traverse(o => { if (o.geometry) o.geometry.dispose(); }); for (const t of maps) t.dispose(); for (const m of Object.values(mats)) m.dispose(); } };
}
/* ---- the furniture as it is drawn: [side, up, ahead, wide, high, deep] from the middle of its back, as its boxes in the rules are; r: how round its edges are ---- */
const DRAWN = {
  couch: [
    { at: [0, 0.2, 0.5, 2.84, 0.2, 0.9], col: 'deep', r: 0.05 }, { at: [0, 0.47, 0.11, 2.84, 0.62, 0.22], col: 'deep', r: 0.09 },
    ...[-0.86, 0, 0.86].map(x => ({ at: [x, 0.37, 0.6, 0.85, 0.2, 0.76], col: 'couch', r: 0.075 })), ...[-0.86, 0, 0.86].map(x => ({ at: [x, 0.64, 0.29, 0.84, 0.46, 0.22], col: 'couch', r: 0.1 })),
    ...[-1, 1].map(k => ({ at: [k * 1.41, 0.36, 0.5, 0.24, 0.52, 0.98], col: 'deep', r: 0.09 })),
    { at: [1.06, 0.66, 0.47, 0.46, 0.4, 0.15], col: 'rust', r: 0.07 },
    ...[-1, 1].flatMap(k => [0.12, 0.88].map(z => ({ at: [k * 1.4, 0.05, z, 0.05, 0.1, 0.05], col: 'metal', look: null }))),
  ],
};
