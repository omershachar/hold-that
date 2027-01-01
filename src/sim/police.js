/* Police anywhere: a policeman more, put into any battle of your own at any moment (sandbox.js, the op 'cop').
   In a chase he joins the ones there (chase.js, chaseMore). Everywhere else he is one of W.police: a bot of an army of their own, on the side against whoever asked, with a sword that is drawn as a rod. He thinks as any bot of that room does, but the
   players are all he sees (mind/sense.js, enemyList), and his first blow takes the sword out of a player's hand instead of freezing him (rod): the next one freezes, as anybody's would.
   Somebody can be tagged (tagFor, W.wanted: his id): every policeman goes after him and nobody else, whichever side he is on, for theirs is always the other one. With nobody tagged, or while he is out, they are after the players again.
   A world nobody asks in has no W.police, and plays and hashes as it always did */
import { standUp } from './seat.js';
import * as THREE from 'three';
import { R, EYE, V3, dcos, dsin } from './constants.js';
import { W, emit, rand } from './ctx.js';
import { makeArmy, makeSoldier } from './world.js';
import { issueLoadout, disarm } from './weapons.js';
import { faceBody, initOrders } from './ai.js';
import { isActive, lowerGuard } from './combat.js';
import { los, rayEnv } from './physics.js';
import { knockBlade } from './blade.js';
import { POLICE, chaseMore } from './chase.js';
import { takeOut } from './sandbox.js';
import { finish } from './world.js';

/* most: how many there are at once, the chase's own among them (chaseplay.js draws that many). near, far: metres from him that one comes in at. drop: metres down to something to stand on, where there is weight, that it is first looked for within.
   lost: metres from every player beyond which, where there is weight, one that stays there `wait` seconds comes in again near one. reel: seconds a rod's blow takes his hands */
export const COPS = { most: 32, near: 9, far: 18, drop: 8, lost: 50, wait: 6, reel: 0.7 };
const _a = V3(), _b = V3(), _d = V3(), DOWN = V3(0, -1, 0);

// a place near him with nothing between: before him first, then anywhere round him, nearer each time; where there is weight, on whatever is under it
function placeNear(s, me) {
  const heavy = W.gravity > 0; let ok = false, fx = me.aim.x, fz = me.aim.z; const fl = Math.sqrt(fx * fx + fz * fz); if (fl > 1e-3) { fx /= fl; fz /= fl; } else { fx = 0; fz = -1; }
  for (let i = 0; i < 60 && !ok; i++) {
    const d = (COPS.near + rand(COPS.far - COPS.near)) * (1 - i / 80), a = (rand() * 2 - 1) * (i < 20 ? 0.6 : Math.PI), c = dcos(a), n = dsin(a); _d.set(fx * c - fz * n, heavy ? 0 : (rand() * 2 - 1) * 0.5, fx * n + fz * c).normalize();
    _b.copy(me.pos); if (heavy) _b.y += EYE; _a.copy(_b).addScaledVector(_d, d + 1.5); if (!los(_b, _a)) continue; _a.copy(_b).addScaledVector(_d, d);
    if (heavy) { let y = _a.y - rayEnv(_a, DOWN); if (W.groundAt) y = Math.max(y, W.groundAt(_a.x, _a.z)); if (i < 40 && _a.y - y > COPS.drop) continue; _a.y = y + R + 0.02; }
    ok = Number.isFinite(_a.y);
  }
  if (!ok) _a.copy(me.pos).addScaledVector(me.fwd, 2 * R + 0.3); // (no room anywhere: right beside him)
  s.pos.copy(_a); s.vel.set(0, 0, 0); s.contact = null; s.crawl = null; s.grab = true; s.home = s.pos.clone(); s.ai.think = 0; s.farT = W.time; faceBody(s);
}
const inRoom = s => !s.gone && !s.dormant;
export const copsNow = w => (w.chase ? w.chase.cops : w.police || []).filter(inRoom).length;
const playerNear = s => { let best = null, bd = Infinity; for (const p of W.pilots) { const o = p.soldier; if (!o || o.gone || o.army.side === s.army.side) continue; const d = o.pos.distanceToSquared(s.pos); if (d < bd) { bd = d; best = o; } } return best; };

