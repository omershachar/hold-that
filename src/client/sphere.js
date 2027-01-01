// The sphere room: a glass ball wrapped in a geodesic lattice, a flat hub at each pole with the round gate in it,
// lit rings and red running lights, the station's decks outside the glass, and space behind them. Nothing here
// collides: the sim's sphere, hubs and tunnels are the room. Everything is built from code, no image assets.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { railsOf } from './thirdcam.js';
import { H, SPHERE_R, HUB_R, GATE_R, GATE_Z, CORRIDOR, CORNERS, mulberry } from '../sim/index.js';

export const canvasTex = (w, h, draw, srgb = true) => { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h); const t = new THREE.CanvasTexture(c); if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t; };
const WHITE = new THREE.Color(1.25, 1.4, 1.55), RED = new THREE.Color(1.7, 0.28, 0.1);
const Y = new THREE.Vector3(0, 1, 0), _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _a = new THREE.Vector3(), _c = new THREE.Vector3(), _s = new THREE.Vector3(), _t = new THREE.Color();

// an army's colour as light: full strength, however dark its hex is
export const lightOf = (hex, out = new THREE.Color()) => { out.setHex(hex); return out.multiplyScalar(1 / Math.max(out.r, out.g, out.b, 0.01)); };
// the room's colour at z: white at the waist, leaning to gate 0's light toward +z and gate 1's toward -z, so a surface says where it is.
// All of it is baked into vertex and instance colours when the gates change colour; a frame pays nothing for it
export const tintAt = (out, z, half, c0, c1, lean) => out.setRGB(1, 1, 1).lerp(z > 0 ? c0 : c1, Math.min(1, Math.abs(z) / half) * lean);
const colorAttr = geo => { const a = new THREE.BufferAttribute(new Float32Array(geo.attributes.position.count * 3), 3); geo.setAttribute('color', a); return a; };

// thin boxes from point to point, one draw call
function struts(pairs, width, material) {
  const m = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), material, pairs.length); m.frustumCulled = false;
  pairs.forEach(([p, q], i) => { _a.copy(q).sub(p); const len = _a.length(); _q.setFromUnitVectors(Y, _a.divideScalar(len)); _c.addVectors(p, q).multiplyScalar(0.5); _m.compose(_c, _q, _s.set(width, len, width)); m.setMatrixAt(i, _m); });
  return m;
}
// the same small shape at many points, optionally turned to face the room's axis
export function dots(points, geometry, color) {
  const m = new THREE.InstancedMesh(geometry, new THREE.MeshBasicMaterial({ color }), points.length); m.frustumCulled = false;
  points.forEach(({ p, q }, i) => { _m.compose(p, q || _q.identity(), _s.set(1, 1, 1)); m.setMatrixAt(i, _m); });
  return m;
}
const tube = (pts, r, closed = false, seg = 96) => new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts, closed), seg, r, 6, closed);
const circle = (rad, z, n = 64) => Array.from({ length: n }, (_, i) => { const a = i / n * Math.PI * 2; return new THREE.Vector3(Math.cos(a) * rad, Math.sin(a) * rad, z); });
// volumetric light shaft pouring out of a gate into the room (shared by Sphere and Steel Cube, toggled by Graphic material upgrade)
export function gateShaft(radius, len, z, dir, colorHex) {
  const geo = new THREE.CylinderGeometry(radius * 1.65, radius * 0.94, len, 24, 1, true);
  geo.rotateX(dir > 0 ? -Math.PI / 2 : Math.PI / 2);
  const mat = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
    uniforms: { uCol: { value: new THREE.Color(colorHex) } },
    vertexShader: 'varying vec2 vUv; varying vec3 vN, vV; void main(){ vUv = uv; vec4 mv = modelViewMatrix * vec4(position, 1.0); vN = normalize(normalMatrix * normal); vV = normalize(-mv.xyz); gl_Position = projectionMatrix * mv; }',
    fragmentShader: 'uniform vec3 uCol; varying vec2 vUv; varying vec3 vN, vV; void main(){ float edge = pow(abs(dot(normalize(vN), normalize(vV))), 1.5), axial = pow(1.0 - vUv.y, 2.2) * smoothstep(0.0, 0.1, vUv.y); float a = edge * axial * 0.22; if (a < 0.002) discard; gl_FragColor = vec4(uCol, a); }' });
  const m = new THREE.Mesh(geo, mat); m.position.set(0, 0, z - dir * (len * 0.5 + 0.35)); m.visible = false; m.renderOrder = 3; return m;
}

