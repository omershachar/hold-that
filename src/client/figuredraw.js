// Draws every soldier's figure (figure.js) in one call: one shape, and a picture of numbers beside it with a line a soldier: his bones, then his colours and what of him is ice. Three shapes in fact: the near one,
// past FAR metres one with under a third of the triangles, and one of under 600 for a man shorter than DOT pixels on the screen. The shape is made offline (tools/figure-make.mjs, models/figure.json)
import * as THREE from 'three';
import { BONES, SHEATH, figureBones } from './figure.js';
// (the scabbard on his back, by where its points lie in the shape: along it, across it and through it)
const glv = v => `vec3(${v.x.toFixed(5)}, ${v.y.toFixed(5)}, ${v.z.toFixed(5)})`, SHX = new THREE.Vector3().crossVectors(SHEATH.w, SHEATH.d).normalize();
const NB = BONES.length, WIDE = NB * 3 + 4; // (four more: the army's colour and 1 if he wears ice anywhere, the second colour, the accent + wave/charge in .a, and which parts are ice: head, trunk, arms, legs)
export const FAR = 14, DOT = 20;
// shared shader uniforms for Pack C (Graphic material upgrade): toggled independently of Pack A
export const FIG_MAT = { uUp: { value: 0 }, uTime: { value: 0 }, uHurt: { value: 0 } };
export function figureShape({ n, tris, lo, hi, data }) {
  const s = atob(data), B = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) B[i] = s.charCodeAt(i); const D = new DataView(B.buffer), P = new Float32Array(n * 3), N = new Int8Array(n * 4), K = new Uint8Array(n * 4), X = new Uint8Array(n * 4), Y = new Uint8Array(n * 4), I = new Uint16Array(tris * 3);
  for (let i = 0, o = 0; i < n; i++, o += 19) { for (let k = 0; k < 3; k++) { P[i * 3 + k] = lo[k] + D.getUint16(o + k * 2, true) / 65535 * (hi[k] - lo[k]); N[i * 4 + k] = D.getInt8(o + 6 + k); } K[i * 4] = B[o + 9] >> 3; K[i * 4 + 1] = B[o + 9] & 7; K[i * 4 + 2] = B[o + 10]; for (let k = 0; k < 4; k++) { X[i * 4 + k] = B[o + 11 + k]; Y[i * 4 + k] = B[o + 15 + k]; } }
  for (let i = 0, o = n * 19; i < I.length; i++, o += 2) I[i] = D.getUint16(o, true);
  const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.BufferAttribute(N, 4, true)); g.setAttribute('aKind', new THREE.BufferAttribute(K, 4)); g.setAttribute('aBone', new THREE.BufferAttribute(X, 4)); g.setAttribute('aWeight', new THREE.BufferAttribute(Y, 4, true)); g.setIndex(new THREE.BufferAttribute(I, 1)); return g;
}
function figureMaterial(tex, env) {
  const m = new THREE.MeshStandardMaterial({ roughness: 0.78, metalness: 0.02, envMap: env, envMapIntensity: 0.55 });
  m.onBeforeCompile = sh => { sh.uniforms.uFig = { value: tex }; sh.uniforms.uMatUp = FIG_MAT.uUp; sh.uniforms.uMatTime = FIG_MAT.uTime; sh.uniforms.uMatHurt = FIG_MAT.uHurt;
    sh.vertexShader = sh.vertexShader.replace('#include <common>', `#include <common>
uniform highp sampler2D uFig; uniform float uMatUp, uMatHurt; attribute float iRow; attribute vec4 aKind, aBone, aWeight; flat varying vec3 vBase, vArmy, vAccent; flat varying float vSlot, vIce, vHelm, vZone, vWave; varying vec3 vAt; varying float vShade;
vec4 figAt(int x) { return texelFetch(uFig, ivec2(x, int(iRow)), 0); }
mat4 boneOf(float b) { int o = int(b) * 3; vec4 a = figAt(o), c = figAt(o + 1), d = figAt(o + 2); return mat4(a.x, c.x, d.x, 0., a.y, c.y, d.y, 0., a.z, c.z, d.z, 0., a.w, c.w, d.w, 1.); }`)
      .replace('#include <color_vertex>', `vec4 fA = figAt(${NB * 3}), fC = figAt(${NB * 3 + 2}), fI = figAt(${NB * 3 + 3}); float shade0 = aKind.z / 255.; float shade = shade0 * shade0; float sAo = mix(shade, pow(max(shade0, .02), 2.55), uMatUp); vShade = shade0; vArmy = fA.rgb; vAccent = fC.rgb; vWave = fC.a; vHelm = fA.a; vAt = position; vSlot = aKind.x; vZone = aKind.y; int zone = int(aKind.y + .5); float st = fI[zone]; vIce = st > .5 && st < 1.5 ? 1. : 0.; bool waist = st > 3.5; bool gone = waist ? false : st > 3.2 ? position.x > 0. : st > 2.5 ? position.x < 0. : st > 1.5; vec3 onSh = position - ${glv(SHEATH.at)}; bool bare = figAt(${NB * 3 + 1}).a > .5 && abs(dot(onSh, ${glv(SHX)})) < .034 && abs(dot(onSh, ${glv(SHEATH.w)})) < .05 && dot(onSh, ${glv(SHEATH.d)}) > .06;
 vec3 iceCol = uMatUp > .5 ? (uMatHurt > .5 ? mix(fA.rgb, vec3(.18, .15, .16), .72) * sAo : vec3(.52, .86, 1.0)) : vec3(.62, .86, .95);
 vBase = vIce > .5 ? iceCol : vSlot < .5 ? vec3(sAo) * vec3(.94, 1., 1.05) : vSlot < 1.5 ? fA.rgb * sAo : vSlot < 2.5 ? (fA.a > .5 && zone == 0 ? vec3(.93, .95, 1.) : figAt(${NB * 3 + 1}).rgb) * sAo : vSlot < 3.5 ? fC.rgb * sAo : vSlot < 4.5 ? vec3(shade) : fA.rgb;`)
      .replace('#include <beginnormal_vertex>', `mat4 fig = boneOf(aBone.x) * aWeight.x; if (aWeight.y > 0.) fig += boneOf(aBone.y) * aWeight.y; if (aWeight.z > 0.) fig += boneOf(aBone.z) * aWeight.z; if (aWeight.w > 0.) fig += boneOf(aBone.w) * aWeight.w;
 vec3 objectNormal = normalize(mat3(fig) * normal);`)
      .replace('#include <begin_vertex>', `// what is not drawn is folded into the joint it hangs from, so the skin between it and what is drawn stays on the body
 vec3 transformed = bare ? (boneOf(${BONES.indexOf('chest')}.) * vec4(0., .2, -.1, 1.)).xyz : gone ? (boneOf(${BONES.indexOf('chest')}.) * (zone == 0 ? vec4(0., .5, -.02, 1.) : zone == 2 ? vec4(position.x < 0. ? -.17 : .17, .44, -.02, 1.) : vec4(0., .2, 0., 1.))).xyz : waist && position.y > .08 ? (boneOf(${BONES.indexOf('pelvis')}.) * vec4(0., .1, 0., 1.)).xyz : (fig * vec4(position, 1.)).xyz;`);
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uMatUp, uMatTime, uMatHurt; flat varying vec3 vBase, vArmy, vAccent; flat varying float vSlot, vIce, vHelm, vZone, vWave; varying vec3 vAt; varying float vShade;')
      .replace('#include <color_fragment>', 'diffuseColor.rgb = vBase; bool isGlass = vSlot > 3.5 && vSlot < 4.5 && vIce < .5, isLight = vSlot > 4.5 && vIce < .5, isArmor = vSlot > .5 && vSlot < 1.5 && vIce < .5, isHelm = vSlot > 1.5 && vSlot < 2.5 && vZone < .5 && vIce < .5, isAccent = vSlot > 2.5 && vSlot < 3.5 && vIce < .5, isRubber = vSlot < .5 && vIce < .5;')
      .replace('#include <roughnessmap_fragment>', 'float upR = isGlass ? .05 : vIce > .5 ? (uMatHurt > .5 ? .88 : .08) : isHelm ? .20 : isAccent ? .24 : isArmor ? .34 : isRubber ? .62 : .88; float roughnessFactor = mix(isGlass ? .12 : vIce > .5 ? .25 : roughness, upR, uMatUp);')
      .replace('#include <metalnessmap_fragment>', 'float upM = isGlass ? .82 : vIce > .5 ? (uMatHurt > .5 ? .06 : .24) : isAccent ? .58 : isArmor ? .28 : isHelm ? .18 : isRubber ? .14 : .02; float metalnessFactor = mix(isGlass ? .5 : metalness, upM, uMatUp);')
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
 float ndv = clamp(abs(dot(normal, normalize(vViewPosition))), 0., 1.); float rimF = 1. - ndv; float rim3 = rimF * rimF * rimF;
 totalEmissiveRadiance += vArmy * rim3 * .4 + (isLight ? vArmy * 1.5 : vec3(0.));
 if (uMatUp > .5) {
   if (isAccent) totalEmissiveRadiance += vAccent * (.32 + .45 * rim3);
   if (isArmor) totalEmissiveRadiance += vAccent * rim3 * .26;
   if (isGlass) {
     float glint = pow(smoothstep(.82, 1., sin(vAt.x * 9.5 + vAt.y * 5.2 - uMatTime * 1.7) * .5 + .5), 3.0);
     totalEmissiveRadiance += mix(vArmy, vAccent, rimF) * (.22 + .52 * rimF * rimF) + vec3(.95, .98, 1.) * glint * .68;
   }
   if (vIce > .5 && uMatHurt < .5) {
     vec3 fN = normalize(cross(dFdx(vAt), dFdy(vAt)) + vec3(1e-5));
     float facet = pow(clamp(abs(dot(fN, normalize(vec3(.35, .82, .48)))), 0., 1.), 3.0);
     float vein = smoothstep(.66, .95, abs(sin(vAt.y * 28. + vAt.x * 19. + vAt.z * 17.)));
     float wOn = step(.01, vWave) * step(vWave, .99);
     float waveBand = smoothstep(.24, 0., abs(vAt.y - mix(-.85, 1.05, clamp(vWave, 0., 1.)))) * wOn;
     totalEmissiveRadiance += vec3(.36, .82, 1.) * (rim3 * .95 + facet * .36 + vein * .18) + vec3(.86, .98, 1.) * waveBand * 1.65;
   } else if (vIce > .5 && uMatHurt > .5) {
     diffuseColor.rgb += vec3(.07, .05, .04) * (1. - vShade);
   }
   if (vWave > 1.01) {
     float chg = clamp(vWave - 1., 0., 1.);
     float vent = step(vAt.z, -.13) * step(.08, vAt.y) * step(vAt.y, .50);
     totalEmissiveRadiance += (isLight ? vAccent : vec3(.45, .88, 1.)) * chg * (isLight ? 1.1 : vent * .95);
   }
 }
 // a policeman's eyes: two slits of light in his glass, drawn down toward the middle; past 1 the helm is how loud he is, and they flare with it
 if (isGlass && vHelm > .5) { float eX = abs(vAt.x) - .058, eY = vAt.y - .792 - eX * .42; float eK = smoothstep(.040, .034, abs(eX)) * smoothstep(.0115, .0075, abs(eY)); totalEmissiveRadiance += vec3(2.2, .22, .12) * eK * (.75 + 1.6 * (vHelm - 1.)); diffuseColor.rgb *= 1. - eK; }`); };
  m.customProgramCacheKey = () => 'figure-mat'; return m;
}
// shapes: { near, far, dot } (models/figure.json); most: how many soldiers there can be
export function makeBodies(shapes, env, most) {
  const data = new Float32Array(WIDE * 4 * most), tex = new THREE.DataTexture(data, WIDE, most, THREE.RGBAFormat, THREE.FloatType); tex.needsUpdate = true; const mat = figureMaterial(tex, env), group = new THREE.Group(), L = [shapes.near, shapes.far, shapes.dot].map(s => { const g = figureShape(s), row = new THREE.InstancedBufferAttribute(new Float32Array(most), 1).setUsage(THREE.DynamicDrawUsage); g.setAttribute('iRow', row); g.instanceCount = 0; const m = new THREE.Mesh(g, mat); m.frustumCulled = false; group.add(m); return { m, g, row, n: 0 }; }); let n = 0;
  return { group, mat, tex, begin() { n = 0; for (const l of L) l.n = 0; },
    // helm: 1 a white helmet on a suit of another colour, and eyes in its glass (a policeman's); up to 2: he is shouting
    // bare: they have taken his sword and its scabbard
    // tall: how many pixels of the screen he is, head to foot (a scope makes a far man tall)
    // wave: 0 normal, (0..1) 0.3s sweeping freeze wave progress, >1 pack charge glow (1 + charge)
    // one soldier: his joints, his three colours, his ice (fr: head, torso, arms, legs: 1 is ice, 2 not drawn, 3 the left arm alone drawn, 3.4 the right one alone, 4 nothing above the belt, and the waist closed: your own body through a kick, whose chest would be in your eyes), how far he is from the eye
    add(J, army, second, accent, fr, dist, helm = 0, bare = false, tall = DOT, wave = 0) { if (n >= most) return; const at = n * WIDE * 4, o = at + NB * 12; figureBones(J, data, at); data[o] = army.r; data[o + 1] = army.g; data[o + 2] = army.b; data[o + 3] = helm; data[o + 4] = second.r; data[o + 5] = second.g; data[o + 6] = second.b; data[o + 7] = bare ? 1 : 0; data[o + 8] = accent.r; data[o + 9] = accent.g; data[o + 10] = accent.b; data[o + 11] = wave; data[o + 12] = fr.head; data[o + 13] = fr.torso; data[o + 14] = fr.arms; data[o + 15] = fr.legs; const l = L[tall < DOT ? 2 : dist > FAR ? 1 : 0]; l.row.array[l.n++] = n++; },
    end() { group.visible = n > 0; if (n) tex.needsUpdate = true; for (const l of L) { l.g.instanceCount = l.n; l.m.visible = l.n > 0; if (l.n) { l.row.clearUpdateRanges(); l.row.addUpdateRange(0, l.n); l.row.needsUpdate = true; } } }, get count() { return n; } };
}