// the one they are all after, while he is up
export const wantedNow = w => { const s = w.wanted == null ? null : w.soldiers[w.wanted]; return s && !s.gone && isActive(s) ? s : null; };
const sideWith = side => { for (const a of W.armies) if (a.police && a.side !== side) a.side = side; W.enemyCache.clear(); for (const s of W.police || []) { s.ai.target = null; s.ai.goal = null; s.ai.think = 0; s.farT = W.time; } };
// id: who they go after from now on (null: the player who asks). Returns why not, or null
export function tagFor(p, id) {
  const me = p ? p.soldier : W.pilots[0] && W.pilots[0].soldier, s = id == null ? null : W.soldiers[id]; if (!me) return 'Nobody to go after';
  if (id != null && (!s || s.gone || s.dormant || s.orb || s.police || s.cop || s.inmate)) return 'They cannot go after that one';
  callOff(); if (!s) { delete W.wanted; if (!W.chase) sideWith(1 - me.army.side); return null; }
  W.wanted = s.id; if (W.chase) return null; sideWith(1 - s.army.side); return copsNow(W) ? null : addCop(p); // (nobody there to send: one comes)
}
// one more, for the player who asked (or the first there is). Returns why not, or null
export function addCop(p) {
  const me = p ? p.soldier : W.pilots[0] ? W.pilots[0].soldier : null; if (!me) return 'Nobody to go after';
  if (W.chase) return copsNow(W) >= COPS.most ? 'No more fit in here' : chaseMore(p ? p.id : 0);
  const L = W.police || (W.police = []); if (copsNow(W) >= COPS.most) return 'No more fit in here';
  const to = W.call && W.soldiers[W.call.id] || wantedNow(W) || me, side = 1 - to.army.side; let a = W.armies.find(x => x.police); if (!a) { a = makeArmy(W, POLICE, W.armies.length, side, 'sandbox'); a.police = true; initOrders(a); }
  const s = makeSoldier(W, a, 0, a.soldiers.length); s.police = true; s.sbxBot = true; s.backAt = null; (W.ownArms || (W.ownArms = {}))[s.id] = { arms: 'blades', hand: 'blade' }; issueLoadout(s, W);
  if (a.side !== side) sideWith(side); placeNear(s, to); a.soldiers.push(s); a.toons[0].push(s); W.soldiers.push(s); L.push(s); W.enemyCache.clear(); return null; // (who everybody's enemies are is kept from one tick to the next: he is one now)
}
// a rod's blow on a player with a sword in his hand (combat.freezePart sends it here): out of it, and his hands gone for a moment. True: that was all of it
export function rod(o, by) {
  if (o.pilot == null || o.full || !o.blade || o.hand !== 'blade' || o.stowed || o.shieldT > W.time) return false;
  _a.subVectors(o.pos, by.pos); if (_a.lengthSq() < 1e-6) _a.set(1, 0, 0); _a.normalize(); lowerGuard(o); knockBlade(o, _a);
  o.staggerT = Math.max(o.staggerT, W.time + COPS.reel); o.slashCd = Math.max(o.slashCd, COPS.reel); o.vel.addScaledVector(_a, W.gravity > 0 ? 3 : 1.6);
  emit('chase', { what: 'shock', id: o.id, by: by.id, disarmed: true, at: o.pos.toArray() }); return true;
}
// (every tick) where there is weight one he has left far behind comes in again near him
export function policeStep(dt) {
  if (W.call) callStep(dt); if (!(W.gravity > 0) || !W.police) return;
  for (const s of W.police) { if (!inRoom(s) || !isActive(s) || s.pin) continue; const me = wantedNow(W) || playerNear(s); if (!me || !isActive(me) || me.pos.distanceTo(s.pos) < COPS.lost) { s.farT = W.time; continue; } if (W.time - s.farT > COPS.wait) placeNear(s, me); }
}

