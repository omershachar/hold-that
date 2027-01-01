// Flash guns: hit zones, per-part freezing, shots for pilots and the AI.
import { shock, hitCop } from './chase.js';
import { scare, EYES, personAlong, shootPerson } from './people.js';
import { robotAlong, hitRobot } from './robot.js';
import { rod, caught } from './police.js';
import * as THREE from 'three';
import { R, V3, FIGURE, EYE, CROUCH, PRONE, SLIDE, TUNE, TUCK, SHOT, MG, SHOTGUN, MASS, GATE_Z, GUARD, GRAV, M24, RANGE, STAR, BRACE, dcos, dacos } from './constants.js';
import { W, emit, gauss } from './ctx.js';
import { braceK } from './brace.js';
import { rayEnv, raySphere, applyImpulse, capSpin, anchored } from './physics.js';
import { arenaOut, dropFlag } from './modes.js';
import { spared } from './games.js';
import { dropWeapons } from './loose.js';
import { releaseLine } from './line.js';
import { mineAlong, setOff } from './mine.js';
import { aimAssistHand } from './aimassist.js';

const _v = V3(), _l = V3(), _q = new THREE.Quaternion(), _d = V3(), _o = V3(), _aim = V3();

// how big a body is to what is aimed at it: smaller for a moment in an air roll (GRAV.rollR), and R everywhere else
export const hitR = (w, s) => (s.prone ? PRONE.r : w.tick < s.smallT || s.crouched ? GRAV.rollR : R) * (s.scale || 1); // (the world is a parameter: it reads no other.) A soldier's optional `scale` also sizes its hit shape: bigger is easier to hit, smaller harder
export const isActive = s => !s.full && !s.disabled; // can still fight; also what the win check counts

// the way a suit is turned as it is drawn: where it faces with its tumble on top (render.js), but for a pilot held, whose own look turns with the pair, and one let go until he is upright (ownTurn, physics.js). What you see is what you hit: by the way he faced alone,
// a shot at a tumbling man's head froze his legs. (A spin that never ended made flyers hard to freeze by this; it ends now, SPIN.settle)
export const drawnQ = (s, out) => { out.copy(s.q); if (s.tq && !s.ownTurn && !(s.heldBy && s.pilot != null)) out.multiply(s.tq); return out; };
// a man lying flat: his head is the way he looks, his legs behind, and what is between is his body (an arm is never the part: they are under him)
const _pz = V3(), _pa = V3();
const proneZone = (s, p) => { _pz.subVectors(p, hitAt(s)); _pz.addScaledVector(s.up, -_pz.dot(s.up)); _pa.copy(s.aim).addScaledVector(s.up, -s.aim.dot(s.up)).normalize(); const f = _pz.dot(_pa); return f > 0.12 ? 'head' : f < -0.12 ? 'legs' : 'torso'; };
// which body part does a world hit point correspond to
export function zoneOf(s, hitPoint) {
  if (s.prone) return proneZone(s, hitPoint);
  _l.subVectors(hitPoint, s.pos); drawnQ(s, _q).invert(); _l.applyQuaternion(_q); if (s.scale) _l.multiplyScalar(1 / s.scale); // local: X right, Y head, Z chest (a soldier's `scale` stretches the figure, so the point is read at the figure's own size)
  // knees drawn up in front of the chest: theirs is what lands within TUCK.cone of the line they are held along, below the head. Beside them an arm is open, and from the side or behind they cover nothing
  if (s.tucked && _l.y < 0.55 && _l.z * Math.sqrt(1 - TUCK.lift * TUCK.lift) + _l.y * TUCK.lift > TUCK.cone * _l.length()) return 'legs';
  return partAt(_l);
}
const partAt = l => l.y > 0.55 ? 'head' : l.y < -0.15 ? 'legs' : Math.abs(l.x) > 0.33 ? 'arms' : 'torso';
// which part a shot along unit d lands on. What it can hit is the ball round the suit (hitR), and `at` is where it went into that: a metre short of the man, so from above a shot at his chest read as his head
// and from below as his legs. The part is read where the shot meets the figure drawn (FIGURE), or, past it but inside the ball, where it goes by his middle nearest. A tucked man's knees are asked first, as ever
const _zo = V3(), _zd = V3();
export function zoneAlong(s, at, d) {
  if (s.tucked && zoneOf(s, at) === 'legs') return 'legs';
  if (s.prone) return proneZone(s, at);
  drawnQ(s, _q).invert(); _zo.subVectors(at, s.pos).applyQuaternion(_q); if (s.scale) _zo.multiplyScalar(1 / s.scale); _zd.copy(d).applyQuaternion(_q);
  const F = FIGURE, k = F.wide / F.deep, oz = _zo.z * k, dz = _zd.z * k, a = _zd.x * _zd.x + dz * dz, b = _zo.x * _zd.x + oz * dz, c = _zo.x * _zo.x + oz * oz - F.wide * F.wide;
  // the column's sides (a circle once z is stretched), then its ends: how far along the shot it is inside both
  const disc = b * b - a * c, by = Math.max(0, -_zo.dot(_zd)); let t = 0;
  const y0 = _zd.y ? (F.lo - _zo.y) / _zd.y : _zo.y >= F.lo && _zo.y <= F.hi ? -Infinity : Infinity, y1 = _zd.y ? (F.hi - _zo.y) / _zd.y : -y0, in0 = Math.min(y0, y1), in1 = Math.max(y0, y1);
  if (a < 1e-9) t = c <= 0 ? Math.max(0, in0) : by;
  else { const near = -b / a, h = disc > 0 ? Math.sqrt(disc) / a : 0; t = disc > 0 && Math.max(near - h, in0) <= Math.min(near + h, in1) ? Math.max(0, near - h, in0) : by; }
  _l.copy(_zo).addScaledVector(_zd, t); return partAt(_l);
}

