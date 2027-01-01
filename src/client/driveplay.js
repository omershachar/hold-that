// The police's flying car as a player drives it (src/sim/car.js): where it is drawn, who is seen in it, where the driver's eye is, and what it sounds like. It reads the world and changes nothing in it. The car itself is copcar.js's, the one of the chase
import * as THREE from 'three';
import { SEATS, seatOf } from '../sim/index.js';
import { scene } from './render.js';
import { Audio } from './audio.js';
import { makeCar } from './copcar.js';

const UP = new THREE.Vector3(0, 1, 0), _s = new THREE.Vector3(), turn = a => a - Math.round(a / (2 * Math.PI)) * 2 * Math.PI;
// where the driver's eye is in the car: behind the wheel, by its glass
const EYE_AT = { wheel: [0.46, 1.12, 0.16], mate: [-0.46, 1.12, 0.16] };
// on: you are in it or on it, and seat: where (car.js SEATS); on top the eyes are your own, and so are your hands. hang: how near you are to losing your hold.
// speed, near: how fast it goes and how close it is to you (0 to 1), for its hum. main.js sets near to 0 before each picture and makes the hum after it, as it does the wind: a ghost's view and a replay never come here, and a hum made here would stay on in them
// on: you are at the wheel. eyes: out of your own eyes. at: the car's middle, as it is drawn. t: seconds you have been in it
export const DRV = { on: false, seat: null, inside: false, hang: 0, eyes: true, at: new THREE.Vector3(), t: 0, speed: 0, near: 0 };
let car = null, seated = [], yaw = 0, roll = 0, tip = 0, was = null;
function make() {
  car = makeCar(); car.drives.g.visible = car.other.g.visible = car.beam.visible = false; car.man.position.set(0.46, 0.04, 0.12); car.mate = car.man.clone(); car.mate.position.x = -0.46; car.body.add(car.mate); scene.add(car.g);
}
export function driveFrame(world, me, dt, third) {
  const C = world && world.car; DRV.seat = me && !me.full ? seatOf(C, me) : null; DRV.on = !!DRV.seat; DRV.inside = DRV.on && DRV.seat !== 'top'; DRV.hang = DRV.seat === 'top' ? C.hang : 0;
  // (who sits in it is drawn by the car, not as a body of his own; who is on it is his own body, lying on the roof: render.js, clings)
  for (const s of seated) s.aside = s.clings = false; seated.length = 0; if (C) for (const [k, id] of [['wheel', C.by], ['mate', C.mate], ['top', C.top]]) if (id != null) { const s = world.soldiers[id]; if (k === 'top') s.clings = true; else s.aside = true; seated.push(s); }
  DRV.t = DRV.on ? DRV.t + dt : 0; DRV.eyes = !third;
  if (!C) { if (car) car.g.visible = false; return DRV; } if (!car) make(); if (was !== world) { was = world; yaw = C.yaw; roll = tip = 0; } car.g.visible = true;
  const d = turn(C.yaw - yaw) * Math.min(1, dt * 22), sp = Math.hypot(C.vel.x, C.vel.z), k = Math.min(1, dt * 4), now = performance.now(), by = C.by == null ? null : world.soldiers[C.by], one = DRV.on ? me : by || seated[0], inEyes = DRV.inside && DRV.eyes; yaw += d;
  roll += (Math.max(-0.3, Math.min(0.3, dt > 0 ? -d / dt * 0.16 : 0)) - roll) * k; tip += (Math.min(0.1, sp * 0.0026) - tip) * k;
  // (between two ticks of the rules it is where the body in it is drawn)
  if (one) DRV.at.copy(one.rpos || one.pos).sub(_s.set(...SEATS[seatOf(C, one)].at).applyAxisAngle(UP, C.yaw)); else DRV.at.copy(C.pos);
  car.g.position.copy(DRV.at); if (!one && C.vel.lengthSq() < 0.01) car.g.position.y += Math.sin(now / 500) * 0.04; car.g.rotation.set(DRV.on && DRV.eyes ? 0 : tip, yaw, DRV.on && DRV.eyes ? 0 : roll); // (level under your own eyes, on it as in it)
  car.man.visible = !!by && !(inEyes && DRV.seat === 'wheel'); car.mate.visible = C.mate != null && !(inEyes && DRV.seat === 'mate'); car.glass.visible = !inEyes;
  for (const s of world.soldiers) for (const l of [s.line, s.line2]) if (l && l.car) carAt(l.car, l.rat || (l.rat = new THREE.Vector3())); // (a rope on it ends on the car as it is drawn: render.js, ropeEnd)
  const beat = Math.floor(now / 170) % 2; car.red.material.color.setRGB(beat ? 4 : 0.5, 0.05, 0.05); car.blue.material.color.setRGB(0.05, beat ? 0.1 : 0.5, beat ? 0.6 : 4); const f = (by ? 2.4 : 1.1) + 0.4 * Math.sin(now / 60); for (const p of car.pads) p.material.color.setRGB(0.4 * f, 0.9 * f, f);
  DRV.speed = sp; DRV.near = me ? Math.max(0, 1 - me.pos.distanceTo(DRV.at) / 70) : 0;
  return DRV;
}
// where the free hand of the one on top has hold of the roof: ahead of him and to that hand's side, never past the roof's edge. null while both his hands are on something else
const ROOF = [0.98, -1.42, 0.72, 1.74], clingP = new THREE.Vector3(), clingD = new THREE.Vector3();
export function clingAt(world, s, dir) {
  const C = world.car; if (!C || C.top !== s.id || world.time < C.busyT || s.arc) return null; const l = Math.hypot(dir.x, dir.z) || 1, fx = dir.x / l, fz = dir.z / l, h = s.lefty ? 1 : -1;
  clingD.set(fx * 0.85 - fz * h * 0.3, 0, fz * 0.85 + fx * h * 0.3).applyAxisAngle(UP, -yaw); clingP.fromArray(SEATS.top.at).add(clingD); clingP.set(Math.max(-ROOF[0], Math.min(ROOF[0], clingP.x)), ROOF[3], Math.max(ROOF[1], Math.min(ROOF[2], clingP.z))); return clingP.applyAxisAngle(UP, yaw).add(DRV.at);
}
// a place on it (sim/tow.js, l.car) as it is drawn
export const carAt = (at, out) => out.fromArray(at).applyAxisAngle(UP, yaw).add(DRV.at);
export const driverEye = out => out.set(...EYE_AT[DRV.seat]).applyAxisAngle(UP, yaw).add(DRV.at);
// what the rules say of it: a door, a wall met, somebody hit. near: 0 to 1, how close it is to you
export function driveEvent(e, near) { if (e.what === 'thrown') Audio.bump(0.8 * near); else if (e.what === 'in' || e.what === 'out' || e.what === 'move' || e.what === 'off') Audio.thud(0.5 * near); else if (e.what === 'bump') Audio.bump(Math.min(1, e.speed / 20) * near); else if (e.what === 'hit') Audio.thud(Math.min(1, e.speed / 20) * near); }
