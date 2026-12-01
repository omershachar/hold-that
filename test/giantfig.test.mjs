import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { makeFigures, setFigureDetail, SKIN_NORMAL_PATCHED } from '../src/client/giantfig.js';

const drawn = F => { const d = []; F.root.traverse(o => { if (o.isMesh) d.push(o); }); return d; };

test('a giant is drawn as two skinned meshes and its nape, every part a bone of them', () => {
  const [F] = makeFigures([{ i: 0 }], new THREE.Group()), d = drawn(F);
  assert.equal(d.length, 3);
  assert.equal(d.filter(m => m.isSkinnedMesh).length, 2);
  assert.ok(d.includes(F.nape));
  assert.ok(F.skins[0].parts.length > 25 && F.skins[0].parts.includes(F.torso) && F.skins[1].parts.length === 2);
});

test('Low swaps every giant to the coarse shapes and back, with fewer vertices', () => {
  const [F] = makeFigures([{ i: 1 }], new THREE.Group()), K = F.skins[0], hi = K.mesh.geometry;
  setFigureDetail([F], 0); assert.equal(K.mesh.geometry, K.geoLo); assert.ok(K.geoLo.attributes.position.count < hi.attributes.position.count);
  setFigureDetail([F], 2); assert.equal(K.mesh.geometry, hi);
  const c = K.parts.indexOf(F.chest); assert.ok(c >= 0 && F.chest.parent === F.torso, 'the blood on its chest is a part of its torso');
  assert.equal(K.lo.src[c].index.count, 0, 'Low draws no triangles for the blood on its chest'); assert.ok(K.hi.src[c].index.count > 0);
});

test('two giants share their shapes and keep their colours apart', () => {
  const [A, B] = makeFigures([{ i: 0 }, { i: 1 }], new THREE.Group());
  assert.equal(A.skins[0].geoHi.attributes.position, B.skins[0].geoHi.attributes.position);
  assert.notEqual(A.skins[0].geoHi.attributes.color, B.skins[0].geoHi.attributes.color);
});

test('the skinned normals use the inverse transpose of the bone, so a squashed part is lit as before', () => {
  assert.ok(SKIN_NORMAL_PATCHED);
});

// a real forest world's giants, posed as the renderer poses them each frame
import { createWorld } from '../src/sim/index.js';
import { poseFigures, FINE } from '../src/client/giantfig.js';
const posed = (camAt) => {
  const w = createWorld({ map: 'forest', battle: 'duel', seats: [0], seed: 7 }), figs = makeFigures(w.giants, new THREE.Group()), F = figs[0], g = F.g;
  const cam = new THREE.PerspectiveCamera(); cam.position.set(g.pos.x + camAt, g.pos.y + 10, g.pos.z); cam.updateMatrixWorld();
  const pose = () => poseFigures(figs, w, cam, null, 1 / 60); pose(); return { w, F, g, pose };
};
const bones = K => { K.sk.update(); return K.parts.map((_, i) => K.sk.boneMatrices.subarray(i * 16, i * 16 + 16).some(v => v !== 0)); };
const shownIn = (p, root) => { for (; p !== root; p = p.parent) if (!p.visible) return false; return true; };

test('a hidden part (no hair, no blood yet) gets an all-zero bone and draws nothing; a shown one does not', () => {
  const { F } = posed(30), K = F.skins[0], b = bones(K), hidden = K.parts.filter(p => !shownIn(p, F.root));
  assert.ok(hidden.includes(F.smear) && hidden.includes(F.chest));
  K.parts.forEach((p, i) => assert.equal(b[i], shownIn(p, F.root)));
});

test('past FINE metres the fingers and face are zero bones and the pupils are not drawn at all', () => {
  const { F } = posed(FINE + 80), K = F.skins[0], b = bones(K);
  for (const f of F.arms[0].fingers) assert.equal(b[K.parts.indexOf(f)], false);
  assert.equal(b[K.parts.indexOf(F.mouth)], false); assert.equal(F.skins[1].mesh.visible, false);
});

test('a lamed forearm is painted in the shade colour, and back in skin when it heals', () => {
  const { w, F, g, pose } = posed(30), K = F.skins[0], i = K.parts.indexOf(F.arms[0].fore), a = K.geoHi.attributes.color.array, at = K.hi.start[i] * 3;
  assert.equal(a[at], Math.fround(F.SKIN.color.r));
  g.arms[0].off = w.time + 100; pose(); assert.equal(a[at], Math.fround(F.SHADE.color.r));
  g.arms[0].off = 0; pose(); assert.equal(a[at], Math.fround(F.SKIN.color.r));
});

test('the blood fading off its hands repaints them only when the fade steps, and never the level of detail not drawn', () => {
  const { F, pose } = posed(30), K = F.skins[0], hi = K.geoHi.attributes.color, lo = K.geoLo.attributes.color;
  hi.clearUpdateRanges(); lo.clearUpdateRanges();
  F.bloodT = performance.now() - 1000; pose(); const n = hi.updateRanges.length; assert.ok(n >= 10); // two hands and eight fingers
  pose(); pose(); assert.equal(hi.updateRanges.length, n); // the same step: nothing painted
  F.bloodT = performance.now() - 30000; pose(); assert.ok(hi.updateRanges.length > n);
  assert.equal(lo.updateRanges.length, 0);
});