// The guard. `d` is the way the thing arriving travels: a guard stops what comes from inside the cone round its owner's look, nothing else
const guardCone = o => W.brace && o.braceT >= 0 && o.hand === 'blade' ? dcos(dacos(GUARD.cone) * (1 + (BRACE.guard - 1) * braceK(W, o))) : o.twoT >= 0 ? GUARD.two : GUARD.cone; // (two hands on one sword cover a wider front: the brace draft)
export const guards = (o, d) => o.guard && !o.full && o.aim.dot(d) < -guardCone(o);
// There is one rule for everything, a swing, a thrown blade and a shot: where it lands. A raised guard covers the part of the body within its cone round the way its owner looks,
// and what lands at `at` inside that cover is stopped, whichever way it was travelling; what lands on the flank or the back is not. The Drift's claws and a whip still read guards (above)
const _gc = V3();
export const covers = (o, at) => o.guard && !o.full && _gc.subVectors(at, o.pos).normalize().dot(o.aim) > guardCone(o);
// a cut from `by`, going in at `at`: covered as anything is, or when the guard faces the one who cuts and the blade goes in on the front of the body. (Chest to chest a blade comes in round the side, past the cone, and a guard held square at him stopped nothing. From one in front of him the side of the chest is the front too: as deep as the drawn torso's own radius. The longsword's arc is wider and comes in from farther round: all of him, as long as he faces the man)
const _gb = V3();
export const coversCut = (o, by, at) => covers(o, at) || (o.guard && !o.full && _gb.subVectors(at, o.pos).dot(o.aim) > (W.longsword ? -0.5 : W.crouch ? -0.23 : 0) && _gb.subVectors(by.pos, o.pos).normalize().dot(o.aim) > guardCone(o));
export const stops = (o, d, at) => covers(o, at);
export function lowerGuard(s) { if (s.guard) { s.guard = false; s.guardDownT = W.time; } }
// a guard stopped something (kind: 'shot', 'cut' or 'blade'). In its first moment that is a parry and the blade stays up; after that the blade is knocked down for a while. Returns whether it was a parry.
// `sweep`: the way the blade that struck it was going, a unit vector in the room; none for a shot or a throw, which no angle of the blade is better for. Both hands and a blade across the sweep hold (held)
export function guardStops(o, by, kind, at, sweep = null) {
  const keen = W.time - o.guardT <= GUARD.window, held = guardHolds(o, sweep), ps = pilotStats(o); if (ps) { ps.blocks++; if (keen) ps.parries++; }
  if (keen && kind === 'cut') o.riposteT = W.time; // (his stab out of it is the quick one: blade.startArc)
  if (!keen && !held) { lowerGuard(o); o.guardCd = W.time + GUARD.knock; }
  emit('guard', { id: o.id, by: by ? by.id : -1, kind, keen, ...(held ? { held } : {}), at: at.toArray() }); return keen;
}
// the side a guard faces (guardG: right and up as its owner looks, a unit vector): the blade is held square to it, so it lies across anything that sweeps along it, from either end
const _gu = V3(), _gr = V3();
export function sideOf(o, sweep) { // a way through the room as [right, up] in o's own view, or null when it runs along his look
  const a = o.aim; _gu.copy(o.up).addScaledVector(a, -o.up.dot(a)); if (_gu.lengthSq() < 1e-6) _gu.copy(o.fwd).addScaledVector(a, -o.fwd.dot(a)); _gu.normalize(); _gr.crossVectors(a, _gu);
  const x = sweep.x * _gr.x + sweep.y * _gr.y + sweep.z * _gr.z, y = sweep.x * _gu.x + sweep.y * _gu.y + sweep.z * _gu.z, l = Math.hypot(x, y);
  return l < 0.35 ? null : [x / l, y / l];
}
export const guardCrosses = (o, sweep) => { const p = sweep && sideOf(o, sweep); return !p || Math.abs(p[0] * o.guardG[0] + p[1] * o.guardG[1]) >= GUARD.line; }; // (a stab comes straight in: any angle turns the point aside)
export const guardHolds = (o, sweep) => o.twoT >= 0 && guardCrosses(o, sweep);