/* the geodesic: every edge of a subdivided icosahedron, cut off at the hubs */
function lattice() {
  const pos = new THREE.IcosahedronGeometry(SPHERE_R + 0.7, Math.round(12 * Math.sqrt(SPHERE_R / 66))).attributes.position, seen = new Set(), pairs = [];
  const key = v => `${Math.round(v.x * 20)},${Math.round(v.y * 20)},${Math.round(v.z * 20)}`;
  for (let i = 0; i < pos.count; i += 3) for (let e = 0; e < 3; e++) {
    const p = new THREE.Vector3().fromBufferAttribute(pos, i + e), q = new THREE.Vector3().fromBufferAttribute(pos, i + (e + 1) % 3);
    if (Math.abs(p.z) > H + 0.5 && Math.abs(q.z) > H + 0.5) continue;
    const ka = key(p), kb = key(q), k = ka < kb ? ka + kb : kb + ka; if (seen.has(k)) continue; seen.add(k); pairs.push([p, q]);
  }
  const m = struts(pairs, 0.14, new THREE.MeshBasicMaterial({ color: 0x1f2932 })), half = H;
  const tint = (c0, c1) => { pairs.forEach(([p, q], i) => { const z = (p.z + q.z) / 2; m.setColorAt(i, tintAt(_t, z, half, c0, c1, 0.85).multiplyScalar(1 + 0.5 * Math.abs(z) / half)); }); m.instanceColor.needsUpdate = true; };
  return { mesh: m, tint };
}

/* the heavy ribs: meridians from hub to hub, and hoops around the waist, with lamps along them */
function ribs() {
  const steel = new THREE.MeshStandardMaterial({ color: 0x55636f, roughness: 0.4, metalness: 0.65, vertexColors: true }), geos = [], white = [], red = [], pills = [], g = new THREE.Group();
  const rib = SPHERE_R + 0.5, a0 = Math.asin(HUB_R / SPHERE_R);
  const onSphere = (th, ph, r = rib) => new THREE.Vector3(Math.sin(th) * Math.cos(ph), Math.sin(th) * Math.sin(ph), Math.cos(th)).multiplyScalar(r);
  for (let i = 0; i < 8; i++) { const ph = Math.PI / 8 + i * Math.PI / 4; const pts = []; for (let k = 0; k <= 40; k++) pts.push(onSphere(a0 + (Math.PI - 2 * a0) * k / 40, ph)); geos.push(tube(pts, i % 2 ? 0.34 : 0.62, false, 80)); }
  for (const z of [0, 26, -26, 46, -46].map(z => z * H / 60)) {
    const rad = Math.sqrt(rib * rib - z * z); geos.push(tube(circle(rad, z, 96), z === 0 ? 0.8 : 0.5, true, 192));
    const n = z === 0 ? 72 : 48; for (let k = 0; k < n; k++) { const a = (k + 0.5) / n * Math.PI * 2, p = new THREE.Vector3(Math.cos(a) * (rad - 0.9), Math.sin(a) * (rad - 0.9), z); white.push({ p, q: new THREE.Quaternion().setFromAxisAngle(_a.set(0, 0, 1), a) }); if (k % 12 === 3) red.push({ p: new THREE.Vector3(Math.cos(a + 0.03) * (rad - 0.8), Math.sin(a + 0.03) * (rad - 0.8), z + 0.55) }); }
  }
  // a capsule lamp where a heavy rib meets each of the inner hoops
  for (const z of [46, -46].map(z => z * H / 60)) for (let i = 0; i < 8; i += 2) { const ph = Math.PI / 8 + i * Math.PI / 4, rad = Math.sqrt(rib * rib - z * z) - 1; pills.push({ p: new THREE.Vector3(Math.cos(ph) * rad, Math.sin(ph) * rad, z), q: new THREE.Quaternion().setFromAxisAngle(_a.set(0, 0, 1), ph) }); }
  const merged = mergeGeometries(geos), rp = merged.attributes.position, rc = colorAttr(merged), half = H; g.add(new THREE.Mesh(merged, steel));
  const lampM = dots(white, new THREE.BoxGeometry(0.14, 0.9, 0.3), WHITE); g.add(lampM); g.add(dots(red, new THREE.SphereGeometry(0.16, 6, 4), RED));
  const pillM = dots(pills, new THREE.CapsuleGeometry(0.3, 1.6, 3, 8).rotateZ(Math.PI / 2), WHITE); g.add(pillM);
  g.add(dots(pills.map(({ p, q }) => ({ p: p.clone().multiplyScalar(1.012), q })), new THREE.BoxGeometry(3.4, 1.1, 0.7), new THREE.Color(0.9, 0.12, 0.08)));
  // the steel takes the room's colour along its length and is lit from above; the lamps carry the same colour, so a hoop says which end it is near
  const tint = (c0, c1) => {
    for (let i = 0; i < rp.count; i++) { tintAt(_t, rp.getZ(i), half, c0, c1, 0.6).multiplyScalar(1 + 0.4 * rp.getY(i) / rib); rc.setXYZ(i, _t.r, _t.g, _t.b); } rc.needsUpdate = true;
    for (const [m, list] of [[lampM, white], [pillM, pills]]) { list.forEach(({ p }, i) => m.setColorAt(i, tintAt(_t, p.z, half, c0, c1, 0.9))); m.instanceColor.needsUpdate = true; }
  };
  return { group: g, tint };
}

