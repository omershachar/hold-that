// The City drawn, and the Playground (src/sim/playground.js) with the same hands: every box as a tower of glass, stone or brick with its storeys and shopfronts, roofs and ledges, over streets painted on one ground with the sun's shadows in it; water and a far
// skyline outside the room's walls. Built from code, no image assets, and nothing here collides: a face drawn is a face of a box in the rules. Built once a battle; a frame only moves the sky.
import * as THREE from 'three';
import { mulberry, CITY, PLAY } from '../sim/index.js';
import { cityRoom } from './citylook.js';
import { canvasTex } from './sphere.js'; import { ROOM_EDGE, edgeAt, edgeGap } from './roomedge.js';

const tiled = (w, h, draw) => { const t = canvasTex(w, h, draw); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; return t; };
const S = CITY.storey, shade = (c, k) => 'rgb(' + c.map(v => Math.max(0, Math.min(255, v * k)) | 0).join() + ')';
// a tile is so many metres across and up: four windows by four storeys
const TILE = { glass: [12, S * 4], stone: [12, S * 4], brick: [10, S * 4], shop: [10, 4.5], roof: [8, 8], trim: [6, 6], bare: [12, S * 4] };
const PAINT = {
  // panes between thin mullions, each its own piece of sky, a dark band at every floor
  glass: () => tiled(512, 512, (g, N) => { const r = mulberry(31), c = N / 4; for (let j = 0; j < 4; j++) for (let i = 0; i < 8; i++) { const w = c / 2, x = i * w, y = j * c, k = 0.82 + r() * 0.3, gr = g.createLinearGradient(x, y, x + w * 0.6, y + c); gr.addColorStop(0, shade([150, 186, 206], k)); gr.addColorStop(0.55, shade([92, 134, 162], k)); gr.addColorStop(1, shade([64, 100, 128], k)); g.fillStyle = gr; g.fillRect(x, y, w, c); if (r() < 0.16) { g.fillStyle = 'rgba(238,226,196,0.55)'; g.fillRect(x + 4, y + 24, w - 8, 30 + r() * 40); } g.fillStyle = '#e4ebee'; g.fillRect(x, y, 4, c); } for (let j = 0; j < 4; j++) { g.fillStyle = '#4c6274'; g.fillRect(0, j * c, N, 16); g.fillStyle = '#dfe7ea'; g.fillRect(0, j * c + 16, N, 4); } }),
  // piers and deep windows, two panes each, with a sill that catches the light
  stone: () => tiled(512, 512, (g, N) => { const r = mulberry(47), c = N / 4; g.fillStyle = '#efe9dc'; g.fillRect(0, 0, N, N); for (let k = 0; k < 900; k++) { g.fillStyle = r() < 0.5 ? 'rgba(120,104,84,0.06)' : 'rgba(255,255,255,0.12)'; g.fillRect(r() * N, r() * N, 14, 3); } for (let j = 0; j < 4; j++) for (let i = 0; i < 4; i++) { const x = i * c + 26, y = j * c + 24, k = 0.7 + r() * 0.5; g.fillStyle = '#a89c88'; g.fillRect(x - 5, y - 5, 86, 82); g.fillStyle = shade([74, 98, 116], k); g.fillRect(x, y, 76, 74); g.fillStyle = 'rgba(210,228,238,0.35)'; g.beginPath(); g.moveTo(x, y + 60); g.lineTo(x + 50, y); g.lineTo(x + 70, y); g.lineTo(x + 6, y + 74); g.lineTo(x, y + 74); g.fill(); if (r() < 0.3) { g.fillStyle = '#d9cfb8'; g.fillRect(x, y, 76, 18 + r() * 30); } g.fillStyle = '#f7f2e8'; g.fillRect(x + 36, y, 4, 74); g.fillRect(x - 8, y + 74, 92, 7); g.fillStyle = 'rgba(70,58,44,0.4)'; g.fillRect(x - 8, y + 81, 92, 4); } }),
  brick: () => tiled(512, 512, (g, N) => { const r = mulberry(59), c = N / 4; g.fillStyle = '#d9cfc6'; g.fillRect(0, 0, N, N); for (let j = 0; j < 64; j++) for (let i = -1; i < 16; i++) { g.fillStyle = shade([226, 214, 204], 0.8 + r() * 0.3); g.fillRect(i * 32 + (j % 2) * 16, j * 8, 30, 6.5); } for (let j = 0; j < 4; j++) for (let i = 0; i < 4; i++) { const x = i * c + 36, y = j * c + 26, k = 0.7 + r() * 0.5; g.fillStyle = '#f3ece0'; g.fillRect(x - 8, y - 12, 72, 12); g.fillRect(x - 8, y + 76, 72, 8); g.fillStyle = '#40474c'; g.fillRect(x, y, 56, 76); g.fillStyle = shade([98, 124, 142], k); g.fillRect(x + 4, y + 4, 48, 32); g.fillRect(x + 4, y + 40, 48, 32); if (r() < 0.35) { g.fillStyle = '#e7dcc4'; g.fillRect(x + 4, y + 4, 48, 14 + r() * 40); } } }),
  // the ground floor: a sign band, wide windows, a door
  shop: plain => tiled(512, 256, (g, N, M) => { const r = mulberry(71), H = M || 256; g.fillStyle = '#3a3f44'; g.fillRect(0, 0, N, H); const signs = ['#b5483a', '#2f6f73', '#d29a35', '#4a5a86']; for (let i = 0; i < 4; i++) { const x = i * 128; g.fillStyle = signs[i]; g.fillRect(x + 4, 18, 120, 40); g.fillStyle = 'rgba(255,248,232,0.9)'; if (plain) g.fillRect(x + 4, 50, 120, 8); else for (let k = 0; k < 5; k++) g.fillRect(x + 22 + k * 18, 31, 10 + r() * 4, 13); g.fillStyle = '#8fb0bd'; g.fillRect(x + 10, 72, i % 2 ? 108 : 66, 150); g.fillStyle = 'rgba(255,226,168,0.55)'; g.fillRect(x + 10, 150, i % 2 ? 108 : 66, 72); if (!(i % 2)) { g.fillStyle = '#6a4a38'; g.fillRect(x + 84, 76, 36, 180); g.fillStyle = '#9cbcc6'; g.fillRect(x + 90, 84, 24, 80); } } g.fillStyle = '#c9c2b4'; g.fillRect(0, 0, N, 12); }),
  roof: () => tiled(256, 256, (g, N) => { const r = mulberry(83); g.fillStyle = '#b9b4aa'; g.fillRect(0, 0, N, N); for (let k = 0; k < 2600; k++) { g.fillStyle = r() < 0.5 ? 'rgba(90,86,80,0.25)' : 'rgba(246,242,232,0.35)'; g.fillRect(r() * N, r() * N, 2, 2); } g.strokeStyle = 'rgba(80,76,70,0.35)'; g.lineWidth = 2; g.strokeRect(0, 0, N, N); }),
  trim: () => tiled(256, 256, (g, N) => { g.fillStyle = '#ece6d9'; g.fillRect(0, 0, N, N); g.fillStyle = 'rgba(110,98,80,0.35)'; g.fillRect(0, 0, 3, N); g.fillRect(0, N - 6, N, 6); g.fillStyle = 'rgba(255,255,255,0.5)'; g.fillRect(0, 0, N, 5); }),
  // a wall with nothing in it: concrete as the boards left it, big panels with a joint between them, four small holes each. The boards' lines run along it, so you see how fast you go
  bare: () => tiled(512, 512, (g, N) => { const r = mulberry(101), c = N / 4; for (let j = 0; j < 4; j++) for (let i = 0; i < 4; i++) { g.fillStyle = shade([236, 232, 224], 0.94 + r() * 0.1); g.fillRect(i * c, j * c, c, c); } for (let y = 0; y < N; y += 16) { g.fillStyle = `rgba(96,80,62,${0.05 + r() * 0.1})`; g.fillRect(0, y, N, 2); } for (let k = 0; k < 1400; k++) { g.fillStyle = r() < 0.5 ? 'rgba(96,80,62,0.09)' : 'rgba(255,255,255,0.16)'; g.fillRect(r() * N, r() * N, 18, 2); }
    for (let j = 0; j < 4; j++) for (let i = 0; i < 4; i++) { const x = i * c, y = j * c; g.fillStyle = 'rgba(78,64,50,0.6)'; g.fillRect(x, y, c, 3); g.fillRect(x, y, 3, c); g.fillStyle = 'rgba(255,255,255,0.4)'; g.fillRect(x + 3, y + 3, c - 3, 2); g.fillStyle = 'rgba(70,58,46,0.6)'; for (const [a, b] of [[28, 30], [100, 30], [28, 98], [100, 98]]) { g.beginPath(); g.arc(x + a, y + b, 3, 0, 7); g.fill(); } } }),
};
const EDGE = [1, 0.98, 0.94], FACES = [[0, 1, 2], [0, -1, 2], [2, 1, 0], [2, -1, 0]];
const mod = (a, n) => ((a % n) + n) % n;

