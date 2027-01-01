// The City drawn, and the Playground (src/sim/playground.js) with the same hands: every box as a tower of glass, stone or brick with its storeys and shopfronts, roofs and ledges, over streets painted on one ground with the sun's shadows in it; water and a far
// skyline outside the room's walls. Built from code, no image assets, and nothing here collides: a face drawn is a face of a box in the rules. Built once a battle; a frame only moves the sky.
import * as THREE from 'three';
import { mulberry, CITY, PLAY, ROOFS, OPEN, GREAT, quayWall } from '../sim/index.js';
import { cityRoom } from './citylook.js';
import { canvasTex } from './sphere.js'; import { ROOM_EDGE, edgeAt, edgeGap } from './roomedge.js'; import { buildCityRim } from './cityrim.js'; import { buildGreat, ofTree } from './greatroom.js'; import { bulge } from './greatlook.js'; const NONE = new THREE.Vector3(0, 0, 0);

const tiled = (w, h, draw) => { const t = canvasTex(w, h, draw); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; return t; };
const S = CITY.storey, shade = (c, k) => 'rgb(' + c.map(v => Math.max(0, Math.min(255, v * k)) | 0).join() + ')';
// a tile is so many metres across and up: four windows by four storeys
const TILE = { glass: [12, S * 4], stone: [12, S * 4], brick: [10, S * 4], shop: [10, 4.5], roof: [8, 8], trim: [6, 6], bare: [12, S * 4], rubble: [6, 6], timber: [6, S * 2], tile: [4, 4], bark: [4, 8], leaf: [7, 7], grass: [12, 12] };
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
  // the old town and the wood: courses of rough stones; a timbered wall, two windows by two storeys; roof tiles; bark; leaves; grass
  rubble: () => tiled(512, 512, (g, N) => { const r = mulberry(113), h = N / 10; g.fillStyle = '#8d8577'; g.fillRect(0, 0, N, N); for (let j = 0; j < 10; j++) for (let x = -(j % 3) * 22; x < N; ) { const w = 44 + r() * 56; g.fillStyle = shade([226, 216, 198], 0.78 + r() * 0.3); g.beginPath(); g.roundRect(x + 2, j * h + 2, w - 4, h - 4, 7); g.fill(); g.fillStyle = 'rgba(255,255,255,0.25)'; g.fillRect(x + 7, j * h + 4, w - 14, 3); x += w; } }),
  timber: () => tiled(512, 512, (g, N) => { const r = mulberry(127), c = N / 2; g.fillStyle = '#f6eedd'; g.fillRect(0, 0, N, N); for (let k = 0; k < 700; k++) { g.fillStyle = 'rgba(120,96,66,0.07)'; g.fillRect(r() * N, r() * N, 16, 4); } const W = '#5b3d28', beam = (x, y, w, h) => { g.fillStyle = W; g.fillRect(x, y, w, h); g.fillStyle = 'rgba(255,220,180,0.16)'; g.fillRect(x, y, w, 3); };
    for (let j = 0; j < 2; j++) { beam(0, j * c, N, 18); beam(0, j * c + 150, N, 10); for (let i = 0; i < 2; i++) { const x = i * c, y = j * c; beam(x, y, 16, c); beam(x + c / 2 + 74, y, 11, c); g.strokeStyle = W; g.lineWidth = 11; g.beginPath(); g.moveTo(x + 16, y + c); g.lineTo(x + 62, y + 158); g.stroke(); g.fillStyle = i ^ j ? '#3f7a6a' : '#a8432f'; g.fillRect(x + 62, y + 52, 26, 92); g.fillRect(x + 164, y + 52, 26, 92); g.fillStyle = '#4b3423'; g.fillRect(x + 88, y + 48, 76, 100); g.fillStyle = r() < 0.4 ? '#ffd98c' : '#54707c'; g.fillRect(x + 94, y + 54, 30, 88); g.fillRect(x + 129, y + 54, 30, 88); } } }),
  tile: () => tiled(256, 256, (g, N) => { const r = mulberry(131), h = N / 8; g.fillStyle = '#b9a69a'; g.fillRect(0, 0, N, N); for (let j = 0; j < 8; j++) for (let i = -1; i < 9; i++) { const x = i * 32 + (j % 2) * 16; g.fillStyle = shade([244, 232, 224], 0.76 + r() * 0.3); g.beginPath(); g.roundRect(x + 1, j * h, 30, h - 3, [0, 0, 13, 13]); g.fill(); } }),
  bark: () => tiled(256, 512, (g, N, M) => { const r = mulberry(137), H = M || 512; g.fillStyle = '#b8a48c'; g.fillRect(0, 0, N, H); for (let k = 0; k < 260; k++) { g.fillStyle = r() < 0.55 ? `rgba(58,40,26,${0.14 + r() * 0.3})` : 'rgba(255,236,206,0.2)'; g.fillRect(r() * N, r() * H, 3 + r() * 7, 40 + r() * 130); } }),
  leaf: () => tiled(256, 256, (g, N) => { const r = mulberry(139); g.fillStyle = '#a9b89a'; g.fillRect(0, 0, N, N); for (let k = 0; k < 900; k++) { g.fillStyle = shade([232, 244, 214], 0.52 + r() * 0.56); g.beginPath(); g.ellipse(r() * N, r() * N, 5 + r() * 8, 3 + r() * 5, r() * 3, 0, 7); g.fill(); } }),
  grass: () => tiled(256, 256, (g, N) => { g.fillStyle = GRASS; g.fillRect(0, 0, N, N); blades(g, mulberry(149), N, N, 2600); }),
};
const GRASS = '#7fa457', blades = (g, r, w, h, n) => { for (let k = 0; k < n; k++) { g.fillStyle = r() < 0.5 ? 'rgba(52,92,40,0.22)' : 'rgba(206,224,128,0.24)'; g.fillRect(r() * w, r() * h, 2, 4 + r() * 5); } };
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
  // the streets between the blocks, a pavement round each, and the yard paved
  rooftops: (g, X, k) => { const P = ROOFS.pitch, half = ROOFS.block / 2 + 2.4, end = ROOFS.size / 2;
    g.fillStyle = '#f1ead2'; for (let a = -ROOFS.n - 1; a <= ROOFS.n; a++) { const m = (a + 0.5) * P; for (let b = -end; b < end; b += 6) if (Math.abs(mod(b + P / 2, P) - P / 2) < half - 2) { g.fillRect(X(m) - 1.2, X(b), 2.4, 3 * k); g.fillRect(X(b), X(m) - 1.2, 3 * k, 2.4); } }
    for (let j = -ROOFS.n; j <= ROOFS.n; j++) for (let i = -ROOFS.n; i <= ROOFS.n; i++) { const x = i * P, z = j * P; g.fillStyle = '#8c8a84'; g.fillRect(X(x - half) - 2, X(z - half) - 2, half * 2 * k + 4, half * 2 * k + 4); g.fillStyle = '#c3beb3'; g.fillRect(X(x - half), X(z - half), half * 2 * k, half * 2 * k);
      g.strokeStyle = 'rgba(80,74,64,0.5)'; g.lineWidth = 1.4; g.beginPath(); for (let a = -half; a <= half; a += 4) { g.moveTo(X(x + a), X(z - half)); g.lineTo(X(x + a), X(z + half)); g.moveTo(X(x - half), X(z + a)); g.lineTo(X(x + half), X(z + a)); } g.stroke(); } },
  // grass where nothing is built; roads and pavements round every block; the two old rooms' streets as they are at home; cobbles in the old town; a paved quay along the water
  opencity: (g, X, k, boxes) => { const O = OPEN, r = mulberry(211), rect = (x0, x1, z0, z1, c) => { g.fillStyle = c; g.fillRect(X(x0), X(z0), (x1 - x0) * k, (z1 - z0) * k); }, half = O.size / 2, near = (s, p) => Math.abs(s.c.x) < half && s.part === p && s.min.y < O.floor + 0.2;
    const grass = (x0, x1, z0, z1) => { rect(x0, x1, z0, z1, GRASS); g.save(); g.translate(X(x0), X(z0)); blades(g, r, (x1 - x0) * k, (z1 - z0) * k, (x1 - x0) * (z1 - z0) / 5 | 0); g.restore(); };
    grass(-half, half, -half, -136); grass(136, half, -200, 24);
    g.save(); g.beginPath(); g.rect(X(-132), X(-132), 264 * k, 264 * k); g.clip(); GROUND.playground(g, X, k); g.restore();
    g.save(); g.translate(O.roofs[0] * k, O.roofs[1] * k); GROUND.rooftops(g, X, k); g.restore();
    const flags = (x0, x1, z0, z1, d, line) => { g.strokeStyle = line; g.lineWidth = 1; g.beginPath(); for (let x = Math.ceil(x0 / d) * d; x <= x1; x += d) { g.moveTo(X(x), X(z0)); g.lineTo(X(x), X(z1)); } for (let z = Math.ceil(z0 / d) * d; z <= z1; z += d) { g.moveTo(X(x0), X(z)); g.lineTo(X(x1), X(z)); } g.stroke(); };
    // the streets' blocks: a pavement, and lanes between them
    for (const { from, n, pitch = O.blocks.pitch, side = O.blocks.side } of O.quarters) { const h = side / 2 + 2.2; for (let j = 0; j < n[1]; j++) for (let i = 0; i < n[0]; i++) { const x = from[0] + i * pitch, z = from[1] + j * pitch, e = pitch / 2; for (let a = -e; a < e; a += 6) { rect(x + e - 0.2, x + e + 0.2, z + a, z + a + 3, '#f1ead2'); rect(x + a, x + a + 3, z + e - 0.2, z + e + 0.2, '#f1ead2'); } }
      for (let j = 0; j < n[1]; j++) for (let i = 0; i < n[0]; i++) { const x = from[0] + i * pitch, z = from[1] + j * pitch; rect(x - h - 0.4, x + h + 0.4, z - h - 0.4, z + h + 0.4, '#8c8a84'); rect(x - h, x + h, z - h, z + h, '#c3beb3'); flags(x - h, x + h, z - h, z + h, 2, 'rgba(90,84,74,0.28)'); for (const s of [-1, 1]) for (let a = 0; a < 5; a++) { const o = h + 1.2 + a * 1.9; if (o > pitch - h - 1) break; rect(x + s * (h - 3.4) - 1.6, x + s * (h - 3.4) + 1.6, z + o, z + o + 1, '#f4f0e2'); rect(x + o, x + o + 1, z + s * (h - 3.4) - 1.6, z + s * (h - 3.4) + 1.6, '#f4f0e2'); } } }
    for (const [i, j] of O.squares) { const x = O.blocks.from[0] + i * O.blocks.pitch, z = O.blocks.from[1] + j * O.blocks.pitch, h = O.blocks.side / 2 + 2; for (const [q, c] of [[h, '#d8cdb4'], [13, '#b8694c'], [11.6, '#e6dcc4'], [7, '#b8694c'], [6, '#e6dcc4']]) { g.fillStyle = c; g.beginPath(); if (q === h) g.rect(X(x - h), X(z - h), h * 2 * k, h * 2 * k); else g.arc(X(x), X(z), q * k, 0, 7); g.fill(); } }
    // the old town: cobbles inside its wall and a road of them through its gates to the bridge, and a path into the wood
    { const [tx, tz] = O.town.at, w = O.town.gate[0] / 2 - 1; g.fillStyle = '#a99c86'; g.beginPath(); g.arc(X(tx), X(tz), (O.town.r - 2) * k, 0, 7); g.fill(); rect(tx - w, tx + w, tz - O.town.r - 10, -176, '#a99c86'); rect(tx - O.town.square, tx + O.town.square, tz - O.town.square, tz + O.town.square, '#cdbd9c'); rect(tx, 230, -186, -180, '#b59f78'); rect(-48, -42, -240, -180, '#b59f78');
      for (let i = 0; i < 26000; i++) { const a = r() * 6.283, d = Math.sqrt(r()) * (O.town.r - 7), x = tx + Math.cos(a) * d, z = tz + Math.sin(a) * d; g.fillStyle = r() < 0.5 ? 'rgba(70,58,42,0.3)' : 'rgba(255,246,222,0.32)'; g.fillRect(X(x), X(z), 3, 2.4); } }
    // the quay: pale flags along the water, on both its sides
    const L = document.createElement('canvas'); L.width = L.height = g.canvas.width; const q = L.getContext('2d'); q.fillStyle = '#cfc6b2'; for (const [x0, x1, z0, z1] of O.river) if (z0 > -190) q.fillRect(X(x0 - 6), X(z0 - 6), (x1 - x0 + 12) * k, (z1 - z0 + 12) * k); g.drawImage(L, 0, 0); for (const [x0, x1, z0, z1] of O.river) if (z0 > -190) flags(x0 - 6, x1 + 6, z0 - 6, z1 + 6, 3, 'rgba(90,80,62,0.3)');
    for (const s of boxes) if (near(s, 'trunk')) { g.fillStyle = 'rgba(70,56,34,0.4)'; g.beginPath(); g.arc(X(s.c.x), X(s.c.z), (s.h.x + 2.2) * k, 0, 7); g.fill(); } },
};
// the ground, painted once: asphalt, what the room has on it, and where the sun throws every building's shadow (sun: the way to it)
function streets(boxes, sun, map, { size, floor, fine }) {
  const px = fine || 2048, k = px / size, X = v => (v + size / 2) * k;
  const t = canvasTex(px, px, g => { const r = mulberry(97); g.fillStyle = '#6b7076'; g.fillRect(0, 0, px, px); for (let i = 0; i < 9000; i++) { g.fillStyle = r() < 0.5 ? 'rgba(40,44,50,0.16)' : 'rgba(170,174,178,0.12)'; g.fillRect(r() * px, r() * px, 3, 3); }
    GROUND[map](g, X, k, boxes);
    // the shadows: each box's footprint swept away from the sun by its height, all in one path so that two never darken each other
    g.fillStyle = 'rgba(26,34,52,0.5)'; const layer = document.createElement('canvas'); layer.width = layer.height = px; const l = layer.getContext('2d'); l.fillStyle = '#1a2234'; const dx = -sun.x / sun.y, dz = -sun.z / sun.y;
    for (const b of boxes) { if (b.max.y <= floor + 0.4) continue; const lo = b.min.y - floor, hi = b.max.y - floor, c = []; for (const h of [lo, hi]) for (const [x, z] of [[b.min.x, b.min.z], [b.max.x, b.min.z], [b.max.x, b.max.z], [b.min.x, b.max.z]]) c.push([X(x + dx * h), X(z + dz * h)]);
      c.sort((p, q) => p[0] - q[0] || p[1] - q[1]); const cross = (o, p, q) => (p[0] - o[0]) * (q[1] - o[1]) - (p[1] - o[1]) * (q[0] - o[0]), hull = []; for (const pts of [c, [...c].reverse()]) { const from = hull.length; for (const p of pts) { while (hull.length >= from + 2 && cross(hull.at(-2), hull.at(-1), p) <= 0) hull.pop(); hull.push(p); } hull.pop(); }
      l.beginPath(); hull.forEach((p, i) => i ? l.lineTo(...p) : l.moveTo(...p)); l.fill(); }
    g.globalAlpha = 0.46; g.drawImage(layer, 0, 0); g.globalAlpha = 1; });
  t.anisotropy = 8; return t;
}

