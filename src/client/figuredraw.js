// Draws every soldier's figure (figure.js) in one call: one shape, and a picture of numbers beside it with a line a soldier: his bones, then his colours and what of him is ice. Two shapes in fact, the near one and,
// past FAR metres, one with a third of the points. The shape is made offline (tools/figure-make.mjs, models/figure.json)
import * as THREE from 'three';
import { BONES, figureBones } from './figure.js';
const NB = BONES.length, WIDE = NB * 3 + 4; // (four more: the army's colour and 1 if he wears ice anywhere, the second colour, the accent, and which parts are ice: head, trunk, arms, legs)
export const FAR = 14;
export function figureShape({ n, tris, lo, hi, data }) {
  const s = atob(data), B = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) B[i] = s.charCodeAt(i); const D = new DataView(B.buffer), P = new Float32Array(n * 3), N = new Int8Array(n * 4), K = new Uint8Array(n * 4), X = new Uint8Array(n * 4), Y = new Uint8Array(n * 4), I = new Uint16Array(tris * 3);
  for (let i = 0, o = 0; i < n; i++, o += 19) { for (let k = 0; k < 3; k++) { P[i * 3 + k] = lo[k] + D.getUint16(o + k * 2, true) / 65535 * (hi[k] - lo[k]); N[i * 4 + k] = D.getInt8(o + 6 + k); } K[i * 4] = B[o + 9] >> 3; K[i * 4 + 1] = B[o + 9] & 7; K[i * 4 + 2] = B[o + 10]; for (let k = 0; k < 4; k++) { X[i * 4 + k] = B[o + 11 + k]; Y[i * 4 + k] = B[o + 15 + k]; } }
  for (let i = 0, o = n * 19; i < I.length; i++, o += 2) I[i] = D.getUint16(o, true);
  const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.BufferAttribute(N, 4, true)); g.setAttribute('aKind', new THREE.BufferAttribute(K, 4)); g.setAttribute('aBone', new THREE.BufferAttribute(X, 4)); g.setAttribute('aWeight', new THREE.BufferAttribute(Y, 4, true)); g.setIndex(new THREE.BufferAttribute(I, 1)); return g;
}
function figureMaterial(tex, env) {
  const m = new THREE.MeshStandardMaterial({ roughness: 0.78, metalness: 0.02, envMap: env, envMapIntensity: 0.4 });
  m.onBeforeCompile = sh => { sh.uniforms.uFig = { value: tex };
    sh.vertexShader = sh.vertexShader.replace('#include <common>', `#include <common>
uniform highp sampler2D uFig; attribute float iRow; attribute vec4 aKind, aBone, aWeight; flat varying vec3 vBase, vArmy; flat varying float vSlot, vIce;
vec4 figAt(int x) { return texelFetch(uFig, ivec2(x, int(iRow)), 0); }
mat4 boneOf(float b) { int o = int(b) * 3; vec4 a = figAt(o), c = figAt(o + 1), d = figAt(o + 2); return mat4(a.x, c.x, d.x, 0., a.y, c.y, d.y, 0., a.z, c.z, d.z, 0., a.w, c.w, d.w, 1.); }`)
      .replace('#include <color_vertex>', `vec4 fA = figAt(${NB * 3}), fI = figAt(${NB * 3 + 3}); float shade = aKind.z / 255.; shade *= shade; vArmy = fA.rgb; vSlot = aKind.x; int zone = int(aKind.y + .5); float st = fI[zone]; vIce = st > .5 && st < 1.5 ? 1. : 0.; bool waist = st > 3.5; bool gone = waist ? false : st > 3.2 ? position.x > 0. : st > 2.5 ? position.x < 0. : st > 1.5;
 vBase = vIce > .5 ? vec3(.62, .86, .95) : vSlot < .5 ? vec3(shade) * vec3(.94, 1., 1.05) : vSlot < 1.5 ? fA.rgb * shade : vSlot < 2.5 ? figAt(${NB * 3 + 1}).rgb * shade : vSlot < 3.5 ? figAt(${NB * 3 + 2}).rgb * shade : vSlot < 4.5 ? vec3(shade) : fA.rgb;`)
      .replace('#include <beginnormal_vertex>', `mat4 fig = boneOf(aBone.x) * aWeight.x; if (aWeight.y > 0.) fig += boneOf(aBone.y) * aWeight.y; if (aWeight.z > 0.) fig += boneOf(aBone.z) * aWeight.z; if (aWeight.w > 0.) fig += boneOf(aBone.w) * aWeight.w;
 vec3 objectNormal = normalize(mat3(fig) * normal);`)
      .replace('#include <begin_vertex>', `// what is not drawn is folded into the joint it hangs from, so the skin between it and what is drawn stays on the body
 vec3 transformed = gone ? (boneOf(${BONES.indexOf('chest')}.) * (zone == 0 ? vec4(0., .5, -.02, 1.) : zone == 2 ? vec4(position.x < 0. ? -.17 : .17, .44, -.02, 1.) : vec4(0., .2, 0., 1.))).xyz : waist && position.y > .08 ? (boneOf(${BONES.indexOf('pelvis')}.) * vec4(0., .1, 0., 1.)).xyz : (fig * vec4(position, 1.)).xyz;`);
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nflat varying vec3 vBase, vArmy; flat varying float vSlot, vIce;')
      .replace('#include <color_fragment>', 'diffuseColor.rgb = vBase; bool isGlass = vSlot > 3.5 && vSlot < 4.5 && vIce < .5, isLight = vSlot > 4.5 && vIce < .5;')
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = isGlass ? .12 : vIce > .5 ? .25 : roughness;').replace('#include <metalnessmap_fragment>', 'float metalnessFactor = isGlass ? .5 : metalness;')
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
 float rimF = 1. - clamp(abs(dot(normal, normalize(vViewPosition))), 0., 1.); rimF *= rimF * rimF;
 totalEmissiveRadiance += vArmy * rimF * .4 + (isLight ? vArmy * 1.5 : vec3(0.));`); };
  m.customProgramCacheKey = () => 'figure'; return m;
}
// shapes: { near, far } (models/figure.json); most: how many soldiers there can be
export function makeBodies(shapes, env, most) {
  const data = new Float32Array(WIDE * 4 * most), tex = new THREE.DataTexture(data, WIDE, most, THREE.RGBAFormat, THREE.FloatType); tex.needsUpdate = true; const mat = figureMaterial(tex, env), group = new THREE.Group(), L = [shapes.near, shapes.far].map(s => { const g = figureShape(s), row = new THREE.InstancedBufferAttribute(new Float32Array(most), 1).setUsage(THREE.DynamicDrawUsage); g.setAttribute('iRow', row); g.instanceCount = 0; const m = new THREE.Mesh(g, mat); m.frustumCulled = false; group.add(m); return { m, g, row, n: 0 }; }); let n = 0;
  return { group, mat, tex, begin() { n = 0; for (const l of L) l.n = 0; },
    // one soldier: his joints, his three colours, his ice (fr: head, torso, arms, legs: 1 is ice, 2 not drawn, 3 the left arm alone drawn, 3.4 the right one alone, 4 nothing above the belt, and the waist closed: your own body through a kick, whose chest would be in your eyes), how far he is from the eye
    add(J, army, second, accent, fr, dist) { if (n >= most) return; const at = n * WIDE * 4, o = at + NB * 12; figureBones(J, data, at); data[o] = army.r; data[o + 1] = army.g; data[o + 2] = army.b; data[o + 4] = second.r; data[o + 5] = second.g; data[o + 6] = second.b; data[o + 8] = accent.r; data[o + 9] = accent.g; data[o + 10] = accent.b; data[o + 12] = fr.head; data[o + 13] = fr.torso; data[o + 14] = fr.arms; data[o + 15] = fr.legs; const l = L[dist > FAR ? 1 : 0]; l.row.array[l.n++] = n++; },
    end() { group.visible = n > 0; if (n) tex.needsUpdate = true; for (const l of L) { l.g.instanceCount = l.n; l.m.visible = l.n > 0; if (l.n) { l.row.clearUpdateRanges(); l.row.addUpdateRange(0, l.n); l.row.needsUpdate = true; } } }, get count() { return n; } };
}