/* a hub: the flat disc the gate sits in, with machined panel rings, radial seams, hatches, lamps, the gate's throat and the light at the end of it */
const hubTex = canvasTex(1024, 1024, (g, S) => {
  const c = S / 2, R = S / 2, rd = mulberry(9); g.fillStyle = '#111920'; g.fillRect(0, 0, S, S);
  // subtle concentric plate tone bands
  for (const [r1, r0, col] of [[0.99, 0.88, '#172129'], [0.88, 0.72, '#131c24'], [0.72, 0.56, '#18232c'], [0.56, 0.42, '#141d25'], [0.42, 0.28, '#1a252f']]) {
    g.strokeStyle = col; g.lineWidth = (r1 - r0) * R; g.beginPath(); g.arc(c, c, (r0 + r1) * 0.5 * R, 0, 7); g.stroke();
  }
  // crisp machined bulkhead rings with dark recessed grooves
  for (const [f, col, w] of [[1, '#2a3641', 12], [0.88, '#0c1218', 5], [0.87, '#2d3a46', 2], [0.72, '#2d3a46', 11], [0.56, '#0c1218', 4], [0.55, '#33424f', 2], [0.42, '#344350', 14], [0.3, '#0c1218', 4]]) { g.strokeStyle = col; g.lineWidth = w; g.beginPath(); g.arc(c, c, R * f - w * 0.5, 0, 7); g.stroke(); }
  // radial panel seams and fine measurement ticks
  for (let i = 0; i < 48; i++) { const a = i / 48 * Math.PI * 2, major = i % 6 === 0, r0 = R * (major ? 0.28 : 0.3 + (i % 3) * 0.14), r1 = R * 0.98;
    g.strokeStyle = major ? 'rgba(95,120,140,0.6)' : 'rgba(65,84,98,0.42)'; g.lineWidth = major ? 2.5 : 1.5; g.beginPath(); g.moveTo(c + Math.cos(a) * r0, c + Math.sin(a) * r0); g.lineTo(c + Math.cos(a) * r1, c + Math.sin(a) * r1); g.stroke();
    const tx0 = c + Math.cos(a) * R * 0.45, ty0 = c + Math.sin(a) * R * 0.45, tx1 = c + Math.cos(a) * R * (major ? 0.5 : 0.475), ty1 = c + Math.sin(a) * R * (major ? 0.5 : 0.475);
    g.strokeStyle = 'rgba(155,185,205,0.28)'; g.lineWidth = 1.5; g.beginPath(); g.moveTo(tx0, ty0); g.lineTo(tx1, ty1); g.stroke();
  }
  // radial maintenance hatches aligned to the deck geometry instead of scattered rectangles
  for (let i = 0; i < 24; i++) { const a = (i + 0.5) / 24 * Math.PI * 2, r = R * (i % 2 ? 0.64 : 0.8), w = 16 + rd() * 14, h = 10 + rd() * 8;
    g.save(); g.translate(c + Math.cos(a) * r, c + Math.sin(a) * r); g.rotate(a);
    g.fillStyle = 'rgba(120,148,170,0.12)'; g.fillRect(-h / 2, -w / 2, h, w);
    g.strokeStyle = 'rgba(10,14,18,0.55)'; g.lineWidth = 1.5; g.strokeRect(-h / 2, -w / 2, h, w); g.restore();
  }
});
const throatTex = canvasTex(256, 512, (g, w, h) => { g.fillStyle = '#39454f'; g.fillRect(0, 0, w, h); for (let i = 0; i < 8; i++) { g.fillStyle = i % 2 ? '#dfeef8' : '#1a2229'; g.fillRect(0, i * h / 8 + 8, w, h / 8 - 44); } });
function hub(z, colorHex) {
  const dir = Math.sign(z), g = new THREE.Group();
  const discGeo = new THREE.RingGeometry(GATE_R, HUB_R + 1.2, 96, 1), dp = discGeo.attributes.position, dc = colorAttr(discGeo), rimR = HUB_R + 1.2;
  const disc = new THREE.Mesh(discGeo, new THREE.MeshStandardMaterial({ map: hubTex, roughness: 0.55, metalness: 0.5, color: 0xb4c4d0, side: THREE.DoubleSide, vertexColors: true }));
  disc.position.z = z; if (dir < 0) disc.rotation.y = Math.PI; g.add(disc); // z = +H looks along -z: a ring's own face points +z, DoubleSide shows it either way
  // rails standing off the disc, the rings you see around the door
  const steel = new THREE.MeshStandardMaterial({ color: 0x6d7c8a, roughness: 0.34, metalness: 0.7 }), STEEL = steel.color.clone(), rails = [];
  for (const [r, t, off] of railsOf(HUB_R, GATE_R).slice(0, 4)) rails.push(tube(circle(r, z - dir * off, 72), t, true, 144));
  g.add(new THREE.Mesh(mergeGeometries(rails), steel));
  const white = [], red = [], rd = mulberry(z > 0 ? 41 : 43);
  for (const [r, n] of [[HUB_R * 0.87, 40], [HUB_R * 0.62, 28], [GATE_R + 2.9, 16]]) for (let i = 0; i < n; i++) { const a = (i + 0.5) / n * Math.PI * 2; white.push({ p: new THREE.Vector3(Math.cos(a) * r, Math.sin(a) * r, z - dir * 0.28) }); }
  for (let i = 0; i < 26; i++) { const a = rd() * 6.283, r = GATE_R + 2 + rd() * (HUB_R - GATE_R - 3); red.push({ p: new THREE.Vector3(Math.cos(a) * r, Math.sin(a) * r, z - dir * 0.3) }); }
  const lamps = dots(white, new THREE.SphereGeometry(0.13, 8, 6), WHITE); g.add(lamps); g.add(dots(red, new THREE.SphereGeometry(0.1, 6, 4), RED));
  // the gate's own ring: the army's colour, the lit throat behind it, the light at the far end
  const glowMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(colorHex).multiplyScalar(2.2) });
  g.add(new THREE.Mesh(new THREE.TorusGeometry(GATE_R + 0.1, 0.2, 8, 64).translate(0, 0, z - dir * 0.3), glowMat));
  const throat = new THREE.Mesh(new THREE.CylinderGeometry(GATE_R, GATE_R, CORRIDOR, 48, 1, true).rotateX(Math.PI / 2), new THREE.MeshStandardMaterial({ map: throatTex, emissiveMap: throatTex, emissive: 0x8fb4cc, emissiveIntensity: 0.55, roughness: 0.6, side: THREE.BackSide })), THROAT = throat.material.emissive.clone();
  throat.position.z = z + dir * CORRIDOR / 2; g.add(throat);
  const endLight = new THREE.Mesh(new THREE.CircleGeometry(GATE_R, 48), new THREE.MeshBasicMaterial({ color: new THREE.Color(colorHex).multiplyScalar(2.5), side: THREE.DoubleSide })); endLight.position.z = z + dir * (CORRIDOR - 0.1); g.add(endLight);
  const core = new THREE.Mesh(new THREE.CircleGeometry(GATE_R * 0.58, 48), new THREE.MeshBasicMaterial({ color: new THREE.Color(1.3, 1.6, 1.8), side: THREE.DoubleSide })); core.position.z = z + dir * (CORRIDOR - 0.2); g.add(core);
  const pl = new THREE.PointLight(colorHex, 22, 34, 1.6); pl.position.z = z - dir * 2; g.add(pl);
  const shaft = gateShaft(GATE_R, 20, z, dir, colorHex); g.add(shaft);
  const corners = CORNERS.map(([cx, cy]) => { const m = new THREE.Mesh(new THREE.OctahedronGeometry(0.5), new THREE.MeshBasicMaterial({ color: 0x9aa4ac })); m.position.set(cx, cy, z - dir * 0.5); g.add(m); return m; });
  // the disc holds the army's colour around the door and lets go of it toward the rim
  const tint = c => {
    for (let i = 0; i < dp.count; i++) { const f = 1 - (Math.hypot(dp.getX(i), dp.getY(i)) - GATE_R) / (rimR - GATE_R); _t.setRGB(1, 1, 1).lerp(c, 0.3 + 0.6 * f).multiplyScalar(0.9 + 3.6 * f); dc.setXYZ(i, _t.r, _t.g, _t.b); } dc.needsUpdate = true;
    steel.color.copy(STEEL).lerp(c, 0.28); lamps.material.color.copy(WHITE).lerp(c, 0.45); throat.material.emissive.copy(THROAT).lerp(c, 0.5); shaft.material.uniforms.uCol.value.copy(c);
  };
  return { group: g, corners, color: colorHex, glowMat, endLight, pl, shaft, tint };
}

