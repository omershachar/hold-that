/* Giants, in the rooms with gravity (the forest, the wilds): figures 8, 15 or 25 m tall that hunt the pilots. A giant's body is three boxes (legs, torso, head) among the world's stars
   (part 'giant'), so it is flown into, roped, stood on and seen past exactly as a trunk is, and the boxes move with it (grid.setBox). Its arms are not boxes: each ends in a hand, a ball
   that moves, and a hand that meets a pilot is an impact at the hand's speed, or a grip. One weak spot, a small box at the back of the neck, always behind where the head looks: a blade
   through it at GRAV.giantCut drops the giant, which lies where it fell, a body to stand on, for GRAV.giantBack seconds and then gets up. A cut on an arm at that speed lames the arm.
   What a giant does (every number is GIANT's):
   - it wanders slowly round where it first stood, and notices a pilot it can see (line of sight through the boxes) within `sight` m in front of its look, or one close behind it (`feel`);
   - it turns to the one it saw (the body slowly, the head faster), walks to it with heavy steps, and when it is in reach swipes (the hand sweeps through it), grabs (the hand closes on it and lifts
     it to the face: the pilot cuts free with a swing of a sword, or the giant's nape is cut, or after `hold` s the pilot is Down) or, at its feet, stomps (an impact round the foot);
   - it never comes nearer the wilds' town than its wall: the gates are open, and giants stay out of the town all the same.
   Its mind has a random stream of its own, from the world's seed (never Math.random), so a world replays to the same hash; and its trigonometry is dsin and dcos (constants.js), never Math's, so it is the same in every engine.
   world.giants[i] = { i, size, sc (its scale, from the 15 m figure), h, L (arm), hr (hand), pos (the ground under it), yaw (the body faces [cos, sin] over x, z), look (the head), face (the look, [x, z]),
   boxes, weak, down, upAt, drops, fall, mode (0 stands, 1 wanders, 2 hunts), target (a soldier's id or -1), act ({ kind, arm, t0, T, ... } or null), arms [{ hand, vel, off }], held (an id or -1), phase, steps } */
import { V3, GRAV, GIANT, GROUND_START, HX, R, STEP, mulberry, dsin, dcos } from './constants.js';
import { FOREST } from './battles.js';
import { W, emit } from './ctx.js';
import { releaseLine } from './line.js';
import { pilotStats, freezePart } from './combat.js';
import { los } from './physics.js';
import { landing } from './gravity.js';
import { gridOf, near, setBox } from './grid.js';

const DEEP = -1000; // a weak spot that is down is this far under the ground: no blade meets it there
const _a = V3(), _b = V3(), _e = V3(), _p = V3(), _sh = V3(), _old = [V3(), V3(), V3()], _near = [];
const smooth = u => u <= 0 ? 0 : u >= 1 ? 1 : u * u * (3 - 2 * u);
const wrap = a => { while (a > Math.PI) a -= 2 * Math.PI; while (a < -Math.PI) a += 2 * Math.PI; return a; };
const groundY = (x, z) => W.groundAt ? W.groundAt(x, z) : FOREST.floor;
const soldier = id => id >= 0 ? W.soldiers[id] : null;
const live = s => s && !s.full && !s.dormant;

