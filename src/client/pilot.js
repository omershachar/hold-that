/* The pilots of a room with gravity, as shapes: our own design, built from code like the giants (giantfig.js). A lean figure in a fitted charcoal flight suit with panel seams: a helmet with a dark glass visor over a neck guard,
   a harness of leather straps over the chest and down the back, a belt, a gas canister on the back with a window that shows what is left in it, a rope launcher on each hip,
   gloves and boots of leather, and the army's colour where it reads from far off: the shoulders, a sash across the chest, the band round the canister, the stripe on the helmet
   and a long scarf from the neck that hangs at rest and streams and flutters behind at speed.
   Every part is a shape for one of the instanced meshes render.js already draws a soldier with (head, visor, torso, the limbs, gloves, fingers, boots), so a pilot costs the
   same draw calls as a suit: the harness, canister, launchers, sash and scarf are all in the torso's one shape. The scarf is bent and the window filled in the torso's shader,
   from two numbers per soldier render.js writes each frame (iWind, iFx). No DOM and no WebGL here, so node --test can build the shapes and count their triangles (test/pilot.test.mjs) */
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

// colours: the suit is a dark olive charcoal (it reads against the pale haze); the army's colour, from the instance, is only trim: shoulders, sash, canister band, helmet stripe, guard stripes, scarf
const lin = hex => { const c = new THREE.Color(hex); return [c.r, c.g, c.b]; }; // (a vertex colour is linear, as a THREE.Color holds it)
export const SUIT = new THREE.Color(0x3d433e), LEATHER = lin(0x4a3424), GLOVE = lin(0x5e4330), BOOT = lin(0x2e241c), METAL = lin(0xc3c9cf), GUNMETAL = lin(0x34393f);
const CLOTH = [SUIT.r, SUIT.g, SUIT.b], SEAM = CLOTH.map(c => c * 0.55), HELM = lin(0x2e3439), GLASS = lin(0x0a0f13), GLINT = lin(0x9fb2c0);
// where things are on the body (its frame: X right, Y head, Z chest; metres, at scale 1): a rope launcher's muzzle on each hip (index as the arms: 0 is the left, at -X), the canister's nozzle
export const PILOT = { launch: [new THREE.Vector3(-0.215, 0.0, 0.1), new THREE.Vector3(0.215, 0.0, 0.1)], nozzle: new THREE.Vector3(0, 0.08, -0.2), knot: [0.11, 0.6, -0.1], scarf: 1.0, streakFrom: 30 };

// a shape swept along y through rings: each ring { y, rx, rz, c (colour), a (accent 0..1), g (window height or -1) }, `sides` round it from the front (+z), centred on cx, cz.
// A ring of zero radius closes an end. Every shape carries the same attributes, so they merge: colour, accent, the scarf's place along it (aTail) and the window (aGauge)
function sweep(rings, sides, cx = 0, cz = 0, a0 = 0, a1 = Math.PI * 2) {
  const closed = a1 - a0 > 6.28, n = closed ? sides : sides + 1, P = [], C = [], A = [], G = [], I = [];
  for (const r of rings) for (let j = 0; j < n; j++) { const a = a0 + (a1 - a0) * j / sides; P.push(cx + r.rx * Math.sin(a), r.y, cz + r.rz * Math.cos(a)); C.push(...r.c); A.push(r.a || 0); G.push(r.g ?? -1); }
  for (let i = 0; i + 1 < rings.length; i++) for (let j = 0; j < sides; j++) { const a = i * n + j, b = i * n + (j + 1) % n, c = a + n, d = b + n; I.push(a, b, d, a, d, c); }
  return finish(P, C, A, G, I);
}
function finish(P, C, A, G, I, T = null) {
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3));
  g.setAttribute('aAcc', new THREE.Float32BufferAttribute(A, 1)); g.setAttribute('aGauge', new THREE.Float32BufferAttribute(G, 1)); g.setAttribute('aTail', new THREE.Float32BufferAttribute(T || A.map(() => 0), 1));
  g.setIndex(I); g.computeVertexNormals(); return g;
}
const smooth = (prof, y) => { for (let i = 1; i < prof.length; i++) if (y <= prof[i][0]) { const [y0, ...a] = prof[i - 1], [y1, ...b] = prof[i], u = (y - y0) / (y1 - y0), e = u * u * (3 - 2 * u); return a.map((v, k) => v + (b[k] - v) * e); } return prof[prof.length - 1].slice(1); };
// the torso's outline: y, half width, half depth. Hips, a narrow waist, a chest, the shoulders, the neck
const BODY = [[-0.09, 0.0, 0.0], [-0.085, 0.12, 0.09], [-0.06, 0.175, 0.12], [0.02, 0.19, 0.13], [0.13, 0.165, 0.115], [0.3, 0.215, 0.135], [0.44, 0.245, 0.14], [0.53, 0.2, 0.12], [0.59, 0.085, 0.075], [0.7, 0.06, 0.055]];
const bodyAt = y => smooth(BODY, y);
// a point on the torso's surface, front (side 1) or back (-1), `lift` out of it, and the way out there
function onBody(x, y, side, lift, out, n) { const [rx, rz] = bodyAt(y), u = Math.min(0.98, Math.abs(x) / rx), z = side * rz * Math.sqrt(1 - u * u);
  n.set(x / (rx * rx), 0, z / (rz * rz)).normalize(); return out.set(x, y, z).addScaledVector(n, lift); }
