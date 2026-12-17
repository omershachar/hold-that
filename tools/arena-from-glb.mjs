// Makes an arena: node tools/arena-from-glb.mjs <recipe.json> [--assets <folder>] [--cell 5|auto] [--max 150] [--dry]
//                  node tools/arena-from-glb.mjs --glb <model.glb> --id <id> --name "<Name>" --h 80 [--fit 0.8] [--cell auto]
// A recipe says where the model(s) stand in the room (tools/arenas/*.json): { id, name, room: { h, hx, hy }, source: { ... }, items: [{ file, at, rotY, scale } | { box: [x, y, z, sx, sy, sz] }] }.
// The pieces are cut into cells, hollow shells filled, the forecourt of each gate cleared, the z > 0 half turned through the centre onto the other (so both sides have the same room), and the cells
// merged into as few boxes as it can. It refuses an answer with no way from gate to gate and writes src/sim/arenas/<id>.js; the file src/sim/arenas/index.js is made again from the folder.
// Adding an arena is this one command. `node tools/arena-from-glb.mjs --help` prints this.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { modelTriangles, placeTriangles, bounds, makeGrid, voxelize, voxelizeBoxes, fillInterior, clearGates, mirrorPoint, mergeBoxes, facts, FORECOURT, starBox } from './arena-lib.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..'), arg = (k, d) => { const i = process.argv.indexOf(k); return i > 0 ? process.argv[i + 1] : d; };
if (process.argv.includes('--help') || process.argv.length < 3) { console.log(fs.readFileSync(fileURLToPath(import.meta.url), 'utf8').split('\n').slice(0, 7).join('\n')); process.exit(0); }

let recipe, assets = arg('--assets', process.env.HOLDTHAT_ARENA_ASSETS || path.join(os.homedir(), 'hold-that-arenas'));
if (arg('--glb', null)) {
  const file = path.resolve(arg('--glb')), tris = modelTriangles(file), { lo, hi } = bounds(tris), room = { h: Number(arg('--h', 80)) }; room.hx = Number(arg('--hx', room.h)); room.hy = Number(arg('--hy', room.h));
  const fit = Number(arg('--fit', 0.8)), k = Math.min(fit * 2 * room.hx / (hi[0] - lo[0]), fit * 2 * room.hy / (hi[1] - lo[1]), fit * 2 * room.h / (hi[2] - lo[2]));
  recipe = { id: arg('--id'), name: arg('--name', arg('--id')), room, source: { note: arg('--source', 'a model given on the command line') }, items: [{ file, at: [-k * (lo[0] + hi[0]) / 2, -k * (lo[1] + hi[1]) / 2, -k * (lo[2] + hi[2]) / 2], scale: k }] };
} else recipe = JSON.parse(fs.readFileSync(process.argv[2], 'utf8'));
if (!/^[a-z][a-z0-9-]*$/.test(recipe.id || '')) throw new Error('the recipe needs an id of lower case letters, digits and hyphens');
const room = { h: recipe.room.h, hx: recipe.room.hx ?? recipe.room.h, hy: recipe.room.hy ?? recipe.room.h, ...(recipe.room.round ? { round: true, r: recipe.room.r ?? recipe.room.h * 1.1 } : {}) }, max = Number(arg('--max', recipe.max || 150));

// the world's triangles, once
const parts = [], boxItems = [], starItems = [], cache = new Map();
for (const it of recipe.items) {
  if (it.box) { boxItems.push(it.box); continue; }
  if (it.star) { starItems.push(it.star); continue; } // a rock: an octahedron [x, y, z, half-diagonal], kept as the rules' own star
  const t = (() => { const f = path.isAbsolute(it.file) ? it.file : path.join(assets, recipe.assets || '', it.file); if (!cache.has(f)) cache.set(f, modelTriangles(f)); return cache.get(f); })();
  parts.push(placeTriangles(t, it));
}
const all = new Float64Array(parts.reduce((n, p) => n + p.length, 0)); let off = 0; for (const p of parts) { all.set(p, off); off += p.length; }