// where a ray from `origin` along unit d meets a soldier's hit sphere, or -1: where it goes in, and from inside it (a muzzle at arm's length, the one held in your grip), where it passes
// nearest his middle, as a cut lands, not where it would come out of his far side
const _so = V3(), _pc = V3();
// where a shot's ball is: on the body's centre, but a man lying flat is a small ball PRONE.drop under it, on the floor
const hitAt = s => s.prone ? _pc.copy(s.pos).addScaledVector(s.up, -PRONE.drop) : s.pos;
function shotAt(origin, d, s) { if (s.shape) return capsuleAt(origin, d, s); const r = hitR(W, s), c = hitAt(s); _so.subVectors(c, origin); if (_so.lengthSq() < r * r) return Math.max(1e-3, _so.dot(d)); return raySphere(origin, d, c, r); }
// where a ray meets a soldier: his ball, or his capsule when he has one (sim/extras.js `shape`). The re-tests of a beam and a thrown blade's flight ask this
export const rayHits = (origin, d, s) => s.shape ? capsuleAt(origin, d, s) : raySphere(origin, d, hitAt(s), hitR(W, s));
// the capsule is a segment a-b and a radius in his own frame at the figure's size, sized with him as the ball is (hitR / R: his scale, and smaller in an air roll). The ray is put into that frame,
// where it is tested against the segment's side and its two ends; distances come back out at his size. From inside it, as from inside the ball, it lands where the shot passes the segment's middle nearest
const _ca = V3(), _cb = V3(), _co = V3(), _cd = V3(), _cp = V3();
function capsuleAt(origin, d, s) {
  const S = s.shape, k = hitR(W, s) / R, r2 = S.r * S.r; drawnQ(s, _q).invert();
  _ca.fromArray(S.a); _cb.fromArray(S.b).sub(_ca); _co.subVectors(origin, s.pos).applyQuaternion(_q).divideScalar(k).sub(_ca); _cd.copy(d).applyQuaternion(_q);
  const L2 = _cb.lengthSq(), bo = _cb.dot(_co), bd = _cb.dot(_cd), u = L2 > 0 ? Math.min(1, Math.max(0, bo / L2)) : 0;
  if (_cp.copy(_cb).multiplyScalar(u).sub(_co).lengthSq() < r2) return Math.max(1e-3, _cp.copy(_cb).multiplyScalar(0.5).sub(_co).dot(_cd) * k);
  let best = Infinity; const A = L2 - bd * bd;
  if (A > 1e-9) { const B = L2 * _co.dot(_cd) - bo * bd, C = L2 * _co.lengthSq() - bo * bo - r2 * L2, h = B * B - A * C; if (h >= 0) { const t = (-B - Math.sqrt(h)) / A, y = bo + t * bd; if (t > 0 && y >= 0 && y <= L2) best = t; } }
  for (let e = 0; e < 2; e++) { _cp.copy(_co); if (e) _cp.sub(_cb); const b = _cp.dot(_cd), h = b * b - _cp.lengthSq() + r2; if (h >= 0) { const t = -b - Math.sqrt(h); if (t > 0 && t < best) best = t; } }
  return best < Infinity ? best * k : -1;
}
// nearest soldier along a ray before the environment (you shoot past a shield you are carrying; a live enemy in your grip can be hit)
// `through` (an M24's beam): a list to fill. Suits frozen whole do not stop the ray then: the ones it passed before it ended are put in the list, nearest first
export function castShot(shooter, origin, d, through = null, maxDist = Infinity) {
  let t = Math.min(rayEnv(origin, d), maxDist), hit = null;
  for (const s of W.soldiers) { if (s === shooter || s.dormant || (through && s.full) || (shooter && s === shooter.hold && (s.full || s.orb || s.army.side === shooter.army.side))) continue; const ts = shotAt(origin, d, s); if (ts > 0 && ts < t) { t = ts; hit = s; } }
  if (through) { const at = []; for (const s of W.soldiers) { if (!s.full || s === shooter || s.dormant || (shooter && s === shooter.hold)) continue; const ts = rayHits(origin, d, s); if (ts > 0 && ts < t) at.push([ts, s]); }
    at.sort((a, b) => a[0] - b[0] || a[1].id - b[1].id); for (const [, s] of at) through.push(s); }
  return { hit, t };
}

