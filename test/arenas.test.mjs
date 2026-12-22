// The arenas (src/sim/arenas/, made by tools/arena-from-glb.mjs): rooms as data. Every arena file is held to the same checks, and the tool is tried on small things of its own.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { createWorld, step, stateHash, ARENAS, MAPS, DEFAULT_MAP, DEV_MAPS, BOX_MAPS, GATE_Z } from '../src/sim/index.js';
import { boxTriangles, facts, isFair, gatesClear, wayThrough, loadGltf, modelTriangles, makeGrid, voxelize, voxelizeBoxes, fillInterior, clearGates, mirrorPoint, mergeBoxes, FORECOURT } from '../tools/arena-lib.mjs';

const TOOL = fileURLToPath(new URL('../tools/arena-from-glb.mjs', import.meta.url)); // (a URL's pathname is no path on Windows)
const ids = Object.keys(ARENAS), roomOf = a => ({ h: a.h, hx: a.hx, hy: a.hy });
const outside = (p, st) => st.s ? (Math.abs(p.x - st.c.x) + Math.abs(p.y - st.c.y) + Math.abs(p.z - st.c.z) - st.s) / Math.sqrt(3) : Math.max(Math.abs(p.x - st.c.x) - st.h.x, Math.abs(p.y - st.c.y) - st.h.y, Math.abs(p.z - st.c.z) - st.h.z); // (an octahedron by its faces' planes, a box by its sides)
const buried = w => w.soldiers.filter(s => !s.dormant && w.stars.some(st => outside(s.pos, st) < 0));
const run = (map, battle, ticks) => { const w = createWorld({ battle, map, seed: 7, pilots: 0 }); for (let i = 0; i < ticks; i++) step(w); return w; };

test('there are arenas, a file each, offered wherever a room is picked, after the first four', () => {
  assert.deepEqual(Object.keys(MAPS).slice(0, 4), ['steel', 'sphere', 'deep', 'hull']); assert.ok(ids.length >= 9, `${ids.length} arenas`);
  for (const id of ids) { const a = ARENAS[id]; assert.equal(a.id, id); assert.equal(MAPS[id], a.name); assert.ok(!Object.hasOwn(DEV_MAPS, id)); assert.equal(createWorld({ battle: 'survival', pilots: 0, map: id }).map, DEFAULT_MAP, 'Dead Orbit keeps to the first four'); assert.equal(BOX_MAPS.includes(id), !a.round, 'a box room, unless it says it is round'); assert.ok(fs.existsSync(new URL(`../src/sim/arenas/${id}.js`, import.meta.url))); }
});

for (const id of ids) {
  const a = ARENAS[id];
  test(`${id}: few enough boxes, inside the room, none overlapping, a way from gate to gate, the gates clear, fair to both sides`, () => {
    const f = facts(a.pieces, roomOf(a), a.stars || []); assert.ok(a.pieces.length + (a.stars || []).length <= 150, `${a.pieces.length} boxes and ${(a.stars || []).length} rocks`); assert.ok(f.inside); assert.equal(f.overlaps, 0); assert.ok(f.wayMetres > 0, 'no way through'); assert.ok(f.gatesClear); assert.ok(f.fair);
    assert.ok(f.solidPercent > 1 && f.solidPercent < 45, `${f.solidPercent} % solid`); assert.ok(a.pieces.every(b => b.length === 6 && b.every(Number.isFinite) && b.slice(3).every(v => v > 0)));
  });
  test(`${id}: a world is made in it for every battle, the gates are where the room says, and nobody starts inside a box`, () => {
    for (const battle of [0, 1, 2, 'tdm', 'ctf', 'duel']) { const w = createWorld({ battle, map: id, seed: 3, pilots: 0 }); assert.equal(w.map, id, `${battle}: the arena, not the default room`); assert.equal(w.round, !!a.round); assert.equal(w.stars.length, a.pieces.length + (a.stars || []).length);
      assert.equal(buried(w).length, 0, `${battle}: ${buried(w).length} inside a box`); assert.equal(GATE_Z[0], a.h); assert.equal(GATE_Z[1], -a.h); }
  });
  test(`${id}: the same battle twice steps to the same hash, and nobody is ever left inside a box`, () => {
    const x = run(id, 'tdm', 400), y = run(id, 'tdm', 400); assert.equal(stateHash(x), stateHash(y)); assert.equal(buried(x).length, 0);
    const d = run(id, 0, 200); assert.equal(stateHash(d), stateHash(run(id, 0, 200)));
  });
}

test('the old rooms step to the hashes they had before arenas existed', () => {
  const was = { steel: '3a422448', sphere: 'a5a8c7d1', deep: '953999d8', hull: '024a7329' }; for (const [map, h] of Object.entries(was)) assert.equal(stateHash(run(map, 'tdm', 300)), h, map);
});

