// The weapons crate (sim crate.js), drawn: one on each side's gate wall, below the gate, in every weightless room with gates. Painted steel in the side's colour with a hazard-striped lid,
// and a glowing frame on the wall round it with a lamp on top, in the side's colour and bright enough to bloom, so a suit across the base can find it. Three draw calls a crate
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { crateAt, hasCrates, V3 } from '../sim/index.js';
import { crateMaps, hazardMap } from './steelpaint.js';

// the box: wide and low, its back against the wall (the sim's spot is its middle, CRATE.off out from the wall)
const W = 1.8, Hh = 1.0, D = 1.1;
let maps = null, hazard = null;
const crates = [];
function makeCrate() {
  maps ||= crateMaps(11); hazard ||= hazardMap('#e0a020', 13);
  const g = new THREE.Group();
  const body = new THREE.Mesh(new THREE.BoxGeometry(W, Hh, D), new THREE.MeshStandardMaterial({ ...maps, roughness: 0.55, metalness: 0.2 }));
  // the lid and the two end bands: hazard stripes, in one mesh
  const lid = new THREE.BoxGeometry(W + 0.06, 0.14, D + 0.06).translate(0, Hh / 2 + 0.05, 0), ends = [-1, 1].map(s => new THREE.BoxGeometry(0.12, Hh + 0.04, D + 0.04).translate(s * (W / 2 - 0.02), 0, 0));
  const stripes = new THREE.Mesh(mergeGeometries([lid, ...ends]), new THREE.MeshStandardMaterial({ map: hazard, roughness: 0.6, metalness: 0.2 }));
  // what glows: a lamp on the lid, a strip across the front, and a frame on the wall round the crate (its back is the wall, at -D/2 + the gap)
  const back = -D / 2 - 0.02, fw = W + 2.4, fh = Hh + 2.4, t = 0.3, fy = 0.5;
  const glow = mergeGeometries([
    new THREE.BoxGeometry(0.5, 0.16, 0.3).translate(0, Hh / 2 + 0.2, 0), new THREE.BoxGeometry(W * 0.8, 0.08, 0.04).translate(0, 0.1, D / 2 + 0.02),
    new THREE.BoxGeometry(fw, t, 0.06).translate(0, fy + fh / 2, back), new THREE.BoxGeometry(fw, t, 0.06).translate(0, fy - fh / 2, back),
    new THREE.BoxGeometry(t, fh, 0.06).translate(-fw / 2, fy, back), new THREE.BoxGeometry(t, fh, 0.06).translate(fw / 2, fy, back),
    // a chevron over the frame, pointing down at the crate
    ...[-1, 1].map(s => new THREE.BoxGeometry(1.6, t, 0.06).rotateZ(s * 0.5).translate(s * 0.68, fy + fh / 2 + 1.0, back)),
  ]);
  const lamp = new THREE.Mesh(glow, new THREE.MeshBasicMaterial({ color: 0xffffff }));
  g.add(body, stripes, lamp); g.visible = false;
  return { g, body, lamp };
}
const _p = V3(), _c = new THREE.Color();
/* put each side's crate where the rules have it, in its side's colour (colors: [side 0, side 1]), or hide both in a world with none. Called when a battle is set up:
   the room's size, so the walls, change with the map */
export function placeCrates(scene, world, colors) {
  const on = hasCrates(world);
  for (let side = 0; side < 2; side++) {
    if (!crates[side]) { crates[side] = makeCrate(); scene.add(crates[side].g); }
    const C = crates[side]; C.g.visible = on && !!crateAt(world, side, _p); if (!C.g.visible) continue;
    C.g.position.copy(_p); C.g.rotation.set(0, _p.z > 0 ? Math.PI : 0, 0); // (its front faces into the room: +z at the -z wall)
    _c.setHex(colors[side] ?? 0x9aa4ac); C.body.material.color.copy(_c).lerp(new THREE.Color(0xffffff), 0.5); C.body.material.emissive.copy(_c).multiplyScalar(0.22); C.lamp.material.color.copy(_c).multiplyScalar(1.6); // (the paint lit a little by its own lamp, so it reads on a dark wall; the glow keeps its hue and still blooms)
  }
}
export const crateGroups = () => crates.map(c => c.g);
