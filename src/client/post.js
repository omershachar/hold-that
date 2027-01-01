// The picture after the scene is drawn: bloom, tone mapping and the room's colour grade, with as few full-screen passes as it takes. Only the scene is drawn into a multisampled target; everything after it
// works on the resolved picture, and the last pass puts the glow, the tone and the grade on in one go, straight to the canvas.
// three's EffectComposer did the same maths, but both its targets are multisampled, so the glow's blend and the toned picture were each written and resolved at 4 samples a pixel again: at 1080p on an
// integrated GPU that was a third of the frame.
import * as THREE from 'three';
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { GRADE_GLSL, GRADE_KEYS, gradeValues, comicValues } from './steellook.js';

// the glow alone: the pass's own blend over its input is left out (its last quad is skipped), and the last pass adds `glow` instead, through the same linear filter
class GlowPass extends UnrealBloomPass {
  constructor(...a) { super(...a); const quad = this._fsQuad, draw = quad.render.bind(quad); quad.render = r => { if (quad.material !== this.blendMaterial) draw(r); }; }
  get glow() { return this.renderTargetsHorizontal[0].texture; }
}
// everyone stopped (src/sim/stop.js): cold spreads from the middle of the view as a ring (ice 0 to 1), and what it has passed is blue and white; what has a strong colour, an army's, keeps some of it
const COLD = `uniform float ice;
  vec3 cold(vec3 c){ if (ice <= 0.) return c; float r = length((vUv - .5) * vec2(px.y / px.x, 1.)), R = ice * 1.25, in_ = 1. - smoothstep(R - .05, R, r), l = dot(c, vec3(.2126,.7152,.0722)), hi = max(c.r, max(c.g, c.b)), s = hi > .02 ? (hi - min(c.r, min(c.g, c.b))) / hi : 0.;
    vec3 b = mix(vec3(.015,.06,.15), vec3(.84,.96,1.), smoothstep(0., .95, l)); c = mix(c, b, in_ * (.86 - .5 * smoothstep(.55, .85, s))); return c + vec3(.45,.8,1.) * (ice < 1. ? smoothstep(.07, 0., abs(r - R)) * .7 : 0.); }`;
// subtle screen-edge chromatic punch on heavy impacts/clashes/blasts (zero cost when uPulse == 0, zero distortion at the crosshair)
const PULSE = `uniform float uPulse;
  vec3 pulseEdge(vec2 uv, vec3 c){ if (uPulse <= .001) return c; vec2 d = uv - .5; float r = length(d), edge = smoothstep(.18, .68, r) * uPulse; if (edge <= .001) return c;
    vec2 off = d * edge * .018;
    float rCh = sRGBTransferOETF(vec4(ACESFilmicToneMapping(texture2D(tScene, uv + off).rgb), 1.)).r;
    float bCh = sRGBTransferOETF(vec4(ACESFilmicToneMapping(texture2D(tScene, uv - off).rgb), 1.)).b;
    return mix(c, vec3(rCh, c.g, bCh), min(.85, edge * 1.15)); }`;
const FINAL = {
  vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 1., 1.); }',
  // the glow times its own alpha (the sum of its layers' strengths, over 1 in some rooms): the additive blend it stands in for weighted it so
  fragmentShader: `#include <tonemapping_pars_fragment>
  uniform sampler2D tScene, tGlow; uniform vec2 px; varying vec2 vUv;
  vec3 tone1(vec3 c){ return sRGBTransferOETF(vec4(ACESFilmicToneMapping(c), 1.)).rgb; }
  vec3 toned(vec2 uv){ vec4 g = texture2D(tGlow, uv); return tone1(texture2D(tScene, uv).rgb + g.rgb * g.a); }
  ${COLD}
  ${PULSE}
  ${GRADE_GLSL}
  void main(){
  #ifdef GRADE
    vec3 outC = graded(vUv);
  #else
    vec3 outC = toned(vUv);
  #endif
    gl_FragColor = vec4(cold(pulseEdge(vUv, outC)), 1.);
  }`,
};
/* the comic look: flat bands of colour, ink round every shape, printed dots where a band turns into the next. When the graphics upgrade is on (uUpgrade > 0.5),
   each arena gets its own curated five-band palette & ink colour, far skyline outlines soften into room haze, close geometry gets fine interior pen lines so armor,
   visors and frozen suits keep crisp detail, and deepest shadows get subtle diagonal hatching */
