/* The giants as figures (src/sim/giants.js has what they do). Our own design, built from boxes and a few cylinders: a pale, hunched body a little wrong in every proportion — the head too small
   on a neck too long, the shoulders too high, the arms long enough to hang past the knees and ending in long fingers. No nose, no ears: a fixed, too-wide smile and two eyes set unevenly,
   whose pupils come round slowly to whoever is looking. At the back of the neck a raw, flushed patch, the one place a blade counts: plain to see from behind, invisible from in front.
   Each figure is drawn the size of the 15 m giant and scaled. Everything here only reads the giant: where it stands and faces (yaw), where its head looks (look), its walk (phase), its act and its hands */
import * as THREE from 'three';
import { GIANT, V3, clamp } from '../sim/constants.js';

const SKIN = new THREE.MeshLambertMaterial({ color: 0xd8d1c3 }), SHADE = new THREE.MeshLambertMaterial({ color: 0xaea493 }), DARK = new THREE.MeshLambertMaterial({ color: 0x1b1214 });
const PUPIL = new THREE.MeshBasicMaterial({ color: 0xe9e4d4 }), NAPE = new THREE.MeshLambertMaterial({ color: 0xc49a8c, emissive: 0x2a0d0a });
const BOX = new THREE.BoxGeometry(1, 1, 1), BALL = new THREE.SphereGeometry(1, 10, 8), TORSO = new THREE.CylinderGeometry(2.55, 1.45, 3.8, 7, 1); TORSO.scale(1, 1, 0.62);
const _a = V3(), _b = V3(), _m = V3(), _d = V3(), _up = V3(0, 1, 0), _q = new THREE.Quaternion(), _cam = V3();
const mesh = (geo, mat, parent, x = 0, y = 0, z = 0, sx = 1, sy = 1, sz = 1) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.scale.set(sx, sy, sz); parent.add(m); return m; };
// a box from local point a to b, `w` thick (deep: d), in the parent's frame
function limb(m, a, b, w, d = w) { _d.subVectors(b, a); const len = _d.length() || 1e-3; m.position.addVectors(a, b).multiplyScalar(0.5); m.quaternion.setFromUnitVectors(_up, _d.divideScalar(len)); m.scale.set(w, len, d); }
// two bones of lengths l1, l2 from a to c, the joint pushed toward `bend` (a direction): the joint, into out
function joint(a, c, l1, l2, bend, out) { _d.subVectors(c, a); const d = Math.min(_d.length(), l1 + l2 - 1e-3), u = (d * d + l1 * l1 - l2 * l2) / (2 * d), h = Math.sqrt(Math.max(0, l1 * l1 - u * u)); _d.normalize();
  _m.copy(bend).addScaledVector(_d, -bend.dot(_d)); if (_m.lengthSq() < 1e-6) _m.set(0, 0, 1); _m.normalize(); return out.copy(a).addScaledVector(_d, u).addScaledVector(_m, h); }