export const eyeOf = (s, out) => out.copy(s.pos).addScaledVector(s.up, s.prone ? EYE - PRONE.eye : s.slide ? EYE - SLIDE.eye : s.crouched ? EYE - CROUCH.eye : EYE); // (a crouched or sliding body's eye is lower, a prone one's is on the floor)

export function pilotStats(s) { return s && s.pilot != null ? W.pilots[s.pilot].stats : null; }

// resolve a shot along dir (unit). `cast` may be passed in when the caller already traced it
// m24: the beam is an M24's. It goes through suits frozen whole, and the first live soldier it meets is locked whole, whatever part it lands on: a frozen part absorbs nothing
// (the lock is a torso's freeze, so the spawn grace, a chest plate and an orb answer it as they answer a shot). Its event says so, and names the frozen suits it passed
// tag: another weapon's name for the shot's event (a machine gun's 'mg'): a flash shot in every other way
// countShot: false for all but the first pellet of a shotgun, which is one shot. blast: what the pellets of one pull share (a Map, by who is hit): a guard that stopped one stops them all, and is met once; a chest plate, or a pool of hits, loses one to them all
export function fireRay(shooter, origin, dir, cast, sentBack = false, m24 = false, tag = null, countShot = true, blast = null) {
  const d = _d.copy(dir).normalize();
  const most = W.ranges && RANGE[m24 ? 'm24' : tag || 'gun'] || Infinity; // (a world made with `ranges`: the shot ends there. The machine gun has none)
  const through = m24 ? [] : null, c = cast || castShot(shooter, origin, d, through, most);
  // a mine before anything else along the shot (mine.js): the shot ends on it, and it goes off, whoever's it is
  const mn = W.mines && W.mines.length ? mineAlong(origin, d, c.t) : null;
  if (mn && through) { for (let i = through.length - 1; i >= 0; i--) if (rayHits(origin, d, through[i]) > mn.t) through.splice(i, 1); }
  const pr = W.people ? personAlong(origin, d, Math.min(mn ? mn.t : c.t, 400, most), blast) : null; // (somebody in the street, before all of that: the shot ends on him)
  const rb = W.robot ? robotAlong(origin, d, Math.min(pr ? pr.t : mn ? mn.t : c.t, 400, most)) : null; // (the companion robot, if nearer than everything else)
  const end = origin.clone().addScaledVector(d, rb ? rb.t : pr ? pr.t : Math.min(mn ? mn.t : c.t, 400, most));
  if (countShot) shooter.shots++;
  const ps = pilotStats(shooter); if (ps && countShot) ps.shots++;
  if (rb) { hitRobot(shooter.id, d, 'shot', blast); emit('shot', { id: shooter.id, army: shooter.army.id, from: origin.toArray(), to: end.toArray(), hit: -1, part: null, absorbed: false, full: false, robot: true, ...(sentBack && { back: true }), ...(m24 ? { weapon: 'm24', through: [] } : tag ? { weapon: tag } : null) }); return { hit: null, part: null, absorbed: false, full: false, end, robot: true }; }
  if (pr) { shootPerson(pr.p, shooter.id, d, blast); emit('shot', { id: shooter.id, army: shooter.army.id, from: origin.toArray(), to: end.toArray(), hit: -1, part: null, absorbed: false, full: false, person: pr.p.id, ...(sentBack && { back: true }), ...(m24 ? { weapon: 'm24', through: [] } : tag ? { weapon: tag } : null) }); return { hit: null, part: null, absorbed: false, full: false, end }; }
  if (mn) { emit('shot', { id: shooter.id, army: shooter.army.id, from: origin.toArray(), to: end.toArray(), hit: -1, part: null, absorbed: false, full: false, mine: mn.m.id, ...(sentBack && { back: true }), ...(m24 ? { weapon: 'm24', through: through.map(s => s.id) } : tag ? { weapon: tag } : null) }); setOff(mn.m, shooter, 'shot'); return { hit: null, part: null, absorbed: false, full: false, end, mine: mn.m.id }; }
  const result = { hit: null, part: null, absorbed: false, full: false, end }, more = m24 ? { weapon: 'm24', through: through.map(s => s.id) } : tag ? { weapon: tag } : null;
  // a flash beam gives the shooter away: whoever it hits, or passes close to, knows where it came from
  alert(shooter, c.hit, origin, d, c.t);
  // a blade held up in the way stops it. In the guard's first moment it goes back out along the guard's own look, once: a shot already sent back is not sent back again
  const met = blast && c.hit ? blast.get(c.hit.id) : null;
  if (c.hit && !sentBack && (met === 'guard' || stops(c.hit, d, end))) {
    const g = c.hit; result.hit = g; result.absorbed = result.guarded = true; if (ps) ps.absorbed++; kick(g, d, end, m24, tag);
    emit('shot', { id: shooter.id, army: shooter.army.id, from: origin.toArray(), to: end.toArray(), hit: g.id, part: null, absorbed: true, full: false, guarded: true, ...more });
    if (blast) { blast.set(g.id, 'guard'); if (met === 'guard') return result; }
    if (guardStops(g, shooter, 'shot', end)) result.back = fireRay(g, end, _aim.copy(g.aim), null, true, m24, tag, countShot);
    return result;
  }
  if (c.hit) {
    const part = zoneAlong(c.hit, end, d); result.hit = c.hit; result.part = part;
    const plate = c.hit.armor > 0, pool = c.hit.hp > 0; result.absorbed = met === 'took' || !freezePart(c.hit, m24 ? 'torso' : part, shooter); if (blast && (pool || plate && !(c.hit.armor > 0))) blast.set(c.hit.id, 'took'); result.full = c.hit.full;
    kick(c.hit, d, end, m24, tag);
    if (ps) { ps.hits++; if (c.hit.army === shooter.army) ps.friendly++; if (!result.absorbed) ps.parts[part]++; else ps.absorbed++; }
  }
  emit('shot', { id: shooter.id, army: shooter.army.id, from: origin.toArray(), to: end.toArray(), hit: c.hit ? c.hit.id : -1, part: result.part, absorbed: result.absorbed, full: result.full, ...(sentBack && { back: true }), ...more });
  return result;
}

