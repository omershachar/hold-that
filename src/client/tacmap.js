// The tactical map. The geometry first (no DOM, no renderer), then drawMap, which paints it on the canvas it is given.
// It turns with you: ahead is up, you stand below its middle. In a weightless room there is no ground to look down on and you may lie at any angle, so the map is your own plane: its right is your right,
// its up is where you look, and what is over or under that plane wears a small mark that says so. With gravity it is the ground, turned to where you look.
// Fixed (SET.mapTurn 0) it is the room from above with the other side's gate at the top, whichever way you look, and you are the arrow that turns.
import { clamp } from '../sim/index.js';

const dot = (a, b) => a.x * b.x + a.y * b.y + a.z * b.z;
const v = (x, y, z) => ({ x, y, z });
// metres from you to the rim, ahead; 'room' is all of it. The key steps through them
export const RANGES = ['near', 'mid', 'room'];
const REACH = { near: 30, mid: 60 }, REACH_WIDE = { near: 90, mid: 250 }; // a room with gravity is wide
export const nextRange = r => RANGES[(RANGES.indexOf(r) + 1) % RANGES.length] || 'mid';
export const reachOf = (range, half, grav) => range === 'room' ? half * (grav ? 1 : 1.25) : Math.min((grav ? REACH_WIDE : REACH)[range] || REACH.mid, half * 1.25);
// over or under your plane by more than this many metres, a mark says so
export const LEVEL = 5;
export const levelOf = h => h > LEVEL ? 1 : h < -LEVEL ? -1 : 0;

/* the map's axes in the room: r its right, a its up (ahead), n out of it toward you. look, right, up: the camera's. turn: it goes round with you. grav: the ground is its plane. side: yours (the fixed map puts
   the other gate at the top) */
export function mapAxes({ look, right, up, turn, grav, side }, out = {}) {
  if (!turn) { const f = side === 1 ? -1 : 1; out.r = v(f, 0, 0); out.a = v(0, 0, -f); out.n = v(0, 1, 0); return out; }
  if (!grav) { out.r = right; out.a = look; out.n = up; return out; }
  // looking straight up or down the ground has no ahead: the top of the view is it
  let x = look.x, z = look.z, l = Math.hypot(x, z); if (l < 0.05) { const s = look.y > 0 ? -1 : 1; x = up.x * s; z = up.z * s; l = Math.hypot(x, z) || 1; }
  x /= l; z /= l; out.a = v(x, 0, z); out.r = v(-z, 0, x); out.n = v(0, 1, 0); return out;
}
/* where things fall on it. S: the canvas's side, at: the point of the room under (cx, cy), k: pixels a metre. Turning, or near, you are the point; the whole room, fixed, is centred on the room */
// solid: the Open City's map, a model of it with its buildings standing (citymap.js draws them under this canvas): the same frame, looked at from TILT over the ground and not from straight above. big: the whole of it, the
// large map beside the crosshair, about the city's own middle
export const TILT = 52 * Math.PI / 180;
export function mapFrame({ S, axes, me, turn, range, half, grav, solid = false, big = false }) {
  if (solid) { const R = S / 2 - 8, whole = range === 'room', low = whole ? 0.1 : 0.3; return { S, R, mid: S / 2, cx: S / 2, cy: S / 2 + R * low, k: whole ? R / (half * (big ? 1.24 : 1.3)) : R * (1 + low) / reachOf(range, half, grav), at: whole ? v(0, big ? -70 : me.y, 0) : me, sin: Math.sin(TILT), cos: Math.cos(TILT), solid, big, ...axes }; }
  const R = S / 2 - 8, whole = !turn && range === 'room', reach = reachOf(range, half, grav), low = turn ? 0.36 : 0;
  return { S, R, mid: S / 2, cx: S / 2, cy: S / 2 + R * low, k: whole ? R / half : R * (1 + low) / reach, at: whole ? v(0, 0, 0) : me, ...axes };
}
// a point of the room: x, y on the canvas and h, metres over (+) or under the map's plane
export function project(F, p, out = {}) { const d = v(p.x - F.at.x, p.y - F.at.y, p.z - F.at.z); out.x = F.cx + dot(d, F.r) * F.k; out.h = dot(d, F.n); out.y = F.cy - (F.solid ? dot(d, F.a) * F.sin + out.h * F.cos : dot(d, F.a)) * F.k; return out; }
// inside the round map (less m pixels)? and the point of the rim on the way to one that is not
export const onMap = (F, p, m = 0) => Math.hypot(p.x - F.mid, p.y - F.mid) <= F.R - m;
export function toRim(F, p, m = 0) {
  const dx = p.x - F.cx, dy = p.y - F.cy, l = Math.hypot(dx, dy) || 1, ux = dx / l, uy = dy / l, ox = F.cx - F.mid, oy = F.cy - F.mid, r = F.R - m, b = ox * ux + oy * uy, t = -b + Math.sqrt(Math.max(0, b * b - ox * ox - oy * oy + r * r));
  return { x: F.cx + ux * t, y: F.cy + uy * t, a: Math.atan2(uy, ux), h: p.h };
}

