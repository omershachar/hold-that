import test from 'node:test';
import assert from 'node:assert/strict';
import { trunkRadius, speedFeel, canopyMasses, SIDES, FEEL, DENT, CROWN } from '../src/client/forest.js';
import { forestLayout, huntWoodLayout } from '../src/sim/battles.js';
import { mulberry } from '../src/sim/constants.js';

const H = 1.5, box = a => H / Math.max(Math.abs(Math.cos(a)), Math.abs(Math.sin(a))); // the sim's square trunk, from its axis

test('a drawn trunk stays within a few centimetres of its square box on the faces, above the roots', () => {
  for (let i = 0; i < 720; i++) { const a = i / 720 * Math.PI * 2, d = Math.abs(trunkRadius(a, H, 10, 0.5) - box(a)), nearCorner = Math.abs(Math.abs(Math.cos(a)) - Math.abs(Math.sin(a))) < 0.25;
    assert.ok(d <= (nearCorner ? 0.13 : 0.05), `${(a * 180 / Math.PI).toFixed(1)} deg: ${d.toFixed(3)} m off the box`); }
});

test('every point a trunk is built from is on the box within a few centimetres or is a rounded corner', () => {
  for (let k = 0; k < SIDES; k++) { const a = k / SIDES * Math.PI * 2; assert.ok(Math.abs(trunkRadius(a, H, 20, 1) - box(a)) <= 0.13); }
});

test('the roots spread at the corners and hardly at the faces, and only near the ground', () => {
  assert.ok(trunkRadius(Math.PI / 4, H, 0) - trunkRadius(Math.PI / 4, H, 10) > 0.8);
  assert.ok(trunkRadius(0, H, 0) - trunkRadius(0, H, 10) <= 0.15);
  assert.equal(trunkRadius(0, H, 3), trunkRadius(0, H, 30));
});

test('speed feels like nothing at a jog, grows to its top at the fastest pull, and the motion setting turns off the lines and the view change', () => {
  assert.deepEqual(speedFeel(5), { k: 0, fov: 0, lines: 0, wind: 0 });
  const top = speedFeel(FEEL.to + 10); assert.equal(top.fov, FEEL.fov); assert.equal(top.lines, 1); assert.equal(top.wind, 1);
  const mid = speedFeel(26); assert.ok(mid.fov > 0 && mid.fov < FEEL.fov);
  const off = speedFeel(40, false); assert.equal(off.fov, 0); assert.equal(off.lines, 0); assert.equal(off.wind, 1);
});

test('the canopy stays over what it grows on, within 6 m of a trunk, and covers no trunk or bough a rope can catch on, for five seeds', () => {
  for (const seed of [1, 2, 3, 77, 12345]) {
    const boxes = forestLayout(seed).map(([x, y, z, sx, sy, sz, part]) => ({ x, y, z, hx: sx / 2, hy: sy / 2, hz: sz / 2, part })), { big, small } = canopyMasses(boxes, mulberry(seed));
    assert.ok(big.length >= boxes.filter(b => b.part === "trunk").length - 2 && small.length > 0);
    for (const [x, y, z, rx, ry, rz, own] of [...big, ...small]) { const o = boxes[own], lo = [x - rx * DENT, y - ry * DENT, z - rz * DENT], hi = [x + rx * DENT, y + ry * DENT, z + rz * DENT];
      assert.ok(lo[1] >= o.y + o.hy + 0.5 - 1e-9, `seed ${seed}: a mass hangs below the top of its ${o.part}`);
      if (o.part === 'trunk') assert.ok(Math.hypot(x - o.x, z - o.z) + Math.max(rx, rz) * DENT <= CROWN + 1e-9, `seed ${seed}: a mass reaches past ${CROWN} m from its trunk`);
      for (const b of boxes) { if (b.part !== 'trunk' && b.part !== 'bough') continue;
        const meets = lo[0] < b.x + b.hx && hi[0] > b.x - b.hx && lo[1] < b.y + b.hy && hi[1] > b.y - b.hy && lo[2] < b.z + b.hz && hi[2] > b.z - b.hz;
        assert.ok(!meets, `seed ${seed}: a mass covers a ${b.part}`); } }
  }
});