function figure() {
  const root = new THREE.Group(), body = new THREE.Group(); root.add(body);
  const F = { root, body, legs: [], arms: [], fall: 0 };
  F.pelvis = mesh(BOX, SHADE, body, 0, 8.5, 0, 3.1, 1.5, 2.0);
  F.torso = mesh(TORSO, SKIN, body, 0, 10.6, 0.15); F.torso.rotation.x = 0.28; // hunched forward
  F.neck = mesh(BOX, SHADE, body, 0, 12.75, 0.35, 0.7, 1.4, 0.7); F.neck.rotation.x = 0.35;
  // the head: its own pivot at the top of the neck, turned by the look
  const head = new THREE.Group(); head.position.set(0, 13.25, 0.5); head.rotation.order = 'YXZ'; body.add(head); F.head = head;
  mesh(BOX, SKIN, head, 0, 0.85, 0, 1.55, 1.85, 1.7);
  mesh(BOX, SKIN, head, 0, 1.7, -0.1, 1.35, 0.35, 1.45); // the crown, a little flat
  // the smile: too wide, fixed, its corners turned up a little too far
  mesh(BOX, DARK, head, 0, 0.42, 0.86, 1.25, 0.09, 0.05); for (const s of [-1, 1]) { const c = mesh(BOX, DARK, head, s * 0.7, 0.52, 0.84, 0.32, 0.08, 0.05); c.rotation.z = s * 0.55; }
  // the eyes: set unevenly, dark pits with pale pupils that turn
  F.eyes = [[-0.38, 1.18], [0.4, 1.08]].map(([x, y]) => { mesh(BALL, DARK, head, x, y, 0.8, 0.2, 0.2, 0.1); const p = mesh(BALL, PUPIL, head, x, y, 0.87, 0.06, 0.06, 0.04); p.userData.at = [x, y]; return p; });
  // the nape: at the back of the neck, under the head, where the rules put the weak spot (GIANT.weakUp, behind the look)
  mesh(BOX, SKIN, head, 0, -0.5, -1.1, 1.25, 1.2, 1.45); // the hump of the back of the neck, turning with the head
  F.nape = mesh(BOX, NAPE, head, 0, GIANT.weakUp - 13.25, -0.5 - (GIANT.torso[2] - GIANT.weak[2]) / 2 - 0.1, 0.95, 0.55, 0.12);
  for (let j = 0; j < 2; j++) { F.legs.push({ thigh: mesh(BOX, SHADE, body), shin: mesh(BOX, SHADE, body), foot: mesh(BOX, SHADE, body) });
    F.arms.push({ up: mesh(BOX, SKIN, body), fore: mesh(BOX, SKIN, body), hand: mesh(BOX, SKIN, body), fingers: [0, 1, 2, 3].map(() => mesh(BOX, SKIN, body)) }); }
  return F;
}

// the figures of a world's giants, in `room`
export function makeFigures(giants, room) { return giants.map(g => { const F = figure(); F.g = g; room.add(F.root); return F; }); }
export function dropFigures(figs) { for (const F of figs || []) F.root.parent && F.root.parent.remove(F.root); }

