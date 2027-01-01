/* Sitting: a box may be a seat (the sandbox's box op with `seat`, sandbox.js), and a player who comes up to it and presses Use sits down on top of it, facing the way it faces. His head is free, the rest of him is the seat's.
   Use again, the jump key, a step or anything his hands do gets him up, in front of it. So does a hit, somebody who takes hold of him, and the box being taken out from under him.
   Who sits where is kept on the soldier and nowhere else (s.sits: the box's number), and while he sits he is out of the physics, as one at a wheel is (physics.js). A world with no seats has no w.seats and is as it was */
import { V3, R, qAxisAngle, dsin, dcos } from './constants.js';
import { W, bind, emit } from './ctx.js';
import { nearestSurface, rayEnv } from './physics.js';
import { lowerGuard } from './combat.js';
import { releaseLine } from './line.js';
import { inHands } from './chase.js';
import { carInReach } from './car.js';

// reach: metres over the ground from his middle to the seat's that Use sits him down, and tall: how far above or below where he would sit his middle may be. behind: how far behind its middle he may stand for it, so nobody sits down through its back
// up: his middle over the top of it, sitting. front: metres from its front edge to his middle when he gets up, and drop: how far down from where he sat the floor there may be. over: metres over the seat that the way in and out of it is looked along. throws: m/s that takes him off it
export const SIT = { reach: 1.9, tall: 1.1, behind: 0.45, up: 0.17, front: 1.02, drop: 1.9, over: 0.62, throws: 0.5 };
const UP = V3(0, 1, 0), DOWN = V3(0, -1, 0), _n = V3(), _p = V3(), _o = V3(), _d = V3();
const place = (b, out) => out.set(b.c.x, b.max.y + SIT.up, b.c.z), over = (b, out) => out.set(b.c.x, b.max.y + SIT.over, b.c.z);
const able = s => s.pilot != null && !s.full && !s.fr.arms && !s.fr.legs && !s.carry && !s.hold && !s.heldBy && !s.block && !s.noHands && !s.zombie && !s.drives && !s.swim && !s.windup && s.mount == null && W.tick >= s.stunT && !inHands(s);
const clear = (from, to) => { _d.subVectors(to, from); const l = _d.length(); return l < 1e-6 || rayEnv(from, _d.divideScalar(l)) > l; };
const taken = (w, i) => w.soldiers.some(o => o.sits === i);