// a strap laid on the body along a path of [x, y] points (front or back): a ribbon `w` wide, a few millimetres proud of the suit
function strap(path, side, w, c, a = 0, lift = 0.008) {
  const P = [], C = [], A = [], G = [], I = [], p = new THREE.Vector3(), n = new THREE.Vector3(), q = new THREE.Vector3(), t = new THREE.Vector3(), s = new THREE.Vector3();
  path.forEach(([x, y], i) => { const [x2, y2] = path[Math.min(i + 1, path.length - 1)], [x1, y1] = path[Math.max(i - 1, 0)]; onBody(x, y, side, lift, p, n); onBody(x2, y2, side, lift, q, s); onBody(x1, y1, side, lift, t, s);
    q.sub(t).normalize(); s.crossVectors(q, n).normalize().multiplyScalar(w / 2); P.push(p.x - s.x, p.y - s.y, p.z - s.z, p.x + s.x, p.y + s.y, p.z + s.z); C.push(...c, ...c); A.push(a, a); G.push(-1, -1); });
  for (let i = 0; i + 1 < path.length; i++) { const k = i * 2; if (side > 0) I.push(k, k + 1, k + 2, k + 1, k + 3, k + 2); else I.push(k, k + 2, k + 1, k + 1, k + 2, k + 3); }
  return finish(P, C, A, G, I);
}
const line = (a, b, n) => Array.from({ length: n + 1 }, (_, i) => [a[0] + (b[0] - a[0]) * i / n, a[1] + (b[1] - a[1]) * i / n]);
// a band right round the torso at height y, h tall, standing `lift` out of it
const band = (y, h, c, a, sides, lift = 0.012) => sweep([y - h / 2, y + h / 2].map(yy => { const [rx, rz] = bodyAt(yy); return { y: yy, rx: rx + lift, rz: rz + lift, c, a }; }), sides);
// a tube along z (a launcher, a buckle pin): built along y and turned
const tube = (r, len, c, sides, at) => { const g = sweep([{ y: -len / 2, rx: 0, rz: 0, c }, { y: -len / 2, rx: r, rz: r, c }, { y: len / 2, rx: r, rz: r, c }, { y: len / 2, rx: r * 0.7, rz: r * 0.7, c: [0.08, 0.08, 0.09] }, { y: len / 2 - 0.01, rx: 0, rz: 0, c: [0.05, 0.05, 0.05] }], sides); g.rotateX(Math.PI / 2); g.translate(...at); return g; };
// a ball stretched to rx, ry, rz at a point; `top`: only the upper half (a shoulder's cap)
const ball = (rx, ry, rz, at, c, a, sides, rows, top = false) => { const R = top ? [{ y: at[1], rx: 0, rz: 0, c, a }] : [];
  for (let i = 0; i <= rows; i++) { const th = (top ? Math.PI / 2 : Math.PI) * (1 - i / rows); R.push({ y: at[1] + Math.cos(th) * ry, rx: Math.sin(th) * rx, rz: Math.sin(th) * rz, c, a }); }
  return sweep(R, sides, at[0], at[2]); };

