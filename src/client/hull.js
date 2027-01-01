// The Hull's ship: the world's box pieces drawn as plated hull, a bridge with lit windows, cargo, deck houses, turret bases and fins. Nothing here collides
// and nothing stands where the sim has no box: a face drawn is a face you can land on. Built once a battle from code, no image assets: four meshes (one a look)
// and one instanced mesh of lamps, and no work a frame.
import * as THREE from 'three';
import { mulberry } from '../sim/index.js';
import { canvasTex, dots } from './sphere.js';
import { HULL_LOOK, hullPaint, hullLamps } from './hullplan.js';

const tiled = (px, draw) => { const t = canvasTex(px, px, draw); t.wrapS = t.wrapT = THREE.RepeatWrapping; return t; };
// metres a texture's tile covers, by look: a face's texture is laid by where it is in the world, so plates run on from one piece to the next
const TILE = { plate: 16, bridge: 8, cargo: 4, hazard: 4 };

// plating: panels 8 m by 4 m, every other row shifted half a panel, each a shade of its own, dark seams with a lit lip, rivets, a hatch here and there
const plateTex = () => tiled(512, (g, S) => { const rd = mulberry(211); g.fillStyle = '#737d88'; g.fillRect(0, 0, S, S);
  for (let r = 0; r < 4; r++) for (let k = -1; k < 2; k++) { const x = k * 256 + (r % 2) * 128, y = r * 128, v = 104 + Math.floor(rd() * 34); g.fillStyle = `rgb(${v},${v + 9},${v + 20})`; g.fillRect(x, y, 256, 128); if (x >= S) continue;
    if (rd() < 0.4) { g.fillStyle = 'rgba(20,26,32,0.55)'; g.fillRect(x + 40 + rd() * 120, y + 34, 46, 30); }
    g.fillStyle = '#20262d'; g.fillRect(x, y, 256, 4); g.fillRect(x, y, 4, 128); g.fillStyle = 'rgba(205,220,235,0.5)'; g.fillRect(x + 4, y + 4, 252, 2); g.fillRect(x + 4, y + 4, 2, 124);
    g.fillStyle = '#2b323a'; for (let i = 0; i < 8; i++) { g.fillRect(x + 20 + i * 31, y + 12, 3, 3); g.fillRect(x + 20 + i * 31, y + 116, 3, 3); } } });
// the bridge: pale plating with two rows of windows a tile, most of them lit; `lit` draws only the light, for the emissive map
const bridgeTex = lit => tiled(512, (g, S) => { const rd = mulberry(223); g.fillStyle = lit ? '#000' : '#8a939d'; g.fillRect(0, 0, S, S);
  if (!lit) { g.fillStyle = '#5c666f'; g.fillRect(0, 0, S, 5); g.fillRect(0, 256, S, 5); g.fillStyle = 'rgba(215,228,240,0.45)'; g.fillRect(0, 5, S, 2); g.fillRect(0, 261, S, 2); }
  for (let r = 0; r < 2; r++) for (let i = 0; i < 4; i++) { const on = rd() < 0.72, x = i * 128 + 22, y = r * 256 + 92; if (lit) { if (on) { g.fillStyle = rd() < 0.8 ? '#ffd9a0' : '#cfeaff'; g.fillRect(x, y, 84, 62); } }
    else { g.fillStyle = '#1b222a'; g.fillRect(x - 6, y - 6, 96, 74); g.fillStyle = on ? '#e9c690' : '#2f3a45'; g.fillRect(x, y, 84, 62); } } });
// cargo: a container's corrugated side, white so its paint is the piece's own, with a dark frame top and bottom
const cargoTex = () => tiled(256, (g, S) => { g.fillStyle = '#c9ccd0'; g.fillRect(0, 0, S, S); for (let i = 0; i < 16; i++) { g.fillStyle = '#8e9297'; g.fillRect(i * 16, 0, 6, S); g.fillStyle = '#f2f4f6'; g.fillRect(i * 16 + 6, 0, 3, S); }
  g.fillStyle = '#3a3f45'; g.fillRect(0, 0, S, 10); g.fillRect(0, S - 10, S, 10); });