/* behind the decks: a third of the field's stars gather into coloured clouds, for no more points than a plain field */
const SPECTRA = [[0.85, 0.92, 1], [0.85, 0.92, 1], [0.7, 0.82, 1.1], [1.1, 0.86, 0.62], [1.15, 0.62, 0.42]];
const CLOUDS = [[0.8, 0.3, -0.5, 0.95, 0.5, 1.35], [-0.7, -0.4, 0.55, 0.4, 1.1, 1.15], [0.2, 0.75, 0.6, 1.3, 0.5, 0.75], [-0.3, -0.8, -0.5, 0.55, 0.65, 1.4]];
// a banded world far off to one side, lit from the same side as the room's key light, its bands and terminator baked
function planet() {
  const geo = new THREE.SphereGeometry(58, 32, 20), p = geo.attributes.position, c = colorAttr(geo), sun = new THREE.Vector3(30, 80, 20).normalize(), n = new THREE.Vector3(), lo = new THREE.Color(0x2c1a24), hi = new THREE.Color(0x8a6a58);
  for (let i = 0; i < p.count; i++) { n.fromBufferAttribute(p, i).normalize(); const lit = Math.pow(Math.max(0, n.dot(sun) * 0.9 + 0.1), 0.8), band = 0.5 + 0.3 * Math.sin(n.y * 14) + 0.2 * Math.sin(n.y * 31 + 1); _t.copy(lo).lerp(hi, band).multiplyScalar(lit * 0.6 + 0.012); c.setXYZ(i, _t.r, _t.g, _t.b); }
  const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ vertexColors: true })); m.position.set(-300, 250, -250); return m;
}

