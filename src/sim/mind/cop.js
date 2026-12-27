// A policeman's mind in a chase (chase.js): he runs at the one he is after, over what is low, up a rope over what is high and off the edge of what he is on. Like every mind it writes a command and touches nothing else.
import { R, EYE, V3 } from '../constants.js';
import { W } from '../ctx.js';
import { los } from '../physics.js';
import { ropeOn, pickAnchor, canLine } from '../line.js';
import { CHASE, copPace, runner } from '../chase.js';
import { WAYS8, CELL, N, cellAt, cellPos, stepCost } from '../ways.js';
import { swingFight } from './sword.js';

// ahead: squares of the way he looks along. far: metres before a wall that he sends his rope up it, tall walls from farther. most: seconds one rope is held. off: metres he keeps from the next man
// fight: metres inside which, while he has his sword, they go at him with the rod; step: how near they come for it
// ring: metres from him at which the ones whose turn it is not wait, round: how hard they walk round him there (a share of the sideways key)
const COP = { fight: 5, step: 1.7, ahead: 9, far: [5, 20], most: 6, off: 3.2, direct: 14, ring: 4, round: 0.35 };
const _to = V3(), _p = V3(), _e = V3(), _d = V3();
const look = (s, c, x, y, z) => { const l = Math.sqrt(x * x + y * y + z * z); if (l < 1e-6) return; c.aim[0] = x / l; c.aim[1] = y / l; c.aim[2] = z / l; };
// the body stands upright and faces the way he looks over the ground (a command's q is a camera's, looking along -Z)
function stand(c) { const x = c.aim[0], z = c.aim[2], l = Math.sqrt(x * x + z * z); if (l < 1e-6) return; const cos = -z / l, w = Math.sqrt(Math.max(0, (1 + cos) / 2)), y = Math.sqrt(Math.max(0, (1 - cos) / 2)); c.q[0] = 0; c.q[1] = x > 0 ? -y : y; c.q[2] = 0; c.q[3] = w; }