// the room's own walls and its ceiling, which are drawn as open sky: a line grid on them round the point nearest you, once you are near (roomedge.js). One mesh, not drawn at all when every wall is far
// (land: the Open City has no side walls, only its ceiling: past its edge is open space, sim/brink.js. great: with the land of the Great Tree, and then the ceiling is as high as the sky over that is)
function edgeGrid({ size, floor, land, great }) { const top = great ? great.top : -floor, wide = great ? great.x[1] + size / 2 : size;
  const mat = new THREE.ShaderMaterial({ side: THREE.BackSide, transparent: true, depthWrite: false, uniforms: { uEye: { value: new THREE.Vector3() }, uLo: { value: new THREE.Vector3() }, uHi: { value: new THREE.Vector3() } },
    vertexShader: 'varying vec3 vAt, vN; void main(){ vAt = position; vN = normal; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
    fragmentShader: `uniform vec3 uEye, uLo, uHi; varying vec3 vAt, vN; const float S = ${(1 / ROOM_EDGE.cell).toFixed(4)};
      float line(float v){ float w = fwidth(v) * S; return (1. - smoothstep(.6, 1.6, abs(fract(v * S - .5) - .5) / max(w, 1e-5))) * (1. - smoothstep(.2, .5, w)); }
      void main(){ vec3 n = abs(vN), to = vAt - uEye; if (vN.y < ${land ? '.5' : '-.5'}) discard; float r = length(to * (1. - n)), k = dot(n, vN.x + vN.y + vN.z > 0. ? uHi : uLo) * (1. - smoothstep(${(ROOM_EDGE.wide * 0.35).toFixed(1)}, ${ROOM_EDGE.wide.toFixed(1)}, r));
        vec2 p = n.x > .5 ? vAt.zy : n.y > .5 ? vAt.xz : vAt.xy; float a = max(line(p.x), line(p.y)) * k, close = 1. - smoothstep(2., 6., abs(dot(to, n))); if (close > 0.) a = max(a, max(line(p.x * 4.), line(p.y * 4.)) * k * close * .5); // (at the wall itself two metres are the whole view: finer lines come in between)
        if (a < .01) discard; gl_FragColor = vec4(.02, .06, .09, a * .85); }` });
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(wide - 0.04, top - floor - 0.04, size - 0.04).translate((wide - size) / 2, (top + floor) / 2, 0), mat); mesh.visible = false; mesh.renderOrder = 2; const h = size / 2, u = mat.uniforms;
  return { mesh, mat, tick(eye) { mesh.visible = (great ? top - eye.y : edgeGap(eye, { size, floor })) < ROOM_EDGE.far; if (!mesh.visible) return; u.uEye.value.copy(eye); u.uLo.value.set(edgeAt(h + eye.x), 0, edgeAt(h + eye.z)); u.uHi.value.set(edgeAt(h - eye.x), edgeAt(top - eye.y), edgeAt(h - eye.z)); } };
}