function makeGiant(w, i, x, z, k, y0, size) {
  const h = GIANT.sizes[size], boxes = [], yaw = k * Math.PI / 2;
  for (let j = 0; j < 3; j++) { const st = { i: w.stars.length, c: V3(), h: V3(), min: V3(), max: V3(), part: 'giant', giant: i }; w.stars.push(st); boxes.push(st); }
  const g = { i, size, sc: h / GIANT.height, h, L: GIANT.reach * h, hr: GIANT.hand[0] + GIANT.hand[1] * h, pos: V3(x, y0, z), home: V3(x, y0, z), k, yaw, look: yaw, face: [Math.round(dcos(yaw)), Math.round(dsin(yaw))],
    boxes, weak: { c: V3(), h: V3(), min: V3(), max: V3() }, down: false, upAt: 0, drops: 0, fall: [1, 0],
    mode: 0, waitT: 2 + w.giantRng() * 4, goal: V3(x, y0, z), target: -1, seenT: -1e9, saw: {}, lastAt: V3(), act: null, cd: 0, held: -1, phase: 0, steps: 0,
    arms: [0, 1].map(() => ({ hand: V3(), vel: V3(), off: 0 })) };
  place(g, w.stars); for (let j = 0; j < 2; j++) restHand(g, j, g.arms[j].hand, 0);
  return g;
}
// FOREST.giants of them, from the world's seed: in the middle of lanes (the squares between four trunks), never within GIANT.clear of where a suit starts,
// and never on the open line between the gates. They come in pairs through the centre of the room, so neither side has more of them near it, and the odd one goes where the seed says.
// All of the middle size: a lane is 18 m wide (the wilds have all three)
export function makeGiants(w) {
  const F = FOREST, r = mulberry(Math.imul((w.seed >>> 0) ^ 0x61a17, 0x9E3779B1)), cells = [], lane = i => (i - (F.n - 2) / 2) * F.pitch, start = (GROUND_START[w.map] || [Infinity])[0];
  w.giantRng = mulberry(Math.imul((w.seed >>> 0) ^ 0x9147d, 0x85EBCA6B));
  for (let j = 0; j < F.n - 1; j++) for (let i = 0; i < F.n - 1; i++) { const x = lane(i), z = lane(j); if (x !== 0 && (z > 0 || (z === 0 && x > 0)) && Math.abs(z) <= start - GIANT.clear) cells.push([x, z]); }
  const spots = []; const add = (x, z, k, size) => spots.push([x, z, k, size]);
  for (let n = 0; n < Math.floor(F.giants / 2) && cells.length; n++) { const [x, z] = cells.splice(Math.floor(r() * cells.length), 1)[0], k = Math.floor(r() * 4), size = 1; add(x, z, k, size); add(-x, -z, (k + 2) % 4, size); }
  if (F.giants % 2 && cells.length) { const [x, z] = cells.splice(Math.floor(r() * cells.length), 1)[0], sg = r() < 0.5 ? -1 : 1; add(sg * x, sg * z, Math.floor(r() * 4), 1); }
  w.giants = spots.map(([x, z, k, size], i) => makeGiant(w, i, x, z, k, FOREST.floor, size));
}
// giants where a map says: [x, y of the ground under it, z, the way it faces, size] each (the wilds)
export function placeGiants(w, spots) { w.giantRng = mulberry(Math.imul((w.seed >>> 0) ^ 0x9147d, 0x85EBCA6B)); w.giants = []; for (const [x, y, z, k, size = 1] of spots) w.giants.push(makeGiant(w, w.giants.length, x, z, k, y, size)); }

/* ---- the body ---- */
// the boxes of a standing giant from its place, its yaw and its look: each part's footprint turned with the body (a box round it, over the ground), the weak spot behind the look
function place(g, list = W.stars) {
  const G = GIANT, k = g.sc, c = snap(Math.abs(dcos(g.yaw))), s = snap(Math.abs(dsin(g.yaw)));
  [[G.legs, 0], [G.torso, G.legs[1]], [G.head, G.height - G.head[1]]].forEach(([[a, t, d], up], j) => setBox(list, g.boxes[j], g.pos.x, g.pos.y + (up + t / 2) * k, g.pos.z, (s * a + c * d) / 2 * k, t / 2 * k, (c * a + s * d) / 2 * k));
  const lc = snap(dcos(g.look)), ls = snap(dsin(g.look)), back = (G.torso[2] - G.weak[2]) / 2 * k, [a, t, d] = G.weak, wc = Math.abs(lc), ws = Math.abs(ls);
  g.face[0] = lc; g.face[1] = ls; box(g.weak, g.pos.x - lc * back, g.pos.y + G.weakUp * k, g.pos.z - ls * back, (ws * a + wc * d) / 2 * k, t / 2 * k, (wc * a + ws * d) / 2 * k);
}
const snap = v => Math.abs(v) < 1e-12 ? 0 : Math.abs(Math.abs(v) - 1) < 1e-12 ? Math.sign(v) : v; // (a giant facing along an axis has the boxes it always had, to the last bit)
const box = (b, x, y, z, hx, hy, hz) => { b.c.set(x, y, z); b.h.set(hx, hy, hz); b.min.set(x - hx, y - hy, z - hz); b.max.set(x + hx, y + hy, z + hz); };
// a giant that is down lies on its face along the way it fell (the nearer of x and z to where its body faced): legs, torso and head end to end, as thick as each is deep
function lie(g) {
  const G = GIANT, k = g.sc, [dx, dz] = g.fall, y = g.pos.y;
  [[G.legs, 0], [G.torso, G.legs[1]], [G.head, G.height - G.head[1]]].forEach(([[a, t, d], at], j) => { const m = (at + t / 2) * k, al = t / 2 * k, ac = a / 2 * k;
    setBox(W.stars, g.boxes[j], g.pos.x + dx * m, y + d / 2 * k, g.pos.z + dz * m, dx ? al : ac, d / 2 * k, dx ? ac : al); });
  box(g.weak, g.pos.x, DEEP, g.pos.z, 0.1, 0.1, 0.1);
}
// where a shoulder is: 0 the left, 1 the right
const side = j => j ? 1 : -1;
function shoulder(g, j, out) { const c = dcos(g.yaw), s = dsin(g.yaw), off = side(j) * GIANT.torso[0] / 2 * g.sc * 0.95; return out.set(g.pos.x - s * off, g.pos.y + GIANT.shoulder * g.h, g.pos.z + c * off); }
// a hand at rest: hanging past the knee, the arms too long, swinging a little with the walk
function restHand(g, j, out, swing) {
  const c = dcos(g.yaw), s = dsin(g.yaw), o = side(j); shoulder(g, j, out);
  const fw = 0.12 * g.L + o * swing * 0.18 * g.L; return out.set(out.x + c * fw - s * o * 0.1 * g.L, out.y - 0.93 * g.L, out.z + s * fw + c * o * 0.1 * g.L);
}