// what is painted on the asphalt, room by room. X: metres to the picture's, k: its pixels a metre
const GROUND = {
  // pavements round the blocks, lanes, crossings, the square
  city: (g, X, k) => { const half = CITY.block / 2 + 2, P = CITY.pitch;
    g.fillStyle = '#f1ead2'; for (let a = -CITY.n - 1; a <= CITY.n; a++) { const m = (a + 0.5) * P; for (let b = -CITY.size / 2; b < CITY.size / 2; b += 6) if (Math.abs(mod(b + P / 2, P) - P / 2) < half - 2) { g.fillRect(X(m) - 1.2, X(b), 2.4, 3 * k); g.fillRect(X(b), X(m) - 1.2, 3 * k, 2.4); } }
    for (let j = -CITY.n; j <= CITY.n; j++) for (let i = -CITY.n; i <= CITY.n; i++) { const x = i * P, z = j * P, mid = !i && !j; g.fillStyle = '#8c8a84'; g.fillRect(X(x - half) - 2, X(z - half) - 2, half * 2 * k + 4, half * 2 * k + 4); g.fillStyle = mid ? '#d8cdb4' : '#c3beb3'; g.fillRect(X(x - half), X(z - half), half * 2 * k, half * 2 * k);
      g.strokeStyle = 'rgba(90,84,74,0.28)'; g.lineWidth = 1; g.beginPath(); for (let a = -half; a <= half; a += 2) { g.moveTo(X(x + a), X(z - half)); g.lineTo(X(x + a), X(z + half)); g.moveTo(X(x - half), X(z + a)); g.lineTo(X(x + half), X(z + a)); } g.stroke();
      if (mid) for (const [q, c] of [[13, '#b8694c'], [11.6, '#e6dcc4'], [6, '#b8694c'], [5, '#e6dcc4']]) { g.fillStyle = c; g.beginPath(); g.arc(X(x), X(z), q * k, 0, 7); g.fill(); }
      g.fillStyle = 'rgba(244,240,226,0.85)'; for (const s of [-1, 1]) for (let a = 0; a < 5; a++) { const off = half + 1.2 + a * 2; if (off > P - half - 1) break; g.fillRect(X(x + s * (half - 3.4)) - 1.6 * k, X(z + off), 3.2 * k, 1 * k); g.fillRect(X(x + off), X(z + s * (half - 3.4)) - 1.6 * k, 1 * k, 3.2 * k); } } },
  // the street with its two pavements down to the alley, a road across its near end, and paving everywhere else
  playground: (g, X, k) => { const half = PLAY.size / 2, [a, b] = PLAY.street.x, near = PLAY.street.z[1], end = PLAY.wall.end, m = (a + b) / 2, walk = 2.4, rect = (x0, x1, z0, z1, c) => { g.fillStyle = c; g.fillRect(X(x0), X(z0), (x1 - x0) * k, (z1 - z0) * k); };
    const paved = (x0, x1, z0, z1) => { rect(x0, x1, z0, z1, '#c3beb3'); for (let z = z0, j = 0; z < z1; z += 8, j++) for (let x = x0, i = 0; x < x1; x += 8, i++) if ((i + j) % 2) rect(x, Math.min(x1, x + 8), z, Math.min(z1, z + 8), '#cdc7b9'); g.strokeStyle = 'rgba(80,74,64,0.75)'; g.lineWidth = 1.6; g.beginPath(); for (let x = x0; x <= x1; x += 4) { g.moveTo(X(x), X(z0)); g.lineTo(X(x), X(z1)); } for (let z = z0; z <= z1; z += 4) { g.moveTo(X(x0), X(z)); g.lineTo(X(x1), X(z)); } g.stroke(); };
    paved(b, half, -half, near); paved(-half, b, -half, end); paved(a, a + walk, end, near); paved(b - walk, b, end, near); for (const x of [a + walk, b - walk]) rect(x - 0.15, x + 0.15, end, near, '#8c8a84'); rect(b, half, near - 0.15, near + 0.15, '#8c8a84');
    for (let z = end + 6; z < near - 6; z += 6) rect(m - 0.1, m + 0.1, z, z + 3, '#f1ead2'); for (let x = b + 4; x < half; x += 6) rect(x, x + 3, (near + half) / 2 - 0.1, (near + half) / 2 + 0.1, '#f1ead2');
    for (const z of [near - 4, end + 1]) for (let x = a + walk + 0.7; x < b - walk - 0.8; x += 1.7) rect(x, x + 0.9, z, z + 3.2, 'rgba(244,240,226,0.85)'); },
};
// the ground, painted once: asphalt, what the room has on it, and where the sun throws every building's shadow (sun: the way to it)
function streets(boxes, sun, map, { size, floor }) {
  const px = 2048, k = px / size, X = v => (v + size / 2) * k;
  const t = canvasTex(px, px, g => { const r = mulberry(97); g.fillStyle = '#6b7076'; g.fillRect(0, 0, px, px); for (let i = 0; i < 9000; i++) { g.fillStyle = r() < 0.5 ? 'rgba(40,44,50,0.16)' : 'rgba(170,174,178,0.12)'; g.fillRect(r() * px, r() * px, 3, 3); }
    GROUND[map](g, X, k);
    // the shadows: each box's footprint swept away from the sun by its height, all in one path so that two never darken each other
    g.fillStyle = 'rgba(26,34,52,0.5)'; const layer = document.createElement('canvas'); layer.width = layer.height = px; const l = layer.getContext('2d'); l.fillStyle = '#1a2234'; const dx = -sun.x / sun.y, dz = -sun.z / sun.y;
    for (const b of boxes) { const lo = b.min.y - floor, hi = b.max.y - floor, c = []; for (const h of [lo, hi]) for (const [x, z] of [[b.min.x, b.min.z], [b.max.x, b.min.z], [b.max.x, b.max.z], [b.min.x, b.max.z]]) c.push([X(x + dx * h), X(z + dz * h)]);
      c.sort((p, q) => p[0] - q[0] || p[1] - q[1]); const cross = (o, p, q) => (p[0] - o[0]) * (q[1] - o[1]) - (p[1] - o[1]) * (q[0] - o[0]), hull = []; for (const pts of [c, [...c].reverse()]) { const from = hull.length; for (const p of pts) { while (hull.length >= from + 2 && cross(hull.at(-2), hull.at(-1), p) <= 0) hull.pop(); hull.push(p); } hull.pop(); }
      l.beginPath(); hull.forEach((p, i) => i ? l.lineTo(...p) : l.moveTo(...p)); l.fill(); }
    g.globalAlpha = 0.46; g.drawImage(layer, 0, 0); g.globalAlpha = 1; });
  t.anisotropy = 8; return t;
}

