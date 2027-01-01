// The gorilla (src/sim/gorilla.js) as he is seen and heard, and the banana. It reads the world and changes nothing in it.
// He is a figure of rounded pieces on joints: a trunk that leans, two long arms and two short legs of two pieces each, a head. What he is about (APE) and how he moves (GAIT) give each joint an angle to go to, and every frame it goes some of the way, so one doing runs into the next
import * as THREE from 'three';
import { GORILLA, APE, GAIT } from '../sim/index.js';
import { scene } from './render.js';
import { Audio } from './audio.js';
import { WORDS } from './words.js';

const FUR = 0x24211f, BACK = 0x8d8a86, SKIN = 0x3d332e, FACE = 0x57473d, EYE = 0xffb02e, NEAR = 160, TAU = Math.PI * 2;
let A = null, fruit = null; const _p = new THREE.Vector3(), _q = new THREE.Quaternion(), _e = new THREE.Euler(0, 0, 0, 'YXZ');
const lamb = (color, more) => new THREE.MeshLambertMaterial({ color, ...more });
// a rounded piece: its half sides, its middle
function lump(to, mat, x, y, z, px = 0, py = 0, pz = 0, tilt = 0) { const m = new THREE.Mesh(new THREE.SphereGeometry(1, 14, 10), mat); m.scale.set(x, y, z); m.position.set(px, py, pz); m.rotation.x = tilt; to.add(m); return m; }
const joint = (to, x, y, z) => { const g = new THREE.Group(); g.position.set(x, y, z); to.add(g); return g; };
function make() {
  const fur = lamb(FUR), back = lamb(BACK), skin = lamb(SKIN), face = lamb(FACE), eye = new THREE.MeshBasicMaterial({ color: EYE, toneMapped: false }), white = lamb(0xf1ead8), root = new THREE.Group(), body = joint(root, 0, 2.15, 0);
  lump(body, fur, 1.05, 0.95, 0.85, 0, 0.1, 0); lump(body, fur, 1.2, 1.35, 0.98, 0, 1.25, 0.05); lump(body, back, 1.0, 1.05, 0.5, 0, 1.2, -0.58); lump(body, fur, 1.62, 0.82, 0.92, 0, 2.3, -0.02); // (the hips, the belly, the silver back, the shoulders)
  lump(body, skin, 0.62, 0.48, 0.3, 0.52, 1.95, 0.72); lump(body, skin, 0.62, 0.48, 0.3, -0.52, 1.95, 0.72);
  const head = joint(body, 0, 2.95, 0.35); lump(head, fur, 0.62, 0.78, 0.66, 0, 0.42, 0); lump(head, fur, 0.34, 0.42, 0.5, 0, 1.0, -0.12); lump(head, face, 0.46, 0.5, 0.3, 0, 0.3, 0.46); lump(head, face, 0.42, 0.28, 0.34, 0, 0.02, 0.58); lump(head, fur, 0.55, 0.15, 0.24, 0, 0.64, 0.55, 0.2);
  for (const s of [1, -1]) { lump(head, eye, 0.075, 0.075, 0.06, s * 0.2, 0.48, 0.73); lump(head, skin, 0.1, 0.17, 0.1, s * 0.66, 0.42, 0); lump(head, fur, 0.055, 0.04, 0.05, s * 0.1, 0.2, 0.79); }
  const jaw = joint(head, 0, -0.02, 0.4); lump(jaw, face, 0.38, 0.16, 0.36, 0, -0.16, 0.14); for (const s of [1, -1]) { const t = new THREE.Mesh(new THREE.ConeGeometry(0.05, 0.2, 6), white); t.position.set(s * 0.2, 0.02, 0.42); jaw.add(t); } lump(head, lamb(0x6e1f1f), 0.3, 0.1, 0.2, 0, -0.1, 0.62);
  const arms = [1, -1].map(s => { const up = joint(body, s * 1.5, 2.35, 0); lump(up, fur, 0.56, 0.62, 0.6, 0, -0.05, 0); lump(up, fur, 0.44, 1.0, 0.47, 0, -0.9, 0); const low = joint(up, 0, -1.75, 0); lump(low, fur, 0.48, 1.0, 0.5, 0, -0.75, 0); const hand = joint(low, 0, -1.72, 0); lump(hand, skin, 0.38, 0.34, 0.3, 0, -0.1, 0); for (let k = 0; k < 4; k++) lump(hand, skin, 0.09, 0.26, 0.11, -0.27 + k * 0.18, -0.4, 0.04); lump(hand, skin, 0.1, 0.22, 0.11, -s * 0.36, -0.16, 0.16); return { up, low, hand, s }; });
  const legs = [1, -1].map(s => { const up = joint(root, s * 0.72, 2.1, 0); lump(up, fur, 0.56, 0.78, 0.6, 0, -0.45, 0); const low = joint(up, 0, -1.02, 0); lump(low, fur, 0.4, 0.62, 0.42, 0, -0.42, 0); const foot = joint(low, 0, -0.95, 0); lump(foot, skin, 0.36, 0.15, 0.62, 0, 0.02, 0.24); return { up, low, foot, s }; });
  const shade = new THREE.Mesh(new THREE.CircleGeometry(2.2, 24), new THREE.MeshBasicMaterial({ color: 0, transparent: true, opacity: 0.34, depthWrite: false })); shade.rotation.x = -Math.PI / 2; shade.position.y = 0.06; root.add(shade);
  scene.add(root);
  return { root, body, head, jaw, arms, legs, shade, pos: null, yaw: 0, run: 0, J: {}, open: 0, roars: 0 };
}
// the banana: a bent horn of yellow with brown ends, with a light round it so it is found among the leaves
function makeFruit() {
  const g = new THREE.Group(), yellow = new THREE.MeshLambertMaterial({ color: 0xffd21f, emissive: 0x9a6a00 }), N = 9; for (let k = 0; k < N; k++) { const a = -0.95 + 1.9 * k / (N - 1), w = 0.05 + 0.1 * Math.sqrt(Math.max(0, 1 - (a / 1.12) ** 2)), m = new THREE.Mesh(new THREE.SphereGeometry(1, 10, 8), yellow); m.scale.set(w, 0.13, w); m.position.set(0.5 * Math.cos(a) - 0.4, 0.5 * Math.sin(a), 0); m.rotation.z = a; g.add(m); }
  for (const a of [-1.1, 1.14]) { const m = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.04, 0.12, 6), lamb(0x5a3c14)); m.position.set(0.5 * Math.cos(a) - 0.4, 0.5 * Math.sin(a), 0); m.rotation.z = a; g.add(m); }
  const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d'), r = x.createRadialGradient(32, 32, 2, 32, 32, 32); r.addColorStop(0, 'rgba(255,225,90,.75)'); r.addColorStop(1, 'rgba(255,200,40,0)'); x.fillStyle = r; x.fillRect(0, 0, 64, 64);
  const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(c), transparent: true, depthWrite: false, fog: false })); halo.scale.setScalar(2.6); const root = new THREE.Group(); root.add(g, halo); scene.add(root); return { root, g, halo };
}
// the angles of every joint for what he does now. lean: the trunk forward; a*: each arm forward, out, its elbow; l*: each leg forward, its knee; nod: the head; sink: how far he is down; open: the mouth
function pose(G, t, run, tick) {
  const o = { lean: 0.5, sink: 0, nod: 0.3, open: 0, a: [[-0.75, 0.16, -0.25], [-0.75, 0.16, -0.25]], l: [[-0.35, 0.6], [-0.35, 0.6]] }, two = (f) => [f(0, 1), f(1, -1)], breath = Math.sin(t * 2.2) * 0.04;
  o.lean += breath; const s = Math.sin(run), c = Math.cos(run);
  if (G.gait === GAIT.run || G.gait === GAIT.stand && G.mode === APE.carry) { // (on his knuckles: the arms reach out together and pull, the legs come through after them)
    o.lean = 0.95 + s * 0.16; o.nod = 0.8 - s * 0.1; o.sink = 0.25 - c * 0.2; o.a = two(i => [-1.0 - Math.sin(run + i * 0.5) * 0.85, 0.12, -0.25 - Math.max(0, c) * 0.5]); o.l = two(i => [-0.35 + Math.sin(run + i * 0.45) * 0.8, 0.75 + Math.max(0, -c) * 0.7]); }
  else if (G.gait === GAIT.climb) { const k = Math.sin(t * 9); o.lean = -0.02; o.nod = -0.35; o.a = two((i, d) => [-2.6 - k * d * 0.42, 0.1, -0.35 + k * d * 0.35]); o.l = two((i, d) => [-1.0 + k * d * 0.5, 1.5 - k * d * 0.4]); }
  else if (G.gait === GAIT.leap || G.gait === GAIT.fall) { const k = G.arc ? Math.min(1, (tick - G.arc.t0) / G.arc.n) : 0.6; o.lean = 0.75 - k * 0.5; o.nod = 0.2; o.open = 0.5; o.a = two(() => [-2.5 + k * 0.9, 0.5, -0.3]); o.l = two((i, d) => [0.5 - k * 1.5 + d * 0.15, 0.5 + k * 0.5]); }
  const up = G.held >= 0; if (up) { if (G.gait !== GAIT.climb && G.gait !== GAIT.leap) { o.lean = G.gait === GAIT.run ? 0.14 : 0; o.nod = -0.5; o.sink = 0; if (G.gait === GAIT.run) o.l = two((i, d) => [Math.sin(run * 1.5) * d * 0.75, 0.5]); else o.l = two(() => [0, 0.1]); } const k = G.mode === APE.lift ? Math.min(1, (tick - G.t) / 60 / GORILLA.lift) : 1, sway = G.mode === APE.wind ? 0.35 * Math.sin(t * 7) : 0; o.open = G.mode === APE.carry ? 0.1 : 0.7; o.a = two(() => [-1.2 - k * 1.94 + o.lean + sway, -0.2, -0.05]); }
  else if (G.gait === GAIT.stand) {
    if (G.mode === APE.beat) { const since = (tick - G.t) / 60; if (G.thrown && since < 0.35) { o.lean = 0.7; o.a = two(() => [-1.5, 0, 0]); o.open = 1; } else { const k = t * 17; o.lean = -0.12; o.nod = -0.45; o.open = 0.9; o.l = two((i, d) => [0, 0.12]); o.a = two((i, d) => [-0.55, 0.55, -1.75 - Math.max(0, Math.sin(k) * d) * 0.55]); } }
    else if (G.mode === APE.eat) { o.lean = 0.1; o.nod = 0.15; o.sink = 0.5; o.open = 0.5 + 0.5 * Math.sin(t * 13); o.l = two(() => [-1.2, 1.9]); o.a = [[-1.0, -0.15, -1.75], [-0.3, 0.2, -0.4]]; }
    else if (G.mode === APE.sit) { o.lean = 0.12 + breath; o.nod = 0.1 + Math.sin(t * 0.7) * 0.1; o.sink = 1.15; o.l = two((i, d) => [-1.45, 0.9]); o.a = two(() => [-0.55, 0.15, -0.5]); } }
  const hit = (tick - G.struck) / 60; if (G.struck && hit < 0.45 && !up) { const k = hit / 0.45; o.lean = 0.5; o.open = 1; o.a[0] = [-2.3 + k * 2.6, 0.9 - k * 1.5, -0.1]; }
  return o;
}
const turn = (a, b, k) => { let d = b - a; d -= Math.round(d / TAU) * TAU; return a + d * k; };

