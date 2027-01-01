// What is seen from the penthouse's windows (homeroom.js): a city far below at dusk, with a bay behind it, hills over the water and the last light where the sun went down. Drawn only, nothing of it is in the rules. Everything is worked out by three small shaders; there is no picture in it
import * as THREE from 'three';
import { mulberry } from '../sim/constants.js';
import { DUSK } from './homelight.js';

// high: metres from the street to the flat's floor. turn: how the city's streets lie to the room (rad). block: from one street to the next, road: a street's width. coast: how far off, along the streets, the bay begins. far: how far it is all drawn
export const VIEW = { high: 168, turn: 0.3, block: 92, road: 20, coast: 1750, far: 7000 };
const v3 = a => `vec3(${a.map(v => v.toFixed(4)).join(', ')})`, f1 = v => v.toFixed(3);
// the sky, as homelight.js skyAt has it
export const SKY_GLSL = `
vec3 duskSky(vec3 d) { vec3 S = ${v3(DUSK.sun)}; float a = max(0.0, dot(d.xz, S.xz) / max(length(d.xz), 1e-4)), h = max(0.0, d.y);
  return mix(mix(${v3(DUSK.zenith)}, ${v3(DUSK.mid)}, exp(-h * 3.2)), ${v3(DUSK.low)} * (0.3 + 0.7 * a * a), exp(-h * 8.0)); }
float hash1(vec2 p) { vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
float noise2(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(hash1(i), hash1(i + vec2(1, 0)), f.x), mix(hash1(i + vec2(0, 1)), hash1(i + vec2(1, 1)), f.x), f.y); }`;
const HAZE = `vec3 hazed(vec3 c, vec3 to, float d) { vec3 v = to / d; v.y = 0.035; return mix(duskSky(normalize(v)) * 0.55, c, exp(-d / 3100.0)); }`;
const END = '\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}';
const shader = (uniforms, vertexShader, fragmentShader, more) => new THREE.ShaderMaterial({ uniforms, vertexShader, fragmentShader: SKY_GLSL + HAZE + fragmentShader + END, ...more });

