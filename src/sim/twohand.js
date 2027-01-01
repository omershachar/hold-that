// Which hands are on the sword. In a room without gravity a sword takes one hand and a rope takes one, so with the sword out there is one rope at a time:
// the left hand's leaves the sword where it is; the right hand's passes the sword to the left (swordSide), and for a left-hander the other way round (mainHand). The command's `both` (the page sends it while Grab is held with the sword out) puts both hands on it (twoHands), flying or with your feet on something, for the heavy strike (HEAVY in constants.js, blade.startArc) and a wider guard (GUARD.two);
// a rope then takes its hand off again. In a room with gravity two ropes and a sword go together as they did: they are what keeps you up there; both hands close on the sword there with no rope out, and not while one holds you to a trunk or a wall.
import { W } from './ctx.js';
import { ropeOn } from './line.js';
import { GRAV } from './constants.js';

// the sword is out and in a hand
export const swordOut = s => s.hand === 'blade' && !!s.blade && !s.stowed && !s.zombie && !s.carry;
// his own hand, the one the sword is drawn in and cuts from: 1 the right, -1 the left (s.lefty, the command's `left`). A left-hander is a right-hander seen in a mirror: whatever the rules put to one side of a body is times this. The ropes stay where the keys say, left and right
export const mainHand = s => s.lefty ? -1 : 1;
// the hand it is in, in world `w`: 1 the right, -1 the left. His own, or the other while his own holds a rope
export const swordSide = (w, s) => { const h = mainHand(s); return !w.gravity && ropeOn(s, h) ? -h : h; };
export const twoHands = s => !s.slab && s.twoT >= 0;
// the longsword is held in both hands without being asked: whenever it is out, both arms move and the other hand has nothing else (a rope, a hold, a wall, a wheel). `both` (twoHands) is the heavy strike and the wider guard, as ever. A policeman's rod is held in one
const RUNS = 36; // (6 m/s on his feet: he runs with it in one hand)
export const bothOn = (s, w = W) => !!w && !!w.longsword && !s.cop && swordOut(s) && !s.fr.arms && !s.full && !s.hold && !s.heldBy && !s.block && !s.swing && !s.line && !s.line2 && s.mount == null && !(s.contact && (s.grab || w.gravity) && !(w.gravity && s.contact.n && s.contact.n.y >= GRAV.footing)) && !(!s.arc && !s.guard && s.contact && s.vel.lengthSq() > RUNS);
// both hands are free: nothing in them, and arms that move. The one meaning of it, however he came to it: the weapon put on its clip (stowed), thrown, taken off him, or lost with frozen arms that have thawed since.
// The rules, the page, a mirror and an agent all ask this; `stowed` only says that a weapon is on the clip to be taken back out
export const handsFree = s => !!s && !s.hand && !s.zombie && !s.carry && !s.fr.arms;
// what free hands do better (catch, crawl, push, stop a throw), in the world being stepped: a world made without `freeHands` gives it to a weapon on its clip alone, as every recording made before was played
export const freeHanded = s => W.freeHands ? handsFree(s) : s.stowed;
// the sword out and both hands asked for it: Grab does not take hold of a live enemy in reach, he is to be struck, unless he was as near as a body gets at the press and nothing was struck since: TAKE (a frozen body, a friend, the steel: it holds as ever; so does any hand with no sword in it)
export const strikes = (s, c) => !!c.both && swordOut(s);
// a hand is what keeps you there: a surface too steep to stand on, where there is gravity
const hanging = s => !!W.gravity && !!s.contact && s.contact.n.y < GRAV.footing;
// once a tick in applyCommand, after Grab has done what it does to surfaces and bodies: s.twoT, the time both hands closed on it, or -1
export function twoStep(s, c) {
  const on = !!c.both && swordOut(s) && !hanging(s) && !s.hold && !s.heldBy && !s.block && !s.swing && !s.line && !s.line2 && s.mount == null && !s.full && !s.fr.arms;
  if (!on) s.twoT = -1; else if (!(s.twoT >= 0)) s.twoT = W.time;
}
// may the hand on `side` fire a rope? With the sword out, not while the other hand has one: that hand would have to let the sword go
export const ropeHand = (s, side) => !!W.gravity || !swordOut(s) || !ropeOn(s, -side);