// the kick of a shot that lands on o at `at`, travelling d (SHOT): along the shot, for his mass and what he carries, turned by where it landed. Anchored, he takes none (physics.applyImpulse);
// in a grip, held or holding, it moves the pair as one body through its middle, both at the same speed, so it pulls nothing apart and turns nothing in the hand: a shot never tears a grip
// open (a holder's own shot point blank into the one he holds, or another's into the body he carries as a shield). A pair held to the room by a hand on it takes none
function kick(o, d, at, m24, tag) {
  const mg = tag === 'mg', J = _aim.copy(d).multiplyScalar((m24 ? SHOT.m24 : mg ? SHOT.mg : SHOT.kick * (tag === 'shotgun' ? 1 / SHOTGUN.pellets : 1)) * MASS * o.mass / (o.mass + o.load)), p = o.heldBy || o.hold;
  if (mg) J.multiplyScalar(Math.min(1, Math.max(0, 1 - o.vel.dot(d) / MG.top)));
  if (p) { if (anchored(o) || anchored(p)) return; const M = o.mass + p.mass; applyImpulse(o, _l.copy(J).multiplyScalar(o.mass / M), null); applyImpulse(p, J.multiplyScalar(p.mass / M), null); return; }
  applyImpulse(o, J, _l.subVectors(at, o.pos).multiplyScalar(mg ? SHOT.mgSpin : SHOT.spin));
}

