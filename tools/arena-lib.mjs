// What turns a model into a room, and what checks a room. Used by tools/arena-from-glb.mjs (makes an arena's box list) and by test/arenas.test.mjs (checks every arena file).
// The rules never see a mesh: an arena is a list of axis-aligned boxes [x, y, z, size x, size y, size z] in metres, in a box room x, y in [-hx, hx], z in [-h, h], the gates at z = +h and z = -h.
// Nothing here is read by the game: the tool runs once, by hand, and its answer is written to src/sim/arenas/<id>.js.
import fs from 'node:fs';
import path from 'node:path';

/* ---- reading a model: .glb or .gltf with its .bin. Plain buffers only (a model with meshopt or Draco is refused: convert it first) ---- */
const COMP = { 5120: [Int8Array, 127], 5121: [Uint8Array, 255], 5122: [Int16Array, 32767], 5123: [Uint16Array, 65535], 5125: [Uint32Array, 1], 5126: [Float32Array, 1] }, WIDTH = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4 };
export function loadGltf(file) {
  const raw = fs.readFileSync(file); let json, bin = null;
  if (raw.readUInt32LE(0) === 0x46546c67) { // 'glTF'
    let off = 12; while (off < raw.length) { const len = raw.readUInt32LE(off), type = raw.readUInt32LE(off + 4), body = raw.subarray(off + 8, off + 8 + len); if (type === 0x4e4f534a) json = JSON.parse(body.toString('utf8')); else if (type === 0x004e4942) bin = body; off += 8 + len; }
  } else json = JSON.parse(raw.toString('utf8'));
  const bad = (json.extensionsUsed || []).filter(e => /meshopt|draco/i.test(e)); if (bad.length) throw new Error(`${file}: uses ${bad.join(', ')}; convert it to a plain glTF first`);
  const buffers = json.buffers.map((b, i) => (b.uri ? fs.readFileSync(path.resolve(path.dirname(file), decodeURIComponent(b.uri))) : bin));
  return { json, buffers };
}
function readAccessor({ json, buffers }, ix) {
  const a = json.accessors[ix], v = json.bufferViews[a.bufferView], [T, norm] = COMP[a.componentType], w = WIDTH[a.type], buf = buffers[v.buffer], size = T.BYTES_PER_ELEMENT, stride = v.byteStride || w * size, out = new Float64Array(a.count * w);
  const dv = new DataView(buf.buffer, buf.byteOffset + (v.byteOffset || 0) + (a.byteOffset || 0)), get = { 5120: 'getInt8', 5121: 'getUint8', 5122: 'getInt16', 5123: 'getUint16', 5125: 'getUint32', 5126: 'getFloat32' }[a.componentType];
  for (let i = 0; i < a.count; i++) for (let k = 0; k < w; k++) { let x = dv[get](i * stride + k * size, true); if (a.normalized) x = Math.max(x / norm, -1); out[i * w + k] = x; }
  return out;
}
const mulM = (a, b) => { const o = new Array(16).fill(0); for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) for (let k = 0; k < 4; k++) o[c * 4 + r] += a[k * 4 + r] * b[c * 4 + k]; return o; }; // column-major
const nodeM = n => { if (n.matrix) return n.matrix; const [x, y, z, w] = n.rotation || [0, 0, 0, 1], [sx, sy, sz] = n.scale || [1, 1, 1], [tx, ty, tz] = n.translation || [0, 0, 0];
  return [(1 - 2 * (y * y + z * z)) * sx, (2 * (x * y + z * w)) * sx, (2 * (x * z - y * w)) * sx, 0, (2 * (x * y - z * w)) * sy, (1 - 2 * (x * x + z * z)) * sy, (2 * (y * z + x * w)) * sy, 0, (2 * (x * z + y * w)) * sz, (2 * (y * z - x * w)) * sz, (1 - 2 * (x * x + y * y)) * sz, 0, tx, ty, tz, 1]; };