export function copThink(s, dt) {
  const c = s.ai.cmd, C = W.chase, m = s.cop, K = W.ways, me = runner(W); if (s.inmate) return;
  c.move[0] = c.move[1] = 0; c.grab = c.both = c.tuck = c.trim = c.autoCatch = c.guard = c.fire = c.slash = c.thrust = c.sprint = false; c.push = null; c.charge = 0; c.line = 0; s.ai.keysOut = false; s.ai.target = me;
  if (!m || !me) return;
  _to.subVectors(me.pos, s.pos); const flat = Math.sqrt(_to.x * _to.x + _to.z * _to.z);
  if (C.phase === 'caught' && C.stage !== 'hold' && C.holders && C.holders.includes(s)) return; // (he walks the caught man: chase.js turns him the way they go)
  if (C.phase === 'jail' && (m.beat || m.film)) { look(s, c, _to.x, m.beat ? _to.y - (me.prone ? 0.75 : 0.25) : me.prone ? _to.y - 0.6 : _to.y, _to.z); stand(c); if (m.beat && W.tick - m.swing < 3) c.slash = true; if (m.beat && W.tick === m.boot) c.kick = 1; return; } /* (down, he is on the floor: the rod comes down on him there, and a boot) */ /* (the one who films only looks at him: the page puts a phone before his face) */ // (in the cell with him: chase.js says when his rod comes down, and one of them only films)
  if (C.phase !== 'run' || m.walk) { const v = s.vel; if (v.x * v.x + v.z * v.z > 0.04) look(s, c, v.x, 0, v.z); else look(s, c, _to.x, 0, _to.z); stand(c); return; } // (he is walked, or stands and watches: chase.js moves him)
  if (!K || !K.ready) return; // (the ways are for the street only: in the cell he looks and strikes without them, and a world begun there never makes them)
  const feet = s.pos.y - R, own = cellAt(s.pos), ground = !!s.contact && s.contact.n.y >= 0.7;
  if (K.cost[own] < m.best - 0.5) { m.best = K.cost[own]; m.bestT = W.time; } else if (K.cost[own] < 3 || K.cost[own] > m.best + 3) { m.best = K.cost[own]; m.bestT = W.time; }
  // on the rope: wound in, his face to the wall, until the edge has him or he is over it
  if (m.rope) {
    const l = ropeOn(s, m.side), up = feet > m.top + 0.3, tired = W.time - m.since > COP.most;
    look(s, c, m.to.x - s.pos.x, 0.1, m.to.z - s.pos.z); stand(c); c.move[1] = 1;
    if (!l && W.time - m.since > 0.1 || up || tired || s.ledge) { m.rope = 0; m.wait = W.time + (s.ledge || up ? 0 : 0.12); } else c.line = m.side;
    return;
  }
  if (s.ledge) { look(s, c, m.to.x - s.pos.x, 0, m.to.z - s.pos.z); stand(c); c.move[1] = 1; return; }
  // he has his sword: the rod, swung as a sword is, with the real swing's own timing (sword.js). One that lands knocks the sword out of his hand
  // (one or two at a time, chase.js's turns: the others stand off round him, facing him, and walk round)
  if (me.blade && flat < COP.fight && Math.abs(me.pos.y - s.pos.y) < 2.2 && !m.go) { look(s, c, _to.x, _to.y, _to.z); stand(c); c.move[1] = Math.max(-1, Math.min(1, (flat - COP.ring) * 1.5)); c.move[0] = m.side * COP.round; return; }
  if (me.blade && flat < COP.fight && Math.abs(me.pos.y - s.pos.y) < 2.2) { look(s, c, _to.x, _to.y, _to.z); stand(c); const my = Math.max(-0.5, Math.min(1, (flat - COP.step) * 1.5)); c.move[1] = my; c.sprint = flat > 3; s.ai.reach = 2.15; swingFight(s); if (!c.slash && !s.ai.keysOut) { c.move[0] = 0; c.move[1] = my; } return; }
  // near him and on his level: straight at him, a little ahead of him
  let wall = -Infinity, wx = 0, wz = 0, foot = 0; const dy = me.pos.y - s.pos.y;
  if (flat < COP.direct && Math.abs(dy) < 2.6 && los(s.pos, me.pos)) { const t = Math.min(0.5, flat / 14); _to.set(me.pos.x + me.vel.x * t, 0, me.pos.z + me.vel.z * t); }
  else {
    // along the way: as far as it is one straight run, or to the wall it goes up. (Beside a wall his square may be the wall's own: then the lowest beside it is where he is)
    let at = own, h = K.h[own]; if (h > feet + 1.5) { let low = Infinity; for (const [dx, dz] of WAYS8) { const i = own % N + dx, j = Math.floor(own / N) + dz; if (i < 0 || j < 0 || i >= N || j >= N) continue; const o = i + N * j; if (K.h[o] <= feet + 1.5 && K.cost[o] < low) { low = K.cost[o]; at = o; h = K.h[o]; } } }
    _to.copy(s.pos); let straight = true;
    for (let n = 0; n < COP.ahead; n++) {
      const x = at % N, z = (at - x) / N; let next = -1, bc = Infinity;
      for (const [dx, dz] of WAYS8) { const i = x + dx, j = z + dz; if (i < 0 || j < 0 || i >= N || j >= N) continue; const o = i + N * j; if (dx && dz) { const most = Math.max(K.h[o], K.h[at]) + 0.6; if (K.h[i + N * z] > most || K.h[x + N * j] > most || Math.abs(K.h[o] - K.h[at]) > 2.1) continue; } const v = K.cost[o] + stepCost(K.h[at], K.h[o], dx && dz ? CELL * 1.4142 : CELL); if (v < bc) { bc = v; next = o; } }
      if (next < 0 || K.cost[next] >= K.cost[at] && n) break;
      if (K.h[next] - K.h[at] > 2.1) { wall = K.h[next]; foot = K.h[at]; wx = next % N - x; wz = Math.floor(next / N) - z; cellPos(at, _p); _p.x += wx * CELL / 2; _p.z += wz * CELL / 2; if (straight || !n) _to.copy(_p); break; }
      cellPos(next, _p); _p.y = s.pos.y;
      // (the way bends where he could not run straight to it)
      if (straight && n && Math.abs(K.h[next] - K.h[own]) < 2.1 && !los(_e.set(s.pos.x, Math.max(s.pos.y, K.h[next] + R), s.pos.z), _d.set(_p.x, Math.max(s.pos.y, K.h[next] + R), _p.z))) straight = false;
      if (straight) _to.copy(_p); else if (n > 2) break; at = next;
    }
  }
  const gx = _to.x - s.pos.x, gz = _to.z - s.pos.z, gl = Math.sqrt(gx * gx + gz * gz);
  // up: a rope to just under the top, over the place where the way meets the wall
  if (wall > feet + 2 && gl < COP.far[1] && W.time >= m.wait && canLine(s) && !s.line) {
    const near = gl < COP.far[0] + (wall - foot) * 0.15;
    if (near || !ground) { _e.copy(s.pos).addScaledVector(s.up, EYE); m.side = -m.side; const face = _d.set(_p.x + wx * 1.2, 0, _p.z + wz * 1.2);
      let hit = null; for (const y of [Math.min(wall - 0.5, _e.y + 50), Math.min(wall - 1.6, _e.y + 40), Math.min(wall - 3, _e.y + 25), s.pos.y + EYE]) { look(s, c, face.x - _e.x, y - _e.y, face.z - _e.z); s.aim.fromArray(c.aim); const a = pickAnchor(s, W, 0, m.side); if (a && !a.body && a.at.y > s.pos.y + 1.5 && Math.abs(a.at.x - _p.x) + Math.abs(a.at.z - _p.z) < 6) { hit = a; break; } }
      if (hit) { stand(c); c.line = m.side; c.move[1] = 1; m.rope = 1; m.since = W.time; m.to.set(_p.x + wx * 3, 0, _p.z + wz * 3); m.top = wall; return; } m.wait = W.time + 0.15; }
  }
  let x = gx, z = gz; if (gl > 1e-3) { x /= gl; z /= gl; }
  // not all in one place: a little away from the next man
  if (flat > 5) for (const o of C.cops) { if (o === s || !o.cop) continue; const ox = s.pos.x - o.pos.x, oz = s.pos.z - o.pos.z, d = Math.sqrt(ox * ox + oz * oz); if (d < COP.off && d > 1e-3 && Math.abs(o.pos.y - s.pos.y) < 3) { const k = 0.5 * (1 - d / COP.off) / d; x += ox * k; z += oz * k; } }
  look(s, c, x, 0, z); stand(c); c.sprint = true; c.move[1] = copPace();
  // his hands go out for him
  if (flat < 4 && Math.abs(dy) < 3) look(s, c, me.pos.x - s.pos.x, dy, me.pos.z - s.pos.z);
}
