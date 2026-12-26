// The ghost: a player who is Out leaves his body and flies (src/client/ghost.js is the flying, which no rule reads). What he does to the battle goes through the command's `sbx` like any change to a battle of your own, so it replays:
//   { op: 'ghost', into: null }    out of the body he has. His own must be Out, or he is in somebody else's. The body left is its bot's again: it fights on if it can, and comes back as a bot does
//   { op: 'ghost', into: id }      into that body, either side's, the bot in it put by. A frozen one is thawed whole first
//   { op: 'hand', id, to }         his hand on a body from afar: it is drawn toward the point `to`, sent every tick for as long as he holds it. Where everyone stands still (stop.js) it is carried there
// p.ghost: true while he has no body. p.home: the id of his own, kept from the first time he leaves it until he is back in it. Neither is there on a pilot who never left his
import { V3, SBX, STEP } from './constants.js';
import { W } from './ctx.js';
import { isActive } from './combat.js';
import { thaw } from './modes.js';
import { releaseBody } from './physics.js';
import { handBack } from './ai.js';

// pull: how hard the hand draws (1/s: the gap closed at this share of itself a second). loose: seconds a body taken this way cannot catch hold of anything
const HAND = { pull: 7, loose: 0.25 };
const _to = V3();
// both answer null when it was done, or why not
export function ghostOp(p, into, attach) {
  const body = p.soldier;
  if (into == null) {
    if (p.ghost) return 'You have no body to leave'; if (p.home == null && isActive(body)) return 'Not while you stand';
    if (p.home == null) p.home = body.id; body.pilot = null; body.charge = 0; body.crawl = null; handBack(body, p.cmd); body.ai.think = 0; body.ai.goal = null; body.ai.target = null; p.ghost = true; return null;
  }
  const s = W.soldiers[into]; if (!s || s.gone || s.orb || s.dormant) return 'Nobody there'; if (s.pilot != null) return s.pilot === p.id ? 'You are in there already' : 'Somebody is in there'; if (p.home == null && isActive(body)) return 'Not while you stand';
  if (p.home == null) p.home = body.id;
  if (!isActive(s)) { thaw(s); s.shieldT = -99; } s.puppet = false;
  attach(p, s); if (s.army !== p.army) p.army.lead = null; p.ghost = false; if (s.id === p.home) { delete p.home; delete p.ghost; } return null;
}
export function handOp(s, to) {
  if (s.heldBy) releaseBody(s.heldBy); if (s.hold) releaseBody(s); s.grab = false; s.contact = null; s.crawl = null; s.absorb = null; s.run = null; s.swing = null; s.pushCd = Math.max(s.pushCd, HAND.loose); if (s.ai) s.ai.coil = null;
  _to.fromArray(to).sub(s.pos).multiplyScalar(HAND.pull); if (_to.length() > SBX.speed) _to.setLength(SBX.speed);
  if (s.held) { s.held.p.addScaledVector(_to, STEP); s.held.v.copy(_to); s.vel.set(0, 0, 0); } else s.vel.copy(_to); return null;
}