// the rocks: only those centred at z > 0 count, each turned through the centre onto the other half; one that reaches into a gate's forecourt or through a wall is left out
const rock = [], dropped = []; for (const st of starItems) { if (st[2] <= 0) continue; const [x, y, z, r] = st; if (room.round ? Math.hypot(x, y, z) + r > room.r - 1 : Math.abs(x) + r > room.hx || Math.abs(y) + r > room.hy || z + r > room.h || z - r < -room.h) { dropped.push(st); continue; } if ( Math.abs(x) - r < FORECOURT.x && Math.abs(y) - r < FORECOURT.y && z + r > room.h - FORECOURT.depth) { dropped.push(st); continue; } rock.push([x, y, z, r], [-x, -y, -z, r]); }
if (starItems.length) console.log(`${rock.length} rocks (${dropped.length} left out: through a wall or into a forecourt)`);
// one try at a cell size
function make(cell) {
  const g = makeGrid(room, cell); voxelize(g, all); voxelizeBoxes(g, boxItems); const filled = fillInterior(g), cut = clearGates(g, room.h); const asym = mirrorPoint(g); const boxes = mergeBoxes(g); return { g, boxes, filled, cut, asym, cell };
}
const want = arg('--cell', recipe.cell ?? 'auto'), sizes = want === 'auto' ? [4, 5, 6, 8, 10] : [Number(want)]; let got = null;
for (const c of sizes) { const r = make(c); const f = facts(r.boxes, room, rock); console.log(`cell ${c} m: ${r.boxes.length} boxes, way ${f.wayMetres} m, solid ${f.solidPercent} %`); if (!got || (r.boxes.length <= max && f.wayMetres)) got = { ...r, f }; if (r.boxes.length <= max && f.wayMetres) break; }
const f = got.f; console.log(JSON.stringify({ id: recipe.id, cell: got.cell, ...f, filledHollowCells: got.filled, cellsClearedAtGates: got.cut, sourceDiffersFromItsMirror: got.asym == null ? 'n/a (half recipe)' : Math.round(got.asym * 100) + ' %', forecourt: FORECOURT }));
if (!f.wayMetres) throw new Error('no way from gate to gate: a recipe that closes the room is refused');
if (!f.fair || !f.gatesClear || !f.inside || f.overlaps) throw new Error('the checks failed: ' + JSON.stringify(f));
if (got.boxes.length > max) throw new Error(`${got.boxes.length} boxes, more than ${max}: use a bigger --cell or a smaller recipe`);

const sorted = got.boxes.slice().sort((a, b) => b[2] - a[2] || b[0] - a[0] || b[1] - a[1]); // from the +z gate to the other, so the file reads like the room
const body = `// ${recipe.name}: made by tools/arena-from-glb.mjs from ${recipe.id}.json (cell ${got.cell} m, ${sorted.length} boxes). Do not edit by hand: change the recipe and run the tool again.
// Boxes are [x, y, z, size x, size y, size z] in metres, point symmetric through the centre, so both gates see the same room.
// Source: ${JSON.stringify(recipe.source || {})}
export default {
  id: ${JSON.stringify(recipe.id)}, name: ${JSON.stringify(recipe.name)}, h: ${room.h}, hx: ${room.hx}, hy: ${room.hy},${room.round ? ` round: true, r: ${room.r}, // a glass ball, as the Sphere and the Hull are` : ''}${recipe.paint != null ? ` paint: ${recipe.paint}, // one colour for every box (the Comic ink goes round it); leave it out for the crate look` : ''}
  ${rock.length ? `stars: [\n${rock.slice().sort((a, b) => b[2] - a[2] || b[0] - a[0]).map(b => '    [' + b.map(v => Math.round(v * 1e6) / 1e6).join(', ') + ']').join(',\n')},\n  ],\n  ` : ''}pieces: [${sorted.length ? '\n' + sorted.map(b => '    [' + b.join(', ') + ']').join(',\n') + ',\n  ' : ''}],\n};\n`;
if (process.argv.includes('--dry')) { console.log(`dry run: nothing written (${sorted.length} boxes)`); process.exit(0); }
const dir = path.join(root, 'src/sim/arenas'); fs.mkdirSync(dir, { recursive: true }); fs.writeFileSync(path.join(dir, recipe.id + '.js'), body);
const ids = fs.readdirSync(dir).filter(n => n.endsWith('.js') && n !== 'index.js').map(n => n.slice(0, -3)).sort(), camel = s => s.replace(/-(\w)/g, (_, c) => c.toUpperCase());
fs.writeFileSync(path.join(dir, 'index.js'), `// Every arena: one file a room, made by tools/arena-from-glb.mjs, which writes this list again. Plain data, nothing here reads a model: the rules (and the server, and a replay) take the boxes as they are.\n${ids.map(i => `import ${camel(i)} from './${i}.js';`).join('\n')}\nexport const ARENAS = { ${ids.map(i => `${JSON.stringify(i)}: ${camel(i)}`).join(', ')} };\n`);
console.log(`wrote src/sim/arenas/${recipe.id}.js (${sorted.length} boxes) and index.js (${ids.length} arenas)`);
