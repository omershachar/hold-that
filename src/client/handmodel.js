// A soldier's gloved hand: one mesh with fifteen joints (three a finger, three for the thumb), closed and opened by its bones. The shape is made once by tools/hand-make.mjs from the same numbers as
// here (a hand grown round its bones, with a knuckle guard, pads and a cuff) and kept in models/hand.json. The frame, in metres, of a RIGHT hand: the middle of the palm at the origin, the fingers
// along -Z, the back of the hand up (+Y), the thumb on -X, the wrist at z = WRIST. A left hand is its mirror. No DOM and no WebGL here
import * as THREE from 'three';

const V = (x, y, z) => new THREE.Vector3(x, y, z);
export const WRIST = 0.07;
// each finger: its knuckle, the three bones, how thick it is at each joint and the tip, and how far it leans out when the hand is spread
export const FINGERS = [
  { at: V(-0.0300, 0.0030, -0.0460), len: [0.0440, 0.0265, 0.0215], r: [0.0108, 0.0099, 0.0091, 0.0076], out: 0.13 },
  { at: V(-0.0097, 0.0062, -0.0505), len: [0.0485, 0.0305, 0.0225], r: [0.0111, 0.0101, 0.0093, 0.0078], out: 0.035 },
  { at: V(0.0107, 0.0046, -0.0470), len: [0.0450, 0.0285, 0.0220], r: [0.0107, 0.0097, 0.0090, 0.0075], out: -0.06 },
  { at: V(0.0296, 0.0000, -0.0395), len: [0.0355, 0.0215, 0.0195], r: [0.0097, 0.0088, 0.0082, 0.0069], out: -0.19 }];
export const THUMB = { at: V(-0.0235, -0.0100, 0.0270), len: [0.0460, 0.0360, 0.0275], r: [0.0150, 0.0124, 0.0113, 0.0090] };
// a pose: c, how far each joint of each finger is bent (radians: knuckle, middle, end), first finger to last; s: how spread the fingers are; t: the way each bone of the thumb points
const all = (a, b, c) => [[a, b, c], [a, b, c], [a, b, c], [a, b, c]];
export const POSES = {
  bind: { c: all(0.6, 0.72, 0.4), s: 2, t: [[-0.55, -0.42, -0.72], [-0.34, -0.42, -0.84], [-0.2, -0.42, -0.88]] },
  open: { c: [[0.1, 0.14, 0.08], [0.05, 0.12, 0.08], [0.07, 0.15, 0.1], [0.12, 0.2, 0.12]], s: 1, t: [[-0.72, -0.3, -0.62], [-0.6, -0.2, -0.77], [-0.5, -0.1, -0.86]] },
  rest: { c: [[0.38, 0.5, 0.28], [0.5, 0.62, 0.34], [0.6, 0.7, 0.38], [0.66, 0.74, 0.4]], s: 0.45, t: [[-0.5, -0.48, -0.72], [-0.26, -0.42, -0.87], [-0.1, -0.34, -0.93]] },
  fist: { c: [[1.12, 1.5, 0.75], [1.18, 1.52, 0.78], [1.22, 1.52, 0.78], [1.28, 1.48, 0.75]], s: 0.05, t: [[-0.34, -0.72, -0.6], [0.3, -0.62, -0.72], [0.86, -0.3, -0.4]] },
  // round a handle that lies across the palm (GRIP: its middle), the thumb down over the first two fingers
  grip: { c: [[0.92, 1.28, 0.72], [1.0, 1.3, 0.74], [1.04, 1.3, 0.76], [1.1, 1.2, 0.74]], s: 0.05, t: [[-0.36, -0.8, -0.48], [0.1, -0.8, -0.6], [0.66, -0.52, -0.55]] },
  // locked tight around a swinging rope under load, thumb clamped firmly over the index knuckle
  rope: { c: [[1.04, 1.38, 0.78], [1.1, 1.42, 0.8], [1.14, 1.42, 0.8], [1.18, 1.35, 0.78]], s: 0.03, t: [[-0.32, -0.76, -0.56], [0.16, -0.78, -0.6], [0.72, -0.44, -0.52]] },
  // support hand cradling a rifle, sniper or shotgun fore-end: fingers cupped round the underside, thumb high and forward along the rail
  fore: { c: [[0.56, 0.86, 0.48], [0.68, 0.94, 0.54], [0.76, 1.0, 0.58], [0.84, 1.02, 0.6]], s: 0.22, t: [[-0.52, -0.32, -0.79], [-0.28, -0.2, -0.94], [-0.12, -0.08, -0.99]] },
  // support hand wrapping a handgun grip in a thumbs-forward two-handed hold
  cup: { c: [[0.82, 1.12, 0.6], [0.86, 1.16, 0.62], [0.9, 1.18, 0.64], [0.94, 1.14, 0.62]], s: 0.06, t: [[-0.36, -0.3, -0.88], [-0.14, -0.2, -0.97], [-0.04, -0.1, -0.99]] },
  // round a weapon's grip, the first finger along the trigger
  trigger: { c: [[0.35, 0.62, 0.35], [1.0, 1.3, 0.74], [1.04, 1.3, 0.76], [1.1, 1.2, 0.74]], s: 0.05, t: [[-0.42, -0.66, -0.62], [-0.05, -0.62, -0.78], [0.14, -0.4, -0.9]] },
  // the first finger out, the rest shut
  point: { c: [[0.04, 0.06, 0.04], [1.18, 1.5, 0.78], [1.22, 1.5, 0.78], [1.28, 1.48, 0.75]], s: 0.1, t: [[-0.36, -0.7, -0.62], [0.2, -0.62, -0.76], [0.7, -0.4, -0.6]] },
};
export const GRIP = V(0, -0.0395, -0.0440); // the middle of the handle a hand in the grip pose holds
export const newHandPose = () => ({ c: all(0, 0, 0), s: 0, t: [[0, 0, -1], [0, 0, -1], [0, 0, -1]] });
export function mixPose(a, b, k, out) { for (let i = 0; i < 4; i++) for (let j = 0; j < 3; j++) out.c[i][j] = a.c[i][j] + (b.c[i][j] - a.c[i][j]) * k; out.s = a.s + (b.s - a.s) * k; for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) out.t[i][j] = a.t[i][j] + (b.t[i][j] - a.t[i][j]) * k; return out; }
// how shut a hand is, 0 open to 1 a fist, by way of a hand at rest
export const shutPose = (k, out) => k < 0.5 ? mixPose(POSES.open, POSES.rest, Math.max(0, k) * 2, out) : mixPose(POSES.rest, POSES.fist, Math.min(1, k) * 2 - 1, out);

