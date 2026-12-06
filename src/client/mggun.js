// The Hull's machine gun, drawn: a drum on the deck, a yoke that turns with the gunner, and in it a twin-barrel gun behind a split shield, with an ammunition crate beside it.
// Built from code once a battle, a group a gun. Empty, it rests level; manned, it points where its gunner aims; its barrels glow with its heat.
import * as THREE from 'three';
import { MG } from '../sim/index.js';
import { tracerSpan } from './mgview.js';

const STEEL = 0x4d555e, DARK = 0x23282e, CRATE = 0x5d6b3c, HOT = new THREE.Color(3.2, 0.9, 0.15), MG_BEAM = new THREE.Color(1.9, 0.42, 0.16);
const _m = new THREE.Matrix4(), _z = new THREE.Vector3(), _d = new THREE.Vector3(), _h = new THREE.Vector3(), _u = new THREE.Vector3(), _a = new THREE.Vector3(), _b = new THREE.Vector3(), _q = new THREE.Quaternion();
const box = (w, h, d, mat, x, y, z) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat); m.position.set(x, y, z); return m; };
const cyl = (r, len, mat, x, y, z) => { const m = new THREE.Mesh(new THREE.CylinderGeometry(r, r, len, 12), mat); m.rotation.x = Math.PI / 2; m.position.set(x, y, z); return m; };

// one gun: its forward is -z, its up +y, and its head turns at the height the sim fires from (MG.muzzle)
function buildGun() {
  const steel = new THREE.MeshStandardMaterial({ color: STEEL, roughness: 0.5, metalness: 0.7 }), dark = new THREE.MeshStandardMaterial({ color: DARK, roughness: 0.6, metalness: 0.6 });
  const barrelMat = new THREE.MeshStandardMaterial({ color: 0x30353b, roughness: 0.4, metalness: 0.8, emissive: 0x000000 }), crateMat = new THREE.MeshStandardMaterial({ color: CRATE, roughness: 0.8, metalness: 0.2 });
  const lampMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(2.2, 1.5, 0.4) });
  const root = new THREE.Group(), base = new THREE.Group(), yoke = new THREE.Group(), head = new THREE.Group(); root.add(base, yoke, head);
  const drum = new THREE.Mesh(new THREE.CylinderGeometry(1.25, 1.45, 0.3, 20), dark); drum.position.y = 0.15; base.add(drum);
  // the crate: beside the drum, olive with a pale band and a lamp, so the place grenades come from is seen
  base.add(box(1.0, 0.7, 0.7, crateMat, 2.0, 0.35, 0.3), box(1.04, 0.12, 0.74, steel, 2.0, 0.5, 0.3), box(0.16, 0.1, 0.16, lampMat, 2.0, 0.75, 0.3));
  // the yoke: two arms up from the drum's rim to the head's height, and the bar the gun hangs on
  for (const sx of [-1, 1]) yoke.add(box(0.14, MG.muzzle - 0.2, 0.3, steel, sx * 0.95, (MG.muzzle + 0.2) / 2, -0.45));
  yoke.add(box(2.04, 0.14, 0.2, steel, 0, MG.muzzle - 0.3, -0.45));
  // the head: receiver, two barrels with jackets and muzzles, a split shield with the sight line open between its halves, and the grips at the rear
  head.add(box(0.5, 0.34, 1.0, dark, 0, -0.06, -0.75), box(0.3, 0.3, 0.5, steel, 0.4, -0.2, -0.7));
  for (const sx of [-1, 1]) { head.add(cyl(0.075, 2.3, barrelMat, sx * 0.14, -0.06, -2.3), cyl(0.115, 0.9, dark, sx * 0.14, -0.06, -1.6), cyl(0.1, 0.22, barrelMat, sx * 0.14, -0.06, -3.4));
    head.add(box(0.62, 1.0, 0.07, steel, sx * 0.56, -0.2, -1.15), box(0.07, 0.3, 0.07, dark, sx * 0.2, -0.16, -0.16)); }
  head.add(box(0.5, 0.07, 0.07, dark, 0, -0.03, -0.16));
  return { root, base, yoke, head, barrelMat, mats: [steel, dark, barrelMat, crateMat, lampMat] };
}

let built = [], builtFor = null;
function clear(scene) { for (const b of built) { scene.remove(b.root); b.root.traverse(o => { if (o.geometry) o.geometry.dispose(); }); for (const m of b.mats) m.dispose(); } built = []; }
// how far under the eye the gun's line sits for its own gunner: its rear, grips and barrels fill the lower view and the crosshair stays clear
const FP_DROP = 0.4;
/* each frame: a gun for every one the world has (none on any map but the Hull). `own`: the soldier whose eyes the camera is, or null (watching, a free camera):
   his gun's head hangs under the camera and turns with it, so what he sees over is exactly where he looks; everyone else's turns at its place to its gunner's aim */
export function renderGuns(scene, world, camera, own) {
  const guns = world && world.guns ? world.guns : [];
  if (builtFor !== guns) { clear(scene); builtFor = guns; for (const g of guns) { const b = buildGun(); b.root.position.copy(g.pos); b.base.quaternion.setFromUnitVectors(_u.set(0, 1, 0), g.up); scene.add(b.root); built.push(b); } }
  guns.forEach((g, i) => {
    const b = built[i], s = g.by != null ? world.soldiers[g.by] : null, mine = !!s && s === own;
    // the aim along the deck, for the yoke; with nobody on it the gun keeps the heading it was left at, level
    if (s) _d.copy(mine ? camera.getWorldDirection(_z) : s.aim).normalize(); else _d.set(0, 0, -1).applyQuaternion(b.yoke.quaternion);
    _h.copy(_d).addScaledVector(g.up, -_d.dot(g.up)); if (_h.lengthSq() < 1e-6) _h.set(0, 0, -1).applyQuaternion(b.yoke.quaternion); _h.normalize();
    b.yoke.quaternion.setFromRotationMatrix(_m.lookAt(_z.set(0, 0, 0), _h, g.up));
    if (mine) { b.head.quaternion.copy(camera.quaternion); b.head.position.copy(camera.position).addScaledVector(_u.set(0, 1, 0).applyQuaternion(camera.quaternion), -FP_DROP).sub(g.pos); b.yoke.visible = false; }
    else { b.head.quaternion.setFromRotationMatrix(_m.lookAt(_z.set(0, 0, 0), s ? _d : _h, g.up)); b.head.position.copy(g.up).multiplyScalar(MG.muzzle); b.yoke.visible = true; }
    b.barrelMat.emissive.copy(HOT).multiplyScalar(g.heat * g.heat);
  });
}
// the gun's tracer: a faint thread the whole way, and a short hot slug somewhere along it, both gone in a few frames. One colour whoever fired
export function addMgBeam(addBeam, from, to) {
  const len = from.distanceTo(to), [a, e] = tracerSpan(len, Math.random()); _d.subVectors(to, from).normalize();
  addBeam(from, to, MG_BEAM, 0.05, 0.22); addBeam(_a.copy(from).addScaledVector(_d, a), _b.copy(from).addScaledVector(_d, e), MG_BEAM, 0.09, 0.7);
}
export const MG_COLOR = MG_BEAM;