// the scarf: a strip of rows, two faces (the shader bends it; here it only has to exist). x across it, aTail along it from the knot (0) to its end (1)
function scarfGeo(rows) { const P = [], C = [], A = [], G = [], T = [], I = [], c = [0.12, 0.12, 0.12], [kx, ky, kz] = PILOT.knot;
  for (const f of [1, -1]) { const o = P.length / 3; for (let i = 0; i <= rows; i++) { const t = i / rows; for (const u of [-1, 1]) { P.push(kx + u * 0.11, ky - t * 0.1, kz + f * 0.001); C.push(...c); A.push(0.82); G.push(-1); T.push(0.002 + t); } }
    for (let i = 0; i < rows; i++) { const k = o + i * 2; if (f > 0) I.push(k, k + 1, k + 2, k + 1, k + 3, k + 2); else I.push(k, k + 2, k + 1, k + 1, k + 2, k + 3); } }
  return finish(P, C, A, G, I, T); }

// the torso: everything a pilot wears on its body, in one shape. lo: fewer triangles (the Low setting)
function torsoGeo(lo) {
  const S = lo ? 12 : 22, rows = lo ? 9 : 20, R = [];
  for (let i = 0; i <= rows; i++) { const y = -0.09 + 0.79 * i / rows, [rx, rz] = bodyAt(y); R.push({ y, rx, rz, c: Math.abs(y - 0.13) < 0.012 ? SEAM : CLOTH }); }
  const parts = [sweep(R, S)];
  // the suit's panels: seams down the front and the back, and a yoke across the chest
  for (const x of [-0.125, 0.125]) parts.push(strap(line([x * 0.9, 0.47], [x * 1.05, 0.07], lo ? 3 : 6), 1, 0.009, SEAM, 0, 0.004), strap(line([x * 1.2, 0.5], [x * 1.1, 0.07], lo ? 3 : 6), -1, 0.009, SEAM, 0, 0.004));
  parts.push(strap(line([-0.2, 0.43], [0.2, 0.43], lo ? 4 : 8), 1, 0.009, SEAM, 0, 0.004));
  // the neck: plain cloth, up into the helmet, whose own guard (pilotParts) turns over it
  parts.push(sweep([{ y: 0.59, rx: 0.085, rz: 0.08, c: SEAM }, { y: 0.67, rx: 0.088, rz: 0.084, c: CLOTH }, { y: 0.74, rx: 0.085, rz: 0.08, c: CLOTH }], S, 0, -0.008));
  // the harness: two straps from the shoulders down the front to the belt and down the back to it, a strap across the chest, the belt with its buckle, a loop round each thigh's top
  const L = lo ? 5 : 9;
  for (const x of [-0.105, 0.105]) { parts.push(strap(line([x * 0.85, 0.56], [x * 1.15, 0.06], L), 1, 0.038, LEATHER), strap(line([x * 0.85, 0.56], [x * 0.95, 0.06], L), -1, 0.038, LEATHER)); }
  parts.push(strap(line([-0.15, 0.33], [0.15, 0.33], lo ? 3 : 6), 1, 0.032, LEATHER, 0, 0.014));
  parts.push(band(0.04, 0.05, LEATHER, 0, S), ball(0.03, 0.026, 0.012, [0, 0.04, bodyAt(0.04)[1] + 0.02], METAL, 0, 6, 3));
  // the sash: the army's colour, from the left shoulder across the chest to the right hip, and on across the back
  parts.push(strap(line([-0.19, 0.5], [0.17, 0.0], L + 1), 1, 0.085, CLOTH, 1, 0.011), strap(line([-0.19, 0.5], [0.17, 0.0], L + 1), -1, 0.085, CLOTH, 1, 0.011));
  // the shoulders: caps in the army's colour, and a collar the scarf is wound round
  for (const s of [-1, 1]) parts.push(ball(0.105, 0.085, 0.11, [s * 0.255, 0.47, 0], CLOTH, 1, lo ? 8 : 12, lo ? 3 : 5, true));
  parts.push(sweep([{ y: 0.55, rx: 0.1, rz: 0.088, c: CLOTH, a: 0.82 }, { y: 0.585, rx: 0.115, rz: 0.1, c: CLOTH, a: 0.82 }, { y: 0.63, rx: 0.085, rz: 0.075, c: CLOTH, a: 0.82 }], S));
  // the canister on the back: metal, rounded at both ends, held by two straps, a band of the army's colour, a window up its back that is lit as high as the gas left, and a nozzle under it
  const cr = 0.075, cz = -0.205, cy0 = 0.12, cy1 = 0.48, cs = lo ? 10 : 16, cap = lo ? 2 : 4, CR = [];
  for (let i = 0; i <= cap; i++) { const th = Math.PI / 2 * i / cap; CR.push({ y: cy0 - Math.cos(th) * 0.04, rx: Math.sin(th) * cr, rz: Math.sin(th) * cr, c: METAL }); }
  for (const [y, c, a] of [[0.2, METAL], [0.2, LEATHER], [0.23, LEATHER], [0.23, METAL], [0.37, METAL], [0.37, CLOTH, 1], [0.41, CLOTH, 1], [0.41, METAL]]) CR.push({ y, rx: cr + (c === METAL ? 0 : 0.005), rz: cr + (c === METAL ? 0 : 0.005), c, a });
  for (let i = cap; i >= 0; i--) { const th = Math.PI / 2 * i / cap; CR.push({ y: cy1 + Math.cos(th) * 0.04, rx: Math.sin(th) * cr, rz: Math.sin(th) * cr, c: METAL }); }
  parts.push(sweep(CR, cs, 0, cz));
  { const P = [], C = [], A = [], G = [], I = [], w = 0.022, gy0 = 0.15, gy1 = 0.45, n = 4; for (let i = 0; i <= n; i++) { const y = gy0 + (gy1 - gy0) * i / n; for (const u of [-1, 1]) { const a = u * w / cr; P.push(Math.sin(a) * (cr + 0.004), y, cz - Math.cos(a) * (cr + 0.004)); C.push(0, 0, 0); A.push(0); G.push(i / n); } }
    for (let i = 0; i < n; i++) { const k = i * 2; I.push(k, k + 2, k + 1, k + 1, k + 2, k + 3); } parts.push(finish(P, C, A, G, I)); }
  parts.push(sweep([{ y: cy0 - 0.04, rx: 0.022, rz: 0.022, c: GUNMETAL }, { y: PILOT.nozzle.y, rx: 0.018, rz: 0.018, c: GUNMETAL }, { y: PILOT.nozzle.y - 0.005, rx: 0, rz: 0, c: [0.05, 0.05, 0.05] }], 6, 0, cz));
  // the rope launchers: a short barrel on each hip, along the front, its muzzle where the rope leaves from, on a holster plate
  for (const s of [0, 1]) { const m = PILOT.launch[s]; parts.push(tube(0.034, 0.17, GUNMETAL, lo ? 8 : 12, [m.x, m.y, m.z - 0.085]), sweep([{ y: -0.05, rx: 0.02, rz: 0.06, c: LEATHER }, { y: 0.07, rx: 0.02, rz: 0.06, c: LEATHER }], 4, m.x * 0.9, -0.0)); }
  parts.push(scarfGeo(lo ? 6 : 12));
  return mergeGeometries(parts);
}

