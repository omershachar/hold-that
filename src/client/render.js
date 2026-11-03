// Everything that draws: renderer and post, the room, gates, stars, instanced soldiers, beams,
// particles, the first-person view model, ally markers and the push trajectory preview.
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { L, H, GATE_HALF, CORRIDOR, CORNERS, GATE_Z, MAX_SOLDIERS, V3, clamp, mulberry } from '../sim/constants.js';
import { SET } from './settings.js';
import { dlog } from './diag.js';

const gauss = () => { let u = 0, v = 0; while (!u) u = Math.random(); while (!v) v = Math.random(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v); };

export const canvas = document.getElementById('c');
export const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
// graphics quality: render scale, bloom, and multisampling. Auto starts high and steps down when the frame rate sags
export const QUALITY = [
  { name: 'Low', scale: 0.75, bloom: false, msaa: 0 },
  { name: 'Medium', scale: 1.0, bloom: true, msaa: 0 },
  { name: 'High', scale: Math.min(window.devicePixelRatio || 1, 1.5), bloom: true, msaa: 4 },
];
export const GFX = { level: 2, auto: SET.quality < 0, lowStreak: 0, stepped: false };
renderer.setPixelRatio(QUALITY[GFX.level].scale);
renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.1;
export const scene = new THREE.Scene(); scene.background = new THREE.Color(0x0b0d10);
export const camera = new THREE.PerspectiveCamera(SET.fov, 1, 0.08, 600);
scene.add(camera);
scene.add(new THREE.AmbientLight(0x8e9aa6, 1.0));
const sun = new THREE.DirectionalLight(0xf4f8ff, 2.4); sun.position.set(30, 80, 20); scene.add(sun);
const sun2 = new THREE.DirectionalLight(0xdfe8f2, 1.3); sun2.position.set(-50, -30, 60); scene.add(sun2);
const hemi = new THREE.HemisphereLight(0xb6c3cf, 0x2a3138, 0.6); scene.add(hemi);
const composerTarget = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples: QUALITY[GFX.level].msaa });
export const composer = new EffectComposer(renderer, composerTarget);
composer.addPass(new RenderPass(scene, camera));
export const bloom = new UnrealBloomPass(new THREE.Vector2(512, 512), 0.42, 0.4, 0.88); composer.addPass(bloom);
composer.addPass(new OutputPass());
export function applyQuality(level, why) {
  level = clamp(level, 0, QUALITY.length - 1); const q = QUALITY[level]; GFX.level = level;
  renderer.setPixelRatio(q.scale);
  for (const rt of [composer.renderTarget1, composer.renderTarget2]) { if (rt.samples !== q.msaa) { rt.samples = q.msaa; rt.dispose(); } }
  const w = window.innerWidth, h = window.innerHeight; renderer.setSize(w, h, false); composer.setSize(w, h); bloom.setSize(Math.max(256, w / 2), Math.max(256, h / 2));
  dlog('quality', { level, name: q.name, why: why || 'set', scale: q.scale });
  return q;
}
export const useBloom = () => QUALITY[GFX.level].bloom;