/* ---- going down and getting up ---- */
// the giant goes down, cut by s with a blade moving at `speed` against it. Ropes on it have nothing to hold; a pilot in its hand falls free
export function dropGiant(g, s, speed, at) {
  if (g.down) return;
  for (const o of W.soldiers) for (const l of [o.line, o.line2]) { if (!l || l.body) continue; if (l.wraps && l.wraps.some(w => g.boxes.includes(w.st))) { releaseLine(o, false, l); continue; } if (g.boxes.some(b => Math.max(b.min.x - l.at.x, l.at.x - b.max.x, b.min.y - l.at.y, l.at.y - b.max.y, b.min.z - l.at.z, l.at.z - b.max.z) < 0.2)) releaseLine(o, false, l); }
  if (g.held >= 0) letGo(g, 'nape', s);
  const c = dcos(g.yaw), sn = dsin(g.yaw); g.fall = Math.abs(c) >= Math.abs(sn) ? [Math.sign(c), 0] : [0, Math.sign(sn)];
  g.down = true; g.upAt = W.time + GRAV.giantBack; g.drops++; g.act = null; g.mode = 0; g.target = -1; lie(g);
  const ps = pilotStats(s); if (ps) ps.giants++; if (W.arena === 'hunt' && W.score) W.score[0]++;
  emit('giantDown', { giant: g.i, by: s.id, speed, own: s.vel.length(), tick: W.tick, at: at.toArray(), fall: g.fall.slice(), size: g.size });
}
function standUp(g) { g.down = false; g.waitT = W.time + 2; place(g); for (let j = 0; j < 2; j++) restHand(g, j, g.arms[j].hand, 0); emit('giantUp', { giant: g.i }); }

/* ---- the senses ---- */
// every fifth of a second, the nearest pilot it can see. Seen: hunted, and the first sight of a new one is an event (the client's sting)
const eyeOf = (g, out) => { const f = GIANT.torso[2] / 2 * g.sc + 0.5; return out.set(g.pos.x + g.face[0] * f, g.pos.y + (GIANT.height - GIANT.head[1] / 2) * g.sc, g.pos.z + g.face[1] * f); }; // (in front of its own torso, so it never sees itself)
export function giantSees(g, s) {
  if (!live(s) || s.inHand) return false; eyeOf(g, _e); _a.subVectors(s.pos, _e); const d = _a.length(); if (d > GIANT.sight) return false;
  const hz = Math.hypot(_a.x, _a.z); if (d > GIANT.feel && hz > 1e-6 && (_a.x * g.face[0] + _a.z * g.face[1]) / hz < GIANT.fov) return false;
  return los(_e, s.pos);
}
function senses(g) {
  let best = null, bd = Infinity;
  for (const s of W.soldiers) { if (!live(s)) continue; const d = s.pos.distanceToSquared(g.pos); if (d < bd && giantSees(g, s)) { best = s; bd = d; } }
  if (best) { if (g.target !== best.id && !(W.time - (g.saw[best.id] ?? -1e9) < 20)) emit('giantSee', { giant: g.i, id: best.id }); g.saw[best.id] = W.time; g.target = best.id; g.seenT = W.time; g.lastAt.copy(best.pos); g.mode = 2; }
  else if (g.mode === 2 && W.time - g.seenT > GIANT.forget) { g.mode = 0; g.target = -1; g.waitT = W.time + 2; }
}