// every triangle of the model's default scene, in model space: a flat array, nine numbers a triangle
export function modelTriangles(file) {
  const g = loadGltf(file), { json } = g, tris = [], roots = json.scenes ? json.scenes[json.scene || 0].nodes : json.nodes.map((_, i) => i);
  const walk = (i, parent) => { const n = json.nodes[i], m = mulM(parent, nodeM(n));
    if (n.mesh != null) for (const p of json.meshes[n.mesh].primitives) { if (p.mode != null && p.mode !== 4) continue; const pos = readAccessor(g, p.attributes.POSITION), idx = p.indices != null ? readAccessor(g, p.indices) : Array.from({ length: pos.length / 3 }, (_, k) => k);
      const P = k => { const x = pos[k * 3], y = pos[k * 3 + 1], z = pos[k * 3 + 2]; return [m[0] * x + m[4] * y + m[8] * z + m[12], m[1] * x + m[5] * y + m[9] * z + m[13], m[2] * x + m[6] * y + m[10] * z + m[14]]; };
      for (let t = 0; t + 2 < idx.length; t += 3) tris.push(...P(idx[t]), ...P(idx[t + 1]), ...P(idx[t + 2])); }
    for (const c of n.children || []) walk(c, m); };
  for (const r of roots) walk(r, [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]); return tris;
}
// a box [x, y, z, sx, sy, sz] as twelve triangles, so a hand-written layout goes through the same road as a model
export function boxTriangles([x, y, z, sx, sy, sz]) {
  const c = []; for (const i of [0, 1]) for (const j of [0, 1]) for (const k of [0, 1]) c.push([x + (i - 0.5) * sx, y + (j - 0.5) * sy, z + (k - 0.5) * sz]);
  const F = [[0, 1, 3, 2], [4, 6, 7, 5], [0, 4, 5, 1], [2, 3, 7, 6], [0, 2, 6, 4], [1, 5, 7, 3]], out = []; for (const [a, b, d, e] of F) out.push(...c[a], ...c[b], ...c[d], ...c[a], ...c[d], ...c[e]); return out;
}
// scale, turn about the upright axis (degrees) and move the triangles
export function placeTriangles(tris, { scale = 1, rotY = 0, at = [0, 0, 0] } = {}) {
  const s = Math.sin(rotY * Math.PI / 180), c = Math.cos(rotY * Math.PI / 180), sc = Array.isArray(scale) ? scale : [scale, scale, scale], out = new Float64Array(tris.length);
  for (let i = 0; i < tris.length; i += 3) { const x = tris[i] * sc[0], y = tris[i + 1] * sc[1], z = tris[i + 2] * sc[2]; out[i] = x * c + z * s + at[0]; out[i + 1] = y + at[1]; out[i + 2] = -x * s + z * c + at[2]; }
  return out;
}
export function bounds(tris) { const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity]; for (let i = 0; i < tris.length; i += 3) for (let k = 0; k < 3; k++) { lo[k] = Math.min(lo[k], tris[i + k]); hi[k] = Math.max(hi[k], tris[i + k]); } return { lo, hi }; }