const COMIC = `#include <tonemapping_pars_fragment>
  uniform sampler2D tScene, tDepth; uniform vec2 px, uClip; uniform float dotPx, uUpgrade, cVig, cFarFade, cFine, cMist, cAirOn;
  uniform mat3 cTurn; uniform vec3 cEye, cAir, cTree; uniform vec2 cLens;
  uniform vec3 uPal0, uPal1, uPal2, uPal3, uPal4, uInkCol, uHazeCol;
  varying vec2 vUv;
  vec3 toned(){ return sRGBTransferOETF(vec4(ACESFilmicToneMapping(texelFetch(tScene, ivec2(gl_FragCoord.xy), 0).rgb), 1.)).rgb; }
  ${COLD}
  ${PULSE}
  float dep(vec2 o){ return texture2D(tDepth, vUv + o * px).r; }
  float linDepth(float d){ return (uClip.x * uClip.y) / max(uClip.y - d * (uClip.y - uClip.x), uClip.x); }
  // the cloud of the Great Tree (greatroom.js): what goes into it gets no ink, looked at from under it or from over it, and in it nothing but what is at hand. cAir: how white it is round the eye, its edge's height (over 0 the eye is over it), cTree: the tree's place and how far about it
  float clearAir(float lin){ if (cAirOn < .5) return 1.; vec3 p = cEye + cTurn * vec3((vUv * 2. - 1.) * cLens, -1.) * lin; float k = 1. - smoothstep(0., .45, cAir.x) * smoothstep(2., 8., lin), soft = smoothstep(3., 34., lin); if (cAir.z > .5) return k * mix(1., smoothstep(11., 26., p.y - cAir.y), soft); return k * (distance(p.xz, cTree.xy) < cTree.z ? 1. - smoothstep(cAir.y - 60., cAir.y - 26., p.y) * soft : 1.); }
  vec3 ladderClassic(float l){ return l < .30 ? l < .13 ? vec3(.035,.05,.075) : vec3(.09,.25,.29) : l < .52 ? vec3(.25,.50,.50) : l < .78 ? vec3(.56,.78,.70) : vec3(.96,.93,.80); }
  vec3 ladderUp(float l){ return l < .31 ? l < .14 ? uPal0 : uPal1 : l < .53 ? uPal2 : l < .80 ? uPal3 : uPal4; }
  void main(){
    float w = max(1., dotPx / 4.), d = dep(vec2(0.)), far = max(1. - d, 1e-5);
    float e = max(abs(dep(vec2(w,0.)) + dep(vec2(-w,0.)) - 2. * d), abs(dep(vec2(0.,w)) + dep(vec2(0.,-w)) - 2. * d)) / far;
    vec3 c = toned(); float l = dot(c, vec3(.2126,.7152,.0722)), hi = max(c.r, max(c.g, c.b)), sat = hi > .02 ? (hi - min(c.r, min(c.g, c.b))) / hi : 0.;
    vec2 q = mat2(.7071, -.7071, .7071, .7071) * gl_FragCoord.xy / dotPx; float dots = (.5 - length(fract(q) - .5)) * .16 - .04;
    if (uUpgrade < .5) {
      float ink = d >= 1. ? 0. : smoothstep(.03, .09, e) * (1. - cMist * smoothstep(170., 240., linDepth(d))) * clearAir(linDepth(d));
      float k = max(smoothstep(.5, .72, sat) * step(.12, hi), smoothstep(.2, .34, sat) * smoothstep(.5, .6, hi)); vec3 col = vec3(0.);
      if (k < 1.) col = ladderClassic(pow(l, .8) * 1.12 + dots) * (1. - k);
      if (k > 0.) { vec3 hue = c / max(hi, .02); col += clamp(mix(vec3(dot(hue, vec3(.333))), hue, 1.25), 0., 1.) * floor((hi + dots) * 4. + .5) * .25 * k; }
      gl_FragColor = vec4(mix(cold(col), vec3(.02,.028,.045), ink), 1.);
      return;
    }
    float linD = linDepth(d), open = d >= .9999 ? 1. : clearAir(linD), distFade = (1. - cFarFade * smoothstep(85., 250., linD)) * (1. - cMist * smoothstep(170., 240., linD)) * open; // (cMist: what stands in the mist at the end of the Open City gets no ink, cityrim.js)
    float outerInk = d >= .9999 ? 0. : smoothstep(.03, .09, e) * distFade;
    float nearMask = d >= .9999 ? 0. : 1. - smoothstep(14., 44., linD), fineInk = 0.;
    if (nearMask > .01 && cFine > .01) {
      vec3 cR = sqrt(clamp(texture2D(tScene, vUv + vec2(px.x, 0.)).rgb, 0., 1.5)), cL = sqrt(clamp(texture2D(tScene, vUv - vec2(px.x, 0.)).rgb, 0., 1.5));
      vec3 cU = sqrt(clamp(texture2D(tScene, vUv + vec2(0., px.y)).rgb, 0., 1.5)), cD = sqrt(clamp(texture2D(tScene, vUv - vec2(0., px.y)).rgb, 0., 1.5));
      fineInk = smoothstep(.24, .54, max(length(cR - cL), length(cU - cD))) * nearMask * cFine * .68 * open;
    }
    float lBand = pow(l, .88) * 1.05;
    float k = max(smoothstep(.45, .68, sat) * step(.11, hi), smoothstep(.15, .28, sat) * smoothstep(.42, .56, hi)); vec3 col = vec3(0.);
    if (k < 1.) { float hatch = smoothstep(.18, .06, lBand) * step(.74, fract((gl_FragCoord.x + gl_FragCoord.y) / max(3.5, dotPx * 1.15))) * .16; col = ladderUp(lBand + dots - hatch) * (1. - k); }
    if (k > 0.) { vec3 hue = c / max(hi, .02); hue = clamp(mix(vec3(dot(hue, vec3(.333))), hue, 1.32), 0., 1.); vec3 vivid = mix(hue * floor((hi + dots) * 4. + .5) * .25, uPal4, smoothstep(.93, 1., hi) * .35); col += vivid * k; }
    vec2 vd = vUv - .5; col *= 1. - dot(vd, vd) * cVig;
    vec3 inkTone = mix(uInkCol, uHazeCol, smoothstep(100., 270., linD) * cFarFade * .85);
    gl_FragColor = vec4(mix(cold(pulseEdge(vUv, col)), inkTone, max(outerInk, fineInk)), 1.);
  }`;