// the number of the free seat he would get, the nearest, or null (the page's word for the key asks it too)
export function seatNear(w, s) {
  if (!w.seats || !w.seats.length || s.sits != null || !(w.gravity > 0)) return null; bind(w); if (!able(s)) return null; let best = null, bd = SIT.reach * SIT.reach; if (carInReach(w, s)) { const x = s.pos.x - w.car.pos.x, z = s.pos.z - w.car.pos.z; bd = Math.min(bd, x * x + z * z); } // (with the car in reach too, the nearer of the two)
 
  for (const i of w.seats) { const b = w.stars[i], x = s.pos.x - b.c.x, z = s.pos.z - b.c.z, d = x * x + z * z; if (d >= bd || Math.abs(s.pos.y - b.max.y - SIT.up) > SIT.tall || x * dsin(b.seat) + z * dcos(b.seat) < -SIT.behind || taken(w, i) || !clear(s.pos, over(b, _o))) continue; bd = d; best = i; }
  return best;
}
// (his stance and whatever his body was doing end: the rules for those ran before this one in the tick, and run on a body in the air)
function still(s) { s.crouched = s.prone = s.tucked = s.wantCrouch = s.crouchTap = s.dive = s.braking = s.grab = s.wantGrab = s.trimming = s.sprints = false; s.slide = null; s.tuckT = s.riseT = s.charge = 0; s.kickBuf = null; }
function faces(s, yaw) { qAxisAngle(s.q, UP, yaw); s.up.copy(UP); s.fwd.set(dsin(yaw), 0, dcos(yaw)); }
function sitDown(s, i) {
  for (const l of [s.line2, s.line]) if (l) releaseLine(s, false, l);
  lowerGuard(s); s.arc = null; s.windT = s.cutT = s.braceT = s.twoT = -1; s.cutAim = null; s.contact = s.absorb = s.run = s.swing = s.crawl = s.roll = s.ledge = s.kerb = s.glove = null; still(s);
  const b = W.stars[i]; s.sits = i; s.sitKey = true; place(b, s.pos); s.vel.set(0, 0, 0); s.spin.set(0, 0, 0); faces(s, b.seat); emit('seat', { what: 'sit', id: s.id, seat: i });
}
/* up, on his feet: in front of it, or a little to a side of that, or on top of it when there is no room, or beside or behind it. One who has been taken somewhere else already stays there (away). He keeps the speed he was given */
export function standUp(s) {
  const b = W.stars[s.sits], i = s.sits; s.sits = null; s.sitKey = false; if (s.hop) s.hop.used = true; /* (the jump key that got him up is no jump) */ emit('seat', { what: 'up', id: s.id, seat: i });
  if (s.gone || !b || b.part === 'gone' || s.pos.distanceToSquared(place(b, _p)) > 1) return;
  const sn = dsin(b.seat), cs = dcos(b.seat), deep = Math.abs(sn) * b.h.x + Math.abs(cs) * b.h.z + SIT.front; over(b, _o);
  const stands = (ahead, side) => { _p.set(_o.x + sn * ahead + cs * side, _o.y, _o.z + cs * ahead - sn * side); if (!clear(_o, _p)) return false; const d = rayEnv(_p, DOWN); if (d > SIT.drop) return false; _p.y += R + 0.02 - d; if (!(nearestSurface(_p, _n, R).d > R * 0.9)) return false; s.pos.copy(_p); return true; };
  if (stands(deep, 0) || stands(deep, 0.8) || stands(deep, -0.8)) return; _p.set(b.c.x, b.max.y + R + 0.02, b.c.z); if (nearestSurface(_p, _n, R).d > R * 0.6) { s.pos.copy(_p); return; } // (the seat's own back may be that near)
  const wide = Math.abs(cs) * b.h.x + Math.abs(sn) * b.h.z + SIT.front; if (!stands(0, wide) && !stands(0, -wide) && !stands(-deep, 0)) s.pos.copy(_p.set(b.c.x, b.max.y + R + 0.02, b.c.z));
}
/* a player's command, before anything else Use is for: true, he sits and it has been used. A key he came with does nothing until it has been let go (s.sitKey), or he would be up again as he sat down */
export function seatKeys(s, c, p) {
  if (s.sits == null) { if (!c.use || !p) return false; const i = seatNear(W, s); if (i == null) return false; c.use = false; sitDown(s, i); }
  else { const asks = Math.hypot(c.move[0], c.move[1]) > 0.3 || c.charge > 0 || !!c.push || !!c.kick || !!c.fire || !!c.slash || !!c.throw || !!c.guard || !!c.line; if (!asks) s.sitKey = false;
    if (c.use || asks && !s.sitKey) { c.use = false; c.push = null; c.kick = 0; still(s); standUp(s); return false; } }
  faces(s, W.stars[s.sits].seat); still(s); c.push = null; c.kick = 0; c.fire = c.slash = c.throw = c.guard = c.grab = c.tuck = c.swap = c.stow = c.last = c.lay = c.detonate = false; c.slot = 0; s.wasGrab = s.wasGuard = false; s.wasLine = c.line; return true;
}
// once a tick after the bodies have moved: whoever can no longer sit there is up
export function seatStep() {
  for (const s of W.soldiers) { if (s.sits == null) continue; const b = W.stars[s.sits];
    if (!able(s) || s.gone || s.dormant || !b || b.seat === undefined || s.pos.distanceToSquared(place(b, _p)) > 1e-8 || s.vel.lengthSq() > SIT.throws * SIT.throws) standUp(s); else s.vel.set(0, 0, 0); }
}
export function seatMix(w, mix) { for (const s of w.soldiers) if (s.sits != null) { mix(-41); mix(s.id); mix(s.sits); mix(s.sitKey ? 1 : 0); } }