/* ---- the grid: a room cut into cells; a cell is solid if a triangle touches it ---- */
export function makeGrid({ h, hx = h, hy = h }, cell) {
  const n = [2 * hx, 2 * hy, 2 * h].map(len => { let k = Math.max(2, Math.round(len / cell)); if (k % 2) k++; return k; }), size = [2 * hx / n[0], 2 * hy / n[1], 2 * h / n[2]];
  return { n, size, lo: [-hx, -hy, -h], a: new Uint8Array(n[0] * n[1] * n[2]) };
}
export const at = (g, i, j, k) => i + g.n[0] * (j + g.n[1] * k), inside = (g, i, j, k) => i >= 0 && j >= 0 && k >= 0 && i < g.n[0] && j < g.n[1] && k < g.n[2];
// Akenine-Moller's triangle-box overlap, for a box with centre c and half sizes e
function triBox(t, c, e) {
  const v = [0, 1, 2].map(i => [t[i * 3] - c[0], t[i * 3 + 1] - c[1], t[i * 3 + 2] - c[2]]);
  for (let k = 0; k < 3; k++) { if (Math.min(v[0][k], v[1][k], v[2][k]) > e[k] || Math.max(v[0][k], v[1][k], v[2][k]) < -e[k]) return false; }
  const f = [[v[1][0] - v[0][0], v[1][1] - v[0][1], v[1][2] - v[0][2]], [v[2][0] - v[1][0], v[2][1] - v[1][1], v[2][2] - v[1][2]], [v[0][0] - v[2][0], v[0][1] - v[2][1], v[0][2] - v[2][2]]];
  for (const fe of f) for (let a = 0; a < 3; a++) { const ax = a === 0 ? [0, -fe[2], fe[1]] : a === 1 ? [fe[2], 0, -fe[0]] : [-fe[1], fe[0], 0]; const p = v.map(q => q[0] * ax[0] + q[1] * ax[1] + q[2] * ax[2]), r = e[0] * Math.abs(ax[0]) + e[1] * Math.abs(ax[1]) + e[2] * Math.abs(ax[2]); if (Math.min(...p) > r || Math.max(...p) < -r) return false; }
  const nrm = [f[0][1] * f[1][2] - f[0][2] * f[1][1], f[0][2] * f[1][0] - f[0][0] * f[1][2], f[0][0] * f[1][1] - f[0][1] * f[1][0]], d = v[0][0] * nrm[0] + v[0][1] * nrm[1] + v[0][2] * nrm[2], r = e[0] * Math.abs(nrm[0]) + e[1] * Math.abs(nrm[1]) + e[2] * Math.abs(nrm[2]);
  return Math.abs(d) <= r;
}
export function voxelize(g, tris) {
  const { n, size, lo } = g, e = size.map(s => s / 2 - 1e-4); // (a touch smaller, so a face that lies on a cell's wall does not take the cell next door)
  for (let t = 0; t < tris.length; t += 9) {
    const T = tris.subarray ? tris.subarray(t, t + 9) : tris.slice(t, t + 9), mn = [0, 1, 2].map(k => Math.min(T[k], T[3 + k], T[6 + k])), mx = [0, 1, 2].map(k => Math.max(T[k], T[3 + k], T[6 + k]));
    const a = [0, 1, 2].map(k => Math.max(0, Math.floor((mn[k] - lo[k]) / size[k]))), b = [0, 1, 2].map(k => Math.min(n[k] - 1, Math.floor((mx[k] - lo[k]) / size[k])));
    for (let k = a[2]; k <= b[2]; k++) for (let j = a[1]; j <= b[1]; j++) for (let i = a[0]; i <= b[0]; i++) { if (g.a[at(g, i, j, k)]) continue; if (triBox(T, [lo[0] + (i + 0.5) * size[0], lo[1] + (j + 0.5) * size[1], lo[2] + (k + 0.5) * size[2]], e)) g.a[at(g, i, j, k)] = 1; }
  }
}
// a hand-written box takes every cell whose middle is inside it (boxes on the cell lines come out exact)
export function voxelizeBoxes(g, boxes) {
  for (const [x, y, z, sx, sy, sz] of boxes) for (let k = 0; k < g.n[2]; k++) { const cz = g.lo[2] + (k + 0.5) * g.size[2]; if (Math.abs(cz - z) > sz / 2 + 1e-6) continue;
    for (let j = 0; j < g.n[1]; j++) { const cy = g.lo[1] + (j + 0.5) * g.size[1]; if (Math.abs(cy - y) > sy / 2 + 1e-6) continue;
      for (let i = 0; i < g.n[0]; i++) if (Math.abs(g.lo[0] + (i + 0.5) * g.size[0] - x) <= sx / 2 + 1e-6) g.a[at(g, i, j, k)] = 1; } }
}
// a hollow shell is a solid block to a soldier who cannot get in: fill every empty cell the room's outside cannot reach. Returns how many it filled
export function fillInterior(g) {
  const seen = new Uint8Array(g.a.length), q = []; const push = (i, j, k) => { if (!inside(g, i, j, k)) return; const x = at(g, i, j, k); if (g.a[x] || seen[x]) return; seen[x] = 1; q.push(i, j, k); };
  for (let i = 0; i < g.n[0]; i++) for (let j = 0; j < g.n[1]; j++) { push(i, j, 0); push(i, j, g.n[2] - 1); } for (let i = 0; i < g.n[0]; i++) for (let k = 0; k < g.n[2]; k++) { push(i, 0, k); push(i, g.n[1] - 1, k); } for (let j = 0; j < g.n[1]; j++) for (let k = 0; k < g.n[2]; k++) { push(0, j, k); push(g.n[0] - 1, j, k); }
  for (let h = 0; h < q.length; h += 3) { const [i, j, k] = [q[h], q[h + 1], q[h + 2]]; push(i + 1, j, k); push(i - 1, j, k); push(i, j + 1, k); push(i, j - 1, k); push(i, j, k + 1); push(i, j, k - 1); }
  let filled = 0; for (let x = 0; x < g.a.length; x++) if (!g.a[x] && !seen[x]) { g.a[x] = 1; filled++; } return filled;
}
// what the room keeps free at each gate: the soldiers of one army stand on the wall round the gate (world.placeAtGateWall: x within 10 m and y from -12 to 12.5 for the first army, up to 18 m and -31 to 34 m for a third), so a forecourt of this size is empty
export const FORECOURT = { x: 22, y: 34, depth: 10 };
export function clearGates(g, h, fc = FORECOURT) {
  let cut = 0; for (let k = 0; k < g.n[2]; k++) for (let j = 0; j < g.n[1]; j++) for (let i = 0; i < g.n[0]; i++) { const x0 = g.lo[0] + i * g.size[0], x1 = x0 + g.size[0], y0 = g.lo[1] + j * g.size[1], y1 = y0 + g.size[1], z0 = g.lo[2] + k * g.size[2], z1 = z0 + g.size[2];
    if (x1 > -fc.x && x0 < fc.x && y1 > -fc.y && y0 < fc.y && (z1 > h - fc.depth || z0 < -h + fc.depth) && g.a[at(g, i, j, k)]) { g.a[at(g, i, j, k)] = 0; cut++; } } return cut;
}
// point symmetry: keep the half at z > 0 and turn it through the centre onto the other. Returns how many cells of the source differed from that (0 = it was symmetric already)
export function mirrorPoint(g) {
  let diff = 0, total = 0; const [nx, ny, nz] = g.n; let other = false; for (let k = 0; k < nz / 2 && !other; k++) for (let j = 0; j < ny && !other; j++) for (let i = 0; i < nx; i++) if (g.a[at(g, i, j, k)]) { other = true; break; }
  for (let k = nz / 2; k < nz; k++) for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) { const a = at(g, i, j, k), b = at(g, nx - 1 - i, ny - 1 - j, nz - 1 - k); if (g.a[a] !== g.a[b]) diff++; if (g.a[a] || g.a[b]) total++; g.a[b] = g.a[a]; }
  return other && total ? diff / total : null; // null: the source had nothing at z < 0 (a half recipe), so there is no asymmetry to report
}
// merge solid cells into boxes: greedy growth along three axes, tried in every axis order, the fewest boxes kept
export function mergeBoxes(g) { // the half at z > 0 only, then turned through the centre: merging both halves in one sweep would not come out the same on each
  const half = mergeHalf(g), turn = b => [-b[0], -b[1], -b[2], b[3], b[4], b[5]]; return [...half, ...half.map(turn)];
}
function mergeHalf(g) {
  const best = []; let fewest = Infinity;
  for (const order of [[0, 1, 2], [0, 2, 1], [1, 0, 2], [1, 2, 0], [2, 0, 1], [2, 1, 0]]) {
    const used = new Uint8Array(g.a.length), out = [], free = (c) => { const x = at(g, c[0], c[1], c[2]); return inside(g, c[0], c[1], c[2]) && g.a[x] && !used[x]; };
    for (let k = g.n[2] / 2; k < g.n[2]; k++) for (let j = 0; j < g.n[1]; j++) for (let i = 0; i < g.n[0]; i++) {
      const s = [i, j, k]; if (!free(s)) continue; const ext = [1, 1, 1];
      for (const ax of order) { for (;;) { // can the box grow one cell along this axis? the whole new slab must be free
        const lo = [...s], hi = [s[0] + ext[0] - 1, s[1] + ext[1] - 1, s[2] + ext[2] - 1]; lo[ax] = s[ax] + ext[ax]; hi[ax] = lo[ax]; let ok = lo[ax] < g.n[ax];
        for (let c = lo[2]; ok && c <= hi[2]; c++) for (let b = lo[1]; ok && b <= hi[1]; b++) for (let a = lo[0]; ok && a <= hi[0]; a++) if (!free([a, b, c])) ok = false;
        if (!ok) break; ext[ax]++; } }
      for (let c = k; c < k + ext[2]; c++) for (let b = j; b < j + ext[1]; b++) for (let a = i; a < i + ext[0]; a++) used[at(g, a, b, c)] = 1; out.push([i, j, k, ext[0], ext[1], ext[2]]);
    }
    if (out.length < fewest) { fewest = out.length; best.length = 0; best.push(...out); }
  }
  const r = v => Math.round(v * 1e6) / 1e6;
  return best.map(([i, j, k, a, b, c]) => [r(g.lo[0] + (i + a / 2) * g.size[0]), r(g.lo[1] + (j + b / 2) * g.size[1]), r(g.lo[2] + (k + c / 2) * g.size[2]), r(a * g.size[0]), r(b * g.size[1]), r(c * g.size[2])]);
}