// the room's own walls and its ceiling, which are drawn as open sky: a line grid on them round the point nearest you, once you are near (roomedge.js). One mesh, not drawn at all when every wall is far
function edgeGrid({ size, floor }) {
  const mat = new THREE.ShaderMaterial({ side: THREE.BackSide, transparent: true, depthWrite: false, uniforms: { uEye: { value: new THREE.Vector3() }, uLo: { value: new THREE.Vector3() }, uHi: { value: new THREE.Vector3() } },
    vertexShader: 'varying vec3 vAt, vN; void main(){ vAt = position; vN = normal; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
    fragmentShader: `uniform vec3 uEye, uLo, uHi; varying vec3 vAt, vN; const float S = ${(1 / ROOM_EDGE.cell).toFixed(4)};
      float line(float v){ float w = fwidth(v) * S; return (1. - smoothstep(.6, 1.6, abs(fract(v * S - .5) - .5) / max(w, 1e-5))) * (1. - smoothstep(.2, .5, w)); }
      void main(){ vec3 n = abs(vN), to = vAt - uEye; if (vN.y < -.5) discard; float r = length(to * (1. - n)), k = dot(n, vN.x + vN.y + vN.z > 0. ? uHi : uLo) * (1. - smoothstep(${(ROOM_EDGE.wide * 0.35).toFixed(1)}, ${ROOM_EDGE.wide.toFixed(1)}, r));
        vec2 p = n.x > .5 ? vAt.zy : n.y > .5 ? vAt.xz : vAt.xy; float a = max(line(p.x), line(p.y)) * k, close = 1. - smoothstep(2., 6., abs(dot(to, n))); if (close > 0.) a = max(a, max(line(p.x * 4.), line(p.y * 4.)) * k * close * .5); // (at the wall itself two metres are the whole view: finer lines come in between)
        if (a < .01) discard; gl_FragColor = vec4(.02, .06, .09, a * .85); }` });
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(size - 0.04, -2 * floor - 0.04, size - 0.04), mat); mesh.visible = false; mesh.renderOrder = 2; const h = size / 2, u = mat.uniforms;
  return { mesh, mat, tick(eye) { mesh.visible = edgeGap(eye, { size, floor }) < ROOM_EDGE.far; if (!mesh.visible) return; u.uEye.value.copy(eye); u.uLo.value.set(edgeAt(h + eye.x), 0, edgeAt(h + eye.z)); u.uHi.value.set(edgeAt(h - eye.x), edgeAt(-floor - eye.y), edgeAt(h - eye.z)); } };
}