/* The police called on somebody (the op 'cop' with call: his id). It rings, they answer, their car flies in and three get out, and all of them go after him and nobody else (W.wanted). A blow of a rod, or one of them close beside him a moment, and he is held: he does nothing more and nothing can hurt him.
   The car comes to him, he is put in, it flies off with him and every policeman, and he is out of this battle for good (gone: nothing brings him back). One call at a time: a second one waits its turn (Q.next), and the same one again is one more policeman.
   ring: seconds it rings. men: how many come. far: metres off the car comes in from, at most, and stop: where it stops; room: metres of clear way it needs. speed: m/s. near: metres that count as close, grab: seconds of that. give: seconds with none of them near him after which they come in again by him.
   more: seconds between the ones sent for those who are out. put: seconds from held to in the car. off: seconds the car is seen leaving. land: metres from him that it comes down where there is a floor, floor: seconds he is on it, door: metres from its middle to where he is put in */
export const CALL = { ring: 2.4, men: 3, far: 60, stop: 9, room: 7, speed: 34, near: 2.4, grab: 0.45, give: 7, more: 4, put: 1.8, off: 2.6, land: 5, floor: 1.5, door: 1.9 };
const say = (what, id, more) => emit('police', { what, id, ...more }), stage = (Q, k) => { Q.stage = k; Q.t = W.time; };
export const mayCall = s => !!s && !s.gone && !s.orb && !s.police && !s.cop && !s.inmate && !s.nabbed && s.pilot == null;
export function callOn(p, id, cuff = false) {
  const s = W.soldiers[id]; if (W.chase || !mayCall(s)) return 'They cannot go after that one'; const Q = W.call;
  if (Q && Q.id === id && Q.stage === 'hunt') return addCop(p); if (Q && Q.id === id) return null;
  if (Q && Q.stage !== 'ring' && Q.stage !== 'hunt') { Q.next = id; if (cuff) Q.nextCuff = true; return null; }
  W.call = { id, by: p ? p.id : 0, stage: 'ring', t: W.time, near: 0, farT: W.time, moreT: W.time, car: null, next: null }; if (cuff) W.call.cuff = true; W.wanted = id; if (W.police && W.police.length) sideWith(1 - s.army.side); say('ring', id); return null;
}
export function callOff() { if (!W.call) return; const s = W.soldiers[W.call.id]; if (s && s.nabbed && !s.gone) { s.nabbed = false; if (W.call.cuff) s.noHands = s.prone = false; } W.call = null; }
// the longest clear way out from him, for the car to come in by: up first where there is weight
function wayIn(him, out) {
  let best = 0; const heavy = W.gravity > 0; _a.copy(him.pos); if (heavy) _a.y += 1.2;
  for (let i = 0; i < 26; i++) { const y = heavy ? 0.12 + rand() * 0.8 : rand() * 2 - 1, a = rand() * 2 * Math.PI, h = Math.sqrt(Math.max(0, 1 - y * y)); _d.set(dcos(a) * h, y, dsin(a) * h); const l = Math.min(CALL.far, rayEnv(_a, _d) - 2.2); if (l > best) { best = l; out.copy(_d); } }
  return best;
}
function sendCar(Q, him) { const dir = V3(), l = wayIn(him, dir); if (l < CALL.room) { Q.car = null; return; } Q.car = { pos: him.pos.clone().addScaledVector(dir, l), vel: V3(), to: him.pos.clone().addScaledVector(dir, Math.min(CALL.stop, l * 0.6)), dir }; }
// towards where it is going, slower as it gets there. True: it is there
function drive(car, dt) { _d.subVectors(car.to, car.pos); const d = _d.length(), v = Math.min(CALL.speed, 3 + d * 2.2); if (d <= v * dt) { car.pos.copy(car.to); car.vel.set(0, 0, 0); return true; } car.vel.copy(_d).multiplyScalar(v / d); car.pos.addScaledVector(car.vel, dt); return false; }
const up = s => inRoom(s) && isActive(s) && !s.nabbed;
function getOut(Q, him, n) { for (let i = 0; i < n; i++) { if (copsNow(W) >= COPS.most) { const o = W.police.find(x => inRoom(x) && x.full); if (o) takeOut(o); } if (addCop(null)) break; const s = W.police[W.police.length - 1]; if (Q.car && !W.gravity) { const a = i / n * 2 * Math.PI; _a.copy(Q.car.pos); _a.x += dcos(a) * 1.7; _a.y += dsin(a) * 1.7; if (los(Q.car.pos, _a) && los(_a, him.pos)) { s.pos.copy(_a); s.home = s.pos.clone(); faceBody(s); } } } }
// he is theirs
function nab(Q, him) {
  him.nabbed = true; lowerGuard(him); disarm(him); him.arc = null; him.grab = false; him.contact = null; him.crawl = null; him.respawnAt = him.shatterAt = him.outT = null; him.vel.set(0, 0, 0); him.spin.set(0, 0, 0);
  const near = W.police.filter(up).sort((a, b) => a.pos.distanceToSquared(him.pos) - b.pos.distanceToSquared(him.pos)); Q.held = near.slice(0, 2); for (const s of near) { s.nabbed = true; s.arc = null; s.vel.set(0, 0, 0); }
  if (him.sits != null) standUp(him); Q.at = him.pos.clone(); const was = Q.car; if (was) { was.dir.subVectors(was.pos, him.pos); if (los(him.pos, was.pos) && was.dir.length() > 4.2) { was.dir.normalize(); was.to.copy(him.pos).addScaledVector(was.dir, 4); } else sendCar(Q, him); } else sendCar(Q, him); if (Q.car) { const l = Math.min(4, Q.car.pos.distanceTo(him.pos)); Q.car.to.copy(him.pos).addScaledVector(Q.car.dir, l); }
  if (Q.cuff) { him.noHands = true; Q.held = near.slice(0, 3); Q.dir = V3(); Q.up = V3(); landCar(Q, him); wayOut(Q, him); }
  say('held', him.id); stage(Q, 'held');
}
// (a call with `cuff`, where there is weight) caught in the air he comes down first, and the car comes down beside him, on the side with room for it: he is walked to it. No floor near under him, or no room: it is as it was, he is lifted to it
function landCar(Q, him) {
  if (!(W.gravity > 0)) return; let y = Q.at.y - rayEnv(Q.at, DOWN); if (W.groundAt) y = Math.max(y, W.groundAt(Q.at.x, Q.at.z)); y += R + 0.02; if (!Number.isFinite(y) || Q.at.y - y > COPS.drop) return; Q.floor = Math.min(y, Q.at.y); if (!Q.car) return;
  _b.copy(Q.at); _b.y = Q.floor + 0.3; const d = V3().subVectors(Q.car.pos, him.pos).setY(0); if (d.lengthSq() < 0.01) d.set(1, 0, 0); d.normalize();
  for (let i = 0; i < 8; i++) { const a = (i + 1 >> 1) * (i & 1 ? 1 : -1) * Math.PI / 4, c = dcos(a), n = dsin(a); _d.set(d.x * c - d.z * n, 0, d.x * n + d.z * c); if (rayEnv(_b, _d) < CALL.land + 1.5) continue; const to = V3().copy(_b).addScaledVector(_d, CALL.land), side = V3(-_d.z, 0, _d.x); if (rayEnv(to, side) < 3 || rayEnv(to, side.negate()) < 3) continue; /* (it stands side on to him) */ Q.car.to.copy(to); Q.car.dir.copy(_d); Q.down = true; return; }
}
// (a call with `cuff`) which way he is taken: to the car, level where there is weight, and in the floating room with his own head up, so that he is turned as little as can be
function wayOut(Q, him) {
  if (Q.down) Q.dir.copy(Q.car.dir); else if (Q.car) Q.dir.subVectors(Q.car.pos, him.pos); else Q.dir.copy(him.fwd); if (W.gravity > 0) { Q.up.set(0, 1, 0); Q.dir.y = 0; } else Q.up.copy(him.up);
  if (Q.dir.lengthSq() < 0.01) Q.dir.copy(him.fwd); if (W.gravity > 0) Q.dir.y = 0; if (Q.dir.lengthSq() < 1e-6) Q.dir.set(1, 0, 0); Q.dir.normalize();
  Q.up.addScaledVector(Q.dir, -Q.up.dot(Q.dir)); if (Q.up.lengthSq() < 0.02) { Q.up.copy(him.fwd).addScaledVector(Q.dir, -him.fwd.dot(Q.dir)); if (Q.up.lengthSq() < 0.02) Q.up.set(Q.dir.y, Q.dir.z, Q.dir.x).addScaledVector(Q.dir, -(Q.dir.y * Q.dir.x + Q.dir.z * Q.dir.y + Q.dir.x * Q.dir.z)); } Q.up.normalize();
}
// his body turned that way, a part of it a tick: his front along f, his head along u (a pilot's own frame looks along -Z, so f is its back)
const _m = new THREE.Matrix4(), _x = V3(), _z = V3(), _tq = new THREE.Quaternion();
function turnTo(s, f, u, dt) {
  s.spin.set(0, 0, 0); _z.copy(f).negate(); _x.crossVectors(u, _z); _tq.setFromRotationMatrix(_m.makeBasis(_x, u, _z)); const c = s.ai.cmd.q, d = c[0] * _tq.x + c[1] * _tq.y + c[2] * _tq.z + c[3] * _tq.w < 0 ? -1 : 1, k = Math.min(1, dt * 9);
  _tq.set(c[0] + (d * _tq.x - c[0]) * k, c[1] + (d * _tq.y - c[1]) * k, c[2] + (d * _tq.z - c[2]) * k, c[3] + (d * _tq.w - c[3]) * k); if (_tq.lengthSq() < 1e-6) return; _tq.normalize(); c[0] = _tq.x; c[1] = _tq.y; c[2] = _tq.z; c[3] = _tq.w;
}
// where they have him: one at each arm, half a step ahead, turned the way he is taken; the third before him, face to face, with the rod. While he is on the floor the two stand over him, and nobody is at his arms
function escort(Q, him, dt) {
  _x.crossVectors(Q.up, Q.dir); turnTo(him, Q.dir, Q.up, dt); const k = Math.min(1, dt * 7);
  Q.held.forEach((s, i) => { _a.copy(him.pos); if (i < 2) _a.addScaledVector(_x, i ? -0.8 : 0.8).addScaledVector(Q.dir, 0.25); else _a.addScaledVector(Q.dir, 1.45); s.pos.lerp(_a, k); s.vel.set(0, 0, 0); if (i < 2 && !him.prone) turnTo(s, Q.dir, Q.up, dt); else { _d.subVectors(him.pos, s.pos); _d.addScaledVector(Q.up, -_d.dot(Q.up)); if (_d.lengthSq() > 1e-6) turnTo(s, _d.normalize(), Q.up, dt); } });
  // (thrown down where there is a floor, and pulled up again when the car is nearly there)
  const t = W.time - Q.t; if (Q.floor == null || Q.at.y <= Q.floor + 0.1) Q.landT ??= W.time; if (W.gravity > 0) him.grab = !!him.contact; /* (what is drawn on the floor is somebody who holds on to it) */ if (Q.floor != null && Q.at.y > Q.floor) Q.at.y = Math.max(Q.floor, Q.at.y - (2 + t * W.gravity) * dt);
  him.prone = W.gravity > 0 && Q.stage === 'held' && Q.landT != null && W.time - Q.landT < CALL.floor;
  if (W.time - (Q.hitT || 0) > 0.5) { Q.hitT = W.time; const n = Q.held.length, by = him.prone || n < 3 ? Q.held[(Q.hits = (Q.hits | 0) + 1) % Math.max(1, n)] : Q.held[2]; if (by) by.swingAt = W.tick; say('blow', him.id, { by: by ? by.id : -1, at: him.pos.toArray() }); }
}
// (they do not mess about with him: thrown down where there is a floor, and a rod on him every half second until he is in the car)
const rough = (Q, him) => { if (W.gravity > 0 && Q.stage === 'held') him.prone = true; else him.prone = false; if (W.time - (Q.hitT || 0) > 0.5) { Q.hitT = W.time; const by = Q.held[(Q.hits = (Q.hits | 0) + 1) % Math.max(1, Q.held.length)]; if (by) by.swingAt = W.tick; say('blow', him.id, { by: by ? by.id : -1, at: him.pos.toArray() }); } };
const beside = (Q, him, dt) => Q.held.forEach((s, i) => { _a.copy(him.pos); _b.set(him.fwd.z, 0, -him.fwd.x); if (_b.lengthSq() < 1e-4) _b.set(1, 0, 0); _a.addScaledVector(_b.normalize(), i ? -0.95 : 0.95); s.pos.lerp(_a, Math.min(1, dt * 5)); s.vel.set(0, 0, 0); });
// a blow of a rod on the one they came for (combat.freezePart): that is him held, and nothing freezes. True: that was all of it
export function caught(s, by) { const Q = W.call; if (!Q || Q.stage !== 'hunt' || Q.id !== s.id || !by || !by.police) return false; Q.near = CALL.grab; return true; }
function callStep(dt) {
  const Q = W.call, him = W.soldiers[Q.id], t = W.time - Q.t;
  if (!him || him.gone && Q.stage !== 'off') { W.call = null; delete W.wanted; return; }
  if (Q.stage === 'ring') { if (t >= CALL.ring && !him.dormant) { sendCar(Q, him); say('come', him.id); stage(Q, 'drive'); } }
  else if (Q.stage === 'drive') { if (!Q.car || drive(Q.car, dt) || t > 6) { if (him.dormant) return; W.wanted = him.id; if (W.police && W.police.length) sideWith(1 - him.army.side); getOut(Q, him, CALL.men); Q.farT = Q.moreT = W.time; say('hunt', him.id); stage(Q, 'hunt'); } }
  else if (Q.stage === 'hunt') {
    if (him.dormant) { Q.near = 0; Q.farT = W.time; return; } const men = (W.police || []).filter(up);
    if (men.length < CALL.men && W.time - Q.moreT > CALL.more) { Q.moreT = W.time; getOut({ car: null }, him, CALL.men - men.length); }
    let d = Infinity; for (const s of men) d = Math.min(d, s.pos.distanceTo(him.pos)); if (Q.near < CALL.grab) Q.near = d < CALL.near * (t > 15 ? 2 : 1) ? Q.near + dt : Math.max(0, Q.near - dt);
    if (d < 8) Q.farT = W.time; if (men.length && W.time - Q.farT > (him.full ? 1.5 : t > 15 ? CALL.give / 3 : CALL.give)) { Q.farT = W.time; for (const s of men.slice(0, 2)) { placeNear(s, him); _d.subVectors(s.pos, him.pos); const l = _d.length(); if (l > 5) s.pos.copy(him.pos).addScaledVector(_d, 5 / l); } }
    if (Q.near >= CALL.grab && men.length) nab(Q, him);
  } else if (Q.stage === 'held') {
    him.pos.copy(Q.at); him.vel.set(0, 0, 0); him.stunT = W.tick + 3; if (Q.cuff) escort(Q, him, dt); else { beside(Q, him, dt); rough(Q, him); } const there = !Q.car || drive(Q.car, dt); if ((there && !(Q.cuff && !(W.time - Q.landT > CALL.floor + 0.6))) || t > 6) { say('in', him.id); stage(Q, 'put'); }
  } else if (Q.stage === 'put') {
    const k = Math.min(1, t / CALL.put); him.pos.copy(Q.at); if (Q.down) him.pos.addScaledVector(Q.car.dir, k * (CALL.land - CALL.door)); else if (Q.car) him.pos.lerp(Q.car.pos, k * 0.75); him.vel.set(0, 0, 0); him.stunT = W.tick + 3; if (Q.cuff) escort(Q, him, dt); else { beside(Q, him, dt); rough(Q, him); }
    if (k >= 1) { him.nabbed = false; takeOut(him); him.jailed = true; for (const s of W.police) if (!s.gone) { s.nabbed = false; takeOut(s); } W.police = []; delete W.wanted; W.enemyCache.clear(); say('jail', him.id); stage(Q, 'off'); if (Q.car && Q.down) Q.car.dir.setY(0.8).normalize(); if (Q.car) Q.car.to.copy(Q.car.pos).addScaledVector(Q.car.dir, CALL.far); }
  } else { if (Q.car) { _d.copy(Q.car.dir); Q.car.vel.addScaledVector(_d, 26 * dt); Q.car.pos.addScaledVector(Q.car.vel, dt); } if (t > CALL.off) { const side = him.army.side; if (!W.training && !W.sandbox && !W.soldiers.some(s => s.army.side === side && !s.gone && !s.orb)) finish(1 - side, 'jail', him); const next = Q.next, by = W.pilots[Q.by], cuff = !!Q.nextCuff; W.call = null; if (next != null && mayCall(W.soldiers[next])) callOn(by, next, cuff); } }
}