// the stars behind a room: a third of them gathered into coloured clouds ([x, y, z of its middle, r, g, b])
function starField(rd, count, clouds, size = 1.4) {
  const sp = [], sc = [], dir = new THREE.Vector3();
  for (let i = 0; i < count; i++) {
    const u = rd() * 2 - 1, a = rd() * 6.283, c = Math.sqrt(1 - u * u), cloud = i % 3 === 0 && clouds[(i / 3) % clouds.length], b = 0.2 + rd() * rd() * 0.9;
    if (cloud) { const f = rd() * 0.75; dir.set(cloud[0] + c * Math.cos(a) * f, cloud[1] + c * Math.sin(a) * f, cloud[2] + u * f).normalize().multiplyScalar(520); sp.push(dir.x, dir.y, dir.z); sc.push((b + 0.15) * cloud[3], (b + 0.15) * cloud[4], (b + 0.15) * cloud[5]); }
    else { const [sr, sg_, sb] = SPECTRA[Math.floor(rd() * SPECTRA.length)]; sp.push(c * Math.cos(a) * 520, c * Math.sin(a) * 520, u * 520); sc.push(b * sr, b * sg_, b * sb); }
  }
  const sg = new THREE.BufferGeometry(); sg.setAttribute('position', new THREE.Float32BufferAttribute(sp, 3)); sg.setAttribute('color', new THREE.Float32BufferAttribute(sc, 3));
  return new THREE.Points(sg, new THREE.PointsMaterial({ size, vertexColors: true, sizeAttenuation: false, depthWrite: false }));
}

