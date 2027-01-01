/* The police's flying car, driven by a player: in a world made with `car: true` one stands empty where its map has room for it (PARK). Walk up to it and Use is in; Use again is out, wherever it is, with the speed it has.
   It flies: the games are on the roofs, and a car that kept to the road would never reach them. It goes where he looks, up and down too: ahead and back with the forward key, sideways with the others, up with the jump key and down with the crouch, quicker with the sprint.
   Its nose comes round after his look; nothing here ever turns him. It is a body in the world: it stops at walls, sets down on roofs, stands in the way of whoever walks into it, and throws whoever it runs into. Left alone it comes down where it is and waits; over the river it waits on the water, as it does on a street, and one left under the water comes up.
   With `car: 'shared'` it has three places (SEATS): the wheel, the seat beside it, and on top. Use gets you into the free one nearest you; whoever comes down on its roof has hold of it. Beside the driver, the jump key climbs out on top, and the forward key takes a wheel nobody is at.
   On top he hangs on with his hands (HANG): he can shoot and cut, with one hand then, jump off, rope off, or let go; a hard turn or a hard stop strains his grip until he is thrown, and a crash or a low bridge throws him at once, with the speed the car had.
   A bot may have the wheel (the op `wheel`, mind/wheel.js): it waits for a passenger and flies him round.
   Nobody but a player drives else, and not with a flag. The driver's own body is out of the physics (s.drives, physics.js): this file says where it is */
import { V3, R, clamp, dsin, dcos, datan2 } from './constants.js';
import { W, emit } from './ctx.js';
import { nearestSurface, rayEnv } from './physics.js';
import { lowerGuard } from './combat.js';
import { releaseLine, canLine } from './line.js';
import { towed, straight } from './tow.js';
import { overWater } from './river.js';
import { BRINK, overEdge } from './brink.js';
import { hitCop, inHands } from './chase.js';
import { ROOFS } from './rooftops.js';
import { OPEN } from './opencity.js';

// reach: metres from its middle, over the ground, that Use gets him in, round: the same for one with three places (from before its nose too, where its turning puts whoever stands by it), and tall: how far over or under him it may be. speed, sprint, back, side: m/s. lift: m/s up and down by the keys. gain: how quickly it comes to a speed, and ease: how quickly it stops with no key (shares a second). turn: rad/s its nose comes round, at most
// level: the share of straight up that a look may be off level and still be level flight. hover: metres over what it stands on its middle stays. sink: m/s it comes down empty. balls: where along it the balls are that meet the walls, and r: how big. bump: what is left of the speed into a wall
// half: half its width, height and length, for who walks into it. hit: m/s at which it throws a man, up: m/s of that upward, and stun: seconds he then has no hands. door: metres from its middle to beside its door. seat: where the driver's middle is in it (its nose is +z)
export const DRIVE = { reach: 3.6, round: 4.6, tall: 2.6, speed: 27, sprint: 40, back: 12, side: 14, lift: 13, gain: 2.4, ease: 1.8, turn: 3.2, level: 0.14, hover: 1.1, sink: 9, balls: [-1.8, 0, 1.8], r: 1.02, bump: 0.25, half: [1.15, 1.7, 2.9], hit: 7, up: 5, stun: 0.6, door: 2.1, seat: [0.46, 0.35, 0.3] };
/* the places in it. at: where the middle of the one there is, in its own frame (its nose is +z); door: the side he leaves by, 0 over the top */
export const SEATS = { wheel: { at: DRIVE.seat, door: 1 }, mate: { at: [-0.46, 0.35, 0.3], door: -1 }, top: { at: [0, 2.05, -0.5], door: 0 } };
/* on top. hold: m/s2 of turning or stopping (not of getting faster) his two hands take for as long as it lasts, and one: with a hand on a weapon, for busy seconds after it. slip: m/s beyond that until he is thrown, and rest: the share of it he has back a second. crash: m/s into a wall that throws him at once. jump: m/s up off it, off: m/s up when thrown, stun: seconds he then has no hands
   land: [half its width, half its length] of the roof he may come down on, and low, high: how far over its middle he then is; wait: seconds after leaving it before it catches him again; rope: metres from his place on it at which one who winds himself up to it by his rope has hold of it (tow.js), and up: the share of the way there still left after each tick */