function makeCanvas(size) { const c = document.createElement('canvas'); c.width = c.height = size; return [c, c.getContext('2d')]; }
function tex(c) { const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t; }
function wallTextures() {
  const size = 1024, cells = 16, cs = size / cells; const [c, g] = makeCanvas(size); const [ce, ge] = makeCanvas(size);
  g.fillStyle = '#59636c'; g.fillRect(0, 0, size, size); ge.fillStyle = '#000'; ge.fillRect(0, 0, size, size);
  const r = mulberry(5);
  for (let i = 0; i < cells; i++) for (let j = 0; j < cells; j++) {
    const v = r();
    g.fillStyle = `rgba(255,255,255,${0.02 + v * 0.05})`; g.fillRect(i * cs + 2, j * cs + 2, cs - 4, cs - 4);
    if (v > 0.86) { g.fillStyle = 'rgba(0,0,0,0.12)'; g.fillRect(i * cs + 6, j * cs + 6, cs - 12, cs - 12); } // worn panel
    g.strokeStyle = '#2a3136'; g.lineWidth = 2; g.strokeRect(i * cs + 1, j * cs + 1, cs - 2, cs - 2);
    g.fillStyle = '#8d979f'; for (const [rx, ry] of [[6, 6], [cs - 6, 6], [6, cs - 6], [cs - 6, cs - 6]]) { g.beginPath(); g.arc(i * cs + rx, j * cs + ry, 1.6, 0, 6.3); g.fill(); }
    if (v < 0.06) { g.fillStyle = 'rgba(220,228,232,0.55)'; g.font = `bold ${cs * 0.42}px Arial Narrow, Arial`; g.textAlign = 'center'; g.fillText(String(Math.floor(r() * 90) + 10).padStart(2, '0'), i * cs + cs / 2, j * cs + cs * 0.65); }
    // light panels: a lit strip every fourth row, and a few bright squares
    if (j % 8 === 1 && i % 8 < 7) { g.fillStyle = '#e8eff5'; g.fillRect(i * cs + 10, j * cs + cs * 0.42, cs - 20, cs * 0.16); ge.fillStyle = '#ffffff'; ge.fillRect(i * cs + 10, j * cs + cs * 0.42, cs - 20, cs * 0.16); }
  }
  // grime streaks
  g.fillStyle = 'rgba(0,0,0,0.08)'; for (let k = 0; k < 24; k++) { const x = r() * size; g.fillRect(x, 0, 2 + r() * 10, size); }
  return [tex(c), tex(ce)];
}
function starTextures() {
  const size = 512; const [c, g] = makeCanvas(size); const [ce, ge] = makeCanvas(size);
  g.fillStyle = '#5a636b'; g.fillRect(0, 0, size, size); ge.fillStyle = '#000'; ge.fillRect(0, 0, size, size);
  const cs = size / 4; for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) { g.fillStyle = `rgba(255,255,255,${((i * 3 + j * 5) % 7) / 7 * 0.05})`; g.fillRect(i * cs + 2, j * cs + 2, cs - 4, cs - 4); g.strokeStyle = '#242a2f'; g.lineWidth = 3; g.strokeRect(i * cs + 1, j * cs + 1, cs - 2, cs - 2); }
  g.fillStyle = '#9aa4ac'; for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) for (const [rx, ry] of [[8, 8], [cs - 8, 8], [8, cs - 8], [cs - 8, cs - 8]]) { g.beginPath(); g.arc(i * cs + rx, j * cs + ry, 2.5, 0, 6.3); g.fill(); }
  // lit edge rail around the face
  g.strokeStyle = '#dfeaf2'; g.lineWidth = 6; g.strokeRect(14, 14, size - 28, size - 28); ge.strokeStyle = '#9fd4ee'; ge.lineWidth = 6; ge.strokeRect(14, 14, size - 28, size - 28);
  g.fillStyle = 'rgba(220,228,232,0.5)'; g.font = 'bold 90px Arial Narrow, Arial'; g.textAlign = 'center'; g.fillText('S', size / 2, size / 2 + 32);
  return [tex(c), tex(ce)];
}
const [wallTex, wallEmis] = wallTextures(); wallTex.wrapS = wallTex.wrapT = wallEmis.wrapS = wallEmis.wrapT = THREE.RepeatWrapping; wallTex.repeat.set(2, 2); wallEmis.repeat.set(2, 2);
const [starTex, starEmis] = starTextures();
const roomMat = new THREE.MeshStandardMaterial({ map: wallTex, emissiveMap: wallEmis, emissive: 0xffffff, emissiveIntensity: 1.0, roughness: 0.8, metalness: 0.25, side: THREE.BackSide, color: 0xc9d0d6 });
const room = new THREE.Mesh(new THREE.BoxGeometry(L, L, L), roomMat); scene.add(room);
// light strips along the twelve edges: harsh institutional lighting (HDR colour so they bloom)
{
  const stripMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(2.2, 2.4, 2.6) });
  const addStrip = (sx, sy, sz, x, y, z) => { const m = new THREE.Mesh(new THREE.BoxGeometry(sx, sy, sz), stripMat); m.position.set(x, y, z); scene.add(m); };
  for (const a of [-1, 1]) for (const b of [-1, 1]) {
    addStrip(L - 4, 0.5, 0.5, 0, a * (H - 0.4), b * (H - 0.4));
    addStrip(0.5, L - 4, 0.5, a * (H - 0.4), 0, b * (H - 0.4));
    addStrip(0.5, 0.5, L - 4, a * (H - 0.4), b * (H - 0.4), 0);
  }
}
const gateVisuals = {};
function makeGate(z, colorHex, key) {
  const g = new THREE.Group(); const dir = Math.sign(z);
  const frameMat = new THREE.MeshStandardMaterial({ color: 0x5c666f, roughness: 0.5, metalness: 0.6 });
  const glowMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(colorHex).multiplyScalar(2.2) });
  const outer = GATE_HALF + 1.2, inner = GATE_HALF, d = 1.2;
  for (const [sx, sy, px, py] of [[outer * 2, outer - inner, 0, (outer + inner) / 2], [outer * 2, outer - inner, 0, -(outer + inner) / 2], [outer - inner, inner * 2, (outer + inner) / 2, 0], [outer - inner, inner * 2, -(outer + inner) / 2, 0]]) {
    const m = new THREE.Mesh(new THREE.BoxGeometry(sx, sy, d), frameMat); m.position.set(px, py, z - dir * d / 2 + dir * 0.6); g.add(m);
  }
  for (const [sx, sy, px, py] of [[inner * 2 + 0.3, 0.15, 0, inner + 0.08], [inner * 2 + 0.3, 0.15, 0, -inner - 0.08], [0.15, inner * 2, inner + 0.08, 0], [0.15, inner * 2, -inner - 0.08, 0]]) {
    const m = new THREE.Mesh(new THREE.BoxGeometry(sx, sy, 0.2), glowMat); m.position.set(px, py, z - dir * 0.2); g.add(m);
  }
  // chevrons on the wall around the gate so it reads from across the room
  for (let i = 0; i < 4; i++) { const m = new THREE.Mesh(new THREE.BoxGeometry(outer * 2 + 4 + i * 3, 0.25, 0.1), glowMat); m.position.set(0, (i % 2 ? -1 : 1) * (outer + 3 + Math.floor(i / 2) * 2), z - dir * 0.1); g.add(m); }
  const cor = new THREE.Mesh(new THREE.BoxGeometry(GATE_HALF * 2, GATE_HALF * 2, CORRIDOR), new THREE.MeshStandardMaterial({ color: 0x9aa4ac, map: starTex, roughness: 0.9, metalness: 0.2, side: THREE.BackSide }));
  cor.position.set(0, 0, z + dir * CORRIDOR / 2); g.add(cor);
  const endLight = new THREE.Mesh(new THREE.PlaneGeometry(GATE_HALF * 1.6, GATE_HALF * 1.6), new THREE.MeshBasicMaterial({ color: new THREE.Color(colorHex).multiplyScalar(2.5), side: THREE.DoubleSide }));
  endLight.position.set(0, 0, z + dir * (CORRIDOR - 0.1)); g.add(endLight);
  const pl = new THREE.PointLight(colorHex, 60, 34, 1.6); pl.position.set(0, 0, z - dir * 2); g.add(pl);
  const corners = CORNERS.map(([cx, cy]) => { const m = new THREE.Mesh(new THREE.OctahedronGeometry(0.5), new THREE.MeshBasicMaterial({ color: 0x9aa4ac })); m.position.set(cx, cy, z - dir * 0.5); g.add(m); return m; });
  scene.add(g); gateVisuals[key] = { group: g, corners, color: colorHex, glowMat, endLight, pl };
  return g;
}
// gates are keyed by the side that enters through them: gate 0 is the +z wall, gate 1 the -z wall
makeGate(GATE_Z[0], 0x4f9fd8, 0); makeGate(GATE_Z[1], 0xc8431f, 1);
export function setGateColor(gate, hex) { const gv = gateVisuals[gate]; gv.glowMat.color.setHex(hex).multiplyScalar(2.2); gv.endLight.material.color.setHex(hex).multiplyScalar(2.5); gv.pl.color.setHex(hex); }
// corners light on the gate being attacked: side s attacks gate 1 - s
export function setCornerLit(gate, i, on) { gateVisuals[gate].corners[i].material.color.set(on ? new THREE.Color(2.5, 3.2, 3.5) : new THREE.Color(0x9aa4ac)); }