const ALERT_R2 = 3 * 3;
function alert(shooter, hit, origin, d, t) {
  shooter.lastSeen = W.time;
  for (const s of W.soldiers) {
    // a pilot hit or passed close warns the bots of his toon as a bot would (the pilot himself is told nothing): whoever flies a suit, the rules are the same
    if (s.army.side === shooter.army.side || s.full) continue;
    if (s !== hit) { _l.subVectors(s.pos, origin); const along = _l.dot(d); if (along < 0 || along > t) continue; if (_l.lengthSq() - along * along > ALERT_R2) continue; }
    for (const m of s.army.toons[s.toon]) if (m.pilot == null) { m.ai.threat = shooter; m.ai.threatT = W.time; }
  }
}

// a pilot's gun is not a laser: shots spread a little, more while flying fast, less when braced (holding a
// surface, or on frozen legs). Returns the degrees of spread
export const braced = s => !!((s.grab && s.contact) || s.fr.legs || s.hold);
export function pilotSpread(s) {
  const d = (braced(s) ? 0.06 : 0.15) + 0.03 * s.vel.length() + 0.075 * s.spin.length() + (s.staggerT > W.time ? 0.75 : 0); // and a body turning, or just kicked, shoots worse
  return W.brace ? d * braceSteady(W, s) : d; // (the brace draft: both hands on it)
}
// an M24 is a rifle to shoot from a rest: braced it goes where it is pointed, and from a body that flies or turns it goes wide (the degrees of spread)
// (the world is a parameter, as hitR's is: it reads no other. braced reads the soldier alone)
export const m24Spread = (w, s) => ((braced(s) ? M24.braced : M24.loose + M24.perSpeed * s.vel.length() + M24.perSpin * s.spin.length()) + (s.staggerT > w.time ? M24.stagger : 0)) * (w.brace ? braceSteady(w, s) : 1);
// the share of its spread a weapon keeps with the second hand on it (the brace draft): all of it unbraced, BRACE.spread of it once settled
const braceSteady = (w, s) => 1 - (1 - BRACE.spread) * braceK(w, s);
export function spreadDir(dir, deg, out) {
  const sd = deg * Math.PI / 180; _aim.set(gauss() * sd, gauss() * sd, gauss() * sd);
  return out.copy(dir).add(_aim.addScaledVector(dir, -_aim.dot(dir))).normalize();
}

