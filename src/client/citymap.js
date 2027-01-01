// The map of the Open City as a model of it: every box of the room stands on the map as it stands in the city, looked at from a slant and turned with you, drawn on the glass over the finished picture and under the map's own canvas
// (tacmap.js, which puts you, the others and the games on it: one frame, F, places both, so they cannot come apart). What is past the city's edge is not on it, and nothing says there is more (cityrim.js).
import * as THREE from 'three';
import { OPEN, pastCity } from '../sim/index.js';

const COL = { ground: 0x4a5a48, tower: 0xb9c6d2, building: 0xc3a98a, roof: 0xd8c4a6, wall: 0xcfc3a8, bridge: 0xc89a62, trunk: 0x7a5a3c, root: 0x6f5238, bough: 0x6d6a3c, leaf: 0x5f9a4c, hill: 0x5c7a4a, rock: 0x8a8f90, log: 0x7a5a3c, station: 0x5f7fa8, hall: 0x7fb4d8, hallrim: 0xbfe8ff, hallrib: 0x9fcbe8, hallgate: 0xe8f8ff, pylon: 0xd06a4a, rail: 0x9aa4ac, bar: 0x8a94a0 };
const BACK = 900, HOLE = 0.17; // how far off the eye of the map is, and how wide the cut is round you, of the map's radius: a tower between that eye and you is drawn as a lattice there

// { draw(renderer, F, rect, me), dispose() }. stars: the room's boxes. rect: where the map's canvas is on the page, css pixels
export function buildCityMap(stars) {
  const scene = new THREE.Scene(), cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 1, BACK * 2), u = { uMid: { value: new THREE.Vector2() }, uR: { value: 1 }, uMe: { value: new THREE.Vector3() }, uSun: { value: new THREE.Vector3(0.45, 0.8, 0.4).normalize() }, uFloor: { value: OPEN.floor } };
  // (its colours are the glass's own: no tone, no fog, no light of the city's falls on it)
  const ROUND = 'uniform vec2 uMid; uniform float uR; void ring(){ if (distance(gl_FragCoord.xy, uMid) > uR) discard; }';
  const mat = new THREE.ShaderMaterial({ uniforms: u, vertexShader: 'varying vec3 vN, vC, vP; varying float vZ; void main(){ vN = normal; vC = instanceColor; vec4 w = instanceMatrix * vec4(position, 1.); vP = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; vZ = gl_Position.z; }',
    fragmentShader: `${ROUND} uniform vec3 uSun, uMe; uniform float uFloor; varying vec3 vN, vC, vP; varying float vZ; void main(){ ring(); if (uMe.z < 5. && vZ < uMe.z - .008 && vP.y > uFloor + 1. && distance(gl_FragCoord.xy, uMe.xy) < uR * ${HOLE}) { vec2 q = floor(gl_FragCoord.xy); if (mod(q.x + q.y, 3.) > .5) discard; }
      float up = clamp((vP.y - uFloor) / 110., 0., 1.); vec3 c = vC * (.42 + .62 * max(dot(vN, uSun), 0.)) * (.72 + .5 * up); gl_FragColor = vec4(c, 1.); }` });
  const land = stars.some(s => s.part === 'land'), list = stars.filter(s => s.min && s.max && s.part !== 'quay' && !(land && pastCity(s))), boxes = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), mat, list.length), m = new THREE.Matrix4(), q = new THREE.Quaternion(), c = new THREE.Color();
  list.forEach((s, i) => { m.compose(new THREE.Vector3((s.min.x + s.max.x) / 2, (s.min.y + s.max.y) / 2, (s.min.z + s.max.z) / 2), q, new THREE.Vector3(s.max.x - s.min.x, s.max.y - s.min.y, s.max.z - s.min.z)); boxes.setMatrixAt(i, m); boxes.setColorAt(i, c.setHex(COL[s.part] || 0x9aa4ac, THREE.LinearSRGBColorSpace)); }); boxes.frustumCulled = false;
  const river = new THREE.Mesh(new THREE.PlaneGeometry(OPEN.size, OPEN.size).rotateX(-Math.PI / 2), new THREE.ShaderMaterial({ uniforms: u, vertexShader: 'void main(){ gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }', fragmentShader: `${ROUND} void main(){ ring(); gl_FragColor = vec4(.16, .42, .55, 1.); }` })); river.position.y = OPEN.floor - OPEN.water; river.frustumCulled = false;
  const glass = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({ uniforms: u, transparent: true, depthTest: false, depthWrite: false, vertexShader: 'void main(){ gl_Position = vec4(position.xy, 1., 1.); }', fragmentShader: `${ROUND} void main(){ ring(); gl_FragColor = vec4(.03, .05, .075, .84); }` })); glass.frustumCulled = false;
  // the glass is laid first, alone: it can be seen through, and three draws such things last
  const under = new THREE.Scene(); under.add(glass); scene.add(river, boxes); const at = new THREE.Vector3(), right = new THREE.Vector3(), up = new THREE.Vector3(), back = new THREE.Vector3(), view = new THREE.Vector4(), size = new THREE.Vector2();
  return { boxes: list.length, draw(renderer, F, rect, me) {
    const px = rect.width / F.S; if (!(px > 0)) return; renderer.getSize(size); const x = rect.left, y = size.y - rect.top - rect.height, w = rect.width, ratio = renderer.getPixelRatio();
    // the map's plane: r its right, a ahead on the ground, n up; its eye looks down on it at the frame's slant
    right.copy(F.r); up.set(F.a.x * F.sin + F.n.x * F.cos, F.a.y * F.sin + F.n.y * F.cos, F.a.z * F.sin + F.n.z * F.cos); back.crossVectors(right, up); at.copy(F.at).addScaledVector(back, BACK);
    cam.left = -F.cx / F.k; cam.right = (F.S - F.cx) / F.k; cam.top = F.cy / F.k; cam.bottom = -(F.S - F.cy) / F.k; cam.updateProjectionMatrix(); cam.matrixAutoUpdate = false; cam.matrix.makeBasis(right, up, back).setPosition(at); cam.matrixWorldNeedsUpdate = true; cam.updateMatrixWorld(true);
    u.uMid.value.set((x + w / 2) * ratio, (y + w / 2) * ratio); u.uR.value = F.R * px * ratio; at.copy(me).project(cam); u.uMe.value.set((x + (at.x + 1) / 2 * w) * ratio, (y + (at.y + 1) / 2 * w) * ratio, F.big ? 9 : at.z);
    const auto = renderer.autoClear, cut = renderer.getScissorTest(); renderer.getViewport(view); renderer.setRenderTarget(null); renderer.autoClear = false; renderer.setViewport(x, y, w, w); renderer.setScissor(x, y, w, w); renderer.setScissorTest(true); renderer.clearDepth();
    renderer.render(under, cam); renderer.render(scene, cam); renderer.setScissorTest(cut); renderer.setViewport(view); renderer.setScissor(view); renderer.autoClear = auto; },
  dispose() { scene.traverse(o => { if (o.geometry) { o.geometry.dispose(); o.material.dispose(); } }); boxes.dispose(); glass.geometry.dispose(); glass.material.dispose(); } };
}
