// A duel on foot (the lab: a floor, four walls, nothing to tie a rope to): a swordsman who walks, not the forest's flier, who with no trunk to swing from threw itself at you at 20 m/s and
// was past before either could lift a guard. It keeps its distance, circles, steps in to cut and steps out again. When it cuts, guards and answers is the real swing's own (sword.js swingFight).
import { W, rand } from '../ctx.js';
import { V3, swordOf, clamp, dcos, dsin } from '../constants.js';
import { isActive } from '../combat.js';
import { swingFight, swingLevel } from './sword.js';
import { faceBody } from './steer.js';

/* Three numbers in a row are by level, easiest first. keep: metres it circles at, out of a sword's reach. inside: where it steps in to; reach: from how far off it cuts, once it has. wait: seconds between steps in (base, and random on top).
   press: the longest it stays in reach without having cut. circle: how fast it goes round, a share of a walk. turn: degrees a second it can look round. two: the chance a step in is made with both hands on the sword */
export const FOOT = { keep: 3.6, inside: 1.6, reach: 2.15, wait: [1.5, 0.9, 0.45], waitVar: [1.2, 0.9, 0.6], press: 1.2, circle: 0.45, turn: [240, 330, 420], two: [0.1, 0.35, 0.5] };
export const onFoot = () => W.map === 'lab' && W.arena === 'duel';
const _to = V3(), _a = V3();
export function footThink(s, dt) {
  const c = s.ai.cmd, a = s.ai, k = swingLevel(s), F = a.foot || (a.foot = { go: W.time + 1, side: 1, turnT: 0, cut: null, two: false, in: 0 }), was = [s.aim.x, s.aim.y, s.aim.z];
  a.keysOut = false; c.move[0] = c.move[1] = 0; c.grab = c.both = c.tuck = c.trim = c.autoCatch = c.guard = c.fire = false; c.push = null; c.line = 0;
  let t = null, bd = Infinity; for (const e of W.soldiers) if (e.army.side !== s.army.side && !e.dormant && isActive(e)) { const d = e.pos.distanceToSquared(s.pos); if (d < bd) { bd = d; t = e; } }
  a.target = t; if (a.faceT == null || W.time >= a.faceT) { a.faceT = W.time + 0.2; faceBody(s); }
  if (!t) { a.goal = null; F.go = W.time + 1; return; }
  a.goal = t.pos; _to.subVectors(t.pos, s.pos); const d = _to.length() || 1; _to.divideScalar(d); c.aim[0] = _to.x; c.aim[1] = _to.y; c.aim[2] = _to.z;
  // in: from `go` until it has cut, or has been in reach too long; then out again, and round the other way as often as not
  const going = W.time >= F.go; if (going && !F.in) { F.in = W.time; F.t0 = s.arc ? s.arc.t0 : -1; F.two = rand() < FOOT.two[k]; a.reach = FOOT.reach; }
  const near = d < FOOT.inside + 0.4; if (near && !F.near) F.near = W.time; if (!near) F.near = 0;
  if (F.in && ((s.arc && s.arc.t0 !== F.t0 && s.arc.out) || (F.near && W.time - F.near > FOOT.press) || s.staggerT > W.time)) { F.in = 0; F.go = W.time + FOOT.wait[k] + rand(FOOT.waitVar[k]); if (rand() < 0.5) F.side = -F.side; }
  const want = F.in ? FOOT.inside : FOOT.keep, off = d - want;
  c.move[1] = clamp(off * 1.5, -0.8, 1); c.move[0] = F.in ? 0 : F.side * FOOT.circle * clamp(2 - Math.abs(off), 0, 1);
  const mx = c.move[0], my = c.move[1]; swingFight(s); if (!c.slash && !a.keysOut) { c.move[0] = mx; c.move[1] = my; }
  if (!F.in && c.slash && d > swordOf(W) + 0.9) c.slash = false; // (it does not cut at the air from out here)
  c.both = c.grab = F.two && (F.in > 0 || c.guard);
  // the look turns no faster than a person's
  const x = c.aim, cos = clamp(was[0] * x[0] + was[1] * x[1] + was[2] * x[2], -1, 1), step = FOOT.turn[k] * dt * Math.PI / 180, cs = dcos(step);
  if (cos < cs) { _a.set(x[0] - was[0] * cos, x[1] - was[1] * cos, x[2] - was[2] * cos); const l = _a.length(); if (l > 1e-6) { _a.divideScalar(l); const sn = dsin(step); for (let i = 0; i < 3; i++) x[i] = was[i] * cs + _a.getComponent(i) * sn; } }
}