// ---- the tool ----
const cube = () => { const P = [-1, -1, -1, 1, -1, -1, 1, 1, -1, -1, 1, -1, -1, -1, 1, 1, -1, 1, 1, 1, 1, -1, 1, 1], I = [0, 2, 1, 0, 3, 2, 4, 5, 6, 4, 6, 7, 0, 1, 5, 0, 5, 4, 2, 3, 7, 2, 7, 6, 1, 2, 6, 1, 6, 5, 3, 0, 4, 3, 4, 7];
  const pos = Buffer.from(new Float32Array(P).buffer), idx = Buffer.from(new Uint16Array(I).buffer), buf = Buffer.concat([pos, idx]);
  return { asset: { version: '2.0' }, scene: 0, scenes: [{ nodes: [0] }], nodes: [{ mesh: 0, scale: [2, 3, 4], translation: [0, 0, 5] }], meshes: [{ primitives: [{ attributes: { POSITION: 0 }, indices: 1 }] }],
    buffers: [{ byteLength: buf.length, uri: 'data:application/octet-stream;base64,' + buf.toString('base64') }], bufferViews: [{ buffer: 0, byteOffset: 0, byteLength: pos.length }, { buffer: 0, byteOffset: pos.length, byteLength: idx.length }],
    accessors: [{ bufferView: 0, componentType: 5126, count: 8, type: 'VEC3' }, { bufferView: 1, componentType: 5123, count: 36, type: 'SCALAR' }] }; };
test('the tool reads a glTF with its node transforms: twelve triangles, scaled and moved', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'arena-')), f = path.join(dir, 'cube.gltf'), j = cube(); j.buffers[0].uri = j.buffers[0].uri; fs.writeFileSync(f, JSON.stringify(j));
  // a data: uri is not a file: the loader reads a .bin beside the model, so this test writes one
  const bin = Buffer.from(j.buffers[0].uri.split(',')[1], 'base64'); fs.writeFileSync(path.join(dir, 'cube.bin'), bin); j.buffers[0].uri = 'cube.bin'; fs.writeFileSync(f, JSON.stringify(j));
  const t = modelTriangles(f); assert.equal(t.length, 12 * 9); const xs = t.filter((_, i) => i % 3 === 0), zs = t.filter((_, i) => i % 3 === 2); assert.equal(Math.max(...xs), 2); assert.equal(Math.min(...zs), 1); assert.equal(Math.max(...zs), 9);
  assert.throws(() => { const k = cube(); k.extensionsUsed = ['EXT_meshopt_compression']; fs.writeFileSync(f, JSON.stringify(k)); loadGltf(f); }, /meshopt/);
});
test('the tool fills a hollow shell, clears the gates, turns one half onto the other and merges boxes that are fair and few', () => {
  const room = { h: 40, hx: 40, hy: 40 }, g = makeGrid(room, 4); voxelizeBoxes(g, [[12, 0, 20, 16, 16, 16]]); assert.equal(g.a.reduce((n, v) => n + v, 0), 64, '4 x 4 x 4 cells');
  const hollow = makeGrid(room, 4); voxelize(hollow, Float64Array.from(boxTriangles([0, 0, 0, 22, 22, 22])));
  const before = hollow.a.reduce((n, v) => n + v, 0), filled = fillInterior(hollow); assert.ok(filled > 0 && hollow.a.reduce((n, v) => n + v, 0) > before, 'the inside of a closed shell is solid');
  const w = makeGrid(room, 4); voxelizeBoxes(w, [[0, 0, 38, 40, 40, 4]]); assert.ok(clearGates(w, 40) > 0); const m = mergeBoxes((mirrorPoint(w), w)); assert.ok(gatesClear(m, room) && isFair(m));
  const lopsided = makeGrid(room, 4); voxelizeBoxes(lopsided, [[20, 20, 8, 8, 8, 8], [-20, 20, -16, 8, 8, 8]]); mirrorPoint(lopsided); assert.ok(isFair(mergeBoxes(lopsided)), 'a source that is not symmetric comes out so');
});
test('a wall across the room has no way through, and a gap in it has', () => {
  const room = { h: 40, hx: 40, hy: 40 }; assert.equal(wayThrough([[0, 0, 0, 80, 80, 4]], room), 0); assert.ok(wayThrough([[-22, 0, 0, 36, 80, 4], [22, 0, 0, 36, 80, 4]], room) > 80);
  assert.ok(FORECOURT.x >= 18 && FORECOURT.y >= 34, 'the forecourt holds the third army\'s rows');
});
test('the tool refuses a recipe that closes the room, and says so', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'arena-')), f = path.join(dir, 'closed.json'); fs.writeFileSync(f, JSON.stringify({ id: 'closed', name: 'Closed', room: { h: 40, hx: 40, hy: 40 }, cell: 4, items: [{ box: [0, 0, 20, 80, 80, 8] }] }));
  assert.throws(() => execFileSync('node', [TOOL, f, '--dry'], { stdio: 'pipe' }), e => /no way from gate to gate/.test(String(e.stderr)));
  const ok = path.join(dir, 'open.json'); fs.writeFileSync(ok, JSON.stringify({ id: 'open', name: 'Open', room: { h: 40, hx: 40, hy: 40 }, cell: 4, items: [{ box: [20, 10, 20, 16, 16, 16] }] }));
  assert.match(execFileSync('node', [TOOL, ok, '--dry']).toString(), /dry run: nothing written \(2 boxes\)/);
});