/* outside the glass: the station's decks crossing behind the room, and space */
function outside() {
  const g = new THREE.Group(), rd = mulberry(77), hull = new THREE.MeshBasicMaterial({ color: 0x0d0b0c }), decks = [], winPos = [], winCol = [], k66 = SPHERE_R / 66;
  // the decks are lit in districts: some stretches amber, most the cold working white
  const window_ = x => { const warm = rd() < (Math.sin(x / (34 * k66)) > 0.35 ? 0.72 : 0.08), f = 0.5 + rd() * 0.9; winCol.push((warm ? 1.35 : 0.8) * f, (warm ? 0.62 : 0.9) * f, (warm ? 0.22 : 1.1) * f); };
  for (const sx of [-1, 1]) for (let k = 0; k < 3; k++) {
    const y = [-7, 2, 11][k] * k66, d = 12 + k * 3, x0 = (84 + k * 6) * k66, x1 = 300 * k66;
    decks.push(new THREE.BoxGeometry(x1 - x0, 5 + k, d).translate(sx * (x0 + x1) / 2, y, 0));
    for (let i = 0; i < 260; i++) { const x = x0 + rd() * (x1 - x0); winPos.push(sx * x, y + (rd() - 0.5) * (4 + k), (rd() < 0.5 ? -1 : 1) * (d / 2 + 0.1)); window_(x); }
  }
  // and the decks that cross behind the gates: the band of lit windows on the horizon, seen through the lattice
  for (const sz of [-1, 1]) for (let k = 0; k < 3; k++) {
    const y = [-8, 1, 10][k] * k66, z = sz * (98 + k * 7) * k66;
    decks.push(new THREE.BoxGeometry(620 * k66, 5 + k, 8).translate(0, y, z));
    for (let i = 0; i < 520; i++) { const x = (rd() - 0.5) * 600 * k66; winPos.push(x, y + (rd() - 0.5) * (4 + k), z - sz * 4.1); window_(x + sz * 40); }
  }
  g.add(new THREE.Mesh(mergeGeometries(decks), hull));
  const wg = new THREE.BufferGeometry(); wg.setAttribute('position', new THREE.Float32BufferAttribute(winPos, 3)); wg.setAttribute('color', new THREE.Float32BufferAttribute(winCol, 3));
  g.add(new THREE.Points(wg, new THREE.PointsMaterial({ size: 0.8 * k66, vertexColors: true, sizeAttenuation: true, depthWrite: false })));
  g.add(starField(rd, 1600, CLOUDS));
  g.add(planet());
  return g;
}

/* The Hull has no glass and no decks round it: open space. A low amber sun off the port side (the room's key light comes from there: render.js SUN_HULL), a cold
   ringless ice world filling the sky under the keel, its lit limb toward that sun, and a field of stars gathered into warm clouds. All of it baked: nothing moves */
export const HULL_SUN = new THREE.Vector3(-70, 30, 34).normalize();
const HULL_CLOUDS = [[-0.6, 0.5, 0.5, 1.5, 0.6, 0.5], [0.7, 0.45, -0.4, 1.2, 0.5, 0.9], [0.1, 0.8, -0.6, 1.4, 0.9, 0.45], [-0.5, 0.2, -0.8, 0.6, 0.9, 1.3]];
function openSpace() {
  const g = new THREE.Group(), rd = mulberry(91); g.add(starField(rd, 2400, HULL_CLOUDS, 1.6));
  const geo = new THREE.SphereGeometry(520, 64, 40), p = geo.attributes.position, c = colorAttr(geo), n = new THREE.Vector3(), lo = new THREE.Color(0x0f3a44), hi = new THREE.Color(0x7fd6cf), storm = new THREE.Color(0xe9f6ee);
  for (let i = 0; i < p.count; i++) { n.fromBufferAttribute(p, i).normalize(); const lit = Math.pow(Math.max(0, n.dot(HULL_SUN) * 0.75 + 0.42), 1.3), band = 0.5 + 0.28 * Math.sin(n.z * 17 + Math.sin(n.x * 5) * 1.3) + 0.2 * Math.sin(n.z * 41 + n.x * 6); _t.copy(lo).lerp(hi, band); if (band > 0.86) _t.lerp(storm, 0.5); _t.multiplyScalar(lit * 0.55 + 0.01); c.setXYZ(i, _t.r, _t.g, _t.b); }
  const world = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ vertexColors: true })); world.position.set(110, -700, -60); g.add(world);
  const halo = canvasTex(256, 256, (x, S) => { const gr = x.createRadialGradient(S / 2, S / 2, 4, S / 2, S / 2, S / 2); gr.addColorStop(0, 'rgba(255,236,200,1)'); gr.addColorStop(0.12, 'rgba(255,190,110,0.55)'); gr.addColorStop(0.4, 'rgba(255,130,60,0.12)'); gr.addColorStop(1, 'rgba(255,110,40,0)'); x.fillStyle = gr; x.fillRect(0, 0, S, S); });
  const glow = new THREE.Mesh(new THREE.PlaneGeometry(330, 330), new THREE.MeshBasicMaterial({ map: halo, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false })); glow.position.copy(HULL_SUN).multiplyScalar(600); glow.lookAt(0, 0, 0); g.add(glow);
  const disc = new THREE.Mesh(new THREE.CircleGeometry(15, 40), new THREE.MeshBasicMaterial({ color: new THREE.Color(3.2, 2.5, 1.5) })); disc.position.copy(HULL_SUN).multiplyScalar(598); disc.lookAt(0, 0, 0); g.add(disc);
  return g;
}
// where the Hull's room ends: no lattice, a buoy at every point of a coarse geodesic on the wall, lit in the colour of its end of the room
function buoys() {
  const pos = new THREE.IcosahedronGeometry(SPHERE_R + 0.5, 4).attributes.position, seen = new Set(), pts = [], v = new THREE.Vector3(), half = H;
  for (let i = 0; i < pos.count; i++) { v.fromBufferAttribute(pos, i); if (Math.abs(v.z) > H - 1) continue; const k = `${Math.round(v.x)},${Math.round(v.y)},${Math.round(v.z)}`; if (seen.has(k)) continue; seen.add(k); pts.push({ p: v.clone() }); }
  const m = dots(pts, new THREE.OctahedronGeometry(0.5), 0xffffff);
  const tint = (c0, c1) => { pts.forEach(({ p }, i) => m.setColorAt(i, tintAt(_t, p.z, half, c0, c1, 0.9).multiplyScalar(1.5 + 0.9 * Math.abs(p.z) / half))); m.instanceColor.needsUpdate = true; };
  return { mesh: m, tint };
}

