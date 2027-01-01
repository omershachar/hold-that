// A bot at the wheel of the police's flying car, for whoever rides with it (car.js, the op `wheel`): it waits until somebody is beside it or on top, then flies its map's round (OPEN.tour) for as long as he stays.
// He lets go, or is thrown: it comes over to him, low, and waits again. It gives the same command a player at the wheel gives, and nothing else
import { V3, clamp, dsin, dcos, dacos } from '../constants.js';
import { W } from '../ctx.js';
import { rayEnv } from '../physics.js';
import { OPEN } from '../opencity.js';
import { towed } from '../tow.js';

// near: metres from a point of the round at which it is passed. slew: rad/s its look turns at most on the way round: two hands on the roof hold, and one just does. ready: seconds with a passenger before it goes. tight: how sharp (the cosine) the next turn is for it to leave the sprint, before metres ahead of it; brake: seconds of its way it wants free, or it slows and climbs
// side: metres from him it comes down at; over: metres over him and over what is in its way that it crosses at; ahead: metres it looks for a wall; close: m/s it comes in at for each metre left
// it shakes who is on top, so that staying there is his work: every: seconds between two tries; feint: [rad, seconds] of a small swerve first; hold: seconds from its start until snap: [rad, seconds], the hard swerve the other way, at quick rad/s. The snap makes him slip (the page says Slipping), the swerve back to its way throws him: without the feint the snap throws him at once, before he can do anything. room: metres it wants free on both sides, long: metres to the next point of the round
// With both hands on he always holds; with a hand on a weapon all through it he is often thrown; whoever lets go of the weapon within half a second of the warning stays
export const WHEEL = { near: 13, slew: 1.3, ready: 1.4, tight: 0.75, before: 34, brake: 0.55, side: 4, over: 9, ahead: 26, close: 0.09, every: 5, feint: [0.3, 0.5], hold: 1.4, snap: [0.65, 0.6], quick: 4, room: 45, long: 90 };
const TOURS = { opencity: OPEN.tour }, _t = V3(), _d = V3(), _r = V3(), _a = V3();
// (a look turned so far to the side, level)
const aside = (d, a, out) => { const c = dcos(a), n = dsin(a); return out.set(d.x * c + d.z * n, d.y, d.z * c - d.x * n); };
const clearAhead = (C, d, far) => rayEnv(_r.copy(C.pos), d) > far;
export function wheelThink(s, dt) {
  const C = W.car, c = s.ai.cmd, T = TOURS[W.map] || []; c.move[0] = c.move[1] = 0; c.charge = 0; c.tuck = c.sprint = c.fire = c.slash = c.guard = c.grab = c.use = false; c.line = 0; c.push = null;
  const look = (turn, slew = WHEEL.slew) => { const a = s.aim, dot = clamp(a.dot(turn), -1, 1), off = dacos(dot), most = slew * dt; if (off > most) turn.sub(_r.copy(a).multiplyScalar(dot)).normalize().multiplyScalar(dsin(most)).addScaledVector(a, dcos(most)).normalize(); c.aim[0] = turn.x; c.aim[1] = turn.y; c.aim[2] = turn.z; return off; };
  if (C.mate != null || C.top != null || W.pilots.some(p => p.soldier && towed(p.soldier))) { // (or hangs from it on a rope)
    C.rider = C.top ?? C.mate ?? W.pilots.find(p => p.soldier && towed(p.soldier)).soldier.id; C.waitT += dt; if (C.waitT < WHEEL.ready || !T.length) return; let P = T[C.lap % T.length]; if (C.pos.distanceTo(_t.fromArray(P)) < WHEEL.near) { C.lap = (C.lap + 1) % T.length; P = T[C.lap]; }
    const N = T[(C.lap + 1) % T.length]; _t.fromArray(P); _d.subVectors(_t, C.pos); const far = _d.length(); _d.divideScalar(far || 1); _r.fromArray(N).sub(_t).normalize(); const bend = _r.dot(_d), S = WHEEL, way = C.lap % 2 ? 1 : -1;
    // to shake him off: a small swerve, a moment straight on, and a hard one the other way. Only with room on both sides, and never into a turn
    if (C.top == null) C.shake = 0;
    else if (C.shake <= S.every) { C.shake += dt; if (C.shake > S.every && !(s.aim.dot(_d) > 0.97 && far > S.long && clearAhead(C, aside(_d, way * S.feint[0], _a), S.room) && clearAhead(C, aside(_d, -way * S.snap[0], _a), S.room))) C.shake = S.every; }
    else { C.shake += dt; const t = C.shake - S.every; if (t > S.hold + S.snap[1]) C.shake = 0; else if (clearAhead(C, _a.copy(C.vel).normalize(), S.room / 2)) { const hard = t > S.hold; look(hard ? aside(_d, -way * S.snap[0], _a) : t < S.feint[1] ? aside(_d, way * S.feint[0], _a) : _d, hard ? S.quick : S.slew); c.move[1] = 1; c.sprint = true; return; } else C.shake = 0; }
    const off = look(_d);
    c.move[1] = off > 1.2 ? 0.35 : off > 0.5 ? 0.6 : 1; c.sprint = off < 0.25 && !(far < WHEEL.before && bend < WHEEL.tight); if (C.vel.lengthSq() > 25 && !clearAhead(C, _d.copy(C.vel).normalize(), Math.min(far, C.vel.length() * WHEEL.brake))) { c.charge = 0.5; c.sprint = false; c.move[1] = 0.4; } return;
  }
  C.waitT = 0; const last = C.rider == null ? null : W.soldiers[C.rider], well = s => !!s && s.pilot != null && !s.gone && !s.full, one = W.pilots[0] && W.pilots[0].soldier, me = well(last) ? last : well(one) ? one : W.pilots.map(p => p.soldier).find(well); /* (of two players the one who rode with it last) */ if (!me) return;
  _d.subVectors(me.pos, C.pos); const side = me.swim ? 1.5 : WHEEL.side, flat = Math.sqrt(_d.x * _d.x + _d.z * _d.z), up = _d.y; if (flat < side + 1.5) { if (up < -1.5 && clearAhead(C, _r.set(0, -1, 0).clone(), 2.2)) c.tuck = true; else if (up > 2.5) c.charge = 0.5; return; }
  _d.y = 0; _d.divideScalar(flat); const wall = !clearAhead(C, _d, Math.min(WHEEL.ahead, flat - 1)); if (flat > 14 && (wall || up > -WHEEL.over)) c.charge = 0.5; else if (flat < 14 && up > 1.5) c.charge = 0.5;
  _t.copy(_d); const off = look(_t); if (!wall && off < 0.6) { c.move[1] = clamp((flat - side) * WHEEL.close, 0.12, 1); }
}
