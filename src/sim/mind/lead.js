// Meeting something that moves on its own (Comet's loose comet, the firefly): where it will be, and when a bot can be there too. It reads the world and writes nothing in it
import { V3, COMET, STEP } from '../constants.js';
import { W } from '../ctx.js';
import { nearestSurface } from '../physics.js';

const B = COMET.ball;
// seconds until something flying at `speed` from `from` meets a thing at p moving at v, in a straight line: the least t > 0 with |p + v t - from| = speed t; -1 when it cannot be caught inside `most`
export function leadTime(from, speed, p, v, most = Infinity) {
  const dx = p.x - from.x, dy = p.y - from.y, dz = p.z - from.z, a = v.lengthSq() - speed * speed, b = 2 * (dx * v.x + dy * v.y + dz * v.z), c = dx * dx + dy * dy + dz * dz;
  let t;
  if (Math.abs(a) < 1e-9) t = b < 0 ? -c / b : -1;
  else { const q = b * b - 4 * a * c; if (q < 0) return -1; const r = Math.sqrt(q), t1 = (-b - r) / (2 * a), t2 = (-b + r) / (2 * a); t = Math.min(t1, t2) > 0 ? Math.min(t1, t2) : Math.max(t1, t2); }
  return t > 0 && t <= most ? t : -1;
}
// the loose comet's way ahead, bounces off the steel and all, as the rules fly it (sim/comet.js cometStep), a point every PATH.dt seconds for PATH.most seconds.
// Worked out once a tick for everyone who asks (keyed on the world, the tick, and where the comet is and how it moves)
export const PATH = { dt: 0.05, most: 5 };
const N = Math.round(PATH.most / PATH.dt), _path = Array.from({ length: N + 1 }, () => V3()), _v = V3(), _n = V3();
let _w = null, _tick = -1; const _at = V3(NaN, 0, 0), _vel = V3();
export function ballPath() {
  const b = W.ball;
  if (_w === W && _tick === W.tick && _at.equals(b.pos) && _vel.equals(b.vel)) return _path;
  _w = W; _tick = W.tick; _at.copy(b.pos); _vel.copy(b.vel);
  _path[0].copy(b.pos); _v.copy(b.vel); let free = b.dragT || 0; const keep = 1 / (1 + B.drag * STEP), ticks = Math.round(PATH.dt / STEP); // (a path step is `ticks` ticks of the rules' drag)
  for (let k = 1; k <= N; k++) { if (W.time + (k - 1) * PATH.dt >= free && B.drag) { for (let i = 0; i < ticks; i++) _v.multiplyScalar(keep); } const p = _path[k].copy(_path[k - 1]).addScaledVector(_v, PATH.dt), res = nearestSurface(p, _n, B.r);
    if (res.d < B.r) { p.addScaledVector(_n, B.r - res.d); const vn = _v.dot(_n); if (vn < 0) { _v.addScaledVector(_n, -vn * (1 + B.bounce)); free = 0; } } }
  return _path;
}
// the first step k of the comet's way that a body leaving `from` at `speed`, `delay` seconds from now, gets to in time (within a touch); -1 when none does
export function meetBall(from, speed, delay = 0) {
  const path = ballPath(), r = B.touch * 0.5;
  for (let k = 0; k <= N; k++) { const t = k * PATH.dt - delay; if (t >= 0 && from.distanceTo(path[k]) <= speed * t + r) return k; }
  return -1;
}
// how near a flight already under way (from, at vel, straight) comes to the comet's way, and at which step: [metres, k]
export function passBall(from, vel, out = [0, 0]) {
  const path = ballPath(); let best = Infinity, bk = 0;
  for (let k = 0; k <= N; k++) { const d = _n.copy(from).addScaledVector(vel, k * PATH.dt).distanceTo(path[k]); if (d < best) { best = d; bk = k; } }
  out[0] = best; out[1] = bk; return out;
}