// returns true if a new part froze
export function freezePart(s, part, shooter) {
  if (W.chase && shooter && shooter.cop) return shock(s, shooter); // a policeman's rod freezes nobody (chase.js)
  if (W.chase && W.chase.calm) hitCop(s, shooter);
  if (W.games && s.adrift == null && !(W.brawl && (s.sbxBot || shooter && shooter.sbxBot)) && spared(s, shooter)) return false; // (nobody is hurt before the count is over: games.js; but by the want of air past the city's edge, brink.js; but by who the sandbox put in to fight, and he: sandbox.js, brawl)
  if (s.nabbed || caught(s, shooter)) return false; // (somebody the police hold, or have just reached)
  if (shooter && shooter.police && rod(s, shooter)) return false; // (and one put into any other battle takes the sword out of a hand first: police.js)
  if (W.chase && W.chase.men && shooter && shooter !== s && shooter.pilot != null && s.pilot != null) return false; // (two who run together do not cut each other)
  if (s.orb) part = 'torso'; // a target orb has no parts: any hit lights it
  if (s.hp > 0) { s.hp--; emit('absorb', { id: s.id, part, at: s.pos.toArray() }); if (s.hp > 0) return false; s.hp = undefined; } // a pool of its own (extras.js): each hit takes one, and the hit that empties it lands as any
  if (s.fr[part] || s.full) { emit('absorb', { id: s.id, part, at: s.pos.toArray() }); return false; } // already frozen: absorbed, the whole point of a frozen-leg shield
  if (s.shieldT > W.time) { emit('absorb', { id: s.id, part, at: s.pos.toArray(), spawn: true }); return false; } // just thawed back in: a moment of grace
  // a brute's chest plate takes the first hit that would have locked the suit, and cracks
  if ((part === 'head' || part === 'torso') && s.armor > 0) { s.armor--; emit('crack', { id: s.id, part, by: shooter ? shooter.id : -1, at: s.pos.toArray() }); return false; }
  s.fr[part] = true; s.hitT = W.time; W.lastFreezeT = W.time; if (W.prone && part === 'legs') s.legsTuck = !!s.tucked; // (the prone experiment reads it: legs frozen while tucked stay tucked)
  if (part === 'head' || part === 'torso') {
    s.full = true; s.fr.head = s.fr.torso = s.fr.arms = s.fr.legs = true; s.grab = false; s.crawl = null; s.tucked = false; if (!s.heldBy && !s.hold) capSpin(s);
    if (shooter && shooter !== s) { shooter.kills++; const ps = pilotStats(shooter); if (ps) ps.kills++; }
  }
  // frozen arms: under gravity the suit is Out, as it always was. Weightless he stays in the fight with nothing in his hands: every weapon gone, the ropes and a flag let go, a guard or a swing dropped,
  // and only his legs to push with until the arms thaw (ARMS.thaw) and he fetches more from his crate (crate.js), or takes what floats loose (loose.js: his own drop out of his hands). Holding a body, a gun or a surface stops by itself: those read fr.arms
  if (s.fr.arms && !s.full) { if (W.gravity) s.disabled = true; else if (part === 'arms') { s.armsT0 = W.time; dropWeapons(s); lowerGuard(s); s.arc = null; s.windT = -1; s.cutT = -1; s.cutAim = null; s.swing = null; s.whip = null;
    for (const l of [s.line2, s.line]) if (l) releaseLine(s, false, l); if (s.carry) dropFlag(s); } }
  if (s.fr.legs) s.grab = s.grab && !!s.contact;
  const wasOut = s.outT != null; if ((s.full || s.disabled) && !wasOut) s.outT = W.time;
  if (W.people && shooter && shooter !== s) scare(s.pos.x, s.pos.z, EYES.fight);
  emit('freeze', { id: s.id, part, full: s.full, by: shooter ? shooter.id : -1, at: s.pos.toArray() });
  if (s.outT != null && !wasOut) { emit('out', { id: s.id, by: shooter ? shooter.id : -1, full: s.full }); if (W.arena) arenaOut(s, shooter); } // once, when it stops counting
  return true;
}

