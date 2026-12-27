// Grip gloves (createWorld's gloves, moves.js, grip): with them, Grab in the air at a wall or under a roof holds it, and the move keys climb. Without them nobody holds one in such a room.
// Fair hands: they take his speed off over a moment, a climb gathers speed and turns as legs do, and they draw him to the wall no faster than a man pulls. s.glove, while they have him: { n: the normal of what they hold, to: the way asked for (m/s), rate: m/s2 they may change his speed by }
import { GRAV, R, STEP, V3 } from './constants.js';
import { W } from './ctx.js';
import { collide, nearestSurface, rayEnv } from './physics.js';

const _n = V3(), _v = V3(), _t = V3(), _p = V3(), _m = V3(), _down = V3(0, -1, 0);
const free = s => !s.full && !s.orb && !s.fr.arms && !s.hold && !s.heldBy && !s.block && !s.inHand && !s.line && !s.ledge && s.mount == null && s.pushCd <= 0 && W.tick >= s.stunT;
const drop = s => { if (s.glove) { s.glove = null; s.grab = false; s.crawl = null; } return false; };
// what they hold: the nearest surface, but the one they are on for as long as it is in reach and he is not going into the nearest, so a corner is no flicker. n into _n; how far it is, or -1
function surface(s) {
  const g = s.glove, res = nearestSurface(s.pos, _n, R); let d = res.d; _kind = res.kind; _star = res.star;
  if (g && _n.dot(g.n) < 0.7 && g.to.dot(_n) >= -0.3 * g.to.length()) { const far = rayEnv(s.pos, _p.copy(g.n).negate()); if (far <= R + W.mv.grip.reach) { _n.copy(g.n); d = far; } }
  return d > R + W.mv.grip.reach || _n.y >= GRAV.footing ? -1 : d;
}
let _kind = null, _star = null;
const touch = s => { if (s.contact) { s.contact.n.copy(_n); s.contact.kind = _kind; s.contact.star = _star; } else s.contact = { n: _n.clone(), kind: _kind, star: _star }; };
// each command: do the hands have him? Then s.contact is what they hold, and the way to climb is worked out along it (world.applyCommand)
export function gloveOn(s, grab) {
  const G = W.mv.grip; if (!W.gloves || !G || !grab || !free(s) || s.roll || surface(s) < 0 || rayEnv(s.pos, _down) < R + G.off) return drop(s);
  if (!s.glove) { s.glove = { to: V3(), n: _n.clone(), rate: Math.max(G.acc, Math.min(G.most, s.vel.length() / G.time)) }; s.absorb = null; s.run = null; s.crawl = null; s.crawlHeld = null; s.spin.set(0, 0, 0); touch(s); }
  else if (!s.contact) { s.glove.n.copy(_n); touch(s); } // (put down somewhere else as he held on: a scene, the tools)
  return true;
}
// a tick of it, in place of the rest of physicsStep's
export function gloveMove(s, dt) {
  const g = s.glove, G = W.mv.grip; if (!g) return false; const d = free(s) ? surface(s) : -1; if (d < 0) return drop(s);
  g.n.copy(_n); const want = g.to.length(), into = -s.vel.dot(_n); _t.copy(g.to).addScaledVector(_n, -g.to.dot(_n)); if (_t.lengthSq() > 1e-6) _t.setLength(want);
  _v.copy(s.vel).addScaledVector(_n, into); if (_v.length() <= G.climb + 0.3) g.rate = G.acc;
  // a second surface ahead (a ledge over him, an inside corner): he slows before it, and there his hands go on to it
  if (want > 0) { _p.copy(s.pos).addScaledVector(_t, G.ahead / want); if (nearestSurface(_p, _m, R).d < R && _m.dot(_n) < 0.7 && _m.dot(_t) < -0.3 * want) { _t.addScaledVector(_m, -_m.dot(_t)); if (_v.dot(_m) > -0.5) g.n.copy(_m); } }
  _t.sub(_v); if (_t.length() > g.rate * dt) _t.setLength(g.rate * dt);
  const gap = d - R - 0.02, pull = gap > 0 ? Math.min(G.pull, gap / dt) : 0; _t.addScaledVector(_n, Math.max(-G.most * dt, Math.min(G.most * dt, into - pull)));
  if (_t.length() > G.most * dt) _t.setLength(G.most * dt); s.vel.add(_t); s.pos.addScaledVector(s.vel, dt); collide(s); _n.copy(g.n); touch(s); s.contactT += dt;
  if (want > 0 || s.vel.lengthSq() > 0.01) { s.crawl = (s.crawl || V3()).copy(want > 0 ? g.to : s.vel); s.grab = false; } else { s.crawl = null; s.grab = true; } return true;
}
