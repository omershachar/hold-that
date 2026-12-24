// Suits, swords and guns thin out where they are in the third-person camera's way: against the lens, between it and you, and under the crosshair before you. As shipped games do it (a dithered fade): pixels are left out in a fine
// pattern, so nothing has to be sorted and nothing pops. Under the crosshair it is a small hole, narrower than an arm: a wide one cut the arm in two, and its hand floated. The band between gone and whole is narrow: the ink draws a line round every hole, and a wide one was a dark smear. In your own eyes (w is 0) every pixel is drawn as before
import * as THREE from 'three';
export const NEAR = { value: new THREE.Vector4(0, 0, 0, 0) }; // xyz: your own head in the camera's frame; w: 1 while the view is the third person's, up to 2 on its way in or out of your eyes, when everything within a metre of the lens goes: it passes through your own head
const done = new WeakSet();
export function nearFade(m) {
  if (!m || done.has(m) || m.isShaderMaterial || m.transparent) return m; done.add(m); const was = m.onBeforeCompile, key = m.customProgramCacheKey;
  m.onBeforeCompile = function (sh, r) { if (was) was.call(this, sh, r); sh.uniforms.uNear = NEAR;
    sh.vertexShader = 'varying vec3 vNear;\n' + sh.vertexShader.replace('#include <project_vertex>', '#include <project_vertex>\n vNear = mvPosition.xyz;');
    sh.fragmentShader = 'uniform vec4 uNear; varying vec3 vNear;\n' + sh.fragmentShader.replace('#include <clipping_planes_fragment>', `#include <clipping_planes_fragment>
 if (uNear.w > 0.) { float nL = length(uNear.xyz), nI2 = uNear.w - 1., nA = smoothstep(mix(.26, .8, nI2), mix(.34, .95, nI2), length(vNear)); vec3 nH = uNear.xyz / max(nL, .01); float nT = dot(vNear, nH);
  if (nL > 1.2 && nT < nL - .7) nA = min(nA, smoothstep(.5, .64, length(vNear - nH * nT)));
  if (-vNear.z < -uNear.z + .2) nA = min(nA, smoothstep(.055, .08, length(vNear.xy)));
  ivec2 nP = ivec2(gl_FragCoord.xy) & 3; int nI = nP.x ^ nP.y; float nB = float(((nI & 1) << 3) | ((nP.y & 1) << 2) | (nI & 2) | ((nP.y & 2) >> 1)) / 16. + .03; if (nA < nB) discard; }`); };
  m.customProgramCacheKey = function () { return (key ? key.call(this) : '') + '|near'; }; m.needsUpdate = true; return m;
}