/* stars */
const MAX_STARS = 24;
const starMesh = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshStandardMaterial({ map: starTex, emissiveMap: starEmis, emissive: 0xffffff, emissiveIntensity: 0.9, roughness: 0.65, metalness: 0.35, color: 0xdde3e8 }), MAX_STARS);
starMesh.count = 0; scene.add(starMesh);
export function setStars(stars) {
  const m = new THREE.Matrix4();
  stars.forEach((s, i) => { m.compose(s.c, new THREE.Quaternion(), s.h.clone().multiplyScalar(2)); starMesh.setMatrixAt(i, m); });
  starMesh.count = stars.length; starMesh.instanceMatrix.needsUpdate = true;
}

/* soldiers: instanced body parts, a glowing visor and a frost shell over frozen parts */
const PARTS = {
  head: { size: [0.3, 0.32, 0.32], pos: [0, 0.8, 0], zone: 'head' },
  visor: { size: [0.26, 0.09, 0.06], pos: [0, 0.82, 0.17], zone: 'head', basic: true },
  torso: { size: [0.54, 0.62, 0.3], pos: [0, 0.26, 0], zone: 'torso' },
  armL: { size: [0.15, 0.58, 0.15], pos: [-0.38, 0.22, 0.05], zone: 'arms' },
  armR: { size: [0.15, 0.58, 0.15], pos: [0.38, 0.22, 0.05], zone: 'arms' },
  legL: { size: [0.2, 0.84, 0.26], pos: [-0.13, -0.5, 0], zone: 'legs', tucked: { size: [0.2, 0.32, 0.5], pos: [-0.13, -0.14, 0.36] } },
  legR: { size: [0.2, 0.84, 0.26], pos: [0.13, -0.5, 0], zone: 'legs', tucked: { size: [0.2, 0.32, 0.5], pos: [0.13, -0.14, 0.36] } },
  gun: { size: [0.08, 0.1, 0.55], pos: [0.4, 0.3, 0.42], zone: null, dark: true },
};
export const partMeshes = {};
const soldierMat = new THREE.MeshStandardMaterial({ roughness: 0.5, metalness: 0.2 });
const visorMat = new THREE.MeshBasicMaterial();
const gunMat = new THREE.MeshStandardMaterial({ color: 0x14181b, roughness: 0.4, metalness: 0.7 });
for (const k in PARTS) { const def = PARTS[k]; const im = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), def.basic ? visorMat : def.dark ? gunMat : soldierMat, MAX_SOLDIERS); im.count = 0; im.instanceMatrix.setUsage(THREE.DynamicDrawUsage); im.frustumCulled = false; scene.add(im); partMeshes[k] = im; }
export const frostMesh = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshBasicMaterial({ color: new THREE.Color(0.9, 1.5, 1.8), transparent: true, opacity: 0.35, blending: THREE.AdditiveBlending, depthWrite: false }), MAX_SOLDIERS * 7);
frostMesh.count = 0; frostMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage); frostMesh.frustumCulled = false; scene.add(frostMesh);
export const FROZEN_COLOR = new THREE.Color(0xd2f3fb);

