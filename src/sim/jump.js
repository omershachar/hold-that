// The jump of a room whose row has one (moves.js, jump): a person's, off footing, on the press. What it leaves with is physics.pushExit's; here is when a press is a jump, and what holding it does.
// The key is the command's `charge`, as the page sends it: above 0 while it is down. The push that comes as it is let go was spent on the jump, and does nothing.
import { GRAV, R, STEP, V3 } from './constants.js';
import { W } from './ctx.js';
import { kickTarget, rayEnv, riseFor, wallKick } from './physics.js';

const _down = V3(0, -1, 0), CLOSE = 0.05, EPS = 1e-9, LEFT = -99;
// his feet are on the ground: held to it, folding or rolling on it, or it is right under him, a wall beside him or not. Not while he still falls into it: that landing comes first. Nor while a jump still carries him up past it
const onFoot = s => !!s.contact && (s.contact.n.y >= GRAV.footing && !!(s.grab || s.crawl || s.absorb || s.roll) || s.vel.y > -GRAV.rest && !(s.vel.y > 0 && inJump(s)) && rayEnv(s.pos, _down) <= R + CLOSE);
const hopOf = s => s.hop || (s.hop = { at: -99, foot: LEFT, was: false, used: false, up: null }); // at: when the key went down. foot: when he last stood. was: the key, a tick ago. used: this press has jumped. up: the jump being held
// is a push now a jump? Off his feet, or just after them (coyote), and not where a wall or somebody has him
export const canJump = s => !s.full && !s.fr.legs && !s.block && !s.heldBy && !s.swing && !wallKick(s) && (onFoot(s) || !!s.ledge || W.time - hopOf(s).foot <= W.mv.jump.coyote + EPS && !(s.contact && (s.grab || s.crawl)));
// is a press at `at` too old to wait for the ground any longer?
export const tooEarly = at => W.time - at > W.mv.jump.buffer + EPS;
// he has left: what holding the key may still give is counted from here
export function jumped(s) { const h = hopOf(s), k = s.mass / (s.mass + s.load); h.foot = LEFT; h.up = { y: s.pos.y, t: W.time, k }; s.kickBuf = null; }
// has he left by a jump and not stood since? Ground he only flies close over is not under his feet
export const inJump = s => W.gravity > 0 && !!W.mv.jump && !!s.hop && s.hop.foot === LEFT;
// each tick, before the command's push is looked at: the key goes down and he jumps (the command gets its push), it stays down and he rises further, it comes up and its push is taken away
export function jumpKey(s, c) {
  const J = W.mv.jump, h = hopOf(s), held = c.charge > 0 && !s.fr.legs; if (held && !h.was) h.at = W.time; h.was = held;
  if (onFoot(s)) h.foot = W.time;
  if (h.used) { if (c.push && !c.push.kick) c.push = null; if (!held) h.used = false; }
  if (h.up) {
    if (!held || s.vel.y <= 0 || s.line || s.grab || s.crawl || s.absorb || s.run || s.swing || s.heldBy || s.block || W.tick < s.stunT) h.up = null;
    else { const t = W.time - h.up.t, enough = riseFor(h.up.y + J.most * h.up.k * h.up.k - s.pos.y); if (t >= J.from - EPS && t < J.to - EPS && s.vel.y < enough) s.vel.y = Math.min(enough, s.vel.y + J.lift * STEP); }
  }
  // (somebody in front of him takes the kick instead, and that goes as the key comes up)
  if (held && !h.used && !c.push && !tooEarly(h.at) && W.tick >= s.stunT && s.pushCd <= 0 && !(s.roll && !s.roll.own) && canJump(s) && !kickTarget(s, s.aim)) { c.push = { dir: c.aim, power: 0 }; h.used = true; }
  if (h.used) { c.grab = false; s.charge = 0; } // (the page holds Grab for him while the key is down by a surface: after a jump that is no wish to hold a wall, and no coil to show)
}
