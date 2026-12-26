// The operator look of the weightless rooms, in numbers and shapes: a soldier in kit, not a mannequin. The team camo and gear colours, the lights,
// the kit's shapes (merged, each a single instanced mesh in render.js) and the frame a pad or a band is laid on a limb by. No DOM and no WebGL here,
// so node --test can read it; kitpaint.js paints the fabric and render.js draws it (opLook). From the look-dev sandbox's "Match" preset
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { MAPS, isArenaRoom } from '../sim/index.js';
import { cityRoom } from './citylook.js';

// the rooms that dress their soldiers in kit: the weightless ones a player can pick. And the dojo, the small white room a fight is tried in, so what is judged there is the game's own look. The rooms with gravity keep the pilots
// which body a room's soldiers are drawn as: 'pilot' (pilot.js, the rooms with gravity), 'body' (the suit of the floating rooms: bodies.js and the one figure, models/figure.json), 'kit' (the operators) or 'plain'.
// The City and the Playground (citylook.js) have gravity and still draw the regular soldier, whatever the suit setting says. round: a glass ball's slate suits (world.round)
export const CITY_BODY = map => !!cityRoom(map);
export const soldierLook = (map, gravity, round, suit) => CITY_BODY(map) ? 'body' : gravity > 0 ? (round ? 'plain' : 'pilot') : !opRoom(map) ? 'plain' : suit !== 'kit' ? 'body' : 'kit';
export const opRoom = map => Object.prototype.hasOwnProperty.call(MAPS, map) || map === 'dojo' || map === 'cube' || isArenaRoom(map);

// a side's cloth. camo: the four colours of the pattern, the brightest last (the suit's instance colour is it, and the map is the pattern in shades of it); gear: the vest, the pack,
// the helmet. Kestrel (side 0) dark slate, Condor (side 1) coyote tan. The team's light is not here: it is the army's own colour, which a player can change
export const CAMO = [
  { name: 'Kestrel', camo: ['#1b2229', '#151b21', '#10151a', '#29323b'], gear: '#0d1418' },
  { name: 'Condor', camo: ['#8c785a', '#766447', '#5a4d38', '#a08c6a'], gear: '#7a6a50' },
];
export const camoOf = side => CAMO[((side | 0) % 2 + 2) % 2];
// the pattern's shades, as grey levels of the brightest colour (sRGB, 0..255): the ground, two blotch colours, the highlight. Drawn once for both sides
export const CAMO_LEVELS = [168, 140, 104, 255];
// how bright the team's lights burn (armband, chest patch, strobe, nozzles), the rim's strength, and your own armband in first person (dimmed: it is next to your eye)
export const LIGHT = { glow: 3.4, rim: 0.7, fp: 0.08, patch: 2.2, nozzle: 1.6 }; // (the rim at 0.7, under the look-dev's 1.0: the army's colours are more saturated than its pale lights, and bloom adds to them)
export const BALACLAVA = '#1e2224', GLOVE = '#16191b', PAD = '#1d1f20', GLASS = 0.12;
// the helmet's strobe: a short blink every 1.6 s, each soldier on its own beat; steady (half lit) with the motion setting off
export function strobeAt(t, id, motion = 1) { if (!motion) return 0.5; const u = ((t + id * 0.37) % 1.6 + 1.6) % 1.6; return u < 0.09 ? 1 : u < 0.22 ? 0.3 : 0.12; }

// a pad or a band on a limb: its centre at `joint` pushed `out` metres along the way the joint points (away from the line between the limb's two ends), its Y along `along`,
// its Z out of the joint. Everything in the body's own frame. Returns a Matrix4 of that basis and place, before the body's own turn, place and scale
const _x = new THREE.Vector3(), _y = new THREE.Vector3(), _z = new THREE.Vector3(), _mid = new THREE.Vector3();
export function jointFrame(a, joint, b, along, out, m = new THREE.Matrix4(), fallback = null) {
  _y.copy(along).normalize(); _mid.addVectors(a, b).multiplyScalar(0.5); _z.subVectors(joint, _mid); _z.addScaledVector(_y, -_z.dot(_y));
  if (_z.lengthSq() < 1e-6) { _z.copy(fallback || _x.set(0, 0, 1)); _z.addScaledVector(_y, -_z.dot(_y)); if (_z.lengthSq() < 1e-6) _z.set(1, 0, 0).addScaledVector(_y, -_y.x); }
  _z.normalize(); _x.crossVectors(_y, _z).normalize();
  m.makeBasis(_x, _y, _z); m.setPosition(joint.x + _z.x * out, joint.y + _z.y * out, joint.z + _z.z * out); return m;
}

