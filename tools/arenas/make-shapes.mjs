// Writes the recipes of the rooms that are shapes, not models: node tools/arenas/make-shapes.mjs [id ...], then node tools/arena-from-glb.mjs tools/arenas/<id>.json for each.
// A room here is one question asked of every cell on the half at z > 0: is there something at (x, y, z)? The tool turns that half through the centre onto the other, so both gates see the same room. No outside material in any of them.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { makeGrid, voxelizeBoxes, mergeBoxes } from '../arena-lib.mjs';
const dir = path.dirname(fileURLToPath(import.meta.url)), only = process.argv.slice(2), abs = Math.abs, hyp = Math.hypot;
const dice = (...n) => { let h = 2166136261; for (const v of n) h = Math.imul(h ^ (Math.round(v) + 1013), 16777619); h ^= h >>> 15; h = Math.imul(h, 0x85EBCA6B); h ^= h >>> 13; return (h >>> 0) / 4294967296; }; // the same cell has the same luck every time

const ROOMS = [
  // streets between towers that stand on the floor and hang from the roof: long looks down a street, a corner never far, and the rooftops for whoever dares
  { id: 'skyline', name: 'Skyline', paint: 0x8fa3b0, room: { h: 92, hx: 60, hy: 60 }, cell: 4, at(x, y, z) {
    const i = Math.floor((x + 60) / 24), k = Math.floor(z / 24), u = x + 60 - i * 24, v = z - k * 24; if (u > 14 || v > 14 || k > 3) return false; if (i === 2 && k === 3) return false;
    const up = (i + k) % 2 ? 1 : -1, tall = 36 + dice(i, k, 1) * 48, d = up > 0 ? 60 - y : 60 + y; return d < tall || (dice(i, k, 2) < 0.5 && d > 104); } },
  // a deep cut between two cliffs with bridges over it and one tunnel through each cliff: the quick way is in everybody's sight
  { id: 'canyon', name: 'The Canyon', paint: 0xb08060, room: { h: 100, hx: 56, hy: 56 }, cell: 8, at(x, y, z) {
    const bend = 14 * Math.sin(z / 24), wall = abs(x - bend) > 20 + 10 * (y + 56) / 112 + (dice(Math.floor(y / 16), Math.floor(z / 16), x > 0 ? 1 : 2) < 0.4 ? 8 : 0);
    const tunnel = hyp(abs(x) - 46, y + (x > 0 ? 18 : -18)) < 13; if (wall) return !tunnel && y < 36; return (abs(z - 32) < 5 && abs(y - 12) < 5) || (abs(z - 68) < 5 && abs(y + 16) < 5); } },
  // cells with a hole in every wall: nobody sees further than the next room, so it is ears, corners and the blade
  { id: 'hive', name: 'The Hive', paint: 0xd0a040, room: { h: 76, hx: 42, hy: 42 }, cell: 4, at(x, y, z) {
    if (z > 56) return false; const C = 28, f = t => t - Math.round((t + 14) / C) * C + 14, near = t => abs(f(t)) < 2.1, n = t => Math.round((t + 14) / C), mid = t => abs(t - Math.round(t / C) * C);
    const wz = abs(z - 28) < 2.1 || abs(z - 54) < 2.1, wx = near(x) && abs(x) < 40, wy = near(y) && abs(y) < 40; const gone = (a, b, c) => dice(a, b, c, 7) < 0.6;
    if (wz) return !gone(Math.round(x / C), Math.round(y / C), z > 40 ? 5 : 4) && !(mid(x) < 6 && mid(y) < 6); const r = z < 28 ? 0 : 1, zc = z < 28 ? 14 : 42;
    if (wx) return !gone(n(x), Math.round(y / C), r) && !(abs(z - zc) < 6 && mid(y) < 6); if (wy) return !gone(Math.round(x / C), n(y) + 9, r) && !(abs(z - zc) < 6 && mid(x) < 6); return false; } },
  // a station like a wheel: a hub in the middle, a rim all the way round, spokes between. Take the hub and be seen by all, or run the rim and arrive behind them
  { id: 'wheel', name: 'The Wheel', paint: 0x9fb8c8, room: { h: 92, hx: 72, hy: 48 }, cell: 6, at(x, y, z) {
    const r = hyp(x, z * 0.92); if (r > 46 && r < 60 && abs(y) < 9) return !(abs(y) < 3 && r > 49.5 && r < 56) && !(dice(Math.floor(Math.atan2(z, x) * 3), 3) < 0.28 && y > 0);
    if (r < 13) return abs(y) < 24 && !(r < 7 && abs(y) < 15) && !(abs(y) < 5 && abs(x) < 4); if (r < 47 && abs(y) < 4) return abs(x - z * 1.2) < 5 || abs(x + z * 1.2) < 5;
    return abs(abs(x) - 54) < 7 && abs(abs(y) - 36) < 7 && abs(z - 66) < 10; } },
  // rows of pillars from floor to roof and a wide aisle between: every step is in sight of somebody, and a pillar is always one push away
  { id: 'colonnade', name: 'The Colonnade', paint: 0xd8cfc0, room: { h: 84, hx: 60, hy: 32 }, cell: 4, at(x, y, z) {
    const k = Math.round((z - 14) / 22), zc = 14 + k * 22; if (z > 80) return false; for (const xc of [-46, -26, 26, 46]) { const broken = dice(xc, k, 4); if (abs(z - zc) < 4.1 && abs(x - xc) < 4.1) return broken < 0.6 || (broken < 0.8 ? y < -6 : y > 6); }
    if (abs(x) > 20 && abs(x) < 52 && abs(y) > 24 && abs(z - zc) < 4.1) return true; return (abs(x) < 8 && abs(y) < 8 && z < 8) || (abs(abs(x) - 10) < 4.1 && abs(z - 36) < 4.1 && y < -12) || (abs(abs(x) - 10) < 4.1 && abs(z - 58) < 4.1 && y > 12); } },
  // a ship broken in two: fight down its inside, or climb out of a hole and come back in behind them
  { id: 'wreck', name: 'The Wreck', paint: 0xa07868, room: { h: 96, hx: 60, hy: 60 }, cell: 5, at(x, y, z) {
    const cx = x - 8, cy = y + 6, r = Math.max(abs(cx), abs(cy), (abs(cx) + abs(cy)) * 0.74), end = 74, big = 25 - Math.max(0, z - 54) * 0.35;
    if (z > 9 && z < end) { if (r < big && r > big - 6) { const hole = dice(Math.floor(z / 15), Math.floor(Math.atan2(cy, cx) * 1.3), 11) < 0.36; return !hole; } if (r < big && (abs(z - 37) < 2.6)) return !(abs(cx) < 8 && abs(cy) < 8); if (abs(cx) < big + 18 && abs(cx) >= big && abs(cy) < 3 && z > 44 && z < 62) return true; }
    return dice(Math.floor(x / 10), Math.floor(y / 10), Math.floor(z / 10), 3) < 0.018 && r > 34 && z < 80; } },
];
for (const R of ROOMS) { if (only.length && !only.includes(R.id)) continue; const { h, hx, hy } = R.room, c = R.cell, cells = [];
  for (let z = c / 2; z < h; z += c) for (let y = -hy + c / 2; y < hy; y += c) for (let x = -hx + c / 2; x < hx; x += c) if (R.at(x, y, z)) cells.push([x, y, z, c, c, c]);
  const g = makeGrid(R.room, c); voxelizeBoxes(g, cells); const items = mergeBoxes(g).map(box => ({ box }));
  fs.writeFileSync(path.join(dir, R.id + '.json'), JSON.stringify({ id: R.id, name: R.name, paint: R.paint, room: R.room, cell: c, source: { note: 'a shape written in make-shapes.mjs, no outside material' }, items }) + '\n'); console.log(`${R.id}: ${cells.length} cells, ${items.length} boxes in the recipe`); }