/* ---- the checks. They read boxes only, so they judge a file the tool made and one written by hand the same way ---- */
// fair to both sides: the boxes are the same seen from either gate, turned through the centre (point symmetry) or half a turn about the upright axis. Compared with a tolerance of 1 cm
const same = (A, B) => A.length === B.length && A.every(a => B.some(b => a.every((v, k) => Math.abs(v - b[k]) < 0.01)));
export function isFair(boxes) { return same(boxes, boxes.map(b => [-b[0], -b[1], -b[2], b[3], b[4], b[5]])) || same(boxes, boxes.map(b => [-b[0], b[1], -b[2], b[3], b[4], b[5]])); }
const overlap = (b, lo, hi) => [0, 1, 2].every(k => b[k] + b[3 + k] / 2 > lo[k] && b[k] - b[3 + k] / 2 < hi[k]);
export function gatesClear(boxes, { h, hx = h, hy = h }, fc = FORECOURT) { return !boxes.some(b => overlap(b, [-fc.x, -fc.y, h - fc.depth], [fc.x, fc.y, h + 1]) || overlap(b, [-fc.x, -fc.y, -h - 1], [fc.x, fc.y, -h + fc.depth])); }
export function insideRoom(boxes, { h, hx = h, hy = h }) { return boxes.every(b => Math.abs(b[0]) + b[3] / 2 <= hx + 1e-4 && Math.abs(b[1]) + b[4] / 2 <= hy + 1e-4 && Math.abs(b[2]) + b[5] / 2 <= h + 1e-4); }
export const overlapping = boxes => { const bad = []; for (let i = 0; i < boxes.length; i++) for (let j = i + 1; j < boxes.length; j++) { const a = boxes[i], b = boxes[j]; if ([0, 1, 2].every(k => Math.abs(a[k] - b[k]) < (a[3 + k] + b[3 + k]) / 2 - 1e-4)) bad.push([i, j]); } return bad; };
// a way from one gate to the other for a soldier (radius pad): breadth first over a grid of cells, a cell free when no box comes within pad of its middle. Returns the length of the shortest way in metres, or 0 for none
export function wayThrough(boxes, { h, hx = h, hy = h }, { cell = 1.5, pad = 1.2 } = {}) {
  const n = [Math.ceil(2 * hx / cell), Math.ceil(2 * hy / cell), Math.ceil(2 * h / cell)], blocked = new Uint8Array(n[0] * n[1] * n[2]), ix = (i, j, k) => i + n[0] * (j + n[1] * k);
  for (const b of boxes) { const a = [0, 1, 2].map(k => Math.max(0, Math.floor((b[k] - b[3 + k] / 2 - pad + [hx, hy, h][k]) / cell))), z = [0, 1, 2].map(k => Math.min(n[k] - 1, Math.floor((b[k] + b[3 + k] / 2 + pad + [hx, hy, h][k]) / cell)));
    for (let k = a[2]; k <= z[2]; k++) for (let j = a[1]; j <= z[1]; j++) for (let i = a[0]; i <= z[0]; i++) blocked[ix(i, j, k)] = 1; }
  const mid = [Math.floor(n[0] / 2), Math.floor(n[1] / 2)], dist = new Int32Array(blocked.length).fill(-1), q = []; for (let i = mid[0] - 1; i <= mid[0]; i++) for (let j = mid[1] - 1; j <= mid[1]; j++) { const x = ix(i, j, n[2] - 1); if (!blocked[x]) { dist[x] = 0; q.push(i, j, n[2] - 1); } }
  const goal = k => k === 0; for (let h2 = 0; h2 < q.length; h2 += 3) { const i = q[h2], j = q[h2 + 1], k = q[h2 + 2], d = dist[ix(i, j, k)]; if (goal(k) && Math.abs(i - mid[0] + 0.5) < 3 && Math.abs(j - mid[1] + 0.5) < 3) return (d + 1) * cell;
    for (const [a, b, c] of [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]]) { const I = i + a, J = j + b, K = k + c; if (I < 0 || J < 0 || K < 0 || I >= n[0] || J >= n[1] || K >= n[2]) continue; const x = ix(I, J, K); if (blocked[x] || dist[x] >= 0) continue; dist[x] = d + 1; q.push(I, J, K); } }
  return 0;
}
// an octahedron [x, y, z, half-diagonal] as the box that holds it: the checks treat a rock as its bounding box (stricter than the rules, which know the true shape)
export const starBox = ([x, y, z, r]) => [x, y, z, 2 * r, 2 * r, 2 * r];
// the numbers a person wants to see about a room: how much of it is solid, the cover on each side of the middle plane, the way's length against the straight line
export function facts(boxes, room, stars = []) {
  const held = stars.map(starBox), all = [...boxes, ...held], vol = boxes.reduce((s, b) => s + b[3] * b[4] * b[5], 0) + stars.reduce((s, [, , , r]) => s + 4 / 3 * r ** 3, 0), total = 8 * (room.hx ?? room.h) * (room.hy ?? room.h) * room.h, way = wayThrough(all, room);
  return { pieces: boxes.length, stars: stars.length, solidPercent: Math.round(vol / total * 1000) / 10, wayMetres: way, straightMetres: 2 * room.h, windiness: way ? Math.round(way / (2 * room.h) * 100) / 100 : 0, fair: isFair(boxes) && isFair(held), gatesClear: gatesClear(all, room), inside: insideRoom(boxes, room) && (room.round ? stars.every(([x, y, z, r]) => Math.hypot(x, y, z) + r <= room.r - 1) : insideRoom(held, room)), overlaps: overlapping(boxes).length };
}
