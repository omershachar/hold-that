// Writes the three recipes beside it: node tools/arenas/make-recipes.mjs. Two use pieces of KayKit Space Base Bits (CC0, kaykit-space-base-bits/SOURCE.txt), one is plain boxes.
// Only the half of the room at z > 0 counts: the tool turns it through the centre onto the other half.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const dir = path.dirname(fileURLToPath(import.meta.url)), PACK = 'kaykit-space-base-bits/src/KayKit-Space-Base-Bits-1.0-main/addons/kaykit_space_base_bits/Assets/gltf/';
const KAYKIT = { pack: 'KayKit Space Base Bits 1.0 by Kay Lousberg', page: 'https://www.kaylousberg.com/game-assets/space-base-bits', licence: 'CC0: "This content is free to use in personal, educational and commercial projects." (Assets/LICENSE.txt in the pack)' };
const rng = seed => () => { seed = (seed + 0x6D2B79F5) | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
const write = r => fs.writeFileSync(path.join(dir, r.id + '.json'), JSON.stringify(r, null, 1) + '\n');

// Cargo Bay: a hold with rows of stacked containers lying along the way, aisles between the rows, a cross aisle between the blocks, gaps in the stacks to fly through
{ const r = rng(11), items = [], X = [-44, -22, 22, 44], Y = [-40, -20, 0, 20, 40], Z = [14, 46, 74];
  for (const z of Z) for (const x of X) for (const y of Y) { if (r() < 0.38) continue; if (z === Z[0] && Math.abs(x) < 30 && Math.abs(y) < 24) continue; const len = z === Z[2] ? 12 : 24;
    items.push({ file: PACK + (r() < 0.5 ? 'cargo_A_stacked.gltf' : 'cargo_B_stacked.gltf'), at: [x, y, z], rotY: r() < 0.5 ? 0 : 180, scale: [18, 14, len] }); }
  items.push({ file: PACK + 'drill_structure.gltf', at: [0, -50, 30], scale: [9, 5, 9] });
  write({ id: 'cargo-bay', name: 'Cargo Bay', room: { h: 88, hx: 56, hy: 56 }, cell: 'auto', source: { ...KAYKIT, used: 'cargo_A_stacked, cargo_B_stacked, drill_structure' }, items }); }

// Asteroid Field: big rocks and slabs of terrain, no straight line anywhere, passages at least 14 m wide between them
{ const r = rng(5), items = [], placed = [], kinds = [['rocks_B.gltf', 1.9, 22], ['terrain_tall.gltf', 2, 16], ['terrain_mining.gltf', 2, 15], ['rocks_A.gltf', 1.6, 26], ['terrain_slope.gltf', 2, 18], ['rock_B.gltf', 0.8, 30]];
  for (let tries = 0; tries < 1200 && placed.length < 30; tries++) { const [f, size, k] = kinds[Math.floor(r() * kinds.length)], R = size * k / 2 * (0.8 + r() * 0.5), p = [(r() - 0.5) * 2 * (66 - R), (r() - 0.5) * 2 * (66 - R), 8 + r() * (96 - R)];
    if (p[2] + R > 100 || placed.some(q => Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]) < R + q[3] + 14)) continue; placed.push([...p, R]); items.push({ file: PACK + f, at: p, rotY: Math.floor(r() * 4) * 90, scale: R * 2 / size }); }
  write({ id: 'asteroid-field', name: 'Asteroid Field', paint: 0x9a8670, room: { h: 100, hx: 72, hy: 72 }, cell: 'auto', source: { ...KAYKIT, used: 'rocks_A, rocks_B, rock_B, terrain_tall, terrain_mining, terrain_slope' }, items }); }

// The Reactor: no model, hand written boxes on a 4 m grid. Two square tubes round the way, one inside the other, a core in the middle and windows that do not line up
{ const items = [], T = 4, add = (x, y, z, sx, sy, sz) => items.push({ box: [x, y, z, sx, sy, sz] });
  const tube = (w, z0, z1, gap0, gap1) => { for (const sg of [-1, 1]) for (const [a, b] of [[z0, gap0], [gap1, z1]]) { const zc = (a + b) / 2, len = b - a; add(0, sg * (w - T / 2), zc, 2 * w, T, len); add(sg * (w - T / 2), 0, zc, T, 2 * w - 2 * T, len); } };
  tube(20, 8, 48, 24, 32); tube(44, 0, 64, 36, 44); add(0, 0, 8, 12, 12, 16);
  for (const [x, y] of [[-52, -52], [52, -52], [-52, 52], [52, 52]]) add(x, y, 76, 8, 8, 12);
  for (const [x, y] of [[0, -32], [0, 32], [-32, 0], [32, 0]]) add(x, y, 56, 8, 8, 8);
  write({ id: 'reactor', name: 'The Reactor', room: { h: 80, hx: 60, hy: 60 }, cell: 4, source: { note: 'hand written boxes, no outside material' }, items }); }