// the tops of the slabs of land, one mesh, the ground's picture laid over all of them
function landTop(slabs, size) { const pos = [], uv = [], nor = [], idx = []; for (const { min: a, max: b } of slabs) { const n = pos.length / 3; for (const [x, z] of [[a.x, b.z], [b.x, b.z], [b.x, a.z], [a.x, a.z]]) { pos.push(x, 0, z); nor.push(0, 1, 0); uv.push(x / size + 0.5, 0.5 - z / size); } idx.push(n, n + 1, n + 2, n, n + 2, n + 3); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); return g; }
// the river: its surface, one mesh, each reach drawn along the way it runs, and the picture on it goes with it as fast as the water does (no bed is seen: the water is not clear)
function water({ river, water: under, flow }, y0, mats) { const pos = [], uv = [], idx = [], T = 16; for (const [x0, x1, z0, z1, dx, dz] of river) { const n = pos.length / 3; for (const [x, z] of [[x0, z1], [x1, z1], [x1, z0], [x0, z0]]) { pos.push(x, y0 - under, z); uv.push((x * dz + z * dx) / T, (x * dx + z * dz) / T); } idx.push(n, n + 1, n + 2, n, n + 2, n + 3); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx);
  const map = tiled(512, 512, (c, N) => { const r = mulberry(163); c.fillStyle = '#3f8fa6'; c.fillRect(0, 0, N, N); for (let k = 0; k < 420; k++) { const x = r() * N, y = r() * N, l = 20 + r() * 70; c.strokeStyle = r() < 0.5 ? 'rgba(24,82,108,0.4)' : r() < 0.7 ? 'rgba(126,196,206,0.42)' : 'rgba(236,250,250,0.6)'; c.lineWidth = 2 + r() * 3; for (const ox of [0, -N, N]) for (const oy of [0, -N, N]) { c.beginPath(); c.moveTo(x + ox, y + oy); c.quadraticCurveTo(x + ox + 7, y + oy + l / 2, x + ox, y + oy + l); c.stroke(); } } });
  mats.water = new THREE.MeshBasicMaterial({ map }); const t0 = performance.now(); return { mesh: new THREE.Mesh(g, mats.water), tick() { map.offset.y = -((performance.now() - t0) / 1000 * flow / T % 1); } }; }