/* where the bones of a pose are: 16 joints (0 the palm, then 1 to 3 the first finger's, ... 13 to 15 the thumb's), each { p: its start, d: the way it points, q: its turn from the bind pose } */
export const newBones = () => Array.from({ length: 16 }, () => ({ p: V(0, 0, 0), d: V(0, 0, -1), q: new THREE.Quaternion() }));
const _y = V(0, 1, 0), _x = V(1, 0, 0), _qa = new THREE.Quaternion(), _p = V(0, 0, 0), _b = V(0, 0, 0);
export function poseBones(pose, out, bind = POSES.bind) {
  for (let f = 0; f < 4; f++) { const F = FINGERS[f], yaw = F.out * pose.s, yaw0 = F.out * bind.s; let a = 0, a0 = 0; _p.copy(F.at);
    for (let j = 0; j < 3; j++) { const o = out[1 + f * 3 + j]; a += pose.c[f][j]; a0 += bind.c[f][j]; o.p.copy(_p);
      o.q.setFromAxisAngle(_y, yaw).multiply(_qa.setFromAxisAngle(_x, a0 - a)).multiply(_qa.setFromAxisAngle(_y, -yaw0)); o.d.set(0, -Math.sin(a), -Math.cos(a)).applyAxisAngle(_y, yaw); _p.addScaledVector(o.d, F.len[j]); } }
  _p.copy(THUMB.at); for (let j = 0; j < 3; j++) { const o = out[13 + j]; o.p.copy(_p); o.d.fromArray(pose.t[j]).normalize(); o.q.setFromUnitVectors(_b.fromArray(bind.t[j]).normalize(), o.d); _p.addScaledVector(o.d, THUMB.len[j]); }
  return out;
}

// the mesh out of its file: places 16 bits, normals and shade 8, two bones a point
export function handGeometry({ n, tris, lo, hi, data }) {
  const s = atob(data), B = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) B[i] = s.charCodeAt(i); const D = new DataView(B.buffer);
  const P = new Float32Array(n * 3), N = new Float32Array(n * 3), K = new Float32Array(n * 3), SI = new Uint16Array(n * 4), SW = new Float32Array(n * 4), I = new Uint16Array(tris * 3);
  for (let i = 0, o = 0; i < n; i++, o += 13) { for (let k = 0; k < 3; k++) { P[i * 3 + k] = lo[k] + D.getUint16(o + k * 2, true) / 65535 * (hi[k] - lo[k]); N[i * 3 + k] = D.getInt8(o + 6 + k) / 127; K[i * 3 + k] = B[o + 9] / 255; } SI[i * 4] = B[o + 10]; SI[i * 4 + 1] = B[o + 11]; SW[i * 4] = B[o + 12] / 255; SW[i * 4 + 1] = 1 - SW[i * 4]; }
  for (let i = 0, o = n * 13; i < I.length; i++, o += 2) I[i] = D.getUint16(o, true);
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.BufferAttribute(N, 3)); g.setAttribute('color', new THREE.BufferAttribute(K, 3)); g.setAttribute('skinIndex', new THREE.BufferAttribute(SI, 4)); g.setAttribute('skinWeight', new THREE.BufferAttribute(SW, 4)); g.setIndex(new THREE.BufferAttribute(I, 1)); return g;
}
/* a hand to put in a scene. left: the mirror. .pose(p) poses it now (POSES' own, or a mix); .close(k, point) shuts it, 0 open to 1 a fist, and puts the first finger out */
export function makeHand(geo, mat, left = false) {
  const root = new THREE.Group(), mesh = new THREE.SkinnedMesh(geo, mat), at = newBones(), mix = newHandPose(), bones = at.map(() => new THREE.Bone()); mesh.frustumCulled = false; for (const b of bones) mesh.add(b);
  poseBones(POSES.bind, at); bones.forEach((b, i) => b.position.copy(at[i].p)); mesh.updateMatrixWorld(true); mesh.bind(new THREE.Skeleton(bones), new THREE.Matrix4()); root.add(mesh); if (left) root.scale.x = -1;
  root.pose = p => { poseBones(p, at); for (let i = 1; i < 16; i++) { bones[i].position.copy(at[i].p); bones[i].quaternion.copy(at[i].q); } }; let was = -1, wasPt = 0, wasAlt = null, wasAltW = 0;
  root.close = (k, pt = 0, alt = null, altW = 0) => { if (k === was && pt === wasPt && alt === wasAlt && altW === wasAltW) return; was = k; wasPt = pt; wasAlt = alt; wasAltW = altW; shutPose(k, mix); if (pt > 0) mixPose(mix, POSES.point, pt, mix); if (alt && altW > 0) mixPose(mix, alt, altW, mix); root.pose(mix); }; return root;
}