/* beams (bright core + coloured glow) and frost impacts */
const MAX_BEAMS = 96;
const beamCore = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshBasicMaterial({ color: new THREE.Color(3, 3, 3), transparent: true, opacity: 0.95, blending: THREE.AdditiveBlending, depthWrite: false }), MAX_BEAMS);
const beamGlow = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.4, blending: THREE.AdditiveBlending, depthWrite: false }), MAX_BEAMS);
for (const m of [beamCore, beamGlow]) { m.count = 0; m.frustumCulled = false; scene.add(m); }
export const beams = [];
export function addBeam(a, b, color) { if (beams.length >= MAX_BEAMS) beams.shift(); beams.push({ a: a.clone(), b: b.clone(), t: 0, color: color.clone().multiplyScalar(1.6) }); }
const _m4 = new THREE.Matrix4(), _q = new THREE.Quaternion(), _v = V3(), _v2 = V3(), _v3 = V3(), _s = V3();
const Z_AXIS = V3(0, 0, 1);

/* particles: frost shards, muzzle flashes, suit sparks */
const MAX_P = 2000;
const pGeo = new THREE.BufferGeometry();
const pPos = new Float32Array(MAX_P * 3), pCol = new Float32Array(MAX_P * 3), pSize = new Float32Array(MAX_P), pLife = new Float32Array(MAX_P);
const pVel = new Float32Array(MAX_P * 3), pAge = new Float32Array(MAX_P), pMax = new Float32Array(MAX_P); let pHead = 0;
pGeo.setAttribute('position', new THREE.BufferAttribute(pPos, 3)); pGeo.setAttribute('aColor', new THREE.BufferAttribute(pCol, 3)); pGeo.setAttribute('aSize', new THREE.BufferAttribute(pSize, 1)); pGeo.setAttribute('aLife', new THREE.BufferAttribute(pLife, 1));
const pMat = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
  vertexShader: `attribute float aSize; attribute float aLife; attribute vec3 aColor; varying float vA; varying vec3 vC; void main(){ vC=aColor; vA=aLife; vec4 mv=modelViewMatrix*vec4(position,1.0); gl_PointSize=aSize*(420.0/max(1.0,-mv.z)); gl_Position=projectionMatrix*mv; }`,
  fragmentShader: `varying float vA; varying vec3 vC; void main(){ vec2 d=gl_PointCoord-0.5; float r=length(d); if(r>0.5) discard; float a=(1.0-r*2.0)*vA; gl_FragColor=vec4(vC*a*1.8,a); }` });