export function makePost(renderer, scene, camera, samples) {
  const target = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples }); let ratio = 1, wanted = samples;
  const bloom = new GlowPass(new THREE.Vector2(512, 512), 0.42, 0.4, 0.88);
  const mat = graded => new THREE.ShaderMaterial({ ...FINAL, defines: graded ? { GRADE: 1 } : {}, depthTest: false, depthWrite: false, toneMapped: false, uniforms });
  const def = comicValues('sphere'), v3 = a => new THREE.Vector3(a[0], a[1], a[2]);
  const cUniforms = { cMist: { value: 0 }, cAirOn: { value: 0 }, cTurn: { value: new THREE.Matrix3() }, cEye: { value: new THREE.Vector3() }, cAir: { value: new THREE.Vector3() }, cTree: { value: new THREE.Vector3() }, cLens: { value: new THREE.Vector2() }, tDepth: { value: null }, dotPx: { value: 5 }, uUpgrade: { value: 0 }, uClip: { value: new THREE.Vector2(camera.near, camera.far) }, uPal0: { value: v3(def.pal[0]) }, uPal1: { value: v3(def.pal[1]) }, uPal2: { value: v3(def.pal[2]) }, uPal3: { value: v3(def.pal[3]) }, uPal4: { value: v3(def.pal[4]) }, uInkCol: { value: v3(def.ink) }, uHazeCol: { value: v3(def.haze) }, cVig: { value: def.vig }, cFarFade: { value: def.farFade }, cFine: { value: def.fine } };
  const uniforms = { tScene: { value: target.texture }, tGlow: { value: null }, px: { value: new THREE.Vector2(1, 1) }, toneMappingExposure: { value: 1 }, ice: { value: 0 }, uPulse: { value: 0 }, t: { value: 0 }, ...Object.fromEntries(GRADE_KEYS.map(k => [k, { value: 0 }])) };
  let comicMat = null; const comicOf = () => comicMat || (comicMat = new THREE.ShaderMaterial({ vertexShader: FINAL.vertexShader, fragmentShader: COMIC, depthTest: false, depthWrite: false, toneMapped: false, uniforms: { ...uniforms, ...cUniforms } }));
  const plain = mat(false), withGrade = mat(true), quad = new FullScreenQuad(plain);
  return {
    target, bloom, graded: false, comic: false, upgrade: false,
    setComic(on) { if (on === this.comic) return; this.comic = on; if (on && !target.depthTexture) { target.depthTexture = new THREE.DepthTexture(target.width, target.height, THREE.UnsignedIntType); target.dispose(); } cUniforms.tDepth.value = target.depthTexture; this.setSamples(wanted); },
    setUpgrade(on) { this.upgrade = !!on; cUniforms.uUpgrade.value = on ? 1 : 0; },
    setComicLook(key) { const p = comicValues(key); for (let i = 0; i < 5; i++) cUniforms['uPal' + i].value.set(...p.pal[i]); cUniforms.uInkCol.value.set(...p.ink); cUniforms.uHazeCol.value.set(...p.haze); cUniforms.cVig.value = p.vig; cUniforms.cFarFade.value = p.farFade; cUniforms.cFine.value = p.fine; },
    setGrade(g) { const v = gradeValues(g); for (const k of GRADE_KEYS) uniforms[k].value = v[k]; this.graded = !!g; },
    setSamples(n) { wanted = n; if (this.comic) n = 0; if (target.samples !== n) { target.samples = n; target.dispose(); } }, // (the comic look cuts every edge itself: smoothing them first is paid for and thrown away)
    setIce(k) { uniforms.ice.value = k; },
    setMist(k) { cUniforms.cMist.value = k; },
    // air: { white, above, low, high, at, wide } of the cloud of the Great Tree, or null
    setAir(a) { const C = cUniforms; C.cAirOn.value = a ? 1 : 0; if (!a) return; C.cTurn.value.setFromMatrix4(camera.matrixWorld); C.cEye.value.setFromMatrixPosition(camera.matrixWorld); C.cAir.value.set(a.white, a.above ? a.high : a.low, a.above ? 1 : 0); C.cTree.value.set(a.at[0], a.at[1], a.wide); const t = Math.tan(camera.fov * Math.PI / 360); C.cLens.value.set(t * camera.aspect, t); },
    setPulse(k) { uniforms.uPulse.value = k; },
    setPixelRatio(r) { ratio = r; },
    // w, h: css pixels. The glow is made at a third of them, whatever the pixel ratio
    setSize(w, h) { target.setSize(w * ratio, h * ratio); bloom.setSize(Math.max(256, w / 3), Math.max(256, h / 3)); uniforms.px.value.set(1 / Math.max(1, w * ratio), 1 / Math.max(1, h * ratio)); },
    // glow: with bloom and the room's grade; without, the picture is only toned, as it is on a canvas it is drawn straight to
    render(glow = true) {
      renderer.setRenderTarget(target); renderer.render(scene, camera);
      if (!this.comic && glow) bloom.render(renderer, null, target, 0, false); // (no glow in a comic)
      uniforms.tGlow.value = glow ? bloom.glow : null; uniforms.toneMappingExposure.value = renderer.toneMappingExposure; uniforms.t.value = (performance.now() % 10000) / 1000;
      if (this.comic) { cUniforms.tDepth.value = target.depthTexture; cUniforms.uClip.value.set(camera.near, camera.far); cUniforms.dotPx.value = Math.max(4, target.height / 200); }
      quad.material = this.comic ? comicOf() : glow && this.graded ? withGrade : plain; renderer.setRenderTarget(null); quad.render(renderer);
    },
  };
}