// a limb: a smooth taper along y from -0.5 (the joint it hangs from) to +0.5, as the unit capsule it replaces (as wide as it was), with bands drawn on it: [from, to, colour, how far proud]
function limbGeo(prof, bands, lo) {
  const S = lo ? 8 : 12, rows = lo ? 8 : 14, R = [], at = y => { let [r] = smooth(prof, y), c = CLOTH, a = 0; for (const [p, q, col, up, acc] of bands) if (y >= p - 1e-6 && y <= q + 1e-6) { r += up; c = col; a = acc || 0; } return { y, rx: r, rz: r, c, a }; };
  for (let i = 0; i <= rows; i++) R.push(at(-0.5 + i / rows));
  for (const [p, q] of bands) for (const yy of [p, q]) if (!R.some(r => Math.abs(r.y - yy) < 0.015)) R.push(at(yy));
  R.sort((p, q) => p.y - q.y); return sweep(R, S); // (the band's own colours: the instance's is the army's, for the stripes, or a hurt limb's bruise all over)
}
const MUSCLE = [[-0.5, 0], [-0.48, 0.17], [-0.4, 0.22], [-0.3, 0.31], [-0.1, 0.32], [0.25, 0.27], [0.4, 0.22], [0.47, 0.15], [0.5, 0]]; // slim, fullest near the joint it hangs from, narrow at both joints
const CALF = [[-0.5, 0], [-0.48, 0.18], [-0.38, 0.24], [-0.2, 0.32], [0.0, 0.33], [0.3, 0.25], [0.45, 0.19], [0.5, 0]];
// a glove: a mitt from the cuff at the wrist (-0.5) to the knuckles; fingers a flat rounded slab; a boot from the heel to the toe, a dark sole at the toe's end
const GLOVE_P = [[-0.5, 0], [-0.47, 0.42], [-0.3, 0.44], [-0.25, 0.4], [0.1, 0.45], [0.38, 0.4], [0.5, 0]];
const FING_P = [[-0.5, 0], [-0.45, 0.4], [0.3, 0.42], [0.47, 0.25], [0.5, 0]];
const BOOT_P = [[-0.5, 0], [-0.45, 0.44], [-0.2, 0.47], [0.2, 0.45], [0.42, 0.38], [0.5, 0]];
const shade = (geo, f) => { const c = geo.attributes.color; for (let i = 0; i < c.count; i++) { const y = geo.attributes.position.getY(i), k = f(y); c.setXYZ(i, k[0], k[1], k[2]); } return geo; };
// the shapes of every part, by kind (a limb's serves both sides); render.js gives each mesh its own copy carrying that mesh's per-soldier attributes (iWind, iFx)
export function pilotParts(lo) {
  const torso = torsoGeo(lo), S = lo ? 8 : 12;
  // the helmet: a smooth shell a little long to the back, a stripe of the army's colour over the crown, a darker rim at the neck
  const shell = sweep(Array.from({ length: (lo ? 7 : 12) + 1 }, (_, i) => { const n = lo ? 7 : 12, th = Math.PI * i / n, y = -Math.cos(th) * 0.5; return { y, rx: Math.sin(th) * 0.5, rz: Math.sin(th) * 0.52, c: y < -0.3 ? SEAM : HELM }; }), lo ? 12 : 18, 0, -0.02);
  { const p = shell.attributes.position, a = shell.attributes.aAcc; for (let i = 0; i < p.count; i++) if (Math.abs(p.getX(i)) < 0.09 && p.getY(i) > 0.12 && p.getZ(i) < 0.42) a.setX(i, 1); }
  // the neck guard under its rim, flared at the back: the helmet's own, so it turns with the head, and closed under the chin
  const head = mergeGeometries([shell, sweep([{ y: -0.52, rx: 0, rz: 0, c: SEAM }, { y: -0.54, rx: 0.33, rz: 0.31, c: SEAM }, { y: -0.36, rx: 0.44, rz: 0.43, c: CLOTH }, { y: -0.14, rx: 0.51, rz: 0.52, c: CLOTH }], S, 0, -0.045)]);
  // the visor: a curved shield of dark glass across the face, with a glint along its upper left (render.js draws it glossy)
  const visor = sweep([[-0.5, 0.42], [-0.2, 0.5], [0.08, 0.52], [0.13, 0.52], [0.3, 0.5], [0.36, 0.49], [0.5, 0.42]].map(([y, r]) => ({ y, rx: r, rz: r * 1.06, c: GLASS })), lo ? 8 : 14, 0, -0.03, -1.15, 1.15);
  { const p = visor.attributes.position, c = visor.attributes.color; for (let i = 0; i < p.count; i++) { const y = p.getY(i), x = p.getX(i); if (y > 0.1 && y < 0.34 && x < -0.04 && x > -0.4) c.setXYZ(i, ...GLINT); } }
  const limb = (bands, prof = MUSCLE) => limbGeo(prof, bands, lo);
  const parts = { torso, head, visor,
    // the arms: a dark ring at the elbow; the forearm in a hard guard with a stripe of the army's colour and the elbow capped. The legs: a thigh strap, a round knee guard, a shin guard striped like the forearm's
    upper: limb([[-0.06, 0.0, SEAM, 0.0], [0.4, 0.5, SEAM, 0.0]]), fore: limb([[-0.5, -0.36, GUNMETAL, 0.08], [-0.22, 0.3, GUNMETAL, 0.06], [-0.02, 0.06, GUNMETAL, 0.065, 1], [0.38, 0.5, LEATHER, 0.03]]),
    thigh: limb([[-0.36, -0.27, LEATHER, 0.03], [0.4, 0.5, SEAM, 0.0]]), shin: limb([[-0.5, -0.32, GUNMETAL, 0.1], [-0.22, 0.32, GUNMETAL, 0.06], [-0.04, 0.04, GUNMETAL, 0.065, 1]], CALF),
    hand: shade(sweep(GLOVE_P.map(([y, r]) => ({ y, rx: r, rz: r, c: GLOVE })), S), y => y < -0.25 ? LEATHER : GLOVE),
    fing: shade(sweep(FING_P.map(([y, r]) => ({ y, rx: r, rz: r, c: GLOVE })), lo ? 6 : 8), () => GLOVE),
    boot: shade(sweep(BOOT_P.map(([y, r]) => ({ y, rx: r, rz: r, c: BOOT })), S), y => y > 0.3 ? [0.07, 0.06, 0.05] : y < -0.32 ? LEATHER : BOOT) };
  return parts;
}
export const triangles = g => (g.index ? g.index.count : g.attributes.position.count) / 3;