const points = new THREE.Points(pGeo, pMat); points.frustumCulled = false; scene.add(points);
export function emit(p, v, color, size, life, n = 1, spread = 1) {
  for (let i = 0; i < n; i++) { const k = pHead; pHead = (pHead + 1) % MAX_P;
    pPos[k * 3] = p.x; pPos[k * 3 + 1] = p.y; pPos[k * 3 + 2] = p.z;
    pVel[k * 3] = v.x + gauss() * spread; pVel[k * 3 + 1] = v.y + gauss() * spread; pVel[k * 3 + 2] = v.z + gauss() * spread;
    pCol[k * 3] = color.r; pCol[k * 3 + 1] = color.g; pCol[k * 3 + 2] = color.b; pSize[k] = size * (0.6 + Math.random() * 0.8); pAge[k] = 0; pMax[k] = life * (0.6 + Math.random() * 0.8); pLife[k] = 1; }
}
function updateParticles(dt) {
  for (let k = 0; k < MAX_P; k++) { if (pLife[k] <= 0) continue; pAge[k] += dt; if (pAge[k] >= pMax[k]) { pLife[k] = 0; pSize[k] = 0; continue; }
    pPos[k * 3] += pVel[k * 3] * dt; pPos[k * 3 + 1] += pVel[k * 3 + 1] * dt; pPos[k * 3 + 2] += pVel[k * 3 + 2] * dt; pLife[k] = 1 - pAge[k] / pMax[k]; }
  pGeo.attributes.position.needsUpdate = true; pGeo.attributes.aLife.needsUpdate = true; pGeo.attributes.aSize.needsUpdate = true; pGeo.attributes.aColor.needsUpdate = true;
}
export const ICE = new THREE.Color(0.75, 1.3, 1.5);
export function frostBurst(p, n = 18) { emit(p, V3(), ICE, 0.35, 0.6, n, 2.2); }
export function addImpact(p) { frostBurst(p, 16); }

export function updateFx(dt) {
  for (let i = beams.length - 1; i >= 0; i--) { const b = beams[i]; b.t += dt; if (b.t > 0.14) beams.splice(i, 1); }
  beams.forEach((b, i) => {
    const f = 1 - b.t / 0.14; _v.subVectors(b.b, b.a); const len = _v.length() || 0.001; _v2.copy(_v).multiplyScalar(0.5).add(b.a);
    _q.setFromUnitVectors(Z_AXIS, _v.normalize());
    _s.set(0.05 * f + 0.01, 0.05 * f + 0.01, len); _m4.compose(_v2, _q, _s); beamCore.setMatrixAt(i, _m4);
    _s.set(0.22 * f + 0.03, 0.22 * f + 0.03, len); _m4.compose(_v2, _q, _s); beamGlow.setMatrixAt(i, _m4); beamGlow.setColorAt(i, b.color);
  });
  beamCore.count = beamGlow.count = beams.length; beamCore.instanceMatrix.needsUpdate = beamGlow.instanceMatrix.needsUpdate = true; if (beamGlow.instanceColor) beamGlow.instanceColor.needsUpdate = true;
  updateParticles(dt);
  // gate rims breathe
  const pulse = 1.9 + Math.sin(performance.now() / 600) * 0.4;
  for (const k in gateVisuals) { const gv = gateVisuals[k]; gv.glowMat.color.setHex(gv.color).multiplyScalar(pulse); }
}