// the room for these boxes (map: which of citylook.js's): { group, tick(camera), dispose() }
export function buildCityRoom(map, stars, sun, haze, zenith) {
  const group = new THREE.Group(), bk = {}, room = cityRoom(map), size = room.size, y0 = room.floor, rd = mulberry(stars.length * 7 + 5); for (const k in TILE) bk[k] = { pos: [], nor: [], uv: [], col: [], idx: [] };
  const quad = (look, pts, nor, uvs, cols) => { const b = bk[look], n = b.pos.length / 3; pts.forEach((p, i) => { b.pos.push(...p); b.nor.push(...nor); b.uv.push(...uvs[i]); b.col.push(...cols[i]); }); b.idx.push(n, n + 1, n + 2, n, n + 2, n + 3); };
  // a wall in strips: darker toward the street, where the sky is narrow
  const dim = y => 0.6 + 0.4 * Math.min(1, Math.max(0, (y - y0) / 26));
  const side = (look, s, [axis, sg, along], from, to, col, base) => { const [tw, th] = TILE[look], A = ['x', 'y', 'z'], c = s.c[A[along]], h = s.h[A[along]], fix = s.c[A[axis]] + sg * s.h[A[axis]], fl = Math.max(1, Math.round(h * 2 / tw * 4)) / 4, nor = [0, 0, 0]; nor[axis] = sg; // (whole windows across: a tile is stretched a little to fit)
    const flip = (axis === 0 ? -1 : 1) * sg, at = (u, y) => { const p = [0, y, 0]; p[axis] = fix; p[along] = c + flip * u * h; return p; }; const cut = [from, ...[y0 + 9, y0 + 26].filter(y => y > from && y < to), to];
    for (let i = 1; i < cut.length; i++) { const a = cut[i - 1], b = cut[i], ca = col.map(v => v * dim(a)), cb = col.map(v => v * dim(b)); quad(look, [at(-1, a), at(1, a), at(1, b), at(-1, b)], nor, [[0, (a - base) / th], [fl, (a - base) / th], [fl, (b - base) / th], [0, (b - base) / th]], [ca, ca, cb, cb]); } };
  const flat = (look, s, y, up, col) => { const [tw, th] = TILE[look], { min: a, max: b } = s, p = [[a.x, y, b.z], [b.x, y, b.z], [b.x, y, a.z], [a.x, y, a.z]]; if (up < 0) p.reverse(); const d = col.map(v => v * (up > 0 ? 1 : 0.62)); quad(look, p, [0, up, 0], p.map(q => [q[0] / tw, q[2] / th]), [d, d, d, d]); };
  const skinOf = room.skins(rd);
  for (const s of stars) { const k = skinOf(s), shop = !k.under && k.look !== 'bare' && s.min.y - y0 < 0.1, from = shop ? y0 + 4.5 : s.min.y, to = s.max.y - (k.cap || 0);
    for (const f of FACES) { if (shop) side('shop', s, f, y0, from, [1, 1, 1], y0); side(k.look, s, f, from, to, k.col, s.min.y); if (k.cap) side('trim', s, f, to, s.max.y, EDGE, to); }
    if (k.top) flat(k.top, s, s.max.y, 1, k.under ? k.col : EDGE); if (k.under) flat(k.under, s, s.min.y, -1, k.col); }
  const mats = {}; for (const k in bk) { const b = bk[k]; if (!b.idx.length) continue; mats[k] = new THREE.MeshLambertMaterial({ map: PAINT[k](room.plain), vertexColors: true }); const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(b.pos, 3)); geo.setAttribute('normal', new THREE.Float32BufferAttribute(b.nor, 3)); geo.setAttribute('uv', new THREE.Float32BufferAttribute(b.uv, 2)); geo.setAttribute('color', new THREE.Float32BufferAttribute(b.col, 3)); geo.setIndex(b.idx); group.add(new THREE.Mesh(geo, mats[k])); }
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(size, size).rotateX(-Math.PI / 2), mats.ground = new THREE.MeshLambertMaterial({ map: streets(stars, sun, map, room) })); ground.position.y = y0; group.add(ground);
  // outside: water to the horizon, a low quay wall where the room ends, and another city across it in the haze
  const sea = new THREE.Mesh(new THREE.CircleGeometry(860, 48).rotateX(-Math.PI / 2), mats.sea = new THREE.MeshBasicMaterial({ color: 0x6f9db4 })); sea.position.y = y0 - 1.5; group.add(sea);
  mats.quay = new THREE.MeshLambertMaterial({ color: 0xd8d0c0 }); const half = size / 2; for (const [x, z, w, d] of [[half + 0.4, 0, 0.8, size + 1.6], [-half - 0.4, 0, 0.8, size + 1.6], [0, half + 0.4, size, 0.8], [0, -half - 0.4, size, 0.8]]) { const m = new THREE.Mesh(new THREE.BoxGeometry(w, 3.2, d), mats.quay); m.position.set(x, y0 - 0.5, z); group.add(m); }
  const far = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), mats.far = new THREE.MeshLambertMaterial({ color: 0xffffff }), 150), m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), tint = new THREE.Color(); for (let i = 0; i < 150; i++) { const a = i / 150 * Math.PI * 2 + rd() * 0.05, d = 400 + rd() * 170, h = 25 + Math.pow(rd(), 2) * 150, w = 18 + rd() * 26; m4.compose(new THREE.Vector3(Math.cos(a) * d, y0 + h / 2 - 2, Math.sin(a) * d), q, new THREE.Vector3(w, h, w)); far.setMatrixAt(i, m4); far.setColorAt(i, tint.setRGB(0.62 + rd() * 0.2, 0.66 + rd() * 0.16, 0.72 + rd() * 0.14)); } far.frustumCulled = false; group.add(far);
  const dome = new THREE.SphereGeometry(300, 32, 20), sp = dome.attributes.position, sc = [], lo = new THREE.Color(haze), hi = new THREE.Color(zenith), warm = new THREE.Color(0xfff1d6), d = new THREE.Vector3(), c = new THREE.Color();
  for (let i = 0; i < sp.count; i++) { d.fromBufferAttribute(sp, i).normalize(); const sd = Math.max(0, d.dot(sun)); c.copy(lo).lerp(hi, Math.min(1, Math.pow(Math.max(0, d.y), 0.7) * 1.25)).lerp(warm, Math.min(1, Math.pow(sd, 6) * 0.5 + Math.pow(sd, 80) * 0.6)); sc.push(c.r, c.g, c.b); } dome.setAttribute('color', new THREE.Float32BufferAttribute(sc, 3));
  const sky = new THREE.Mesh(dome, mats.sky = new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide, fog: false, depthWrite: false, depthTest: false })); sky.renderOrder = -10; sky.frustumCulled = false; group.add(sky);
  const edge = edgeGrid(room); mats.edge = edge.mat; group.add(edge.mesh);
  return { group, tick: cam => edge.tick(cam.getWorldPosition(sky.position)), dispose: () => { group.traverse(o => { if (o.geometry) o.geometry.dispose(); }); for (const m of Object.values(mats)) { if (m.map) m.map.dispose(); m.dispose(); } } };
}