/* ---- walking ---- */
// can the giant stand at x, z? Nothing upright (a trunk, a bough, a wall, a house, another giant) in the square of its torso over the ground between its knees and its head,
// a step up no higher than its knee, inside the room, never in the forest's start strips and never inside the wilds' town wall
function free(g, x, z) {
  const fr = GIANT.torso[0] / 2 * g.sc, y = groundY(x, z);
  if (y - g.pos.y > 0.3 * g.h) return false;
  if (Math.abs(x) > HX - fr - 2 || Math.abs(z) > (W.groundAt ? HX : (GROUND_START[W.map] || [HX])[0] - 14) - fr) return false;
  if (W.town && Math.hypot(x - W.town.x, z - W.town.z) < W.town.r + fr + 6) return false;
  const list = near(gridOf(W), x - fr, z - fr, x + fr, z + fr, _near);
  for (let j = 0; j < list.length; j++) { const st = W.stars[list[j]]; if (st.giant === g.i && st.part === 'giant' || st.part === 'ground' || st.part === 'bed') continue;
    if (st.max.x > x - fr && st.min.x < x + fr && st.max.z > z - fr && st.min.z < z + fr && st.max.y > y + 0.25 * g.h && st.min.y < y + g.h) return false; }
  return true;
}
function walk(g, dt) {
  const G = GIANT, t = soldier(g.target), busy = !!g.act; let gx = g.pos.x, gz = g.pos.z, pace = 0;
  if (g.mode === 2) { const at = t && live(t) && W.time - g.seenT < 1 ? t.pos : g.lastAt; gx = at.x; gz = at.z; if (Math.hypot(gx - g.pos.x, gz - g.pos.z) > g.L * 0.55) pace = 1; }
  else if (W.time >= g.waitT) {
    if (g.mode !== 1 || Math.hypot(g.goal.x - g.pos.x, g.goal.z - g.pos.z) < 4) { const r = W.giantRng, a = r() * 2 * Math.PI, d = r() * G.roam;
      if (g.mode === 1) { g.mode = 0; g.waitT = W.time + 2 + r() * 5; } else { g.mode = 1; g.goal.set(g.home.x + dcos(a) * d, 0, g.home.z + dsin(a) * d); } }
    gx = g.goal.x; gz = g.goal.z; pace = g.mode === 1 ? G.wander : 0;
  }
  // the body turns toward where it goes (or what it hunts), the head toward what it hunts, as far as the neck lets it
  const want = Math.atan2(gz - g.pos.z, gx - g.pos.x), dist = Math.hypot(gx - g.pos.x, gz - g.pos.z), turn = G.turn[g.size] * dt;
  if (dist > 0.5) g.yaw = wrap(g.yaw + Math.max(-turn, Math.min(turn, wrap(want - g.yaw))));
  const lookAt = g.mode === 2 && dist > 0.5 ? want : g.yaw, lw = wrap(Math.max(-G.neck, Math.min(G.neck, wrap(lookAt - g.yaw))) + g.yaw), lt = G.look * dt;
  g.look = wrap(g.look + Math.max(-lt, Math.min(lt, wrap(lw - g.look))));
  if (busy || !pace) return;
  const sp = G.walk[g.size] * pace * Math.max(0, dcos(wrap(want - g.yaw))), stepLen = Math.min(sp * dt, Math.max(0, dist - (g.mode === 2 ? g.L * 0.5 : 0))); if (stepLen <= 1e-6) return;
  const c = dcos(g.yaw), s = dsin(g.yaw); let nx = g.pos.x + c * stepLen, nz = g.pos.z + s * stepLen;
  if (!free(g, nx, nz)) { if (free(g, nx, g.pos.z)) nz = g.pos.z; else if (free(g, g.pos.x, nz)) nx = g.pos.x; else { if (g.mode === 1) { g.mode = 0; g.waitT = W.time + 1; } return; } }
  g.pos.set(nx, groundY(nx, nz), nz);
  // heavy steps: one each stride, an event (the sound, the dust, the shake) under the foot that lands
  const was = Math.floor(g.phase); g.phase += stepLen / (G.stride * g.h);
  if (Math.floor(g.phase) !== was) { g.steps++; const o = g.steps % 2 ? 1 : -1, off = o * G.legs[0] / 2 * g.sc; emit('giantStep', { giant: g.i, size: g.size, at: [g.pos.x - s * off, g.pos.y, g.pos.z + c * off] }); }
}