/* player view model: gun and knees */
export const viewModel = new THREE.Group(); camera.add(viewModel);
export const vmGun = new THREE.Group();
export const vmLamp = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.04, 0.02), new THREE.MeshBasicMaterial({ color: new THREE.Color(0.6, 1.4, 2.0) }));
{
  const dark = new THREE.MeshStandardMaterial({ color: 0x1a1f24, roughness: 0.45, metalness: 0.7 });
  const grey = new THREE.MeshStandardMaterial({ color: 0x4a545c, roughness: 0.5, metalness: 0.5 });
  const body = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.14, 0.42), dark); vmGun.add(body);
  const top = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.04, 0.3), grey); top.position.set(0, 0.09, -0.05); vmGun.add(top);
  const barrel = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.05, 0.4), dark); barrel.position.set(0, 0.05, -0.4); vmGun.add(barrel);
  const grip = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.18, 0.1), dark); grip.position.set(0, -0.14, 0.12); grip.rotation.x = 0.3; vmGun.add(grip);
  vmLamp.position.set(0, 0.09, -0.58); vmGun.add(vmLamp);
  vmGun.position.set(0.3, -0.27, -0.55); vmGun.rotation.set(0.05, -0.08, 0); vmGun.scale.setScalar(0.75); viewModel.add(vmGun);
}
export const kneeMat = new THREE.MeshStandardMaterial({ color: 0x4f9fd8, roughness: 0.6 });
export const knees = [new THREE.Mesh(new THREE.BoxGeometry(0.13, 0.15, 0.2), kneeMat), new THREE.Mesh(new THREE.BoxGeometry(0.13, 0.15, 0.2), kneeMat)];
knees[0].position.set(-0.17, -0.5, -0.72); knees[1].position.set(0.17, -0.5, -0.72); knees.forEach(k => { k.visible = false; viewModel.add(k); });

/* ally markers: a small lit diamond above every able soldier of your army, brighter for the selected toon */
const beaconMesh = new THREE.InstancedMesh(new THREE.OctahedronGeometry(0.16), new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.85, depthWrite: false }), MAX_SOLDIERS);
beaconMesh.count = 0; beaconMesh.frustumCulled = false; beaconMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage); scene.add(beaconMesh);

/* soldiers */
const _c = new THREE.Color(), _bq = new THREE.Quaternion();
const armyColor = new Map();
const colorOf = a => { let c = armyColor.get(a.color); if (!c) { c = new THREE.Color(a.color); armyColor.set(a.color, c); } return c; };
// hide: the soldier the camera is inside. allySide: whose allies get markers. selected: toon index or 'all'
// s.rpos / s.rq are where the client draws a soldier this frame: the sim position interpolated between
// ticks, and the orientation eased toward the sim's (the AI turns in steps, a body should not)
export function renderSoldiers(world, hide, allySide, selected, dt = 0) {
  const list = world.soldiers, n = list.length; let fi = 0, bi = 0;
  for (const k in PARTS) partMeshes[k].count = n;
  const spin = performance.now() / 700, ease = 1 - Math.exp(-dt * 14);
  for (let i = 0; i < n; i++) {
    const s = list[i], pos = s.rpos || s.pos;
    if (!s.rq) s.rq = s.q.clone(); else if (s.pilot != null || s.full || ease >= 1) s.rq.copy(s.q); else s.rq.slerp(s.q, ease);
    const q = s.rq;
    if (s === hide) { _s.setScalar(0.0001); _m4.compose(pos, q, _s); for (const k in PARTS) partMeshes[k].setMatrixAt(i, _m4); continue; }
    const col = colorOf(s.army);
    for (const k in PARTS) {
      const base = PARTS[k]; const def = (base.tucked && s.tucked) ? base.tucked : base;
      _v.set(def.pos[0], def.pos[1], def.pos[2]).applyQuaternion(q).add(pos); _s.set(def.size[0], def.size[1], def.size[2]);
      _m4.compose(_v, q, _s); partMeshes[k].setMatrixAt(i, _m4);
      const frozen = base.zone && s.fr[base.zone];
      if (base.basic) partMeshes[k].setColorAt(i, frozen ? _c.set(1.2, 1.8, 2.0) : _c.copy(col).multiplyScalar(1.9));
      else if (!base.dark) partMeshes[k].setColorAt(i, frozen ? FROZEN_COLOR : (k === 'head' ? _c.copy(col).multiplyScalar(0.5) : col));
      if (frozen && !base.basic && !base.dark && fi < MAX_SOLDIERS * 7) { _s.multiplyScalar(1.14); _m4.compose(_v, q, _s); frostMesh.setMatrixAt(fi++, _m4); }
    }
    if (allySide != null && s.army.side === allySide && !s.full && !s.disabled) {
      const sel = selected === 'all' || selected === s.toon;
      _v.copy(pos).addScaledVector(s.up, 1.55); _bq.setFromAxisAngle(s.up, spin + s.idx); _s.setScalar(sel ? 1.25 : 0.8);
      _m4.compose(_v, _bq, _s); beaconMesh.setMatrixAt(bi, _m4);
      beaconMesh.setColorAt(bi, s.pilot != null ? _c.setRGB(2.4, 2.4, 2.4) : sel ? _c.copy(col).multiplyScalar(2.2) : _c.copy(col).multiplyScalar(0.9)); bi++;
    }
  }
  for (const k in PARTS) { partMeshes[k].instanceMatrix.needsUpdate = true; if (partMeshes[k].instanceColor) partMeshes[k].instanceColor.needsUpdate = true; }
  frostMesh.count = fi; frostMesh.instanceMatrix.needsUpdate = true;
  beaconMesh.count = bi; beaconMesh.instanceMatrix.needsUpdate = true; if (beaconMesh.instanceColor) beaconMesh.instanceColor.needsUpdate = true;
}

