// The river of the Open City (src/sim/river.js) as it is seen and heard: the splash of whoever goes in, rings round whoever swims, and the colour of the water over the whole view with the eye under it. It reads the world and changes nothing in it
import * as THREE from 'three';
import { OPEN, underWater } from '../sim/index.js';
import { fx } from './render.js';
import { F } from './fx.js';
import { Audio } from './audio.js';

const FOAM = new THREE.Color(0.92, 1, 1), WATER = new THREE.Color(0.35, 0.78, 0.9), UP = new THREE.Vector3(0, 1, 0), _p = new THREE.Vector3(), _v = new THREE.Vector3(), TOP = OPEN.floor - OPEN.water + 0.06; let veil = null, next = 0;
const ring = (x, z, w, w1, life, a = 0.8) => fx.add({ p: _p.set(x, TOP, z), axis: UP, kind: 2, c: FOAM, f: F.ring, w, w1, life, a, keep: true });
// e: splash, { id, pos, v: how fast he went in }. eye: where it is heard from
export function riverEvent(e, eye) {
  const [x, , z] = e.pos, k = Math.min(1, e.v / 24), d = eye ? eye.distanceTo(_p.set(...e.pos)) : 0; Audio.splash((0.35 + k * 0.65) * Math.max(0, 1 - d / 90)); if (d > 160) return;
  ring(x, z, 0.8, 3.5 + k * 6, 0.9); ring(x, z, 0.3, 2 + k * 3, 0.6);
  for (const [c, n] of [[FOAM, 12 + k * 30], [WATER, 8 + k * 18]]) fx.spray(_p.set(x, TOP + 0.2, z), _v.set(0, 3 + k * 8, 0), c, 0.16 + k * 0.2, 0.7 + k * 0.4, n | 0, 2 + k * 3);
}
// every frame, now: the page's seconds; eye: the camera's place
export function riverFrame(world, eye, now) {
  const down = !!world && underWater(world, eye) != null && eye.y < TOP - 0.05;
  Audio.setUnderwater(down);
  if (down && !veil) { veil = document.createElement('div'); veil.id = 'underwater'; veil.style.cssText = 'position:fixed;inset:0;pointer-events:none;z-index:1;background:linear-gradient(rgba(70,170,190,.5),rgba(14,70,96,.8))'; document.body.append(veil); } if (veil) veil.hidden = !down;
  if (!world || now < next) return; next = now + 0.28;
  for (const s of world.soldiers) if (s.swim && !s.gone && s.pos.y > TOP - 0.9 && s.pos.distanceToSquared(eye) < 90 * 90) { const v = Math.sqrt(s.vel.x * s.vel.x + s.vel.z * s.vel.z); ring(s.pos.x, s.pos.z, 0.7, 1.8 + v * 0.35, 1.1, 0.5); }
}