/* ---- the arms ---- */
function attack(g) {
  if (g.act || g.cd > 0 || g.mode !== 2) return; const t = soldier(g.target); if (!live(t) || t.inHand || W.time - g.seenT > 0.6) return;
  const G = GIANT, r = W.giantRng, c = dcos(g.yaw), s = dsin(g.yaw), dx = t.pos.x - g.pos.x, dz = t.pos.z - g.pos.z, hz = Math.hypot(dx, dz), low = t.pos.y - groundY(t.pos.x, t.pos.z) < 2.5;
  if (dx * c + dz * s < -0.2 * hz) return; // not in front yet: it turns first
  let j = -dx * s + dz * c >= 0 ? 1 : 0; if (g.arms[j].off > W.time) j = 1 - j; const arm = g.arms[j].off > W.time ? -1 : j;
  const inReach = arm >= 0 && shoulder(g, arm, _sh).distanceTo(t.pos) < g.L * 0.95, stompable = low && hz < G.stompR * g.h + 2.5;
  if (stompable && (!inReach || r() < 0.5)) { g.act = { kind: 'stomp', arm: dx * -s + dz * c >= 0 ? 1 : 0, t0: W.time, T: G.stomp[g.size] }; emit('giantStomp', { giant: g.i, size: g.size, phase: 'up' }); return; }
  if (!inReach) return;
  const from = g.arms[arm].hand.clone();
  if (r() < G.grabShare) { g.act = { kind: 'grab', arm, t0: W.time, T: G.grab[g.size], from, to: t.pos.clone(), id: t.id }; emit('giantReach', { giant: g.i, arm, id: t.id }); return; }
  // a swipe: the hand draws back to one side and sweeps through where the pilot will be, round the shoulder, at its height
  _p.copy(t.pos).addScaledVector(t.vel, 0.3); shoulder(g, arm, _sh); const phi = Math.atan2(_p.z - _sh.z, _p.x - _sh.x), dy = Math.max(-0.95 * g.L, Math.min(0.6 * g.L, _p.y - _sh.y));
  const rh = Math.max(0.35 * g.L, Math.min(Math.hypot(_p.x - _sh.x, _p.z - _sh.z), Math.sqrt(Math.max(0, g.L * g.L - dy * dy))));
  g.act = { kind: 'swipe', arm, t0: W.time, T: G.swipe[g.size], from, phi, dy, rh, dir: side(arm), hit: [] }; emit('giantSwipe', { giant: g.i, arm, id: t.id, size: g.size });
}
// a point on a swipe's arc, u from 0 (drawn back) to 1 (through and past), round the shoulder
const arcAt = (g, a, u, out) => { shoulder(g, a.arm, out); const ph = a.phi + a.dir * 1.4 * (1 - 2 * u); return out.set(out.x + dcos(ph) * a.rh, out.y + a.dy, out.z + dsin(ph) * a.rh); };
// the hands, this tick: where each is (and so how fast it moves), what a swipe meets, what a grip holds
function arms(g, dt) {
  const a = g.act, G = GIANT, swing = dsin(g.phase * Math.PI);
  for (let j = 0; j < 2; j++) { const A = g.arms[j]; _old[j].copy(A.hand);
    if (a && a.arm === j && a.kind !== 'stomp') continue; restHand(g, j, _a, swing); A.hand.lerp(_a, Math.min(1, dt * 4)); A.vel.subVectors(A.hand, _old[j]).divideScalar(dt); }
  if (!a) return; const u = (W.time - a.t0) / a.T, A = g.arms[a.arm];
  if (a.kind === 'swipe') {
    if (u < G.windup) A.hand.lerpVectors(a.from, arcAt(g, a, 0, _a), smooth(u / G.windup)); else arcAt(g, a, smooth((u - G.windup) / (1 - G.windup)), A.hand);
    A.vel.subVectors(A.hand, _old[a.arm]).divideScalar(dt);
    if (u >= G.windup) { const sp = A.vel.length(); if (sp > 3) for (const s of W.soldiers) { if (!live(s) || s.inHand || a.hit.includes(s.id)) continue;
      if (segDist(s.pos, _old[a.arm], A.hand) > g.hr + R) continue; a.hit.push(s.id); swat(g, s, A.vel, sp); } }
    if (u >= 1) { g.act = null; g.cd = G.cd; }
  } else if (a.kind === 'grab') {
    const t = soldier(a.id); if (live(t) && !t.inHand) a.to.copy(t.pos); shoulder(g, a.arm, _sh); _p.subVectors(a.to, _sh); if (_p.length() > g.L) _p.setLength(g.L); _p.add(_sh);
    A.hand.lerpVectors(a.from, _p, smooth(Math.min(1, u))); A.vel.subVectors(A.hand, _old[a.arm]).divideScalar(dt);
    if (u > 0.5 && live(t) && !t.inHand && t.pos.distanceTo(A.hand) < g.hr + R) { // caught
      for (const l of [t.line, t.line2]) if (l) releaseLine(t, false, l);
      t.inHand = { giant: g.i, arm: a.arm }; t.grab = false; t.crawl = null; t.contact = null; t.absorb = null; t.swing = null; t.roll = null; t.hit = null; g.held = t.id;
      g.act = { kind: 'hold', arm: a.arm, t0: W.time, T: G.hold, from: A.hand.clone(), id: t.id }; emit('giantGrab', { giant: g.i, arm: a.arm, id: t.id, size: g.size });
    } else if (u >= 1.2) { g.act = null; g.cd = G.cd; }
  } else if (a.kind === 'hold') {
    const t = soldier(a.id); if (!t || t.dormant) { g.held = -1; g.act = null; g.cd = G.cd; return; }
    // up to the face, held out in front of it, shaken a little
    eyeOf(g, _p); _p.x += g.face[0] * (0.2 * g.h); _p.z += g.face[1] * (0.2 * g.h); _p.y -= 0.06 * g.h;
    const lift = smooth((W.time - a.t0) / G.lift), sh = dsin(W.time * 9) * 0.04 * g.h * lift; A.hand.lerpVectors(a.from, _p, lift); A.hand.y += sh;
    A.vel.subVectors(A.hand, _old[a.arm]).divideScalar(dt); t.pos.copy(A.hand); t.vel.copy(A.vel);
    if (t.arc) { cutArm(g, a.arm, t, 0, 'hand'); return; } // a swing of a sword in its fist: it lets go
    if (W.time - a.t0 >= G.hold) { // crushed: the pilot is Down, and dropped
      letGo(g, 'crush', null); t.byGiant = true; freezePart(t, 'torso', null); emit('giantCrush', { giant: g.i, id: t.id, at: t.pos.toArray() }); }
  } else if (a.kind === 'stomp') {
    if (u >= 1) { // the foot comes down: an impact on everyone near it on the ground
      const c = dcos(g.yaw), s = dsin(g.yaw), o = side(a.arm) * G.legs[0] / 2 * g.sc, fx = g.pos.x + c * 0.15 * g.h - s * o, fz = g.pos.z + s * 0.15 * g.h + c * o, R2 = G.stompR * g.h + 1.5, sp = G.stompSpeed[g.size];
      for (const s2 of W.soldiers) { if (!live(s2) || s2.inHand) continue; const d = Math.hypot(s2.pos.x - fx, s2.pos.z - fz); if (d > R2 || s2.pos.y - groundY(s2.pos.x, s2.pos.z) > 3.5) continue;
        _b.set(s2.pos.x - fx, 0, s2.pos.z - fz); if (_b.lengthSq() < 1e-6) _b.set(1, 0, 0); _b.setLength(sp * 0.5); _b.y = sp * 0.6; swat(g, s2, _b, sp * (1 - 0.4 * d / R2)); }
      emit('giantStomp', { giant: g.i, size: g.size, phase: 'down', at: [fx, g.pos.y, fz] }); g.act = null; g.cd = G.cd;
    }
  }
}
// the nearest a point comes to the segment a to b
function segDist(p, a, b) { _e.subVectors(b, a); const l2 = _e.lengthSq(); let u = l2 > 1e-9 ? _p.subVectors(p, a).dot(_e) / l2 : 0; u = u < 0 ? 0 : u > 1 ? 1 : u; return _p.copy(a).addScaledVector(_e, u).distanceTo(p); }
// a hand (or a stomp) meets s: an impact at that speed (gravity.landing: a roll pressed in time takes a tier off it), and the body flies off with the hand
function swat(g, s, v, speed) {
  s.grab = false; s.crawl = null; s.contact = null; s.absorb = null; s.swing = null; s.byGiant = true;
  _a.copy(v).normalize(); s.vel.copy(v).multiplyScalar(0.85); s.hit = null; landing(s, _a, speed); if (s.hit) s.hit.vt.copy(s.vel);
  emit('giantSwat', { giant: g.i, id: s.id, speed, at: s.pos.toArray() });
}
// let go of whoever is in the hand: how ('cut', 'nape', 'crush', 'hand')
function letGo(g, how, by) {
  const t = soldier(g.held); g.held = -1; if (g.act && g.act.kind === 'hold') { g.act = null; g.cd = GIANT.cd * 2; } if (!t) return;
  t.inHand = null; t.vel.set(g.face[0] * 3, -1, g.face[1] * 3); emit('giantFree', { giant: g.i, id: t.id, how, by: by ? by.id : -1 });
}
// an arm cut at speed: it hangs useless for GIANT.armOff seconds, and lets go of what it held
export function cutArm(g, j, s, speed, how = 'arm') {
  g.arms[j].off = W.time + GIANT.armOff; if (g.act && g.act.arm === j) { if (g.act.kind === 'hold') letGo(g, how === 'hand' ? 'cut' : 'arm', s); g.act = null; g.cd = GIANT.cd; }
  const ps = pilotStats(s); if (ps) ps.cuts++; emit('giantArm', { giant: g.i, arm: j, by: s.id, speed, at: g.arms[j].hand.toArray() });
}
// the arm as a segment, for a blade (blade.js): the forearm, from a third of the way down to the hand (above that a blade meets the shoulder, in the body), and how thick it is
export function armOf(g, j, a, b) { shoulder(g, j, a); b.copy(g.arms[j].hand); a.lerp(b, 0.35); return GIANT.arm[0] + GIANT.arm[1] * g.h; }

