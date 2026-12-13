// The picture after the scene is drawn: bloom, tone mapping and the room's colour grade, with as few full-screen passes as it takes. Only the scene is drawn into a multisampled target; everything after it
// works on the resolved picture, and the last pass puts the glow, the tone and the grade on in one go, straight to the canvas.
// three's EffectComposer did the same maths, but both its targets are multisampled, so the glow's blend and the toned picture were each written and resolved at 4 samples a pixel again: at 1080p on an
// integrated GPU that was a third of the frame.
import * as THREE from 'three';
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { GRADE_GLSL, GRADE_KEYS, gradeValues } from './steellook.js';

// the glow alone: the pass's own blend over its input is left out (its last quad is skipped), and the last pass adds `glow` instead, through the same linear filter
class GlowPass extends UnrealBloomPass {
  constructor(...a) { super(...a); const quad = this.fsQuad, draw = quad.render.bind(quad); quad.render = r => { if (quad.material !== this.blendMaterial) draw(r); }; }
  get glow() { return this.renderTargetsHorizontal[0].texture; }
}
const FINAL = {
  vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 1., 1.); }',
  // the glow times its own alpha (the sum of its layers' strengths, over 1 in some rooms): the additive blend it stands in for weighted it so
  // `toned` is the finished picture at a point, so the sharpen reads its neighbours toned, as it did when it had a pass of its own
  fragmentShader: `#include <tonemapping_pars_fragment>
  uniform sampler2D tScene, tGlow; uniform vec2 px; varying vec2 vUv;
  vec3 toned(vec2 uv){ vec4 g = texture2D(tGlow, uv); return sRGBTransferOETF(vec4(ACESFilmicToneMapping(texture2D(tScene, uv).rgb + g.rgb * g.a), 1.)).rgb; }
  ${GRADE_GLSL}
  void main(){
  #ifdef GRADE
    gl_FragColor = vec4(graded(vUv), 1.);
  #else
    gl_FragColor = vec4(toned(vUv), 1.);
  #endif
  }`,
};
export function makePost(renderer, scene, camera, samples) {
  const target = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples }); let ratio = 1;
  const bloom = new GlowPass(new THREE.Vector2(512, 512), 0.42, 0.4, 0.88);
  const mat = graded => new THREE.ShaderMaterial({ ...FINAL, defines: graded ? { GRADE: 1 } : {}, depthTest: false, depthWrite: false, toneMapped: false, uniforms });
  const uniforms = { tScene: { value: target.texture }, tGlow: { value: null }, px: { value: new THREE.Vector2(1, 1) }, toneMappingExposure: { value: 1 }, t: { value: 0 }, ...Object.fromEntries(GRADE_KEYS.map(k => [k, { value: 0 }])) };
  const plain = mat(false), withGrade = mat(true), quad = new FullScreenQuad(plain);
  return {
    target, bloom, graded: false,
    setGrade(g) { const v = gradeValues(g); for (const k of GRADE_KEYS) uniforms[k].value = v[k]; this.graded = !!g; },
    setSamples(n) { if (target.samples !== n) { target.samples = n; target.dispose(); } },
    setPixelRatio(r) { ratio = r; },
    // w, h: css pixels. The glow is made at a third of them, whatever the pixel ratio
    setSize(w, h) { target.setSize(w * ratio, h * ratio); bloom.setSize(Math.max(256, w / 3), Math.max(256, h / 3)); uniforms.px.value.set(1 / Math.max(1, w * ratio), 1 / Math.max(1, h * ratio)); },
    render() {
      renderer.setRenderTarget(target); renderer.render(scene, camera);
      bloom.render(renderer, null, target, 0, false);
      uniforms.tGlow.value = bloom.glow; uniforms.toneMappingExposure.value = renderer.toneMappingExposure; uniforms.t.value = (performance.now() % 10000) / 1000;
      quad.material = this.graded ? withGrade : plain; renderer.setRenderTarget(null); quad.render(renderer);
    },
  };
}