export const HANG = { hold: 34, one: 22, busy: 0.6, slip: 12, rest: 0.9, crash: 12, jump: 6.5, off: 4, stun: 0.5, land: [1.2, 2], low: 1.7, high: 2.9, wait: 0.8, rope: 4, up: 0.88 };
// where it stands, and which way its nose is
const PARK = { rooftops: { at: [ROOFS.start.at[0] - 5.2, ROOFS.start.at[1] - R + DRIVE.hover, ROOFS.start.at[2] - 3.6], yaw: Math.PI / 2 }, opencity: OPEN.car };
export const carOn = map => Object.hasOwn(PARK, map);
const DOWN = V3(0, -1, 0), _n = V3(), _p = V3(), _w = V3(), _o = V3();

// w.car: pos, vel, yaw (0: its nose at +z), by: the driver's id or null, ctl: what he asks for this tick
// seats: who is where in one that is shared; hang: 0 to 1, how near the one on top is to losing it; busyT: until when he has one hand for it
export function startCar(w, shared = false) { const P = PARK[w.map]; w.car = { pos: V3().fromArray(P.at), vel: V3(), yaw: P.yaw, by: null, ctl: { x: 0, y: 0, z: 0, face: null } }; if (shared) Object.assign(w.car, { mate: null, top: null, hang: 0, busyT: -1, was: V3(), bot: null, lap: 0, waitT: 0, shake: 0 }); }
const able = s => s.pilot != null && !s.full && !s.fr.arms && !s.carry && !s.hold && !s.heldBy && !s.block && !s.noHands && !s.zombie && s.mount == null && !inHands(s);
const near = (C, s) => { const x = s.pos.x - C.pos.x, z = s.pos.z - C.pos.z; const m = shared(C) ? DRIVE.round : DRIVE.reach; return x * x + z * z < m * m && Math.abs(s.pos.y - C.pos.y) < DRIVE.tall; };
// may he get in now? (the page's word for the key asks it too)
// seatFor: the place he would get, or null
export const seatFor = (w, s) => w.car && !s.drives && able(s) && near(w.car, s) ? freeSeat(w.car, s) : null, carInReach = (w, s) => seatFor(w, s) != null;
const shared = C => C.top !== undefined, holder = (C, k) => k === 'wheel' ? C.by : C[k];
export const seatOf = (C, s) => !C || !s.drives ? null : C.by === s.id ? 'wheel' : C.mate === s.id ? 'mate' : C.top === s.id ? 'top' : null;
// the free place nearest him
function freeSeat(C, s) { if (!shared(C)) return C.by == null ? 'wheel' : null; let best = null, bd = 1e9; for (const k in SEATS) { if (holder(C, k) != null) continue; const d = place(C, SEATS[k].at, _p).distanceToSquared(s.pos); if (d < bd) { bd = d; best = k; } } return best; }
const place = (C, [x, y, z], out) => { const s = dsin(C.yaw), c = dcos(C.yaw); return out.set(C.pos.x + x * c + z * s, C.pos.y + y, C.pos.z - x * s + z * c); };
const take = (C, k, id) => { if (k === 'wheel') C.by = id; else C[k] = id; if (k === 'top') C.hang = 0; };
function sit(C, s, k = 'wheel') { place(C, SEATS[k].at, s.pos); if (k === 'top' && C.off) { const o = C.off; for (let i = 0; i < 3; i++) o[i] *= HANG.up; s.pos.set(s.pos.x + o[0], s.pos.y + o[1], s.pos.z + o[2]); if (Math.abs(o[0]) + Math.abs(o[1]) + Math.abs(o[2]) < 0.02) C.off = null; } s.vel.copy(C.vel); s.spin.set(0, 0, 0); }
function getIn(C, s, k = 'wheel') {
  for (const l of [s.line2, s.line]) if (l) releaseLine(s, false, l);
  lowerGuard(s); s.arc = null; s.windT = -1; s.cutT = -1; s.cutAim = null; s.kickBuf = null; s.charge = 0; s.contact = s.absorb = s.run = s.swing = s.crawl = s.roll = s.ledge = s.kerb = s.glove = null; s.grab = s.wantGrab = s.tucked = s.crouched = s.prone = false;
  take(C, k, s.id); s.drives = true; sit(C, s, k); emit('car', { what: 'in', id: s.id, ...(shared(C) && { seat: k }) });
}
// out of it, beside the door that has room, or over the roof when neither has; he keeps the car's speed
export function getOut(w, s) {
  const C = w.car, k = seatOf(C, s); if (!k) return; take(C, k, null); s.drives = false; s.vel.copy(C.vel); if (shared(C)) s.carT = w.time + HANG.wait; if (s.gone) return; const d = DRIVE.door * (SEATS[k].door || 1);
  for (const [x, y] of [[d, 0], [-d, 0], [0, 2.9]]) { place(C, [x, y, 0.3], s.pos); if (y || nearestSurface(s.pos, _n, R).d > R * 0.9) break; } emit('car', { what: 'out', id: s.id });
}
// off the top of it, upward at up m/s with the speed v: jumped, let go for a rope, or thrown
function offTop(C, s, up, v, thrown = false) { C.top = C.off = null; C.hang = 0; s.drives = false; s.carT = W.time + HANG.wait; s.pos.y += 0.5; s.vel.copy(v); s.vel.y += up; if (thrown) s.stunT = Math.max(s.stunT, W.tick + Math.round(HANG.stun * 60)); emit('car', { what: thrown ? 'thrown' : 'off', id: s.id }); }
const move = (C, s, from, to) => { take(C, from, null); take(C, to, s.id); sit(C, s, to); emit('car', { what: 'move', id: s.id, seat: to }); };
/* beside the driver or on top: true, the command has been used; false, the rest of it is his (what his hands do) */
function rides(C, s, c, k) {
  const jump = c.charge > 0 && !s.rideKey; s.rideKey = c.charge > 0; c.push = null; c.kick = 0; s.kickBuf = null; s.charge = 0; s.trimming = false; c.grab = c.tuck = false; s.tucked = s.crouched = false;
  if (k === 'top') {
    if (c.use) { c.use = false; const to = C.mate == null ? 'mate' : C.by == null ? 'wheel' : null; if (to) move(C, s, 'top', to); else getOut(W, s); return true; }
    if (jump) { offTop(C, s, HANG.jump, C.vel); c.move[0] = c.move[1] = 0; return true; }
    if (c.line && !s.wasLine && canLine(s)) { offTop(C, s, 1, C.vel); return false; }
    if (c.fire || c.slash || c.guard || s.arc) C.busyT = W.time + HANG.busy; c.move[0] = c.move[1] = 0; c.throw = c.lay = false; return false;
  }
  if (c.use) { c.use = false; getOut(W, s); return true; }
  if (jump && C.top == null) { move(C, s, 'mate', 'top'); s.wasLine = c.line; return true; }
  if (C.by == null && c.move[1] > 0.5) { move(C, s, 'mate', 'wheel'); return true; }
  c.move[0] = c.move[1] = 0; c.slash = c.throw = c.swap = c.stow = c.last = c.lay = c.detonate = c.guard = c.fire = false; c.slot = 0; s.wasLine = c.line; return true; // (he fights from the top of it, not from the seat)
}
/* a player's command, before anything else it asks for: true, he is at the wheel and it has been used. Use gets in and out (a Use with no car in reach is left for others) */
export function carSeat(s, c, p) {
  const C = W.car, was = s.drives; if (!s.drives) { if (!c.use || !p || !carInReach(W, s)) return false; c.use = false; s.rideKey = true; getIn(C, s, freeSeat(C, s)); } const seat = seatOf(C, s); if (seat !== 'wheel') return rides(C, s, c, seat); if (c.use && was) { c.use = false; getOut(W, s); return false; }
  const a = s.aim, l = Math.sqrt(a.x * a.x + a.z * a.z), f = clamp(c.move[1], -1, 1), r = clamp(c.move[0], -1, 1), k = f > 0 ? c.sprint ? DRIVE.sprint : DRIVE.speed : DRIVE.back, y = Math.abs(a.y) < DRIVE.level ? 0 : a.y - Math.sign(a.y) * DRIVE.level, T = C.ctl;
  const ax = l > 1e-3 ? a.x / l : 0, az = l > 1e-3 ? a.z / l : 0, flat = Math.sqrt(Math.max(0, 1 - y * y)); T.face = l > 0.05 ? [ax, az] : null;
  T.x = ax * flat * f * k - az * r * DRIVE.side; T.z = az * flat * f * k + ax * r * DRIVE.side; T.y = y * f * k + (c.charge > 0 ? DRIVE.lift : 0) - (c.tuck ? DRIVE.lift : 0);
  c.push = null; c.fire = c.slash = c.throw = c.swap = c.stow = c.last = c.lay = c.detonate = false; c.slot = 0; c.kick = 0; s.charge = 0; s.trimming = false; s.kickBuf = null; s.wasLine = c.line; return true;
}
// the one beside the driver, the one on top and what his hands stand, and who comes down on the roof
function topStep(C, hard, dt) {
  if (C.mate != null) sit(C, W.soldiers[C.mate], 'mate'); const v = C.vel, was = _w.copy(C.was); C.was.copy(v);
  if (C.top == null) { C.hang = 0;
    for (const s of W.soldiers) { if (s.pilot == null || s.drives || !able(s) || W.time < (s.carT ?? -1) || (s.line || s.line2) && !towed(s)) continue; if (s.reel > 0 && towed(s) && straight(s) && place(C, SEATS.top.at, _p).distanceTo(s.pos) < HANG.rope) { s.rideKey = true; C.off = [s.pos.x - _p.x, s.pos.y - _p.y, s.pos.z - _p.z]; getIn(C, s, 'top'); break; } if (s.vel.y > v.y + 0.5) continue; _o.subVectors(s.pos, C.pos); if (_o.y < HANG.low || _o.y > HANG.high) continue; const sn = dsin(C.yaw), cs = dcos(C.yaw); if (Math.abs(_o.x * cs - _o.z * sn) < HANG.land[0] && Math.abs(_o.x * sn + _o.z * cs) < HANG.land[1]) { s.rideKey = true; getIn(C, s, 'top'); break; } }
    return; }
  const s = W.soldiers[C.top]; sit(C, s, 'top'); if (hard > HANG.crash || nearestSurface(s.pos, _n, R * 0.5).d < R * 0.5) { offTop(C, s, HANG.off, hard > HANG.crash ? was : v, true); return; }
  // (what pulls at him is the change of its speed; what only makes it faster presses him to it)
  _o.subVectors(v, was).divideScalar(dt); const sp = v.length(); if (sp > 1) { const a = _o.dot(v) / sp; if (a > 0) _o.addScaledVector(v, -a / sp); } else _o.set(0, 0, 0);
  const over = _o.length() - (W.time < C.busyT ? HANG.one : HANG.hold); C.hang = Math.max(0, C.hang + (over > 0 ? over / HANG.slip : -HANG.rest) * dt); if (C.hang >= 1) offTop(C, s, HANG.off, was, true);
}
// the car itself, once a tick after the bodies have moved
export function carStep(dt) {
  const C = W.car, d = C.by == null ? null : W.soldiers[C.by], T = C.ctl, v = C.vel; if (d && (d.full || d.gone || d.dormant || d.pilot == null && C.bot !== d.id)) getOut(W, d); const by = C.by == null ? null : d;
  const wet = overWater(W, C.pos), under = Math.min(rayEnv(C.pos, DOWN), wet);
  if (!by) { T.x = T.z = 0; T.y = under > DRIVE.hover + 0.02 ? -Math.min(DRIVE.sink, (under - DRIVE.hover) * 3) : wet < DRIVE.hover - 0.02 ? Math.min(DRIVE.sink, (DRIVE.hover - wet) * 3) : 0; T.face = null; }
  // past the city's edge there is no air for its engine: it goes on as it went, and some seconds later it stands in its place again
  const out = overEdge(C.pos); if (out) { T.x = T.y = T.z = 0; T.face = null; C.lost = (C.lost || 0) + dt; if (C.lost > BRINK.car && C.by == null && C.mate == null && C.top == null) { const P = PARK[W.map]; C.pos.fromArray(P.at); v.set(0, 0, 0); C.yaw = P.yaw; C.lost = 0; } } else if (C.lost) C.lost = 0;
  const going = T.x * T.x + T.y * T.y + T.z * T.z > 0.01, k = out ? 0 : Math.min(1, (going ? DRIVE.gain : DRIVE.ease) * dt);
  v.x += (T.x - v.x) * k; v.z += (T.z - v.z) * k; v.y += (T.y - v.y) * Math.min(1, k * 1.5); if (!going && v.lengthSq() < 0.0025) v.set(0, 0, 0);
  if (T.face) { // (round to his look, the short way, no faster than it can)
    const s = dsin(C.yaw), c = dcos(C.yaw), cross = c * T.face[0] - s * T.face[1], dot = s * T.face[0] + c * T.face[1], off = datan2(cross, dot); C.yaw += clamp(off * Math.min(1, 8 * dt), -DRIVE.turn * dt, DRIVE.turn * dt); if (C.yaw > Math.PI) C.yaw -= 2 * Math.PI; else if (C.yaw < -Math.PI) C.yaw += 2 * Math.PI;
  }
  if (shared(C)) for (const k of ['mate', 'top']) { const s = C[k] == null ? null : W.soldiers[C[k]]; if (s && (s.full || s.gone || s.dormant || s.pilot == null)) { if (k === 'top') offTop(C, s, 0, v); else getOut(W, s); } }
  C.pos.addScaledVector(v, dt); let hard = 0;
  for (let n = 0; n < 2; n++) for (const z of DRIVE.balls) for (const y of [0, 0.75]) { // (two rounds: out of one wall may be into the next)
    place(C, [0, y, z], _p); const res = nearestSurface(_p, _n, DRIVE.r); if (!(res.d < DRIVE.r)) continue; C.pos.addScaledVector(_n, DRIVE.r - res.d); const into = v.dot(_n); if (into < 0) { v.addScaledVector(_n, -into * (into < -3 ? 1 + DRIVE.bump : 1)); hard = Math.max(hard, -into); }
  }
  if (hard > 5) emit('car', { what: 'bump', id: C.by ?? -1, speed: hard });
  if (by) sit(C, by);
  if (shared(C)) topStep(C, hard, dt);
  // who is in its way: put beside it, and thrown when it comes at him fast
  const [hx, hy, hz] = DRIVE.half, sn = dsin(C.yaw), cs = dcos(C.yaw);
  for (const s of W.soldiers) {
    if (s === by || s.drives || s.dormant || s.gone || s.heldBy) continue; _o.subVectors(s.pos, C.pos); if (Math.abs(_o.y - 0.5) > hy + 0.4 || _o.x * _o.x + _o.z * _o.z > 16) continue;
    const x = _o.x * cs - _o.z * sn, z = _o.x * sn + _o.z * cs, r = R * 0.7, ox = hx + r - Math.abs(x), oz = hz + r - Math.abs(z); if (ox <= 0 || oz <= 0) continue;
    if (ox < oz) _w.set(Math.sign(x || 1) * cs, 0, -Math.sign(x || 1) * sn); else _w.set(Math.sign(z || 1) * sn, 0, Math.sign(z || 1) * cs); s.pos.addScaledVector(_w, Math.min(ox, oz));
    const comes = v.dot(_w), rel = _o.copy(v).sub(s.vel).dot(_w); if (rel <= 0) continue; s.vel.addScaledVector(_w, rel);
    if (rel > DRIVE.hit && comes > 1 && /* (one that stands throws nobody: who runs into it is only stopped) */ !towed(s)) { for (const l of [s.line2, s.line]) if (l) releaseLine(s, false, l); s.vel.y = Math.max(s.vel.y, DRIVE.up); s.contact = s.crawl = s.absorb = s.run = s.ledge = null; s.grab = false; s.stunT = Math.max(s.stunT, W.tick + Math.round(DRIVE.stun * 60)); emit('car', { what: 'hit', id: s.id, by: C.by ?? -1, speed: rel }); if (W.chase && by) hitCop(s, by); }
  }
}
export function carMix(w, mix) { const C = w.car; mix(-29); mix(C.by ?? -1); mix(C.yaw); if (C.lost) mix(C.lost); for (const v of [C.pos, C.vel]) { mix(v.x); mix(v.y); mix(v.z); } if (shared(C)) { mix(C.mate ?? -1); mix(C.top ?? -1); mix(C.hang); } }
// a bot at the wheel of it (the op `wheel`)
export function takeWheel(s) { const C = W.car; if (!C || !shared(C) || C.by != null) return false; C.bot = s.id; getIn(C, s); return true; }