test('a bough that runs along x, as in the wilds, gets its leaves toward its free end along x and over its back, as one along z does along z', () => {
  const trunk = { x: 0, y: 20, z: 0, hx: 1, hy: 20, hz: 1, part: 'trunk' }, alongX = { x: 7, y: 30, z: 0, hx: 6, hy: 1, hz: 1, part: 'bough' }, alongZ = { x: 0, y: 30, z: -7, hx: 1, hy: 1, hz: 6, part: 'bough' };
  for (const [b, A, S, end] of [[alongX, 0, 2, 13], [alongZ, 2, 0, -13]]) { const { small } = canopyMasses([trunk, b], mulberry(5)), mine = small.filter(m => m[6] === 1);
    assert.equal(mine.length, 2);
    for (const m of mine) { assert.ok(Math.abs(m[A] - end) <= 4.5 && Math.abs(m[A]) > 7, `the mass is near the free end (${m[A]})`); assert.ok(Math.abs(m[S]) <= 0.5, 'the mass is over the bough, not beside it'); assert.ok(m[1] - m[4] * DENT >= b.y + b.hy + 0.5 - 1e-9); } }
});

test('felling one tree leaves every other tree\'s crown as it was: each tree draws from a random of its own', () => {
  const trees = [0, 1, 2, 3].map(i => ({ x: i * 20, y: 30, z: 0, hx: 1.5, hy: 30, hz: 1.5, part: 'trunk', seed: i + 10 }));
  const all = canopyMasses(trees, mulberry(1)), less = canopyMasses(trees.filter((t, i) => i !== 1), mulberry(1));
  const of = (m, x) => [...m.big, ...m.small].filter(a => Math.abs(a[0] - x) < 8).map(a => a.slice(0, 6).concat(a[7]));
  for (const x of [0, 40, 60]) assert.deepEqual(of(less, x), of(all, x), `the tree at x ${x}`);
});

test('a crown grows with its trunk: the forest\'s 3 m trunks keep theirs, the hunt\'s 5 m lone trees get one wider, and a felled tree left out gets none', () => {
  const boxes = L => L.map(([x, y, z, sx, sy, sz, part], i) => ({ x, y, z, hx: sx / 2, hy: sy / 2, hz: sz / 2, part, seed: i }));
  const crown = (bs, i) => canopyMasses(bs, mulberry(1)).big.find(m => m[6] === i);
  const grove = boxes(forestLayout(3)), gi = grove.findIndex(b => b.part === 'trunk'), g = crown(grove, gi);
  assert.ok(g[3] >= 4 && g[3] <= 5 && g[5] >= 4 && g[5] <= 5, `a grove trunk's crown is 4 to 5 m across its half (${g[3]}, ${g[5]})`);
  const hunt = boxes(huntWoodLayout(83)), li = hunt.findIndex(b => b.part === 'trunk' && b.hx > 2), l = crown(hunt, li);
  assert.ok(l && l[3] >= 6.5 && l[5] >= 6.5, `a lone tree has a crown wider than the grove's (${l && l[3]})`);
  assert.ok(l[1] - l[4] * DENT >= hunt[li].y + hunt[li].hy + 0.5 - 1e-9, 'it sits over the trunk\'s top');
  const felled = hunt.filter((b, i) => i !== li), at = m => Math.abs(m[0] - hunt[li].x) < 1e-9 && Math.abs(m[2] - hunt[li].z) < 1e-9;
  assert.ok(!canopyMasses(felled, mulberry(1)).big.some(at), 'a felled lone tree has no crown');
});