const S = j => j ? -1 : 1; // a side's x in the figure: the rules' right hand (1) is the figure's -x
const _sh = V3(), _el = V3(), _hd = V3(), _hip = V3(), _knee = V3(), _foot = V3(), _bend = V3(), _f1 = V3(), _f2 = V3(), _inv = new THREE.Matrix4();
// every frame: place and pose each figure. cam: the camera; me: the soldier it is ours to be looked at as (or null); time: the world's; far: no figure drawn further than this
export function poseFigures(figs, world, cam, me, dt, far = Infinity) {
  cam.getWorldPosition(_cam);
  for (const F of figs || []) { const g = F.g, k = g.sc;
    const vis = Math.hypot(g.pos.x - _cam.x, g.pos.z - _cam.z) < far + g.h; F.root.visible = vis; if (!vis) continue;
    F.root.position.copy(g.pos); F.root.rotation.y = Math.PI / 2 - g.yaw; F.root.scale.setScalar(k);
    // falling: tipped forward over its feet, faster and faster, and up again when it stands
    F.fall = g.down ? Math.min(1, F.fall + dt / 1.3) : Math.max(0, F.fall - dt / 2.5); F.body.rotation.x = (g.down ? F.fall * F.fall : F.fall) * Math.PI / 2 * 0.98;
    // the walk: a stride a step, the body sinking and rolling over each foot
    const u = g.phase % 2, sw = Math.sin(Math.PI * u), a = g.act, stride = GIANT.stride * GIANT.height * 0.5, at = a ? (world.time - a.t0) / a.T : 0;
    F.body.position.y = -0.35 * Math.abs(sw); F.body.rotation.z = 0.05 * sw;
    F.torso.rotation.x = 0.28 + (a && a.kind === 'swipe' ? 0.25 * Math.sin(Math.PI * clamp(at, 0, 1)) : 0) + (a && a.kind === 'hold' ? -0.15 : 0);
    for (let j = 0; j < 2; j++) { const L = F.legs[j], s = S(j), ph = Math.cos(Math.PI * u) * (j ? -1 : 1), lift = Math.max(0, Math.sin(Math.PI * u) * (j ? 1 : -1));
      _hip.set(s * 0.95, 8.1, 0); let fy = lift * 1.1, fz = ph * stride;
      if (a && a.kind === 'stomp' && a.arm === j) { const up = Math.sin(Math.PI / 2 * clamp(at, 0, 1)) * (at < 1 ? 1 : 0); fy = up * 3.2; fz = 1.6 * up; }
      _foot.set(s * 1.15, 0.45 + fy, fz); joint(_hip, _foot, 4.1, 4.1, _bend.set(0, 0, 1), _knee);
      limb(L.thigh, _hip, _knee, 1.15, 1.25); limb(L.shin, _knee, _foot, 0.95, 1.0); L.foot.position.set(_foot.x, _foot.y - 0.2, _foot.z + 0.55); L.foot.scale.set(1.1, 0.5, 2.1); L.foot.quaternion.identity(); }
    // the arms: from the shoulder to where the rules have the hand, the elbow out and back; the fingers spread in a swipe and close round what it holds
    F.root.updateMatrixWorld(true); _inv.copy(F.body.matrixWorld).invert();
    for (let j = 0; j < 2; j++) { const A = F.arms[j], s = S(j), hand = g.arms[j].hand, lame = g.arms[j].off > world.time;
      _sh.set(s * 2.35, 12.05, 0.35); _hd.copy(hand).applyMatrix4(_inv); if (F.fall > 0.01 || g.down) _hd.set(s * 2.9, 12.05 - 0.93 * GIANT.reach * GIANT.height, 1.2);
      const half = GIANT.reach * GIANT.height * 0.5 * 1.02; joint(_sh, _hd, half, half, _bend.set(s * 0.8, -0.2, -0.6), _el);
      limb(A.up, _sh, _el, 0.62); limb(A.fore, _el, _hd, 0.5); A.hand.position.copy(_hd); A.hand.quaternion.copy(A.fore.quaternion); A.hand.scale.set(0.95, 1.25, 0.45);
      const mine = a && a.arm === j, curl = mine && (a.kind === 'grab' && at > 0.6 || a.kind === 'hold') ? 1.3 : mine && a.kind === 'swipe' ? -0.25 : lame ? 0.2 : 0.45;
      _f1.set(0, 1, 0).applyQuaternion(A.fore.quaternion); _f2.set(1, 0, 0).applyQuaternion(A.fore.quaternion);
      A.fingers.forEach((f, n) => { const off = (n - 1.5) * 0.24; _a.copy(_hd).addScaledVector(_f1, 0.55).addScaledVector(_f2, off); _q.setFromAxisAngle(_f2, curl * (1 + n * 0.08)); _b.copy(_f1).applyQuaternion(_q);
        _m.copy(_a).addScaledVector(_b, 1.25); limb(f, _a, _m, 0.17); });
      A.fore.material = lame ? SHADE : SKIN; }
    // the head turns with the look (the rules'), and tips toward what it hunts; the pupils come round slowly to the camera
    const t = g.target >= 0 ? world.soldiers[g.target] : null, rel = Math.atan2(Math.sin(g.look - g.yaw), Math.cos(g.look - g.yaw));
    let pitch = 0; if (t && !g.down) { const hy = g.pos.y + 14 * k, dh = Math.hypot(t.pos.x - g.pos.x, t.pos.z - g.pos.z); pitch = clamp(-Math.atan2(t.pos.y - hy, Math.max(1, dh)), -0.6, 0.8); }
    F.head.rotation.y += (-rel - F.head.rotation.y) * Math.min(1, dt * 8); F.head.rotation.x += (pitch - F.head.rotation.x) * Math.min(1, dt * 3);
    F.head.updateMatrixWorld(true); _inv.copy(F.head.matrixWorld).invert(); _a.copy(_cam).applyMatrix4(_inv);
    for (const p of F.eyes) { const [x, y] = p.userData.at; _b.set(_a.x - x, _a.y - y, _a.z - 0.8); const n = _b.length() || 1, tx = x + clamp(_b.x / n, -0.6, 0.6) * 0.1, ty = y + clamp(_b.y / n, -0.6, 0.6) * 0.08;
      p.position.x += (tx - p.position.x) * Math.min(1, dt * 0.8); p.position.y += (ty - p.position.y) * Math.min(1, dt * 0.8); }
    F.nape.visible = !g.down;
  }
}
// how near the nearest standing giant is to p, 0 (far) to 1 (on you), and that giant
export function nearestGiant(world, p) { let best = null, bd = Infinity; for (const g of world.giants || []) { if (g.down) continue; const d = Math.hypot(g.pos.x - p.x, g.pos.z - p.z) - g.h * 0.3; if (d < bd) { bd = d; best = g; } }
  return { g: best, near: best ? clamp(1 - (bd - 6) / 55, 0, 1) : 0 }; }