export const CITY_MAT = { uUp: { value: 0 }, uTime: { value: 0 }, uSun: { value: new THREE.Vector3(0.55, 0.72, 0.42).normalize() } };
/* A flat face has one normal, so the sun, the sky and the shade fall on all of it alike: they are worked out at its corners and not again at every pixel, which on an integrated chip was half the price of the city.
   The sum is three's own (MeshLambertMaterial), so the picture is the same. A lamp near by (a flag's) is still lit pixel by pixel, and only where it reaches */
// the lights a corner reads, declared as three declares them. Its whole list (lights_pars_begin) cannot be put in a vertex shader from three r188 on: one of its functions asks for dFdx, which only a pixel has
const DAY_LIGHTS = `uniform vec3 ambientLightColor;
#if NUM_DIR_LIGHTS > 0
struct DirectionalLight { vec3 direction; vec3 color; };
uniform DirectionalLight directionalLights[ NUM_DIR_LIGHTS ];
#endif
#if NUM_HEMI_LIGHTS > 0
struct HemisphereLight { vec3 direction; vec3 skyColor; vec3 groundColor; };
uniform HemisphereLight hemisphereLights[ NUM_HEMI_LIGHTS ];
vec3 getHemisphereLightIrradiance( const in HemisphereLight hemiLight, const in vec3 normal ) { return mix( hemiLight.groundColor, hemiLight.skyColor, 0.5 * dot( normal, hemiLight.direction ) + 0.5 ); }
#endif`;
const flatLit = (o, glass = false) => { const m = new THREE.MeshLambertMaterial(o); m.customProgramCacheKey = () => glass ? 'flatlit-glass' : 'flatlit'; m.onBeforeCompile = p => {
  if (glass) { p.uniforms.uUp = CITY_MAT.uUp; p.uniforms.uSun = CITY_MAT.uSun; }
  p.vertexShader = p.vertexShader.replace('#include <common>', '#include <common>\n' + DAY_LIGHTS + '\nvarying vec3 vDay;' + (glass ? '\nvarying vec3 vWorldN, vWorldP;' : '')).replace('#include <defaultnormal_vertex>', `#include <defaultnormal_vertex>
    ${glass ? 'vWorldN = normalize(mat3(modelMatrix) * objectNormal); vWorldP = (modelMatrix * vec4(position, 1.0)).xyz;' : ''}
    vec3 dayN = normalize(transformedNormal); vDay = ambientLightColor;
    #if NUM_DIR_LIGHTS > 0
    #pragma unroll_loop_start
    for (int i = 0; i < NUM_DIR_LIGHTS; i ++) { vDay += saturate(dot(dayN, directionalLights[ i ].direction)) * directionalLights[ i ].color; }
    #pragma unroll_loop_end
    #endif
    #if NUM_HEMI_LIGHTS > 0
    #pragma unroll_loop_start
    for (int i = 0; i < NUM_HEMI_LIGHTS; i ++) { vDay += getHemisphereLightIrradiance(hemisphereLights[ i ], dayN); }
    #pragma unroll_loop_end
    #endif`);
  p.fragmentShader = p.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vDay;' + (glass ? '\nuniform float uUp;\nuniform vec3 uSun;\nvarying vec3 vWorldN, vWorldP;' : '')).replace('#include <lights_lambert_fragment>', '').replace('#include <lights_fragment_maps>', '').replace('#include <lights_fragment_end>', '').replace('#include <lights_fragment_begin>', `vec3 day = vDay;
    #if NUM_POINT_LIGHTS > 0
    vec3 lampTo; IncidentLight lamp;
    #pragma unroll_loop_start
    for (int i = 0; i < NUM_POINT_LIGHTS; i ++) { lampTo = pointLights[ i ].position + vViewPosition; if (dot(lampTo, lampTo) < pointLights[ i ].distance * pointLights[ i ].distance) { getPointLightInfo(pointLights[ i ], - vViewPosition, lamp); day += saturate(dot(normal, lamp.direction)) * lamp.color; } }
    #pragma unroll_loop_end
    #endif
    reflectedLight.directDiffuse = day * BRDF_Lambert(diffuseColor.rgb);${glass ? `
    if (uUp > 0.5) { vec3 gV = normalize(cameraPosition - vWorldP), gN = normalize(vWorldN), gH = normalize(uSun + gV); float gF = pow(1.0 - max(dot(gN, gV), 0.0), 3.0), gS = pow(max(dot(gN, gH), 0.0), 42.0), gP = smoothstep(0.32, 0.62, diffuseColor.b); reflectedLight.directDiffuse += (vec3(0.72, 0.88, 1.0) * gF * 0.36 + vec3(1.0, 0.96, 0.84) * gS * 0.85) * gP * uUp; }` : ''}`); }; return m; };

// the room for these boxes (map: which of citylook.js's): { group, tick(camera), dispose() }
// (the land of the Great Tree, where a world has it, is drawn with the city's stone; what stands on it is greatroom.js's, and takes none of the city's dice, nor do the pieces more its land's own wall has: every house keeps its colour)
export function buildCityRoom(map, all, sun, haze, zenith) {
  const great = all.some(s => s.part === 'land') ? GREAT : null, stars = great ? all.filter(s => !ofTree(s) && s.part !== 'land') : all;
  CITY_MAT.uSun.value.copy(sun).normalize();
  const group = new THREE.Group(), bk = {}, room = { ...cityRoom(map), great }, size = room.size, y0 = room.floor, walls = great => quayWall({ size, floor: y0, river: room.land ? room.land.river : [], great }), rd = mulberry((stars.length - (great ? walls(true).filter(b => !b[6]).length - walls(false).filter(b => !b[6]).length : 0)) * 7 + 5); let bin = '';
  const quad = (look, pts, nor, uvs, cols) => { const b = bk[look + bin] || (bk[look + bin] = { look, pos: [], nor: [], uv: [], col: [], idx: [] }), n = b.pos.length / 3; pts.forEach((p, i) => { b.pos.push(...p); b.nor.push(...nor); b.uv.push(...uvs[i]); b.col.push(...cols[i]); }); b.idx.push(n, n + 1, n + 2, n, n + 2, n + 3); };
  // a wall in strips: darker toward the street, where the sky is narrow
  const dim = y => 0.6 + 0.4 * Math.min(1, Math.max(0, (y - y0) / 26));
  const side = (look, s, [axis, sg, along], from, to, col, base) => { const [tw, th] = TILE[look], A = ['x', 'y', 'z'], c = s.c[A[along]], h = s.h[A[along]], fix = s.c[A[axis]] + sg * s.h[A[axis]], fl = Math.max(1, Math.round(h * 2 / tw * 4)) / 4, nor = [0, 0, 0]; nor[axis] = sg; // (whole windows across: a tile is stretched a little to fit)
    const flip = (axis === 0 ? -1 : 1) * sg, at = (u, y) => { const p = [0, y, 0]; p[axis] = fix; p[along] = c + flip * u * h; return p; }; const cut = [from, ...[y0 + 9, y0 + 26].filter(y => y > from && y < to), to];
    for (let i = 1; i < cut.length; i++) { const a = cut[i - 1], b = cut[i], ca = col.map(v => v * dim(a)), cb = col.map(v => v * dim(b)); quad(look, [at(-1, a), at(1, a), at(1, b), at(-1, b)], nor, [[0, (a - base) / th], [fl, (a - base) / th], [fl, (b - base) / th], [0, (b - base) / th]], [ca, ca, cb, cb]); } };
  const flat = (look, s, y, up, col) => { const [tw, th] = TILE[look], { min: a, max: b } = s, p = [[a.x, y, b.z], [b.x, y, b.z], [b.x, y, a.z], [a.x, y, a.z]]; if (up < 0) p.reverse(); const d = col.map(v => v * (up > 0 ? 1 : 0.62)); quad(look, p, [0, up, 0], p.map(q => [q[0] / tw, q[2] / th]), [d, d, d, d]); };
  const skinOf = room.skins(rd);
  for (const s of great ? [...stars, all.find(s => s.part === 'land')] : stars) { if (s.part === 'quay') continue; /* (drawn below, with the sea) */ if (room.tile) bin = '.' + Math.floor((s.c.x + size / 2) / room.tile) + '.' + Math.floor((s.c.z + size / 2) / room.tile); const k = skinOf(s), shop = k.foot !== false && !k.under && k.look !== 'bare' && s.min.y - y0 < 0.1, from = shop ? y0 + 4.5 : s.min.y, to = s.max.y - (k.cap || 0);
    for (const f of FACES) { if (shop) side('shop', s, f, y0, from, [1, 1, 1], y0); side(k.look, s, f, from, to, k.col, s.min.y); if (k.cap) side('trim', s, f, to, s.max.y, EDGE, to); }
    if (k.top) flat(k.top, s, s.max.y, 1, k.under ? k.col : EDGE); if (k.under) flat(k.under, s, s.min.y, -1, k.col); }
  const mats = {}; for (const k in bk) { const b = bk[k], mat = mats[b.look] || (mats[b.look] = flatLit({ map: PAINT[b.look](room.plain), vertexColors: true }, b.look === 'glass')); const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(b.pos, 3)); geo.setAttribute('normal', new THREE.Float32BufferAttribute(b.nor, 3)); geo.setAttribute('uv', new THREE.Float32BufferAttribute(b.uv, 2)); geo.setAttribute('color', new THREE.Float32BufferAttribute(b.col, 3)); geo.setIndex(b.idx); group.add(new THREE.Mesh(geo, mat)); }
  // every box once in depth alone, before any cloth is laid: the city is drawn cloth by cloth, not near to far, and a pixel had two walls shaded for the one that is seen. (pushed back a hair: the walls themselves must pass over it)
  const at = [], of = []; for (const k in bk) { const n = at.length / 3; for (const v of bk[k].pos) at.push(v); for (const i of bk[k].idx) of.push(i + n); }
  const solid = new THREE.BufferGeometry(); solid.setAttribute('position', new THREE.Float32BufferAttribute(at, 3)); solid.setIndex(of); const first = new THREE.Mesh(solid, mats.first = new THREE.MeshBasicMaterial({ colorWrite: false, fog: false, polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 1 })); first.renderOrder = -10; group.add(first);
  const river = room.land ? water(room.land, y0, mats) : null; if (river) group.add(river.mesh);
  const ground = new THREE.Mesh(room.land ? landTop(stars.filter(s => s.part === 'ground'), size) : new THREE.PlaneGeometry(size, size).rotateX(-Math.PI / 2), mats.ground = flatLit({ map: streets(stars, sun, map, room) })); ground.position.y = y0; group.add(ground);
  // outside: water to the horizon, a low quay wall where the room ends, and another city across it in the haze
  const out = Math.max(0, size / 2 - 160), seaMat = mats.sea = new THREE.MeshBasicMaterial({ color: 0x6f9db4 });
  seaMat.customProgramCacheKey = () => 'city-sea';
  seaMat.onBeforeCompile = p => {
    p.uniforms.uUp = CITY_MAT.uUp; p.uniforms.uTime = CITY_MAT.uTime; p.uniforms.uSun = CITY_MAT.uSun;
    p.vertexShader = p.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vSeaP;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvSeaP = (modelMatrix * vec4(transformed, 1.0)).xyz;');
    p.fragmentShader = p.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uUp, uTime;\nuniform vec3 uSun;\nvarying vec3 vSeaP;').replace('#include <dithering_fragment>', `if (uUp > 0.5) { vec3 toCam = cameraPosition - vSeaP; float dist = length(toCam); vec3 sV = toCam / max(dist, 0.001); float w1 = sin(vSeaP.x * 0.28 + uTime * 1.45 + sin(vSeaP.z * 0.19 - uTime * 0.9) * 1.4), w2 = sin(vSeaP.z * 0.36 - uTime * 1.8 + vSeaP.x * 0.14); vec3 sN = normalize(vec3(w1 * 0.08, 1.0, w2 * 0.08)), sH = normalize(uSun + sV); float sp = pow(max(dot(sN, sH), 0.0), 64.0) * 1.15 + pow(max(dot(sN, sH), 0.0), 14.0) * 0.18, fr = pow(1.0 - max(sV.y, 0.0), 3.0); vec3 deep = mix(vec3(0.24, 0.44, 0.58), vec3(0.56, 0.74, 0.85), clamp(dist / 650.0, 0.0, 1.0)); vec3 col = mix(deep, vec3(0.82, 0.92, 0.98), fr * 0.45) + vec3(1.0, 0.95, 0.82) * sp; gl_FragColor.rgb = mix(gl_FragColor.rgb, col, uUp); }\n#include <dithering_fragment>`);
  };
  const sea = new THREE.Mesh(new THREE.CircleGeometry(great ? 1900 : 860 + out, 48).rotateX(-Math.PI / 2), seaMat); sea.position.y = room.land ? y0 - room.land.deep - 0.2 : y0 - 1.5; group.add(sea);
  mats.quay = flatLit({ color: 0xd8d0c0 }); const dams = [];
  // (where the river runs out under it, that piece is a mesh of its own: it goes down as the mist opens, and the water falls)
  for (const [x, y, z, sx, sy, sz, dam] of walls(!!great)) { const m = new THREE.Mesh(new THREE.BoxGeometry(sx, sy, sz), mats.quay); m.position.set(x, y, z); group.add(m); if (dam) dams.push(m); }
  const far = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), mats.far = flatLit({ color: 0xffffff }), 150), m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), tint = new THREE.Color(); for (let i = 0; i < 150; i++) { const a = i / 150 * Math.PI * 2 + rd() * 0.05, d = 400 + out * 1.3 + rd() * 170, h = 25 + Math.pow(rd(), 2) * 150, w = 18 + rd() * 26; m4.compose(new THREE.Vector3(Math.cos(a) * d, y0 + h / 2 - 2, Math.sin(a) * d), q, great && bulge(a) > 0.1 ? NONE : new THREE.Vector3(w, h, w)); /* (past the land of the Great Tree there is only the sea) */ far.setMatrixAt(i, m4); far.setColorAt(i, tint.setRGB(0.62 + rd() * 0.2, 0.66 + rd() * 0.16, 0.72 + rd() * 0.14)); } far.frustumCulled = false; group.add(far);
  const dome = new THREE.SphereGeometry(300, 32, 20), sp = dome.attributes.position, sc = [], lo = new THREE.Color(haze), hi = new THREE.Color(zenith), warm = new THREE.Color(0xfff1d6), d = new THREE.Vector3(), c = new THREE.Color();
  for (let i = 0; i < sp.count; i++) { d.fromBufferAttribute(sp, i).normalize(); const sd = Math.max(0, d.dot(sun)); c.copy(lo).lerp(hi, Math.min(1, Math.pow(Math.max(0, d.y), 0.7) * 1.25)).lerp(warm, Math.min(1, Math.pow(sd, 6) * 0.5 + Math.pow(sd, 80) * 0.6)); sc.push(c.r, c.g, c.b); } dome.setAttribute('color', new THREE.Float32BufferAttribute(sc, 3));
  const sky = new THREE.Mesh(dome, mats.sky = new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide, fog: false, depthWrite: false })); sky.renderOrder = 10;
  // drawn last, at the far end of the depth: only where nothing stands before it, not under the whole city
  mats.sky.onBeforeCompile = p => { p.vertexShader = p.vertexShader.replace('#include <fog_vertex>', '#include <fog_vertex>\n\tgl_Position.z = gl_Position.w;'); };
  sky.frustumCulled = false; group.add(sky);
  // the giant buildings' light (src/sim/halls.js): a ring on the wall over each door (with corners where the building's row says so), and the dark of the room, with its stars, where the city ends in the tunnel
  if (room.land && stars.some(s => s.part === 'hall')) { mats.hall = new THREE.MeshBasicMaterial({ color: 0x9fdcff, fog: false }); mats.sheet = new THREE.MeshBasicMaterial({ side: THREE.DoubleSide, fog: false, map: canvasTex(256, 256, g => { const r = mulberry(163); g.fillStyle = '#050a18'; g.fillRect(0, 0, 256, 256); for (let i = 0; i < 260; i++) { g.fillStyle = `rgba(${r() < 0.3 ? '159,220,255' : '255,255,255'},${0.25 + r() * 0.75})`; const w = r() < 0.12 ? 2 : 1; g.fillRect(r() * 256, r() * 256, w, w); } g.strokeStyle = '#9fdcff'; g.lineWidth = 5; g.strokeRect(2, 2, 252, 252); }) });
    for (const S of room.land.halls) for (const e of [-1, 1]) { const z = S.at[1] + e * S.side[1], k = S.light ? Math.min(1.42, 1 / Math.cos(Math.PI / S.light)) : 1, ring = new THREE.Mesh(new THREE.TorusGeometry(26 * k, 0.8 * k, S.light ? 4 : 8, S.light || 96), mats.hall); if (S.light) ring.rotation.z = Math.PI / 2 - Math.PI / S.light; /* (a flat side up) */ ring.position.set(S.at[0], y0 + 63, z + e * 0.3); group.add(ring);
      const sheet = new THREE.Mesh(new THREE.PlaneGeometry(S.gate, S.gate), mats.sheet); sheet.position.set(S.at[0], y0 + S.gate / 2, S.at[1] + e * (S.half + 2.6)); group.add(sheet); } }
  const edge = edgeGrid(room); mats.edge = edge.mat; group.add(edge.mesh);
  const rim = room.land ? buildCityRim(room.land, y0, sea.position.y, great) : null, wet = new THREE.Color(0.62, 0.42, 0.40); if (rim) { group.add(rim.group); rim.group.children.forEach((m, i) => { mats['rim' + i] = m.material; }); }
  // the Great Tree and its cloud. With the eye over that, nothing of the city is drawn: city: what there is of it
  const city = group.children.filter(o => o !== sky && o !== edge.mesh && !(rim && o === rim.group)), tree = great ? buildGreat(all.filter(ofTree), flatLit, sun) : null; if (tree) { group.add(...tree.under, ...tree.over, tree.shell); Object.assign(mats, tree.mats); } let over = false;
  // rim: how far the end of the world has shown itself (cityrim.js); null in a room that has none. air: the cloud (greatroom.js), or null. cold: its meshes whose shaders are still to be built (render.js)
  return { group, rim: rim && rim.now, air: tree && tree.air, vines: tree && tree.vines, far: great ? 1700 : 0, cold: [...(tree ? [...tree.over, tree.shell] : []), ...(rim ? rim.group.children : [])], tick: cam => { CITY_MAT.uTime.value = performance.now() / 1000; edge.tick(cam.getWorldPosition(sky.position)); if (river) river.tick();
    let back = false; if (tree) { tree.tick(sky.position, rim && rim.now); const { above } = tree.air; if (above !== over) { over = above; for (const o of city) o.visible = !over; back = !over; } }
    if (rim) { const was = rim.now.dusk; rim.tick(sky.position, !!tree && (over || tree.air.white > 0.99)); const { dusk, rock } = rim.now; if (!over && (dusk || was || back)) { sea.visible = far.visible = !rock; for (const m of dams) m.position.y = y0 - 0.5 - 3.4 * rim.now.open; // (it stands before the mist, so it may not just go: it sinks out of the water's way)
      mats.water.color.setRGB(1, 1, 1).lerp(wet, dusk); } sky.visible = dusk < 1; } }, dispose: () => { if (tree) tree.dispose(); group.traverse(o => { if (o.geometry) o.geometry.dispose(); }); for (const m of Object.values(mats)) { if (m.map) m.map.dispose(); m.dispose(); } } };
}