/* ---- the tick ---- */
// ropes on a giant go with it: an anchor on one of its boxes, and a bend round one, move as the box moves
function carry(g) {
  for (const o of W.soldiers) for (const l of [o.line, o.line2]) { if (!l || l.body) continue;
    if (l.wraps) for (const w of l.wraps) { const j = g.boxes.indexOf(w.st); if (j >= 0) w.at.add(_a.subVectors(g.boxes[j].c, _old[j])); }
    for (let j = 0; j < 3; j++) { const b = g.boxes[j], h = _b.copy(b.h).addScalar(0.25); _a.subVectors(l.at, _old[j]); if (Math.abs(_a.x) <= h.x && Math.abs(_a.y) <= h.y && Math.abs(_a.z) <= h.z) { l.at.add(_e.subVectors(b.c, _old[j])); break; } } }
}
export function giantsStep(dt = STEP) {
  for (const g of W.giants) {
    if (g.down) { if (W.time >= g.upAt) standUp(g); continue; }
    if (g.still) continue; // (a giant told to stand: it senses nothing and does nothing, and can still be cut. The tests and the sandbox)
    if (g.cd > 0) g.cd -= dt;
    if ((W.tick + g.i * 3) % 12 === 0) senses(g);
    const px = g.pos.x, pz = g.pos.z, py = g.pos.y, yaw = g.yaw, look = g.look;
    walk(g, dt); attack(g); arms(g, dt); if (g.down) continue;
    if (g.pos.x !== px || g.pos.z !== pz || g.pos.y !== py || g.yaw !== yaw || g.look !== look) { for (let j = 0; j < 3; j++) _old[j].copy(g.boxes[j].c); place(g); carry(g); }
  }
}
