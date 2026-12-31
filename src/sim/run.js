// Running in a room whose row has it (moves.js, run): a soldier on footing goes from the speed he has toward the one he asks for along a curve, and stopping and turning take time and ground.
// Nothing is kept here: every tick reads the speed he has, so a man who lands at 8 m/s goes on from 8.
import { GRAV, MOVE_SPEED, PRONE, STEP, V3 } from './constants.js';
import { W } from './ctx.js';

const _n = V3(), _d = V3(), _u = V3(), _s = V3(), EPS = 1e-6, STANDS = 0.3;
// on footing in a room where he runs
export const onLegs = s => W.gravity > 0 && !!W.mv.run && !!s.contact && s.contact.n.y >= GRAV.footing;
// a walk, a sprint and a climb go by what is in his hand (MOVE_SPEED), in a world made with `pace`: Hillel's one rule, the same on foot, on a wall and where a body has weight, and for the police too
export const carryPace = s => !W.pace || s.zombie ? 1 : MOVE_SPEED[s.stowed || !s.hand ? 'none' : s.hand] ?? 1;
// before anything else reads the command: is a sprint in force (s.sprints)? The key, a way within run.ahead of the look, and legs free for it. On his feet Grab is then no hold on anything, and no second hand on the sword: one key sends both
export function sprintKey(s, c) {
  const G = W.mv.run, [x, y] = c.move, l = Math.hypot(x, y);
  s.sprints = !!c.sprint && l >= 0.05 && y >= G.ahead * l && !s.fr.legs && !s.crouched && !s.prone && !s.slide && !s.guard && !c.guard && !s.hold && !s.heldBy && !s.block && s.mount == null;
  const asks = s.sprints; if (W.wind && asks && s.winded && !s.cop) s.sprints = false; // (out of breath: the key is still the sprint's, and does nothing)
  if (asks && onLegs(s)) c.grab = c.both = false;
}
/* a world made with `wind`: a sprint on the ground takes his breath (s.wind, 1 to 0), and anything else gives it back: a run, a rope, a wall, the air. With none left he is winded (s.winded) and only runs, until he has `again` of it.
   The police do not tire: they are slower instead (chase.js, copPace) */
export function breathe(s) {
  const B = W.mv.run.wind; if (s.sprints && !s.cop && onLegs(s) && s.crawl && s.crawl.length() > W.mv.walk) { s.windT = B.wait; s.wind = Math.max(0, s.wind - STEP / B.last); if (!s.wind) s.winded = true; return; }
  if (s.windT > 0) { s.windT -= STEP; return; } if (s.wind < 1) s.wind = Math.min(1, s.wind + STEP / B.back); if (s.winded && s.wind >= B.again) s.winded = false;
}
// the pace asked for, a whole stick's
export const legPace = (s, c) => { const [x, y] = c.move; return s.sprints ? W.mv.run.sprint : y < -W.mv.run.behind * Math.hypot(x, y) ? Math.min(W.mv.run.back, W.mv.walk) : W.mv.walk; };
// do his legs have him? Not while he still falls to the ground or leaves it, and not a body a rope swings by just over it, faster than `pace`
export function legsHave(s, pace) {
  if (s.crawl || s.grab || s.absorb && s.absorb.n.y >= GRAV.footing) return true;
  return Math.abs(s.vel.dot(s.contact.n)) <= GRAV.rest && (!s.line || s.vel.lengthSq() <= pace * pace);
}
// m/s2 the legs give at this speed: the curve, straight between its points
function gain(v) { const C = W.mv.run.curve; for (let i = 1; i < C.length; i++) if (v < C[i][0]) { const [a, p] = C[i - 1], [b, q] = C[i]; return p + (q - p) * (v - a) / (b - a); } return C[C.length - 1][1]; }
// one tick of it, into s.crawl. dir: along the ground, as long as the stick is tilted, times the pace; null with no key. False: he stands
export function legsGo(s, dir, dt) {
  const G = W.mv.run, n = _n.copy(s.contact.n), was = s.crawl ? s.crawl.length() : -1; let ground = false;
  // a slope or a low step turned him and took none of it: only what something steep, a rope or a body took is gone
  if (was > 0) { _d.subVectors(s.vel, s.crawl); ground = Math.abs(_d.y) >= GRAV.footing * _d.length() - EPS; }
  const v = (s.crawl || (s.crawl = V3())).copy(s.vel).addScaledVector(n, -s.vel.dot(n)); s.grab = false;
  let sp = v.length(); if (sp < EPS) { v.set(0, 0, 0); sp = 0; } else { v.divideScalar(sp); if (ground) sp = was; }
  if (!dir) { sp = Math.max(0, sp - G.stop * dt); v.multiplyScalar(sp); return sp > 0; }
  const want = dir.length(); _u.copy(dir).divideScalar(want); if (!sp) v.copy(_u);
  const cos = Math.max(-1, Math.min(1, v.dot(_u)));
  // the other way: he brakes first, and builds up again from there
  if (cos < -G.about) { v.multiplyScalar(Math.max(0, sp - G.stop * dt)); return true; }
  // (no engine trigonometry in here: the turn is a push across the way he goes, and the way is made a unit again)
  const turning = cos < G.slack, a = G.turn * dt / Math.max(sp, EPS); _s.copy(_u).addScaledVector(v, -cos); const sin = _s.length();
  if (sin <= a * cos || sin < EPS) v.copy(_u); else v.addScaledVector(_s, a / sin).normalize();
  if (sp > want) sp = Math.max(want, sp - (turning ? Math.max(G.shed, G.ease) : s.sprints ? G.keep : G.ease) * dt); // (in a sprint what a swing, a drop or a slope gave him is kept a good while)
  else if (turning && sp > W.mv.walk) sp = Math.max(W.mv.walk, sp - G.shed * dt);
  else { const riseK = s.riseT > 0 ? PRONE.riseMin + (1 - PRONE.riseMin) * (1 - s.riseT / PRONE.rise) : 1; sp = Math.min(want, sp + gain(sp) * riseK * dt); }
  v.multiplyScalar(sp); return true;
}
// what the page may read: s.pace, 0 standing or off his feet, 1 running, 2 sprinting, and s.paceK, the speed he has as a share of the sprint
export function notePace(s) { if (W.wind) breathe(s); const sp = onLegs(s) && s.crawl ? s.crawl.length() : 0; s.paceK = sp / W.mv.run.sprint; s.pace = sp < STANDS ? 0 : s.sprints ? 2 : 1; }
