// Room geometry and tuning shared by the sim, the client and the server. No DOM, no renderer.
import * as THREE from 'three';

const H_ = 60;
export const L = H_ * 2, H = H_;          // room is a 120 m cube; gates on the z walls
export const GATE_HALF = 4;               // gate opening is 8 m square
export const CORRIDOR = 7;                // tunnel depth behind each gate
// the rooms: 'steel' is the 120 m cube; 'sphere' is a glass ball with a flat hub at each pole, gates in the hubs, the same 120 m gate to gate
export const MAPS = { steel: 'Steel Cube', sphere: 'The Sphere' };
export const DEFAULT_MAP = 'steel';
export const SPHERE_R = 66, HUB_R = Math.sqrt(SPHERE_R * SPHERE_R - H_ * H_);
export const GATE_R = GATE_HALF * Math.SQRT2; // a sphere's gate is round, with the four corners on its rim
export const R = 1.05;                    // soldier body radius for collision and hit tests
export const AI_PUSH = 7;
export const PUSH_MIN = 7, PUSH_MAX = 15; // a tapped push vs a fully charged one (m/s)
export const CHARGE_TIME = 0.5;           // seconds of holding to reach a full push
export const CRAWL = 3.2;                 // the AI's hands
export const PILOT_CRAWL = 4.6;           // a pilot's hands
export const REACH = 1.0;                 // holding grab, a hand catches a surface this far past the body
// suit trim: small cold-gas jets for correcting a flight. A fixed delta-v per flight, refilled by touching anything
export const TRIM = { acc: 6, budget: 5 };
export const FIRE_CD = 0.22;
export const EYE = 0.62;                  // eye height above the body centre, along the body's up
export const MAX_SOLDIERS = 120;
export const STEP = 1 / 60;               // fixed simulation tick
export const TAKEOVER_DELAY = 1.2;        // seconds after your suit locks before you can jump into a toonmate

// bodies have mass: collisions, pushes off each other, a thrown blade's recoil and a carried flag all trade momentum
export const MASS = 72;                   // a suited soldier (kg)
export const INERTIA = 0.4 * R * R;       // moment of inertia per kg (a solid sphere of the body's radius): spin = torque / (m * INERTIA)
// the ice blade: a cut freezes the part it lands on and shoves the body; thrown, it flies straight and is gone for good
export const BLADE = { reach: 2.5, cone: 0.62, cd: 0.55, speed: 26, mass: 2, shove: 1.6, life: 6 };
export const FLAG = { mass: 8, r: 0.7, throwSpeed: 14, touch: 1.7, returnAfter: 25 };

// balance knobs, tuned with tools/sim.mjs: an army left to itself should not win the later drills without you
export const TUNE = {
  ourAcc: 0.34,          // our AI's base accuracy (x difficulty)
  ourCd: [2.4, 1.6],     // our AI's seconds between shots: base + random
  timeLimit: 480,        // the teachers call it here, by count...
  callMargin: 15,        // ...a rout counts as a win, anything less is a draw
  huntAfter: 30,         // AI armies start roaming after this long with nothing seen...
  setupHuntAfter: Infinity, // ...an army that set up first never leaves its stars to go hunting
  cornerHold: 1.2,       // seconds a helmet must stay on a gate corner to light it
  gateDefense: 0.6,      // an AI soldier shooting at someone on its own gate aims this much tighter (scatter x)
  arenaAcc: 0.55,        // arena bots, either side (survivors shoot steadier: nothing shoots back)
  arenaCd: [1.5, 1.3],   // arena bots' seconds between shots: base + random
};

// side 0 enters through the +z gate and attacks the -z gate; side 1 the reverse
export const GATE_Z = [H, -H];
export const enemyGateZ = side => GATE_Z[1 - side];
export const CORNERS = [[-GATE_HALF, -GATE_HALF], [GATE_HALF, -GATE_HALF], [-GATE_HALF, GATE_HALF], [GATE_HALF, GATE_HALF]];
export const ZONES = ['head', 'torso', 'arms', 'legs'];

export const V3 = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
export const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
export const lerp = (a, b, t) => a + (b - a) * t;
export const fmtTime = s => `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(Math.floor(s % 60)).padStart(2, '0')}`;

export function mulberry(seed) { let t = seed >>> 0; return () => { t += 0x6D2B79F5; let r = Math.imul(t ^ t >>> 15, 1 | t); r ^= r + Math.imul(r ^ r >>> 7, 61 | r); return ((r ^ r >>> 14) >>> 0) / 4294967296; }; }

// local axes: X right, Y up (head), Z chest. right-handed: X = Y x Z
const _a = V3(), _b = V3(), _m = new THREE.Matrix4();
export function quatFromUpFwd(q, up, fwd) {
  _a.copy(fwd).addScaledVector(up, -fwd.dot(up));
  if (_a.lengthSq() < 1e-6) { _a.set(1, 0, 0).addScaledVector(up, -up.x); if (_a.lengthSq() < 1e-6) _a.set(0, 0, 1); }
  _a.normalize(); _b.crossVectors(up, _a).normalize();
  _m.makeBasis(_b, up, _a); q.setFromRotationMatrix(_m); return q;
}