// deck houses and turret bases: dark steel with a yellow and black band a metre high where they meet the deck, and a grille above it
const hazardTex = () => tiled(256, (g, S) => { g.fillStyle = '#5a626b'; g.fillRect(0, 0, S, S); g.fillStyle = '#39414a'; for (let y = 0; y < S; y += 16) g.fillRect(0, y, S, 3);
  g.save(); g.beginPath(); g.rect(0, 64, S, 64); g.clip(); g.fillStyle = '#e8bd2a'; g.fillRect(0, 64, S, 64); g.fillStyle = '#15181c'; for (let x = -64; x < S + 64; x += 64) { g.beginPath(); g.moveTo(x, 128); g.lineTo(x + 32, 128); g.lineTo(x + 96, 64); g.lineTo(x + 64, 64); g.fill(); } g.restore(); });

// one face of a box into a bucket: [the axis its normal is on, which way, the axes its texture runs along]
const FACES = [[0, 1, 2, 1], [0, -1, 2, 1], [1, 1, 0, 2], [1, -1, 0, 2], [2, 1, 0, 1], [2, -1, 0, 1]], QUAD = [[-1, -1], [1, -1], [1, 1], [-1, 1]];
function face(b, c, h, [n, sg, u, v], tile, col) {
  const base = b.pos.length / 3, C = [c.x, c.y, c.z], HS = [h.x, h.y, h.z], nor = [0, 0, 0]; nor[n] = sg;
  for (const [a, e] of QUAD) { const p = [0, 0, 0]; p[n] = C[n] + sg * HS[n]; p[u] = C[u] + a * HS[u]; p[v] = C[v] + e * HS[v]; b.pos.push(...p); b.nor.push(...nor); b.uv.push(p[u] / tile, p[v] / tile); b.col.push(...col); }
  if ((n === 2 ? 1 : -1) * sg > 0) b.idx.push(base, base + 1, base + 2, base, base + 2, base + 3); else b.idx.push(base, base + 2, base + 1, base, base + 3, base + 2);
}
const LAMP = { line: [1.5, 1.7, 1.9], mark: [2.1, 1.3, 0.3], beacon: [2.4, 0.3, 0.2] }, _t = new THREE.Color();
export const HULL_MAT = { uUp: { value: 0 } };
const contactAO = m => { m.customProgramCacheKey = () => 'hull-ao'; m.onBeforeCompile = p => {
  p.uniforms.uUp = HULL_MAT.uUp;
  p.vertexShader = p.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vHullP, vHullN;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvHullP = (modelMatrix * vec4(transformed, 1.0)).xyz; vHullN = normalize(mat3(modelMatrix) * objectNormal);');
  p.fragmentShader = p.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uUp;\nvarying vec3 vHullP, vHullN;').replace('#include <color_fragment>', `#include <color_fragment>
    if (uUp > 0.5) { float deck = smoothstep(-2.0, 5.0, vHullP.y + 18.0), edge = abs(fract(vHullP.x * 0.125) - 0.5) + abs(fract(vHullP.z * 0.125) - 0.5), ao = mix(0.68, 1.0, deck) * (0.9 + 0.1 * smoothstep(0.02, 0.18, abs(vHullN.y) > 0.5 ? 1.0 - edge : fract(vHullP.y * 0.25))); diffuseColor.rgb *= mix(1.0, ao, uUp); }`);
}; return m; };

// the ship for these pieces: { group, tint(c0, c1) }. The running lights along the deck take the colour of the gate their half of the room belongs to
export function buildHullShip(pieces) {
  const group = new THREE.Group(), bk = {}; for (const k in TILE) bk[k] = { pos: [], nor: [], uv: [], col: [], idx: [] };
  pieces.forEach((p, i) => { const col = hullPaint(p.part, i >> 1); for (const f of FACES) { const look = f[0] === 1 ? 'plate' : HULL_LOOK[p.part] || 'plate'; face(bk[look], p.c, p.h, f, TILE[look], look === 'plate' || look === 'cargo' ? col : [1, 1, 1]); } });
  const mats = { plate: contactAO(new THREE.MeshStandardMaterial({ map: plateTex(), vertexColors: true, roughness: 0.55, metalness: 0.55 })), bridge: contactAO(new THREE.MeshStandardMaterial({ map: bridgeTex(false), emissiveMap: bridgeTex(true), emissive: 0xffffff, emissiveIntensity: 1.5, vertexColors: true, roughness: 0.5, metalness: 0.4 })),
    cargo: contactAO(new THREE.MeshStandardMaterial({ map: cargoTex(), vertexColors: true, roughness: 0.7, metalness: 0.3 })), hazard: contactAO(new THREE.MeshStandardMaterial({ map: hazardTex(), vertexColors: true, roughness: 0.6, metalness: 0.45 })) };
  for (const k in bk) { const b = bk[k]; if (!b.idx.length) continue; const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(b.pos, 3)); geo.setAttribute('normal', new THREE.Float32BufferAttribute(b.nor, 3)); geo.setAttribute('uv', new THREE.Float32BufferAttribute(b.uv, 2)); geo.setAttribute('color', new THREE.Float32BufferAttribute(b.col, 3)); geo.setIndex(b.idx); group.add(new THREE.Mesh(geo, mats[k])); }
  const lamps = hullLamps(pieces), lampM = dots(lamps.map(([x, y, z]) => ({ p: new THREE.Vector3(x, y, z) })), new THREE.SphereGeometry(0.13, 8, 6), 0xffffff); group.add(lampM);
  let lastC0 = new THREE.Color(0x4f9fd8), lastC1 = new THREE.Color(0xc8431f), blinkWas = false;
  const tint = (c0, c1) => { lastC0.copy(c0); lastC1.copy(c1); lamps.forEach(([, , z, kind], i) => lampM.setColorAt(i, kind === 'run' ? _t.copy(z > 0 ? c0 : c1).multiplyScalar(1.9) : _t.setRGB(...LAMP[kind]))); if (lampM.instanceColor) lampM.instanceColor.needsUpdate = true; };
  const setMatUp = on => { mats.plate.roughness = on ? 0.4 : 0.55; mats.plate.metalness = on ? 0.7 : 0.55; if (!on && blinkWas) { blinkWas = false; tint(lastC0, lastC1); } };
  const tick = (t, on) => { if (!on) return; blinkWas = true; let dirty = false; lamps.forEach(([, , , kind], i) => { if (kind === 'beacon') { const k = 0.2 + 1.35 * Math.pow(0.5 + 0.5 * Math.sin(t * 3.8 + i * 1.7), 3); lampM.setColorAt(i, _t.setRGB(LAMP.beacon[0] * k, LAMP.beacon[1] * k, LAMP.beacon[2] * k)); dirty = true; } else if (kind === 'mark') { const k = 0.72 + 0.35 * Math.sin(t * 1.9 + i * 0.9); lampM.setColorAt(i, _t.setRGB(LAMP.mark[0] * k, LAMP.mark[1] * k, LAMP.mark[2] * k)); dirty = true; } }); if (dirty && lampM.instanceColor) lampM.instanceColor.needsUpdate = true; };
  const dispose = () => { group.traverse(o => { if (o.geometry) o.geometry.dispose(); }); for (const k in mats) { for (const t of [mats[k].map, mats[k].emissiveMap]) if (t) t.dispose(); mats[k].dispose(); } };
  return { group, tint, setMatUp, tick, dispose };
}