// frozen legs come back on their own, counted from the last new freeze: more shots on the shield don't restart it. A locked suit keeps them until it thaws whole, and legs with a blade in them (spiked: blade.js) until the suit is issued again
// frozen arms in a weightless room come back on their own ARMS.thaw seconds after they froze, and still empty (combat.freezePart). A locked suit keeps them until it thaws whole
export function thawArms(s, after) { if (s.fr.arms && !s.full && !s.disabled && !s.dormant && W.time - s.armsT0 >= after) { s.fr.arms = false; emit('thaw', { id: s.id, part: 'arms' }); } }
export function thawLegs(s, after) { if (s.fr.legs && !s.full && !s.dormant && !s.spiked && W.time - s.hitT > after) { s.fr.legs = false; emit('thaw', { id: s.id, part: 'legs' }); } }

// a bot's eye: where it would put the shot, written into its command. Error grows with distance and target speed; the gun's own spread comes on top, as for anyone. Returns false if it held fire
export function aiAim(s, target, cmd) {
  const dist = s.pos.distanceTo(target.pos);
  // arena bots on both sides shoot alike, so picking a side picks a team, not a handicap
  // (the star, constants.STAR: its own aim, and a shot at it goes wider)
  // (an army with a level of its own, createWorld's minds: that level is its own skill, whichever side it is, and not a handicap for the other)
  const L = s.army.level, DF = L || W.diff, star = W.star === s.id; const acc = star ? STAR.acc : W.arena ? Math.min(0.9, TUNE.arenaAcc * DF.enemyAcc + (W.sv ? 0.15 : 0)) : s.army.side === 0 && s.army.commander !== 'ai' ? TUNE.ourAcc * (L ? L.enemyAcc : DF.ourAcc) : s.army.accuracy * DF.enemyAcc;
  const onOurGate = s.army.commander === 'ai' && Math.abs(target.pos.z - GATE_Z[s.army.side]) < 12;
  const sigma = ((1 - acc) * 2.4 * (0.3 + dist / 30) + target.vel.length() * 0.07 * (star ? 1 - STAR.still : 1)) * (onOurGate ? TUNE.gateDefense : 1) * (W.star === target.id ? STAR.elusive : 1);
  _aim.copy(target.pos).addScaledVector(target.vel, dist / 300); // slight lead
  _aim.x += gauss() * sigma; _aim.y += gauss() * sigma; _aim.z += gauss() * sigma;
  eyeOf(s, _o); _v.subVectors(_aim, _o).normalize();
  // hold fire when a friend is in the line of the shot. An M24's line is its beam's: through suits frozen whole, to the first live one
  const c = castShot(s, _o, _v, s.hand === 'm24' ? [] : null); if (c.hit && c.hit.army === s.army) { s.ai.cd = 0.35; return false; }
  if (W.star === target.id) target.ai.shotT = W.time; // the star knows when it is fired at, hit or not, and moves (mind/goals.js starGoal)
  if (W.aimAssist && W.aimAssist.reach > 0 && aimAssistHand(s)) {
    const prevT = s.ai.sightTarget;
    if (s.sight && (prevT !== target.id || W.time > (s.ai.sightUntil || 0))) s.ai.aimChanged = true;
    s.ai.sightTarget = target.id;
    cmd.sight = dist > 8;
    if (cmd.sight) s.ai.sightUntil = W.time + 0.35 + (W.aimAssist.hold / 100) * 0.5;
  }
  cmd.aim[0] = _v.x; cmd.aim[1] = _v.y; cmd.aim[2] = _v.z; cmd.fire = true; return true;
}