/* a star's face: dark panel, and the broken neon triangle that is what you steer by across the room */
const STAR_FACE_UV = [[0.5, 0.92], [0.04, 0.08], [0.96, 0.08]];
function faceTextures() {
  const S = 512, pts = STAR_FACE_UV.map(([u, v]) => [u * S, (1 - v) * S]), cx = S / 2, cy = (pts[0][1] + pts[1][1] + pts[2][1]) / 3;
  const inset = k => pts.map(([x, y]) => [cx + (x - cx) * k, cy + (y - cy) * k]);
  const path = (g, tri, rr) => { g.beginPath(); const m = (a, b) => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], st = m(tri[0], tri[1]); g.moveTo(...st); g.arcTo(...tri[1], ...tri[2], rr); g.arcTo(...tri[2], ...tri[0], rr); g.arcTo(...tri[0], ...tri[1], rr); g.lineTo(...st); };
  const neon = (g, col) => { g.strokeStyle = col; g.lineCap = 'round'; g.lineWidth = 15; g.setLineDash([S * 0.62, S * 0.035, S * 0.12, S * 0.035]); path(g, inset(0.66), 26); g.stroke(); g.setLineDash([]); };
  const map = canvasTex(S, S, g => { g.fillStyle = '#26323d'; g.fillRect(0, 0, S, S); g.strokeStyle = '#3d4b58'; g.lineWidth = 3; path(g, inset(0.9), 8); g.stroke(); g.strokeStyle = '#141b21'; g.lineWidth = 5; path(g, inset(0.82), 14); g.stroke(); neon(g, '#dff2ff'); });
  const glow = canvasTex(S, S, g => { g.fillStyle = '#000'; g.fillRect(0, 0, S, S); neon(g, '#ffffff'); });
  return [map, glow];
}
export function starGeometry() {
  const geo = new THREE.OctahedronGeometry(1, 0), n = geo.attributes.position.count, uv = new Float32Array(n * 2);
  for (let i = 0; i < n; i += 3) for (let k = 0; k < 3; k++) { uv[(i + k) * 2] = STAR_FACE_UV[k][0]; uv[(i + k) * 2 + 1] = STAR_FACE_UV[k][1]; }
  geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); return geo;
}
export const STAR_NEON = new THREE.Color(0.86, 1.14, 1.34);
export function starMaterial() {
  const [map, glow] = faceTextures();
  return new THREE.MeshStandardMaterial({ map, emissiveMap: glow, emissive: STAR_NEON.clone(), emissiveIntensity: 1, roughness: 0.42, metalness: 0.45, color: 0xd6e2ec });
}

/* training targets: a dark orb with red seams; a hit lights it up electric blue */
export const orbDarkMaps = () => {
  const seams = (g, S, col, w) => { g.strokeStyle = col; g.lineWidth = w; const rd = mulberry(13); for (let i = 0; i < 46; i++) { let x = rd() * S, y = rd() * S / 2; const hops = 3 + Math.floor(rd() * 4); g.beginPath(); g.moveTo(x, y); for (let k = 0; k < hops; k++) { x += (rd() - 0.5) * 120; y += (rd() - 0.5) * 70; g.lineTo(x, y); } g.stroke(); } };
  const map = canvasTex(1024, 512, (g, S, Hh) => { g.fillStyle = '#0a0d11'; g.fillRect(0, 0, S, Hh); g.strokeStyle = '#2b3640'; g.lineWidth = 4; for (let i = 1; i < 8; i++) { g.beginPath(); g.moveTo(i * S / 8, 0); g.lineTo(i * S / 8, Hh); g.stroke(); } for (let j = 1; j < 4; j++) { g.beginPath(); g.moveTo(0, j * Hh / 4); g.lineTo(S, j * Hh / 4); g.stroke(); } });
  const glow = canvasTex(1024, 512, (g, S, Hh) => { g.fillStyle = '#000'; g.fillRect(0, 0, S, Hh); seams(g, S, '#ff3b1e', 5); });
  return [map, glow];
};
export const orbLitMap = () => canvasTex(1024, 512, (g, S, Hh) => { const rd = mulberry(31); g.fillStyle = '#123f8c'; g.fillRect(0, 0, S, Hh); for (let i = 0; i < 900; i++) { const v = rd(); g.fillStyle = v > 0.7 ? '#ffffff' : v > 0.35 ? '#9fe6ff' : '#3a8dff'; g.save(); g.translate(rd() * S, rd() * Hh); g.rotate(rd() * 3.14); g.fillRect(0, 0, 8 + rd() * 44, 3 + rd() * 8); g.restore(); } });