// what Use does for him here, as a word (WORDS.gorilla), or null
export function gorillaUseWord(w, s) { const G = w.gorilla, B = G && G.banana, by = B ? B.by : -1; if (!B || s.full || w.tick < B.back) return null; return by < 0 ? s.pos.distanceTo(B.at) < GORILLA.pick ? WORDS.gorilla.take : null : w.pilots[by] && w.pilots[by].soldier === s && Math.hypot(s.pos.x - G.pos.x, s.pos.z - G.pos.z) < GORILLA.give && Math.abs(s.pos.y - G.pos.y) < GORILLA.give ? WORDS.gorilla.give : null; }
// every frame. me: the player whose eye it is
export function gorillaFrame(world, me, eye, now, dt) {
  const G = world && world.gorilla; if (!G) { if (A) { A.root.visible = false; A.pos = null; } if (fruit) fruit.root.visible = false; return; } if (!A) A = make(); A.root.visible = true; const t = now / 1000;
  const held = G.held >= 0 ? world.soldiers[G.held] : null, at = held && held.rpos || held && held.pos; _p.copy(G.pos); if (held && G.mode !== APE.lift) _p.set(at.x - G.dir.x * 0.4, at.y - GORILLA.arms, at.z - G.dir.z * 0.4);
  if (!A.pos || A.pos.distanceToSquared(_p) > 400) { A.pos = _p.clone(); A.yaw = Math.atan2(G.dir.x, G.dir.z); } const k = held && G.mode !== APE.lift ? 1 : 1 - Math.exp(-dt * 22), x = A.pos.x, z = A.pos.z; A.pos.lerp(_p, k); const went = Math.hypot(A.pos.x - x, A.pos.z - z), was = A.run; A.run += Math.min(went, 2) * 0.62;
  const d = A.pos.distanceTo(eye); if (G.gait === GAIT.run && Math.floor(A.run / TAU * 2) !== Math.floor(was / TAU * 2) && d < 80) Audio.bump(0.9 * (1 - d / 80) ** 1.5);
  A.yaw = turn(A.yaw, Math.atan2(G.dir.x, G.dir.z), 1 - Math.exp(-dt * 9)); A.root.position.copy(A.pos); A.root.rotation.y = A.yaw;
  const o = pose(G, t, A.run, world.tick), J = A.J, e = 1 - Math.exp(-dt * (G.gait === GAIT.run ? 24 : 13)), to = (n, v) => J[n] = J[n] === undefined ? v : J[n] + (v - J[n]) * e;
  const sink = to('sink', o.sink), lean = to('lean', o.lean); A.body.position.y = 2.15 - sink; A.body.rotation.x = lean; A.head.rotation.x = to('nod', o.nod) - lean * 0.9; A.head.rotation.y = to('look', me && d < 40 && G.mode === APE.sit ? Math.max(-1, Math.min(1, turn(0, Math.atan2(me.pos.x - A.pos.x, me.pos.z - A.pos.z) - A.yaw, 1))) : 0); A.jaw.rotation.x = to('open', o.open) * 0.6;
  A.arms.forEach((a, i) => { a.up.rotation.set(to('ax' + i, o.a[i][0]) - lean * 0.35, 0, a.s * to('ay' + i, o.a[i][1])); a.low.rotation.x = to('ae' + i, o.a[i][2]); a.hand.rotation.x = -0.1; });
  A.legs.forEach((l, i) => { l.up.position.y = 2.1 - sink; l.up.rotation.x = to('lx' + i, o.l[i][0]); l.low.rotation.x = to('lk' + i, o.l[i][1]); l.foot.rotation.x = -l.up.rotation.x - l.low.rotation.x; });
  A.shade.visible = G.gait === GAIT.stand || G.gait === GAIT.run;
  if (G.mode === APE.beat && G.gait === GAIT.stand && d < 120 && Math.floor(t * 17 / Math.PI) !== A.beats) { A.beats = Math.floor(t * 17 / Math.PI); Audio.thud(0.8 * (1 - d / 120)); }
  const B = G.banana; if (!fruit) fruit = makeFruit(); fruit.root.visible = !!B && (B.by >= 0 || world.tick >= B.back);
  if (fruit.root.visible) { const s = B.by >= 0 && world.pilots[B.by] ? world.pilots[B.by].soldier : null, mine = !!s && s === me; if (s) { const q = s.rpos || s.pos; if (mine) { _e.setFromQuaternion(s.q); fruit.root.position.copy(q).add(_p.set(0, 0.35, 0)).addScaledVector(s.aim, 0.9).add(_p.set(-s.aim.z, 0, s.aim.x).multiplyScalar(-0.45)); } else fruit.root.position.copy(q).add(_p.set(0, 1.25, 0)); } else fruit.root.position.copy(B.at).add(_p.set(0, Math.sin(t * 2) * 0.08, 0)); fruit.g.rotation.y = s ? 0.6 : t * 1.4; fruit.root.scale.setScalar(mine ? 0.42 : s ? 0.8 : 1.5); fruit.halo.visible = !s && fruit.root.position.distanceTo(eye) > 12; // (near, the fruit itself is what is seen)
  }
}
// what the rules say of him, as loud as it is near. mine: the player's own soldier's id. Back: a word to show him, or null
export function gorillaEvent(e, eye, mine) {
  const d = Math.hypot(e.pos[0] - eye.x, e.pos[1] - eye.y, e.pos[2] - eye.z), near = Math.max(0, 1 - d / NEAR), W = WORDS.gorilla, me = e.id === mine;
  if (e.what === 'land' || e.what === 'smash') Audio.slam(0.8 * near ** 1.5); else if (e.what === 'leap') { if (d < 60) Audio.roar(0.35 * near, 0.5); } else if (['come', 'woke', 'after', 'grab', 'throw', 'friend', 'gave', 'down'].includes(e.what)) Audio.roar(Math.max(near, me ? 0.5 : 0), e.what === 'friend' ? 0.7 : 1.4);
  if (e.what === 'throw' && me) Audio.whoosh(1); if (e.what === 'landed' && me) Audio.slam(0.8);
  return e.what === 'come' || e.what === 'home' ? W[e.what] : me && typeof W[e.what] === 'string' ? W[e.what] : null;
}