// { group, tick(eye, seconds), mats }
export function buildHomeView() {
  const group = new THREE.Group(), city = new THREE.Group(), uT = { value: 0 }, mats = {}, V = VIEW, rd = mulberry(4127); city.position.y = -V.high; city.rotation.y = V.turn; group.add(city);
  const turned = { value: new THREE.Vector2(Math.cos(V.turn), Math.sin(V.turn)) };
  // the sky: clouds lit from under, the hills over the bay, a few first stars
  mats.sky = shader({ uT }, 'varying vec3 vD; void main() { vD = position; vec4 p = projectionMatrix * mat4(mat3(viewMatrix)) * vec4(position, 1.0); gl_Position = p.xyww; }', `
varying vec3 vD; uniform float uT;
void main() { vec3 d = normalize(vD); float az = atan(d.x, -d.z), a = max(0.0, dot(normalize(d.xz), ${v3(DUSK.sun)}.xz)); vec3 c = duskSky(d);
  c += vec3(1.7, 0.62, 0.2) * pow(max(0.0, dot(d, ${v3(DUSK.sun)})), 90.0) * 0.9;
  vec2 p = d.xz / (d.y + 0.09); float n = noise2(p * vec2(0.9, 2.1) + uT * 0.004) * 0.55 + noise2(p * vec2(2.3, 4.9) - uT * 0.006) * 0.3 + noise2(p * vec2(6.1, 11.0)) * 0.15, cl = smoothstep(0.5, 0.82, n) * smoothstep(0.015, 0.1, d.y) * (1.0 - smoothstep(0.45, 0.9, d.y));
  c = mix(c, mix(vec3(0.16, 0.12, 0.2), vec3(1.25, 0.42, 0.24), exp(-d.y * 5.0) * (0.25 + 0.75 * a)), cl * 0.75);
  vec2 s = vec2(az * 90.0, d.y * 110.0); float st = hash1(floor(s)); c += vec3(0.7, 0.8, 1.0) * step(0.992, st) * smoothstep(0.35, 0.05, length(fract(s) - 0.5)) * smoothstep(0.25, 0.6, d.y) * (1.0 - cl);
  float hill = 0.012 + 0.02 * noise2(vec2(az * 3.2 + 7.0, 0.0)) + 0.009 * noise2(vec2(az * 11.0, 3.0)) + 0.003 * noise2(vec2(az * 41.0, 5.0));
  c = mix(c, duskSky(normalize(vec3(d.x, 0.05, d.z))) * 0.3 + vec3(0.02, 0.02, 0.045), smoothstep(hill + 0.0012, hill - 0.0012, d.y));
  gl_FragColor = vec4(c, 1.0);`, { side: THREE.BackSide, depthWrite: false });
  const sky = new THREE.Mesh(new THREE.SphereGeometry(10, 32, 20), mats.sky); sky.frustumCulled = false; sky.renderOrder = 10; group.add(sky);
  // the ground: streets with their lamps and the cars going both ways, dark blocks between them, and the bay with the sky in it
  mats.ground = shader({ uT, uTurn: turned }, 'varying vec3 vP, vW; void main() { vP = position; vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }', `
varying vec3 vP, vW; uniform float uT; uniform vec2 uTurn;
vec3 lane(float across, float along, float id, float w) { // one street: across it from its middle, along it
  float on = smoothstep(${f1(V.road / 2)}, ${f1(V.road / 2 - 1.5)}, abs(across)); vec3 c = vec3(0.05, 0.034, 0.024) * on;
  float lp = abs(fract(along / 31.0) - 0.5) * 31.0; c += vec3(1.0, 0.55, 0.22) * exp(-(pow(abs(abs(across) - 9.0), 2.0) + lp * lp) / (14.0 + w * w)) * 0.95 * 14.0 / (14.0 + w * 3.0);
  for (int k = 0; k < 2; k++) { float s = k == 0 ? 1.0 : -1.0, q = along * s - uT * (11.0 + 4.0 * hash1(vec2(id, s))), cell = floor(q / 17.0), x = (fract(q / 17.0) - 0.5) * 17.0, car = step(0.42, hash1(vec2(cell, id * 3.1 + s)));
    c += (k == 0 ? vec3(1.3, 1.15, 0.85) : vec3(1.2, 0.09, 0.04)) * car * exp(-(pow(across - s * 3.6, 2.0) * 0.5 + x * x * 0.22) / (1.0 + w * 0.35)) / (1.0 + w * 0.25); }
  return c; }
void main() { vec3 to = vW - cameraPosition; float d = length(to), w = d * 0.0016 / max(0.06, abs(to.y / d)); vec3 c;
  if (vP.z < ${f1(-V.coast)}) { vec2 p = vW.xz; float far = smoothstep(4200.0, 1500.0, d); vec3 n = normalize(vec3((noise2(p * 0.045 + uT * 0.25) - 0.5) * 0.16 * far, 1.0, (noise2(p * 0.06 - uT * 0.2) - 0.5) * 0.2 * far)), r = reflect(to / d, n); r.y = abs(r.y) + 0.01; c = duskSky(normalize(r)) * (0.35 + 0.5 * pow(1.0 - abs(to.y / d), 6.0)) + vec3(0.004, 0.008, 0.016);
    c += vec3(0.9, 0.5, 0.22) * exp((vP.z + ${f1(V.coast)}) / 90.0) * smoothstep(0.45, 0.9, noise2(vec2(vP.x * 0.05, vP.z * 0.012))) * 0.35; }
  else { vec2 g = vP.xz / ${f1(V.block)}, i = floor(g + 0.5), q = (g - i) * ${f1(V.block)}; c = vec3(0.012, 0.012, 0.017) + vec3(0.1, 0.055, 0.025) * smoothstep(0.55, 0.95, hash1(floor(vP.xz / 7.0))) * 0.35;
    c = max(c, lane(q.x, vP.z, i.x, w)); c = max(c, lane(q.y, vP.x, i.y + 50.0, w)); }
  gl_FragColor = vec4(hazed(c, to, d), 1.0);`);
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(13000, 13000).rotateX(-Math.PI / 2), mats.ground); ground.frustumCulled = false; ground.renderOrder = 9; city.add(ground);
  // the houses: one box each, its windows a grid in its own metres. A far one's windows run together into their mean, so nothing flickers
  mats.houses = shader({ uT }, `attribute vec4 iLook; varying vec3 vL, vN, vW, vS; varying vec4 vK; void main() { vec3 s = vec3(length(instanceMatrix[0].xyz), length(instanceMatrix[1].xyz), length(instanceMatrix[2].xyz)); vS = s; vL = (position + vec3(0.5, 0.0, 0.5)) * s; vN = normal; vK = iLook;
    vec4 w = modelMatrix * instanceMatrix * vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`, `
varying vec3 vL, vN, vW, vS; varying vec4 vK;
void main() { vec3 to = vW - cameraPosition; float d = length(to); vec3 t = to / d, S = ${v3(DUSK.sun)}, n = vec3(${f1(Math.cos(V.turn))} * vN.x + ${f1(Math.sin(V.turn))} * vN.z, vN.y, ${f1(-Math.sin(V.turn))} * vN.x + ${f1(Math.cos(V.turn))} * vN.z);
  vec3 wall = mix(vec3(0.16, 0.15, 0.17), vec3(0.3, 0.24, 0.2), vK.y) * (0.5 + 0.7 * vK.z), c = wall * (vec3(0.11, 0.13, 0.24) * (0.7 + 0.5 * n.y) + vec3(0.95, 0.4, 0.2) * max(0.0, dot(n, normalize(vec3(S.x, 0.1, S.z)))) * 0.75);
  if (vN.y < 0.5) { float u = abs(vN.x) > 0.5 ? vL.z : vL.x, side = vN.x * 2.0 + vN.z * 5.0, ww = 2.6 + 1.5 * vK.z, hh = 3.5; vec2 g = vec2(u / ww, vL.y / hh), i = floor(g), f = fract(g), px = fwidth(g);
    float band = step(0.62, vK.y), m = smoothstep(0.1 - px.x, 0.1 + px.x, f.x + band) * smoothstep(0.9 + px.x, 0.9 - px.x, f.x - band) * smoothstep(0.26 - px.y, 0.26 + px.y, f.y) * smoothstep(0.86 + px.y, 0.86 - px.y, f.y), blur = smoothstep(0.35, 1.1, max(px.x, px.y));
    float k = hash1(i + side * 17.0 + vK.x * 311.0), row = hash1(vec2(i.y, vK.x * 97.0 + side)), share = 0.16 + 0.34 * vK.w, on = step(1.0 - share, k * 0.7 + row * 0.3 + 0.07); vec3 lit = mix(vec3(1.25, 0.72, 0.32), vec3(0.85, 0.95, 1.05), step(0.78, hash1(i * 1.7 + vK.x * 53.0))) * (0.35 + 0.9 * hash1(i + 9.1));
    float F = 0.1 + 0.6 * pow(1.0 - abs(dot(t, n)), 4.0); vec3 pane = duskSky(reflect(t, n)) * F + vec3(0.006, 0.008, 0.014);
    c = mix(c, mix(pane, lit, on), m * (1.0 - blur)); c = mix(c, c * 0.45 + vec3(1.05, 0.66, 0.34) * share * 0.34, blur); c += vec3(1.0, 0.55, 0.25) * exp(-vL.y / 7.0) * 0.16; c *= 1.0 + 0.8 * smoothstep(vS.y - 1.4, vS.y - 1.0, vL.y) * step(0.5, vK.z) * step(70.0, vS.y); }
  gl_FragColor = vec4(hazed(c, to, d), 1.0);`);
  const rows = [], B = V.block, room = B - V.road - 6, cos = Math.cos(V.turn), sin = Math.sin(V.turn), seen = (x, z) => { const X = x * cos + z * sin, Z = -x * sin + z * cos; return Z < 60 || X > -60 ? [X, Z] : null; };
  for (let j = -19; j <= 26; j++) for (let i = -34; i <= 34; i++) {
    const x = (i + 0.5) * B, z = (j + 0.5) * B, at = seen(x, z); if (!at || z < -V.coast + B * 0.6) continue; const r = Math.hypot(...at); if (r < 75 || r > 3100) continue;
    // two places the towers crowd together, and lower the farther from them; nothing tall stands between the couch and the last light
    const near = (a, b, s) => Math.exp(-((at[0] - a) ** 2 + (at[1] - b) ** 2) / (s * s)), high = near(-520, -780, 330) + 0.9 * near(1050, -560, 360) + 0.55 * near(560, 420, 300), park = rd() < 0.05; if (park) continue;
    const n = rd() < 0.45 - high * 0.25 ? 4 : rd() < 0.6 ? 2 : 1, cut = rd() < 0.5;
    for (let k = 0; k < n; k++) { const w = n === 4 ? room / 2 - 3 : n === 2 && cut ? room / 2 - 3 : room * (0.55 + rd() * 0.4), q = n === 4 ? room / 2 - 3 : n === 2 && !cut ? room / 2 - 3 : room * (0.55 + rd() * 0.4), px = n === 4 ? (k % 2 - 0.5) * (room / 2 + 3) : n === 2 && cut ? (k - 0.5) * (room / 2 + 3) : 0, pz = n === 4 ? ((k >> 1) - 0.5) * (room / 2 + 3) : n === 2 && !cut ? (k - 0.5) * (room / 2 + 3) : 0;
      let h = 14 + rd() ** 2 * 46 + high * (40 + rd() ** 1.4 * 215); if (r < 420) h = Math.min(h, 40 + r * 0.17); const look = [rd(), rd(), rd(), rd()], tall = h > 85; rows.push([x + px, 0, z + pz, w * (tall ? 0.72 : 1), h, q * (tall ? 0.72 : 1), look]);
      if (tall && rd() < 0.55) rows.push([x + px, h, z + pz, w * 0.42, h * (0.1 + rd() * 0.14), q * 0.42, look]); else if (!tall && rd() < 0.5) rows.push([x + px + (rd() - 0.5) * w * 0.4, h, z + pz + (rd() - 0.5) * q * 0.4, 7, 3.4, 6, [look[0], look[1], look[2], 0]]); }
  }
  // the bridge over the bay: two towers, its road, and a light on every rope of it
  const bridge = { x: -250, z: [-V.coast + 60, -V.coast - 1500], road: 46, towers: [-V.coast - 380, -V.coast - 1060], top: 190 }, dark = [0.5, 0.2, 0.1, 0];
  rows.push([bridge.x, bridge.road, (bridge.z[0] + bridge.z[1]) / 2, 22, 5, bridge.z[0] - bridge.z[1], dark]); for (const z of bridge.towers) for (const k of [-1, 1]) rows.push([bridge.x + k * 13, 0, z, 9, bridge.top, 12, dark]);
  const geo = new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0), look = new Float32Array(rows.length * 4), houses = new THREE.InstancedMesh(geo, mats.houses, rows.length), m = new THREE.Matrix4(); rows.forEach(([x, y, z, w, h, q, l], i) => { houses.setMatrixAt(i, m.makeScale(w, h, q).setPosition(x, y, z)); look.set(l, i * 4); });
  geo.setAttribute('iLook', new THREE.InstancedBufferAttribute(look, 4)); houses.frustumCulled = false; city.add(houses);
  // lights that are points: along the bridge's ropes, on the far shore, and a red one on every high roof, which comes and goes
  const pos = [], col = [], dot = (x, y, z, c, blink = -1) => { pos.push(x, y, z); col.push(...c, blink); }, [a, b] = bridge.towers, sag = z => z > a ? (z - a) / (bridge.z[0] - a) : z < b ? (b - z) / (b - bridge.z[1]) : 0;
  for (let z = bridge.z[1]; z <= bridge.z[0]; z += 17) { const u = (z - b) / (a - b), y = z > a || z < b ? bridge.top - (bridge.top - bridge.road - 6) * Math.min(1, sag(z)) ** 0.8 : bridge.road + 12 + (bridge.top - bridge.road - 12) * (2 * u - 1) ** 2; for (const k of [-1, 1]) dot(bridge.x + k * 13, y, z, [1.1, 0.8, 0.45]); dot(bridge.x, bridge.road + 9, z, [1.2, 0.6, 0.22]); }
  for (let i = 0; i < 420; i++) { const x = (rd() - 0.5) * 7600, up = rd() ** 2; dot(x, 4 + up * 90, -V.coast - 2500 - up * 500 - rd() * 120, rd() < 0.8 ? [1, 0.6, 0.28] : [0.8, 0.9, 1]); }
  for (const [x, y, z, , h] of rows) if (y + h > 150) dot(x, y + h + 3, z, [2.2, 0.12, 0.06], rd());
  const pts = new THREE.BufferGeometry(); pts.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); pts.setAttribute('aCol', new THREE.Float32BufferAttribute(col, 4));
  mats.points = shader({ uT }, 'attribute vec4 aCol; varying vec3 vC; varying vec3 vW; uniform float uT; void main() { vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; vC = aCol.rgb * (aCol.a < 0.0 ? 1.0 : smoothstep(0.3, 0.7, sin(uT * 2.2 + aCol.a * 20.0) * 0.5 + 0.5)); gl_Position = projectionMatrix * viewMatrix * w; gl_PointSize = clamp(5200.0 / gl_Position.w, 1.6, 7.0); }', `
varying vec3 vC, vW; void main() { float r = length(gl_PointCoord - 0.5); gl_FragColor = vec4(vC * smoothstep(0.5, 0.1, r) * exp(-length(vW - cameraPosition) / 4200.0), 1.0);`, { transparent: true, blending: THREE.AdditiveBlending, depthWrite: false });
  const points = new THREE.Points(pts, mats.points); points.frustumCulled = false; points.renderOrder = 11; city.add(points);
  return { group, mats, tick: s => { uT.value = s % 3600; } };
}