// open: the Hull's room, with no glass, lattice or ribs (buoys mark the wall) and open space behind it
export function buildSphereRoom(scene, open = false) {
  const group = new THREE.Group(); group.visible = false; scene.add(group);
  const lat = open ? buoys() : lattice(), rb = open ? null : ribs(); group.add(lat.mesh, open ? openSpace() : outside()); if (rb) group.add(rb.group);
  // faint glass dome sheen inside The Sphere (Fresnel grazing reflection only, visible when Graphic material upgrade is ON)
  let domeSheen = null;
  if (!open) {
    const sheenMat = new THREE.ShaderMaterial({ side: THREE.BackSide, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      uniforms: { uC0: { value: new THREE.Color(0x4f9fd8) }, uC1: { value: new THREE.Color(0xc8431f) } },
      vertexShader: 'varying vec3 vN, vV, vP; void main(){ vP = position; vec4 mv = modelViewMatrix * vec4(position, 1.0); vN = normalize(normalMatrix * normal); vV = normalize(-mv.xyz); gl_Position = projectionMatrix * mv; }',
      fragmentShader: `uniform vec3 uC0, uC1; varying vec3 vN, vV, vP; void main(){ float f = pow(1.0 - abs(dot(normalize(vN), normalize(vV))), 2.6); vec3 tint = mix(vec3(0.75, 0.88, 1.0), vP.z > 0.0 ? uC0 : uC1, 0.35 * smoothstep(0.0, ${(H * 0.9).toFixed(1)}, abs(vP.z))); float a = f * 0.14; if (a < 0.002) discard; gl_FragColor = vec4(tint, a); }` });
    domeSheen = new THREE.Mesh(new THREE.SphereGeometry(SPHERE_R + 0.15, 32, 20), sheenMat); domeSheen.visible = false; domeSheen.renderOrder = 2; group.add(domeSheen);
  }
  const gates = [hub(GATE_Z[0], 0x4f9fd8), hub(GATE_Z[1], 0xc8431f)]; for (const g of gates) group.add(g.group);
  const setTint = (c0, c1) => { lat.tint(c0, c1); if (rb) rb.tint(c0, c1); gates[0].tint(c0); gates[1].tint(c1); if (domeSheen) { domeSheen.material.uniforms.uC0.value.copy(c0); domeSheen.material.uniforms.uC1.value.copy(c1); } }; setTint(lightOf(0x4f9fd8), lightOf(0xc8431f));
  const setMatUp = on => { if (domeSheen) domeSheen.visible = !!on; for (const g of gates) if (g.shaft) g.shaft.visible = !!on; };
  // a cluster of loose beads hanging in the air in training
  const beads = new THREE.InstancedMesh(new THREE.SphereGeometry(0.11, 10, 8), new THREE.MeshStandardMaterial({ color: 0xbcd4e4, roughness: 0.12, metalness: 0.95 }), 22); beads.frustumCulled = false; beads.visible = false; group.add(beads);
  const rd = mulberry(5), seeds = Array.from({ length: 22 }, () => [(rd() - 0.5) * 7, (rd() - 0.5) * 5, (rd() - 0.5) * 5, rd() * 6.28]), at = new THREE.Vector3();
  const setBeads = c => { beads.visible = !!c; if (c) at.copy(c); };
  const update = t => { if (!beads.visible) return; seeds.forEach(([x, y, z, ph], i) => { _m.makeTranslation(at.x + x + Math.sin(t * 0.13 + ph) * 0.5, at.y + y + Math.cos(t * 0.11 + ph) * 0.5, at.z + z + Math.sin(t * 0.09 + ph * 2) * 0.4); beads.setMatrixAt(i, _m); }); beads.instanceMatrix.needsUpdate = true; };
  return { group, gates, setBeads, update, setTint, setMatUp };
}