// the two materials: plain (vertex colours times the instance's, as any instanced part), and the accent one (the torso and the helmet): a vertex's colour goes to the
// instance's (the army's) as far as its accent says; a hurt part (iFx.y) is the instance's colour all over; the scarf is bent by iWind; the window lit up to iFx.x
export function pilotMaterials() {
  const plain = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.78, metalness: 0.08 }), glass = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.12, metalness: 0.55 });
  const accent = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.7, metalness: 0.12 }), uTime = { value: 0 };
  accent.onBeforeCompile = sh => { sh.uniforms.uTime = uTime;
    sh.vertexShader = sh.vertexShader.replace('#include <common>', `#include <common>
uniform float uTime; attribute float aAcc; attribute float aTail; attribute float aGauge; attribute vec4 iWind; attribute vec3 iFx; varying float vGauge; varying float vGas; varying vec3 vGlow;
vec3 scarfAt(vec3 p, float t, inout vec3 n) {
  vec3 K = vec3(${PILOT.knot.map(v => v.toFixed(3)).join(', ')}), D = normalize(iWind.xyz + vec3(0.0, -0.0001, 0.0)), R = normalize(vec3(0.0, -1.0, -0.6));
  float w = iWind.w, ph = iFx.z; vec3 d = normalize(mix(R, D, smoothstep(0.0, 0.75, t)));
  d.z = min(d.z, -0.35); d = normalize(d);
  vec3 W = vec3(1.0, 0.0, 0.0) - d * d.x; W = dot(W, W) > 1e-4 ? normalize(W) : vec3(0.0, 0.0, 1.0); vec3 N = normalize(cross(W, d));
  float tw = sin(t * 5.0 - uTime * (3.0 + 11.0 * w) + ph * 1.7) * (0.15 + 0.7 * w) * t; vec3 Wt = W * cos(tw) + N * sin(tw), Nt = normalize(cross(Wt, d));
  float wave = sin(t * 7.5 - uTime * (4.0 + 17.0 * w) + ph) * (0.015 + 0.12 * w) * t;
  n = Nt * (n.z >= 0.0 ? -1.0 : 1.0);
  return K + d * (${PILOT.scarf.toFixed(2)} * t) + Nt * wave + Wt * ((p.x - K.x) * (1.0 - 0.3 * t));
}`).replace('#include <beginnormal_vertex>', `#include <beginnormal_vertex>
  vec3 scarfP = position; if (aTail > 0.0) scarfP = scarfAt(position, aTail - 0.002, objectNormal);`)
      .replace('#include <begin_vertex>', 'vec3 transformed = scarfP;')
      .replace('#include <color_vertex>', `#include <color_vertex>
  vColor = mix(mix(color, instanceColor, aAcc), instanceColor, iFx.y); vGauge = aGauge; vGas = iFx.x; vGlow = instanceColor * aAcc * (1.0 - iFx.y) * 0.4;`);
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vGauge; varying float vGas; varying vec3 vGlow;')
      .replace('#include <color_fragment>', `#include <color_fragment>
  float gLit = vGauge > -0.5 ? step(vGauge, vGas) : 0.0; if (vGauge > -0.5) diffuseColor.rgb = mix(vec3(0.03, 0.035, 0.04), vec3(1.0, 0.72, 0.28), gLit);`)
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n  float far = smoothstep(30.0, 100.0, length(vViewPosition)); totalEmissiveRadiance += gLit * vec3(1.1, 0.62, 0.18) + vGlow * (1.0 + 2.5 * far);'); // (trimGlow, in the shader)
  };
  accent.customProgramCacheKey = () => 'pilot-accent';
  return { plain, accent, glass, uTime };
}