const EDGES = []; for (let i = 0; i < 8; i++) for (const b of [1, 2, 4]) if (!(i & b)) EDGES.push([i, i | b]);
/* a box cut by the map's plane: the corners of the cut in order, on the canvas, or null when the plane misses it. This is how a wall is drawn at whatever angle you float: the room's own box gives the
   four to six sided line round you */
export function cutBox(F, min, max) {
  const c = []; for (let i = 0; i < 8; i++) c.push(project(F, v(i & 1 ? max.x : min.x, i & 2 ? max.y : min.y, i & 4 ? max.z : min.z)));
  const at = []; for (const [i, j] of EDGES) { const a = c[i], b = c[j]; if ((a.h > 0) === (b.h > 0)) continue; const u = a.h / (a.h - b.h); at.push({ x: a.x + (b.x - a.x) * u, y: a.y + (b.y - a.y) * u }); }
  if (at.length < 3) return null; let mx = 0, my = 0; for (const p of at) { mx += p.x / at.length; my += p.y / at.length; }
  return at.sort((p, q) => Math.atan2(p.y - my, p.x - mx) - Math.atan2(q.y - my, q.x - mx));
}
// a round room cut by the plane: its middle and radius on the canvas, or null
export function cutBall(F, r) { const p = project(F, v(0, 0, 0)), q = r * r - p.h * p.h; return q <= 0 ? null : { x: p.x, y: p.y, r: Math.sqrt(q) * F.k }; }

/* ---------- the drawing ---------- */
const C = { ground: 'rgba(13,17,21,.82)', ring: 'rgba(138,151,161,.2)', wall: '#8fa3b1', room: 'rgba(127,160,184,.1)', star: '#7f8d98', gun: '#e0a21b', };
export const hex = c => '#' + c.toString(16).padStart(6, '0');
const TAU = Math.PI * 2, _p = {};
const path = (g, pts) => { g.beginPath(); pts.forEach((p, i) => i ? g.lineTo(p.x, p.y) : g.moveTo(p.x, p.y)); g.closePath(); };
// a soldier: a dot on your level, a triangle pointing up over it and down under it
function body(g, x, y, r, lv) { g.beginPath(); if (!lv) g.arc(x, y, r, 0, TAU); else { const q = r * 1.35, s = -lv; g.moveTo(x, y + s * q); g.lineTo(x - q, y - s * q * 0.75); g.lineTo(x + q, y - s * q * 0.75); g.closePath(); } g.fill(); }
// a gate or a flag: where it is, or on the rim with a point toward it
function landmark(g, F, pos, color, shape) {
  const p = project(F, pos, {}), seen = onMap(F, p, 10), q = seen ? p : toRim(F, p, 9), lv = levelOf(p.h); g.fillStyle = color; g.strokeStyle = '#fff'; g.lineWidth = 1.5;
  if (!seen) { g.save(); g.translate(q.x, q.y); g.rotate(q.a); g.beginPath(); g.moveTo(9, 0); g.lineTo(-5, -8); g.lineTo(-5, 8); g.closePath(); g.fill(); g.stroke(); g.restore(); return; }
  g.beginPath(); if (shape === 'ball') { g.arc(q.x, q.y, 6, 0, TAU); } else if (shape === 'ring') { g.arc(q.x, q.y, 7, 0, TAU); g.stroke(); g.beginPath(); g.arc(q.x, q.y, 3, 0, TAU); } else if (shape === 'flag') { g.moveTo(q.x - 5, q.y + 9); g.lineTo(q.x - 5, q.y - 9); g.lineTo(q.x + 9, q.y - 4); g.lineTo(q.x - 5, q.y + 1); } else { g.rect(q.x - 8, q.y - 8, 16, 16); } g.fill(); g.stroke();
  if (lv) { g.fillStyle = '#fff'; body(g, q.x + 15, q.y, 4, lv); }
}
/* layer: for a room with gravity, its footprint from above, painted once a world (worldLayer): { c, half }. draw it turned, not each box again.
   V: { world, me, side, mine (his side's colour), turn, range, half, hy, round, grav, axes' look/right/up, fov, gates: [[pos, color]], frozenLegs, mop, layer } */