// ---------- the shapes. Each is merged into one geometry with vertex colours: 1 is the gear's own colour (the instance colour), darker is black webbing, rubber or metal ----------
const SHADE = { gear: 1, dark: 0.16, metal: 0.3, helm: 0.85 };
const rbox = (w, h, d, r = 0.015) => new RoundedBoxGeometry(w, h, d, 1, Math.min(r, w / 2.2, h / 2.2, d / 2.2));
const cyl = (r0, r1, h, s = 12, open = false) => new THREE.CylinderGeometry(r0, r1, h, s, 1, open);
function piece(geo, shade, p = [0, 0, 0], rot = null, scale = null) {
  let g = geo.index ? geo.toNonIndexed() : geo; if (scale) g.scale(...scale); if (rot) g.applyMatrix4(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(...rot))); g.translate(...p);
  const n = g.attributes.position.count, c = new Float32Array(n * 3).fill(shade); g.setAttribute('color', new THREE.BufferAttribute(c, 3));
  for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'uv', 'color'].includes(k)) g.deleteAttribute(k); return g;
}
const merge = parts => { const g = mergeGeometries(parts); g.computeBoundingSphere(); return g; };

// the helmet, in the head's frame (its middle, metres): a high-cut shell, the headset's cups and band, the rails, the NVG mount and its folded tubes. The game's head is a ball 0.3 wide
export function helmetShape() {
  const shell = new THREE.SphereGeometry(0.178, 20, 10, 0, Math.PI * 2, 0, Math.PI * 0.43);
  const P = [piece(shell, SHADE.helm, [0, 0.035, -0.008], null, [1, 0.92, 1.08])];
  for (const s of [-1, 1]) { P.push(piece(cyl(0.062, 0.062, 0.05, 14), SHADE.gear, [s * 0.165, -0.005, 0], [0, 0, Math.PI / 2])); P.push(piece(rbox(0.024, 0.05, 0.13, 0.008), SHADE.dark, [s * 0.158, 0.075, -0.01], [0, 0, s * 0.35])); }
  P.push(piece(rbox(0.32, 0.022, 0.03, 0.008), SHADE.dark, [0, 0.165, -0.03], [0, 0, 0], null)); // the headset's band over the top
  P.push(piece(rbox(0.065, 0.05, 0.035, 0.01), SHADE.dark, [0, 0.12, 0.175], [-0.45, 0, 0])); // the NVG mount
  for (const s of [-1, 1]) P.push(piece(cyl(0.026, 0.026, 0.12, 10), SHADE.dark, [s * 0.042, 0.215, 0.2], [-1.1, 0, 0])); // (flipped up)
  return merge(P);
}
// the glasses: where the visor was, a dark band across the eyes. In the visor's unit frame (render.js stretches the visor to its size: 0.27 x 0.15 x 0.25, its middle 0.07 ahead of the head's)
export function glassesShape() { return merge([piece(rbox(0.74, 0.34, 0.26, 0.07), 1, [0, 0, 0.28])]); }
// the plate carrier and the pack, in the torso's frame (its middle, metres; the game's torso is 0.54 x 0.62 x 0.3): front and back plates, the side panels and shoulder straps,
// three mag pouches and a radio pouch on the front, the belt, and the thruster pack on the back with its two nozzles and an antenna
export const TORSO = { w: 0.54, h: 0.62, d: 0.3 };
export function vestShape() {
  const z = TORSO.d / 2, x = TORSO.w / 2, P = [];
  P.push(piece(rbox(0.46, 0.42, 0.06, 0.025), SHADE.gear, [0, 0.07, z + 0.02], [-0.04, 0, 0]), piece(rbox(0.46, 0.44, 0.06, 0.025), SHADE.gear, [0, 0.07, -z - 0.02]));
  for (const s of [-1, 1]) { P.push(piece(rbox(0.05, 0.24, 0.3, 0.015), SHADE.gear, [s * (x + 0.01), 0.0, 0])); P.push(piece(rbox(0.09, 0.035, 0.36, 0.012), SHADE.gear, [s * 0.15, 0.31, 0])); }
  for (let k = -1; k <= 1; k++) { P.push(piece(rbox(0.11, 0.16, 0.07, 0.014), SHADE.gear, [k * 0.125, -0.03, z + 0.08])); P.push(piece(rbox(0.115, 0.04, 0.075, 0.01), SHADE.gear, [k * 0.125, 0.055, z + 0.085], [0.2, 0, 0])); }
  P.push(piece(rbox(0.085, 0.14, 0.065, 0.014), SHADE.gear, [-0.13, 0.19, z + 0.075])); P.push(piece(cyl(0.005, 0.005, 0.22, 6), SHADE.dark, [-0.15, 0.33, z + 0.08], [0, 0, 0.12]));
  P.push(piece(rbox(0.57, 0.06, 0.33, 0.02), SHADE.dark, [0, -0.27, 0])); P.push(piece(rbox(0.07, 0.11, 0.06, 0.012), SHADE.gear, [-0.24, -0.31, 0.06]));
  // the pack
  const pz = -z - 0.12; P.push(piece(rbox(0.36, 0.42, 0.14, 0.04), SHADE.gear, [0, 0.06, pz]));
  for (const s of [-1, 1]) { P.push(piece(cyl(0.04, 0.04, 0.2, 14), SHADE.metal, [s * 0.11, -0.2, pz - 0.03])); P.push(piece(cyl(0.05, 0.033, 0.07, 14, true), SHADE.dark, [s * 0.11, -0.33, pz - 0.03])); }
  P.push(piece(cyl(0.005, 0.005, 0.36, 6), SHADE.dark, [0.13, 0.42, pz], [0.12, 0, -0.1]));
  return merge(P);
}
// the lights on the torso, in its frame: the chest patch and the two nozzles' glow (one box each, instanced: KIT_LIGHTS), and where the helmet's strobe sits in the head's frame
export const KIT_LIGHTS = {
  patch: { at: [0.13, 0.19, TORSO.d / 2 + 0.051], size: [0.08, 0.11, 0.012] },
  nozzle: { at: [0.11, -0.37, -TORSO.d / 2 - 0.15], size: [0.06, 0.01, 0.06] },
  strobe: { at: [0, 0.18, -0.1], size: [0.04, 0.022, 0.04], tilt: 0.6 },
};
// the pads, in the joint's frame (jointFrame: Y along the limb, Z out of the joint): a knee pad on the knee, an elbow pad on the elbow
export const padShape = (w, h, d) => merge([piece(rbox(w, h, d, Math.min(w, d) * 0.3), SHADE.gear), piece(rbox(w * 0.9, 0.018, d * 1.06, 0.006), SHADE.dark, [0, h * 0.28, -0.004])]);
export const KNEE = { w: 0.15, h: 0.16, d: 0.07, out: 0.075 }, ELBOW = { w: 0.11, h: 0.11, d: 0.05, out: 0.06 };
// the armband: an open ring round the upper arm, `at` of the way from the shoulder to the elbow; the game's upper arm is 0.15 across
export const BAND = { r: 0.071, h: 0.045, at: 0.32 };
export const bandShape = () => new THREE.CylinderGeometry(BAND.r, BAND.r, BAND.h, 16, 1, true);
// the sword on the back sits behind the pack, not through it (the suit's own BACK_* points are at z -0.2)
export const BACK_Z = -0.42;