// where the scarf streams, in the body's frame: down when it is still, back along the way it moves as it goes faster. v: the velocity, down: the way down, both in the body's frame. Into out: [x, y, z, how fast 0..1]
export function scarfWind(v, down, out) {
  const sp = Math.hypot(v.x, v.y, v.z), k = sp / 8; let x = down.x - v.x / Math.max(sp, 1e-6) * k, y = down.y - v.y / Math.max(sp, 1e-6) * k, z = down.z - v.z / Math.max(sp, 1e-6) * k;
  z -= 1.0 * Math.max(0, 1 - sp / 12); // (slow, it lies back from the neck, never down between the legs)
  const n = Math.hypot(x, y, z) || 1; out[0] = x / n; out[1] = y / n; out[2] = z / n; out[3] = Math.min(1, sp / 30); return out;
}
// how strong the streak behind a pilot is: none up to 30 m/s, full by 45
export const streakOf = sp => Math.max(0, Math.min(1, (sp - PILOT.streakFrom) / 15));
/* reading the sides at range: past 40 m a pilot is a few pixels and its trim one, so a small mark of the army's colour stands over it, grown in by 60 m and kept about
   the same size on the screen from there (about as tall as a pilot is at 30 m), lifted clear of the helmet. d: metres from the camera. Into out: { k (0 none .. 1 full), size, lift } */
export const RANGE = { from: 40, full: 60, size: 0.02, lift: 1.25 };
export function rangeMark(d, out = {}) { const u = Math.max(0, Math.min(1, (d - RANGE.from) / (RANGE.full - RANGE.from))); out.k = u * u * (3 - 2 * u); out.size = RANGE.size * d * out.k; out.lift = RANGE.lift + RANGE.size * d * 0.9; return out; }
// how much brighter the army's trim glows with distance (1 near, 3.5 at 100 m and past), so its colour outlasts the fog and the few pixels it is drawn in
export const trimGlow = d => { const u = Math.max(0, Math.min(1, (d - 30) / 70)); return 1 + 2.5 * u * u * (3 - 2 * u); };
// what is left in the tank, 0 to 1
export const gasLeft = (gas, tank) => tank > 0 ? Math.max(0, Math.min(1, gas / tank)) : 0;
