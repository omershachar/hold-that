// Freeze grenades: thrown with the trigger while one is in hand (weapons.js), a thing in the room until it bursts (W.grenades), and the burst.
import { V3, GRENADE, H, GATE_HALF, CORRIDOR } from './constants.js';
import { W, emit } from './ctx.js';
import { rayEnv, raySphere, nearestSurface, anchored } from './physics.js';
import { overEdge } from './brink.js';
import { eyeOf, hitR, zoneOf, freezePart } from './combat.js';
import { afterLosing } from './weapons.js';
import { chainMines } from './mine.js';
import { hangs } from './stop.js';

const _e = V3(), _d = V3(), _n = V3(), _v = V3(), _p = V3(), _m = V3();

// It leaves the eye along the look with the thrower's own velocity under it, and the thrower, holding nothing, goes the other way as with a thrown blade. The last one gone, the hand takes what is left
export function throwGrenade(s, aim, soft = false) {
  if (s.full || s.fr.arms || s.zombie || s.carry || !(s.grenades > 0)) return null;
  s.grenades--; const speed = soft ? GRENADE.soft : GRENADE.speed;
  const g = { id: W.grenadeSeq++, owner: s.id, army: s.army.id, t: W.time, fuse: GRENADE.fuse, pos: eyeOf(s, _e).clone(), vel: s.vel.clone().addScaledVector(aim, speed) };
  W.grenades.push(g);
  if (!anchored(s)) s.vel.addScaledVector(aim, -speed * GRENADE.mass / s.mass);
  if (s.grenades <= 0) afterLosing(s);
  emit('grenade', soft ? { id: s.id, g: g.id, soft: true } : { id: s.id, g: g.id });
  return g;
}

// A grenade flies straight (in a room with gravity it falls as a body does), comes back off the room and the stars with GRENADE.keep of its speed, and bursts when its fuse ends,
// or at once on touching a suit: anyone's but its thrower's, and its thrower's too once it is armed
const MOST_BOUNCES = 4;
// how far the room lets a grenade at o go along d. rayEnv looks from inside the room: from inside a box room's gate corridor it sees nothing, so there the corridor's own walls and its end are met here,
// and a way back out of its mouth goes on into the room
function ahead(o, d) {
  if (W.round || Math.abs(o.z) < H) return rayEnv(o, d);
  const sz = Math.sign(o.z), out = d.z * sz; let t = Infinity;
  for (let a = 0; a < 2; a++) { const da = d.getComponent(a); if (Math.abs(da) < 1e-9) continue; const tt = (Math.sign(da) * GATE_HALF - o.getComponent(a)) / da; if (tt >= 0 && tt < t) t = tt; }
  if (out > 1e-9) return Math.min(t, (sz * (H + CORRIDOR) - o.z) / d.z);
  if (out < -1e-9) { const tm = (sz * H - o.z) / d.z + 1e-6; if (tm < t) return tm + rayEnv(_m.copy(o).addScaledVector(d, tm), d); }
  return t;
}
export function grenadesStep(dt) {
  for (let i = W.grenades.length - 1; i >= 0; i--) {
    const g = W.grenades[i], by = W.soldiers[g.owner], held = by ? by.hold : null; let left = dt, touched = false;
    if (hangs(g.owner)) { g.t += dt; continue; }
    if (W.gravity && !overEdge(g.pos)) g.vel.y -= W.gravity * dt;
    for (let k = 0; k < MOST_BOUNCES && left > 1e-9 && !touched; k++) {
      const sp = g.vel.length(); if (sp < 1e-6) break;
      _d.copy(g.vel).divideScalar(sp);
      let t = Math.max(0, ahead(g.pos, _d) - GRENADE.size), env = true;
      for (const o of W.soldiers) {
        if (o.dormant || (o.id === g.owner && W.time - g.t < GRENADE.arm)) continue;
        // the body its thrower holds as a shield is passed, as a shot passes it (combat.castShot), for as long as it is held
        if (o === held && (o.full || o.orb || o.army.side === by.army.side)) continue;
        const r = hitR(W, o) + GRENADE.size, ts = g.pos.distanceToSquared(o.pos) <= r * r ? 0 : raySphere(g.pos, _d, o.pos, r);
        if (ts >= 0 && ts <= t) { t = ts; env = false; }
      }
      if (t > sp * left) { g.pos.addScaledVector(_d, sp * left); break; }
      g.pos.addScaledVector(_d, t); left -= t / sp;
      if (!env) { touched = true; break; }
      // off the surface it met: the speed into it turned round, and some of all of it lost. (A corner whose nearest face is not the one met sends it back the way it came)
      nearestSurface(g.pos, _n, 0); const vn = g.vel.dot(_n);
      if (vn < 0) g.vel.addScaledVector(_n, -2 * vn); else g.vel.negate();
      g.vel.multiplyScalar(GRENADE.keep);
      if (Math.abs(vn) >= GRENADE.thud) emit('bounce', { g: g.id, at: g.pos.toArray() });
    }
    g.fuse -= dt;
    if (touched || g.fuse <= 1e-9) { W.grenades.splice(i, 1); burst(g); }
  }
}

// The burst reaches every suit, of any side and the thrower's own, whose surface is within GRENADE.r of it with nothing of the room between. Within GRENADE.lock the suit is locked whole;
// further out the part facing the burst freezes, as a shot there would: a part already frozen absorbs it, and the spawn grace and a chest plate answer it. A raised guard stops nothing of it.
// Who is reached, and where, is all worked out before anything freezes, so the order of the suits changes nothing
const _hits = [];
function burst(g) { blast(g.pos, W.soldiers[g.owner] || null, GRENADE.r, GRENADE.lock, { g: g.id, by: g.owner }); }
// a burst at `at` (a grenade's, or a mine's: mine.js), its freezes credited to `by`; `tag` leads its event. Any mine it reaches with nothing of the room between goes off too
export function blast(at, by, r, lock, tag) {
  _hits.length = 0;
  for (const s of W.soldiers) {
    if (s.dormant) continue;
    const sr = hitR(W, s), len = _v.subVectors(s.pos, at).length(), d = len - sr; if (d > r) continue;
    if (len > 1e-6) { _v.divideScalar(len); if (rayEnv(at, _v) < len - sr) continue; }
    _hits.push(s, d <= lock ? 'torso' : zoneOf(s, _p.copy(s.pos).addScaledVector(_v, -sr)));
  }
  const hit = [], list = _hits.slice(); for (let i = 0; i < list.length; i += 2) hit.push(list[i].id);
  emit('burst', { ...tag, at: at.toArray(), r, hit });
  for (let i = 0; i < list.length; i += 2) freezePart(list[i], list[i + 1], by);
  if (W.mines && W.mines.length) chainMines(at, by, r);
}
