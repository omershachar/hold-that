// A ping: he picks a place on the phone and is shown the way to it, with the sign the orders have for "to the gate" (the arm, and a gold line in moving pieces: signfx.js; its colour is under 1 here, for by day the brighter one is white), until he is there. Nothing takes him: he goes. It is the page's alone, no command and nothing in the world.
// (Settings' Signs, off by default, does not hide it: he asked for this one, and only for as long as it leads him)
import * as THREE from 'three';
import { scene, addSign } from './render.js';
import { pingPlaces, nearDoor, makeGround, makeField, routeTo, dashes, bend } from './pingway.js';

const MOST = 64, AGAIN = 0.25, MOVED = 6, SLICE = 3; // AGAIN: seconds between two looks at the way; MOVED: metres the car goes before it is asked for again; SLICE: ms of a picture the search may have
let T = null, G = null, glow = null, core = null; const _m = new THREE.Matrix4(), _w = new THREE.Matrix4(), _d = new THREE.Vector3(), _c = new THREE.Vector3(), _s = new THREE.Vector3(), _h = new THREE.Vector3(), _r = new THREE.Vector3();
export const pinged = () => T && T.place.id;
export function pingStop() { T = null; if (glow) glow.visible = core.visible = false; }
// the same place again takes it away
export function pingTo(world, me, id) {
  if (pinged() === id) { pingStop(); return false; } const place = pingPlaces(world).find(p => p.id === id); pingStop(); if (!place || !me || place.there(me)) return false;
  if (!G || G.stars !== world.stars) G = Object.assign(makeGround(world), { stars: world.stars });
  T = { world, place, field: null, next: makeField(G, place.at), path: null, t: 0 }; addSign(me, 'gate', { gate: nearDoor(place.sign || place.at, me.pos), own: true }); return true;
}
function build() { const mesh = (color, opacity) => { const m = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshBasicMaterial({ color, transparent: true, opacity, depthWrite: false, fog: false, toneMapped: false }), MOST); m.frustumCulled = false; m.renderOrder = 6; scene.add(m); return m; }; glow = mesh(new THREE.Color(1, 0.6, 0.05), 0.95); core = mesh(new THREE.Color(1, 0.86, 0.4), 1); core.renderOrder = 7; }
// every frame: where to put the marker, { pos, id }, or null
export function pingFrame(world, me, camera, now, dt) {
  if (!T) return null; if (world !== T.world || !me || T.place.there(me)) { pingStop(); return null; }
  const { place } = T; if (T.next && T.next.go(SLICE)) { T.field = T.next; T.next = null; T.t = 0; } // (the last one leads until the new one is whole)
  if (place.live && !T.next && T.field && T.field.goals[0].distanceTo(place.at[0]) > MOVED) T.next = makeField(G, place.at);
  if ((T.t -= dt) <= 0) { T.t = AGAIN; const F = T.field || T.next; if (F) T.path = routeTo(F, T.place, me.pos, world.great); }
  if (!glow) build(); glow.visible = core.visible = !!T.path;
  if (T.path) {
    if (camera.position.distanceTo(me.pos) < 1.6) { _h.copy(camera.position).addScaledVector(_r.set(0, 0, -1).applyQuaternion(camera.quaternion), 0.6).addScaledVector(_r.set(1, 0, 0).applyQuaternion(camera.quaternion), 0.25).addScaledVector(_r.set(0, 1, 0).applyQuaternion(camera.quaternion), -0.42); } else _h.copy(me.pos);
    T.path[0].copy(_h); const L = dashes(bend(T.path, _r.set(0, 0, -1).applyQuaternion(camera.quaternion)), now * 7, 1.4, 1.2, MOST);
    L.forEach(([a, b], i) => { _d.subVectors(b, a); const l = _d.length() || 1; _d.divideScalar(l); _c.addVectors(a, b).multiplyScalar(0.5); _s.subVectors(camera.position, _c); const far = _s.length(), w = 0.24 * Math.max(0.35, far / 14); _r.crossVectors(_d, _s); if (_r.lengthSq() < 1e-8) _r.set(1, 0, 0); _r.normalize(); _s.crossVectors(_d, _r);
      _m.makeBasis(_r, _s, _d).setPosition(_c); glow.setMatrixAt(i, _w.copy(_m).scale(_s.set(w, 0.01, l))); core.setMatrixAt(i, _w.copy(_m).scale(_s.set(w * 0.3, 0.02, l))); }); // (flat pieces turned to the eye, so the gaps show from behind too; as wide in the picture far off as near)
    for (const m of [glow, core]) { m.count = L.length; m.instanceMatrix.needsUpdate = true; } }
  return { pos: nearDoor(place.sign || place.at, me.pos), id: place.id, name: place.name };
}
