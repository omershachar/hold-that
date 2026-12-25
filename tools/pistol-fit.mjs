// Builds the handgun's model once (src/client/models/pistol.glb): a machine pistol put together from Quaternius's Sci-Fi Essentials Kit (CC0), the kit the rifle and the sniper are from (tools/gun-fit.py).
// The kit's Gun_Pistol is the body, turned and moved into the frame of the weapon in your hand (the barrel along -Z, the grip in the glove). The kit's Gun_SMG_Ammo, made shorter, is its magazine, which
// goes in ahead of the trigger. A short barrel, a wire stock folded forward over the top and a sight's frame are boxes made here, painted from one dark point of the kit's own picture. No Blender.
//   node tools/pistol-fit.mjs <the kit's glTF folder>/      run from the repository's root
// Three shapes, as the other guns' files hold: `gun`, `mag` (its top at the middle, hanging down) and `far` (for other soldiers: the gun with its magazine in it; a proof of concept, so not made lighter).
import { readFileSync, writeFileSync } from 'node:fs';
const Q = process.argv[2]; if (!Q) { console.error('give the kit\'s glTF folder'); process.exit(2); }
const S = 0.8, OZ = 0.075, OY = -0.11; // its size beside the rifle's (0.85), and where the grip goes: the rifle's own place
const MAG = { len: 0.17, wide: 0.75, deep: 0.75, at: [0, -0.03, -0.1], lean: 0.12 }; // the magazine: how long, how much of the kit's width and depth, and where it sits in the gun (render.js MAG.pistol says the same)
const DARK = [0.6211, 0.0391]; // a point of flat dark metal in T_Guns_Batch1_BaseColor
const N = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4 };
function load(name) {
  const doc = JSON.parse(readFileSync(Q + name + '.gltf', 'utf8')), bin = readFileSync(Q + doc.buffers[0].uri), prim = doc.meshes[0].primitives[0];
  const read = i => { const a = doc.accessors[i], v = doc.bufferViews[a.bufferView], n = N[a.type], T = a.componentType === 5126 ? Float32Array : a.componentType === 5125 ? Uint32Array : a.componentType === 5123 ? Uint16Array : null;
    if (!T) throw new Error('component type ' + a.componentType); const at = (v.byteOffset || 0) + (a.byteOffset || 0), step = v.byteStride || n * T.BYTES_PER_ELEMENT, out = new T(a.count * n), dv = new DataView(bin.buffer, bin.byteOffset);
    for (let k = 0; k < a.count; k++) for (let j = 0; j < n; j++) { const o = at + k * step + j * T.BYTES_PER_ELEMENT; out[k * n + j] = T === Float32Array ? dv.getFloat32(o, true) : T === Uint32Array ? dv.getUint32(o, true) : dv.getUint16(o, true); }
    return out; };
  const pos = Array.from(read(prim.attributes.POSITION)), nor = Array.from(read(prim.attributes.NORMAL)), uv = Array.from(read(prim.attributes.TEXCOORD_0)), idx = Array.from(read(prim.indices));
  // a quarter turn about Y: the kit's barrel is along -X, the game's along -Z
  for (let k = 0; k < pos.length; k += 3) { const x = pos[k], z = pos[k + 2]; pos[k] = -z; pos[k + 2] = x; const nx = nor[k], nz = nor[k + 2]; nor[k] = -nz; nor[k + 2] = nx; }
  return { pos, nor, uv, idx };
}
const boxOf = m => { const lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9]; for (let k = 0; k < m.pos.length; k++) { lo[k % 3] = Math.min(lo[k % 3], m.pos[k]); hi[k % 3] = Math.max(hi[k % 3], m.pos[k]); } return [lo, hi]; };
const join = (...ms) => { const out = { pos: [], nor: [], uv: [], idx: [] }; for (const m of ms) { const base = out.pos.length / 3; out.pos.push(...m.pos); out.nor.push(...m.nor); out.uv.push(...m.uv); for (const i of m.idx) out.idx.push(base + i); } return out; };
// a box, its middle at (x, y, z), w wide, h high, d deep, every point painted the one dark colour
function box(x, y, z, w, h, d) {
  const m = { pos: [], nor: [], uv: [], idx: [] }, F = [[[1, 0, 0], [0, 1, 0], [0, 0, 1]], [[-1, 0, 0], [0, 0, 1], [0, 1, 0]], [[0, 1, 0], [0, 0, 1], [1, 0, 0]], [[0, -1, 0], [1, 0, 0], [0, 0, 1]], [[0, 0, 1], [1, 0, 0], [0, 1, 0]], [[0, 0, -1], [0, 1, 0], [1, 0, 0]]], half = [w / 2, h / 2, d / 2];
  for (const [n, a, b] of F) { const base = m.pos.length / 3; for (const [sa, sb] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { const p = [0, 1, 2].map(j => (n[j] + a[j] * sa + b[j] * sb) * half[j]); m.pos.push(x + p[0], y + p[1], z + p[2]); m.nor.push(...n); m.uv.push(...DARK); } m.idx.push(base, base + 1, base + 2, base, base + 2, base + 3); }
  return m;
}
// the body
const body = load('Gun_Pistol'); for (let k = 0; k < body.pos.length; k += 3) { body.pos[k] *= S; body.pos[k + 1] = body.pos[k + 1] * S + OY; body.pos[k + 2] = body.pos[k + 2] * S + OZ; }
// what is made here: the barrel, the stock's two wires along the top with their hoop and shoulder plate at the muzzle end and their hinge behind, the sight's foot and frame (its middle 0.055 up: render.js VM_SIGHT_PISTOL)
const made = [box(0, -0.004, -0.262, 0.018, 0.018, 0.06), box(0.019, 0.036, -0.04, 0.006, 0.006, 0.32), box(-0.019, 0.036, -0.04, 0.006, 0.006, 0.32), box(0, 0.036, -0.2, 0.044, 0.006, 0.006), box(0, 0.029, -0.204, 0.044, 0.022, 0.004),
  box(0.019, 0.022, 0.118, 0.006, 0.034, 0.006), box(-0.019, 0.022, 0.118, 0.006, 0.034, 0.006), box(0, 0.03, 0.02, 0.016, 0.012, 0.05), box(0.012, 0.055, 0, 0.003, 0.034, 0.012), box(-0.012, 0.055, 0, 0.003, 0.034, 0.012), box(0, 0.0715, 0, 0.027, 0.003, 0.012)];
const gun = join(body, ...made);
// the magazine: the kit's, its top at the middle, hanging down, MAG.len long
const mag = load('Gun_SMG_Ammo'); { const [lo, hi] = boxOf(mag), k = MAG.len / (hi[1] - lo[1]), c = [(lo[0] + hi[0]) / 2, hi[1], (lo[2] + hi[2]) / 2];
  for (let i = 0; i < mag.pos.length; i += 3) { mag.pos[i] = (mag.pos[i] - c[0]) * MAG.wide; mag.pos[i + 1] = (mag.pos[i + 1] - c[1]) * k; mag.pos[i + 2] = (mag.pos[i + 2] - c[2]) * MAG.deep; } }
// as the others see it: the magazine in its place (turned as render.js seats it: back by its lean about X, then moved)
const seated = { pos: [], nor: [], uv: mag.uv, idx: mag.idx }, cs = Math.cos(-MAG.lean), sn = Math.sin(-MAG.lean);
for (let i = 0; i < mag.pos.length; i += 3) { const [x, y, z] = mag.pos.slice(i, i + 3), [nx, ny, nz] = mag.nor.slice(i, i + 3); seated.pos.push(x + MAG.at[0], y * cs - z * sn + MAG.at[1], y * sn + z * cs + MAG.at[2]); seated.nor.push(nx, ny * cs - nz * sn, ny * sn + nz * cs); }
const far = join(gun, seated);

const shapes = [['gun', gun], ['far', far], ['mag', mag]], parts = [], views = [], accessors = [], meshes = [], nodes = []; let at = 0;
const put = (arr, T, target) => { const b = Buffer.from(new T(arr).buffer); views.push({ buffer: 0, byteOffset: at, byteLength: b.length, target }); parts.push(b); at += b.length; return views.length - 1; };
for (const [name, m] of shapes) { const [lo, hi] = boxOf(m), count = m.pos.length / 3, a = accessors.length;
  accessors.push({ bufferView: put(m.pos, Float32Array, 34962), componentType: 5126, count, type: 'VEC3', min: lo, max: hi }, { bufferView: put(m.nor, Float32Array, 34962), componentType: 5126, count, type: 'VEC3' },
    { bufferView: put(m.uv, Float32Array, 34962), componentType: 5126, count, type: 'VEC2' }, { bufferView: put(m.idx, Uint32Array, 34963), componentType: 5125, count: m.idx.length, type: 'SCALAR' });
  meshes.push({ name, primitives: [{ attributes: { POSITION: a, NORMAL: a + 1, TEXCOORD_0: a + 2 }, indices: a + 3 }] }); nodes.push({ name, mesh: meshes.length - 1 });
  console.log(name, count, 'points', m.idx.length / 3, 'triangles', 'from', lo.map(x => +x.toFixed(3)), 'to', hi.map(x => +x.toFixed(3))); }
const json = { asset: { version: '2.0', generator: 'hold-that tools/pistol-fit.mjs' }, scene: 0, scenes: [{ nodes: nodes.map((_, i) => i) }], nodes, meshes, accessors, bufferViews: views, buffers: [{ byteLength: at }] };
const pad = (b, fill) => { const n = (4 - b.length % 4) % 4; return n ? Buffer.concat([b, Buffer.alloc(n, fill)]) : b; }, J = pad(Buffer.from(JSON.stringify(json)), 0x20), B = pad(Buffer.concat(parts), 0);
const head = Buffer.alloc(12); head.writeUInt32LE(0x46546c67, 0); head.writeUInt32LE(2, 4); head.writeUInt32LE(12 + 8 + J.length + 8 + B.length, 8);
const chunk = (b, type) => { const h = Buffer.alloc(8); h.writeUInt32LE(b.length, 0); h.writeUInt32LE(type, 4); return Buffer.concat([h, b]); };
writeFileSync('src/client/models/pistol.glb', Buffer.concat([head, chunk(J, 0x4e4f534a), chunk(B, 0x004e4942)]));