/* push trajectory preview: a line from you to where the push will carry you, and a ring on the landing surface.
   Straight lines, because nothing pulls in here: what you see is exactly where you go */
const previewGeo = new THREE.BufferGeometry(); previewGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(6), 3));
const previewMat = new THREE.LineDashedMaterial({ color: new THREE.Color(0.75, 1.3, 1.5), dashSize: 0.8, gapSize: 0.5, transparent: true, opacity: 0.8, depthWrite: false });
const previewLine = new THREE.Line(previewGeo, previewMat); previewLine.frustumCulled = false; previewLine.visible = false; scene.add(previewLine);
const ringMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(0.75, 1.3, 1.5), transparent: true, opacity: 0.9, side: THREE.DoubleSide, depthWrite: false });
const ring = new THREE.Mesh(new THREE.RingGeometry(0.9, 1.15, 40), ringMat); ring.visible = false; scene.add(ring);
const ringIn = new THREE.Mesh(new THREE.CircleGeometry(0.18, 16), ringMat); ring.add(ringIn);
const _zf = V3(0, 0, 1);
// from, to: world points; normal: landing surface normal; strength 0..1 dims it (drifting) or brightens it (charging)
export function showPreview(from, to, normal, strength, warn) {
  if (!from) { previewLine.visible = ring.visible = false; return; }
  const a = previewGeo.attributes.position.array; a[0] = from.x; a[1] = from.y; a[2] = from.z; a[3] = to.x; a[4] = to.y; a[5] = to.z;
  previewGeo.attributes.position.needsUpdate = true; previewLine.computeLineDistances();
  const col = warn ? _c.setRGB(1.6, 1.0, 0.25) : _c.setRGB(0.75, 1.3, 1.5);
  previewMat.color.copy(col); ringMat.color.copy(col);
  previewMat.opacity = 0.25 + 0.6 * strength; ringMat.opacity = 0.35 + 0.6 * strength;
  previewLine.visible = strength > 0.6; ring.visible = true;
  ring.position.copy(to).addScaledVector(normal, 0.06); ring.quaternion.setFromUnitVectors(_zf, normal);
  ring.scale.setScalar(1 + 0.15 * Math.sin(performance.now() / 120) * strength);
}

export function resize() { const w = window.innerWidth, h = window.innerHeight; renderer.setSize(w, h, false); composer.setSize(w, h); bloom.setSize(Math.max(256, w / 2), Math.max(256, h / 2)); camera.aspect = w / h; camera.updateProjectionMatrix(); }
export function render() { if (useBloom()) composer.render(); else renderer.render(scene, camera); }

// wipe transient effects between battles
export function clearFx() { beams.length = 0; for (let k = 0; k < MAX_P; k++) { pLife[k] = 0; pSize[k] = 0; } for (let g = 0; g < 2; g++) for (let i = 0; i < 4; i++) setCornerLit(g, i, false); showPreview(null); }