/* cache (optional, one a canvas): what does not move between two frames is drawn once onto a canvas of its own, the ground, the walls, the stars and the rings, and drawn again only when the view has
   turned more than STILL.turn or you have moved more than STILL.move, or the room or the map's settings have changed. The cone of your view is one gradient made once and moved into place */
export const STILL = { turn: 0.5 * Math.PI / 180, move: 0.2 };
const stale = (c, V, S) => { const k = c.key; if (!k || k.S !== S || k.world !== V.world || k.turn !== V.turn || k.range !== V.range || k.layer !== V.layer || k.solid !== !!V.solid || k.big !== !!V.big) return true;
  const m = V.me.pos, d = Math.hypot(m.x - k.x, m.y - k.y, m.z - k.z); if (d > STILL.move) return true; if (!V.turn) return false;
  const cos = Math.cos(STILL.turn); return dot(V.look, k.look) < cos || dot(V.right, k.right) < cos; };
export function drawMap(g, S, V, cache = null) {
  const { world, me, turn, range, half, round, grav } = V, axes = mapAxes(V), F = mapFrame({ S, axes, me: me.pos, turn, range, half, grav, solid: V.solid, big: V.big });
  if (cache && typeof document !== 'undefined') {
    if (stale(cache, V, S)) { const c = cache.c || (cache.c = document.createElement('canvas')); if (c.width !== S) c.width = c.height = S; drawStill(c.getContext('2d'), S, V, F, axes);
      const m = me.pos; cache.key = { S, world, turn, range, layer: V.layer, solid: !!V.solid, big: !!V.big, x: m.x, y: m.y, z: m.z, look: { ...V.look }, right: { ...V.right } }; cache.F = F; }
    g.clearRect(0, 0, S, S); g.drawImage(cache.c, 0, 0); g.save(); g.beginPath(); g.arc(F.mid, F.mid, F.R, 0, TAU); g.clip(); return drawMoving(g, S, V, F, axes, cache);
  }
  g.clearRect(0, 0, S, S); drawStill(g, S, V, F, axes); g.save(); g.beginPath(); g.arc(F.mid, F.mid, F.R, 0, TAU); g.clip(); return drawMoving(g, S, V, F, axes, null);
}
// the ground, the room's walls where your plane meets them, the stars, the rings
function drawStill(g, S, V, F, axes) {
  const { world, me, turn, range, half, round } = V;
  g.clearRect(0, 0, S, S); if (F.solid) return; g.save(); g.beginPath(); g.arc(F.mid, F.mid, F.R, 0, TAU); g.fillStyle = C.ground; g.fill(); g.clip();
  // the room round you: its walls where your plane meets them
  g.strokeStyle = C.wall; g.lineWidth = 2; g.fillStyle = C.room;
  if (V.layer) { const s = F.k * 2 * V.layer.half / V.layer.c.width, m = project(F, v(0, 0, 0), {}); g.save(); g.transform(axes.r.x * s, -axes.a.x * s, axes.r.z * s, -axes.a.z * s, m.x, m.y); g.drawImage(V.layer.c, -V.layer.c.width / 2, -V.layer.c.height / 2); g.restore(); }
  else if (round) { const b = turn || range !== 'room' ? cutBall(F, V.ball) : { ...project(F, v(0, 0, 0), {}), r: V.ball * F.k }; if (b) { g.beginPath(); g.arc(b.x, b.y, b.r, 0, TAU); g.fill(); g.stroke(); } }
  else { const b = cutBox(F, v(-half, -V.hy, -half), v(half, V.hy, half)); if (b) { path(g, b); g.fill(); g.stroke(); } }
  // what stands in it: a star is a diamond, darker the further it is from your plane; a wall of a ship is its cut
  if (!V.layer) for (const st of world.stars) {
    if (st.s) { const p = project(F, st.c, _p), r = Math.max(3, st.s * F.k); if (!onMap(F, p, -r)) continue; g.globalAlpha = clamp(1 - (Math.abs(p.h) - st.s) / 30, 0.16, 0.85); g.fillStyle = C.star; g.beginPath(); g.moveTo(p.x, p.y - r); g.lineTo(p.x + r, p.y); g.lineTo(p.x, p.y + r); g.lineTo(p.x - r, p.y); g.closePath(); g.fill(); continue; }
    const b = cutBox(F, st.min, st.max); if (!b) continue; g.globalAlpha = 0.9; g.fillStyle = st.part === 'bridge' ? '#c3ccd4' : '#5d6b77'; path(g, b); g.fill();
  }
  g.globalAlpha = 1;
  // rings a third of the way out each, and what you see: a wedge as wide as your view
  g.strokeStyle = C.ring; g.lineWidth = 1.5; const mp = project(F, me.pos, {}); for (const u of [1, 2, 3]) { g.beginPath(); g.arc(mp.x, mp.y, F.R * 1.36 * u / 3, 0, TAU); g.stroke(); }
  g.restore();
}
// what moves: the cone of your view, the guns, the soldiers, the rim, the gates and flags, and you
function drawMoving(g, S, V, F, axes, cache) {
  const { world, me } = V, mp = project(F, me.pos, {});
  const ax = dot(V.look, axes.r), ay = dot(V.look, axes.a), th = Math.atan2(-ay, ax), w = V.fov / 2, far = F.R * 2, flat = Math.hypot(ax, ay);
  if (flat > 0.2) { // (the gradient is made about the origin once a size and moved to you)
    let G = cache && cache.grad && cache.gradR === F.R ? cache.grad : null; if (!G) { G = g.createRadialGradient(0, 0, 4, 0, 0, F.R * 1.1); G.addColorStop(0, 'rgba(191,238,252,.26)'); G.addColorStop(1, 'rgba(191,238,252,0)'); if (cache) { cache.grad = G; cache.gradR = F.R; } }
    g.save(); g.translate(mp.x, mp.y); if (F.solid) g.scale(1, F.sin); g.fillStyle = G; g.beginPath(); g.moveTo(0, 0); g.arc(0, 0, far, th - w, th + w); g.closePath(); g.fill(); g.restore(); }
  for (const mg of world.guns || []) { const p = project(F, mg.pos, {}); if (!onMap(F, p)) continue; const by = mg.by != null ? world.soldiers[mg.by] : null; g.strokeStyle = by ? hex(by.army.color) : C.gun; g.lineWidth = 2.5; g.beginPath(); g.arc(p.x, p.y, 6, 0, TAU); g.moveTo(p.x - 10, p.y); g.lineTo(p.x + 10, p.y); g.moveTo(p.x, p.y - 10); g.lineTo(p.x, p.y + 10); g.stroke(); }
  // the soldiers, the frozen first so nobody who can act is under one
  for (const pass of [0, 1]) for (const m of world.soldiers) { if (m === me || m.full || m.dormant || (m.disabled ? 0 : 1) !== pass) continue; const p = project(F, m.pos, _p); if (!onMap(F, p, 3)) continue;
    const ours = m.army.side === V.side; g.globalAlpha = m.disabled ? 0.4 : 1; g.fillStyle = ours && m.fr.legs ? V.legs : ours ? hex(m.army.color) : '#ff5a34'; body(g, p.x, p.y, ours ? 4.5 : 5.5, levelOf(p.h)); }
  g.globalAlpha = 1; if (V.mop) { const p = project(F, V.mop.pos, {}), q = onMap(F, p, 10) ? p : toRim(F, p, 10); g.strokeStyle = '#ff5a34'; g.lineWidth = 2; g.beginPath(); g.arc(q.x, q.y, 10, 0, TAU); g.stroke(); }
  g.restore();
  g.strokeStyle = 'rgba(143,163,177,.65)'; g.lineWidth = 2; g.beginPath(); g.arc(F.mid, F.mid, F.R, 0, TAU); g.stroke();
  for (const [pos, color] of V.gates) landmark(g, F, pos, color, 'gate');
  for (const f of world.flags || []) landmark(g, F, f.pos, hex(world.armies[f.side].color), 'flag');
  if (world.games) for (const S of world.games.spots) landmark(g, F, v(...S.at), '#ff5a34', 'ring'); // (the roofs a game waits on)
  for (const [pos, color, shape] of V.places || []) landmark(g, F, pos, color, shape);
  // you
  g.save(); g.translate(mp.x, mp.y); g.rotate(flat > 0.2 ? th + Math.PI / 2 : 0); g.fillStyle = '#fff'; g.strokeStyle = '#0b0e11'; g.lineWidth = 2; g.beginPath(); g.moveTo(0, -12); g.lineTo(8, 9); g.lineTo(0, 4); g.lineTo(-8, 9); g.closePath(); g.stroke(); g.fill(); g.restore();
  return F;
}
