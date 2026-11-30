/* The course: a dev room with gravity for practising the forest's movement, about 400 m from the start pad to the finish, against the clock.
   Hand-made and fixed (no seed): the same boxes every time, made of the parts the wilds are drawn with (ground, trunk, bough, wall, building, roof, tower, bridge)
   and one more, 'pad': a landing pad, a marked platform. Eight sections, each teaching one thing, each with its ring (or three) to fly through and a pad to land on.
   A ring is no box: nothing collides with it. It is a hoop in the air (centre, the way it faces, radius), kept in w.course.rings.
   The rules (courseStep, after the physics each tick; only in this room): the runner is the first pilot. The clock starts when the runner leaves the start pad.
   Passing the next ring, through its disc in either direction, emits `ring`; passing another ring counts for nothing (the next stays the next). The last ring is the finish
   and emits `course`. Standing on a pad fills the tank. A command's `takeover` (an edge no other use of which exists in this room) puts the runner back on the pad the next ring's
   section starts from, still, with a full tank; the clock runs on. Everything is + - * / and comparisons, so a run replays to the bit. */
import { V3, GRAV, R } from './constants.js';
import { W, emit } from './ctx.js';
import { releaseLine } from './line.js';

/* gy: the ground's top (y). Every height in the layout is metres over it (u). The room is 200 x 160 x 440 m (ROOM_SIZE.course), the course runs from z = +200 to z = -206.
   sections: [name, the rings' radii]. A ring's radius: wide at first, tighter later */
export const COURSE = { gy: -76, start: [0, 200], sections: [
  { id: 'swing', name: 'First swing' }, { id: 'chain', name: 'The chain' }, { id: 'release', name: 'The release' }, { id: 'grab', name: 'Land with Grab' },
  { id: 'roll', name: 'The roll' }, { id: 'slalom', name: 'Slalom' }, { id: 'climb', name: 'The climb' }, { id: 'dive', name: 'The dive' }] };

// { boxes: [[x, y, z, sx, sy, sz, part]], pads: [box index, ...] (pad k is where section k starts; the last is the finish), rings: [{ c, n, r, section }], start: [x, y, z] (standing on pad 0) }
export function courseLayout() {
  const gy = COURSE.gy, boxes = [], pads = [], rings = [];
  const box = (x, u, z, sx, sy, sz, part) => { boxes.push([x, gy + u, z, sx, sy, sz, part]); return boxes.length - 1; }; // u: the box's middle over the ground
  const col = (x, z, top, part = 'wall', th = 4) => box(x, top / 2, z, th, top, th, part); // a column standing on the ground, `top` m tall
  const trunk = (x, z, top, th = 3) => col(x, z, top, 'trunk', th);
  const pad = (x, z, top, sx, sz, pillar = true) => { if (pillar && top > 0.6) col(x, z, top - 0.5); pads.push(box(x, top - 0.25, z, sx, 0.5, sz, 'pad')); };
  const ring = (section, x, u, z, nx, ny, nz, r) => { const l = Math.hypot(nx, ny, nz); rings.push({ c: [x, gy + u, z], n: [nx / l, ny / l, nz / l], r, section }); };
  const gantry = (z, top) => { trunk(-9, z, top - 0.5); trunk(9, z, top - 0.5); box(0, top, z, 21, 1, 3, 'bridge'); }; // a plank beam over the lane on two trunks
  // the ground: one block over the room's floor, the whole room
  boxes.push([0, gy - 2, 0, 200, 4, 440, 'ground']);
  // (a) first swing: from the start pad, one rope on the beam ahead pulls you up through the ring; let go before the beam and fly over it to the next pad
  pad(0, 200, 20, 12, 12); ring(0, 0, 28, 184, 0, 0.4, -1, 7); gantry(170, 34);
  // (b) the chain: a lane of trunks, left and right in turn: a rope from each hand to the next, down the lane, and through the ring at its end
  pad(0, 140, 14, 14, 16); trunk(-8, 120, 45); trunk(8, 100, 45); trunk(-8, 80, 45); trunk(8, 60, 45); ring(1, 0, 18, 50, 0, 0, -1, 6);
  // (c) the release: a rope on the beam pulls you up; let go short of it and fly on up, under the beam and through the high ring past it
  pad(0, 36, 12, 12, 12); gantry(14, 30); ring(2, 0, 36, -4, 0, 0.3, -1, 6);
  // (d) land with Grab: a rope to the thick trunk with Grab held coming in, which brakes you to a speed a hand can take; the pad is a ledge on the trunk's side
  pad(0, -22, 20, 12, 12); ring(3, 0, 24, -36, 0, 0, -1, 5); trunk(0, -56, 60, 4); pad(6, -56, 16, 8, 6, false);
  // (e) the roll: off the ledge, down through a ring that lies flat, onto the ground 16 m below: a drop that staggers you, unless you roll as you land
  ring(4, 16, 7, -60, 0, 1, 0, 5); pad(16, -66, 0.5, 14, 14, false);
  // (f) the slalom: trunks left and right of the line, close together: fly it fast
  trunk(-2, -86, 40); trunk(10, -102, 40); trunk(-2, -118, 40); trunk(10, -134, 40); trunk(-2, -150, 40); ring(5, 4, 10, -164, 0, 0, -1, 4.5); pad(2, -176, 0.5, 12, 12, false);
  // (g) the climb: a bough, a roof, a higher bough, a higher roof, then the tower's top. The ring is near the top
  trunk(-10, -182, 30); box(-4.5, 20, -182, 8, 2, 2, 'bough'); box(12, 17, -188, 8, 34, 8, 'building'); box(12, 34.5, -188, 9, 1, 9, 'roof');
  trunk(-12, -194, 60); box(-6.5, 48, -194, 8, 2, 2, 'bough'); box(13, 28, -200, 8, 56, 8, 'building'); box(13, 56.5, -200, 9, 1, 9, 'roof');
  box(0, 35, -204, 10, 70, 10, 'tower'); box(0, 70.5, -204, 11, 1, 11, 'roof'); ring(6, 0, 64, -190, 0, 0, -1, 4);
  pad(0, -204, 71.5, 8, 8, false);
  // (h) the dive: off the tower, down through three rings, each smaller, to the finish on the ground
  const dive = [[-18, 54, -206, 4], [-34, 34, -206, 3.5], [-50, 16, -206, 3]]; let from = [0, 71.5, -204];
  for (const [x, u, z, r] of dive) { ring(7, x, u, z, x - from[0], u - from[1], z - from[2], r); from = [x, u, z]; }
  pad(-62, -206, 0.5, 14, 14, false);
  const p0 = boxes[pads[0]];
  return { boxes, pads, rings, start: [p0[0], p0[1] + 0.25, p0[2]] };
}

// a fresh course state for world w, its boxes already its stars (createWorld)
export function makeCourse(w, layout) {
  w.course = { rings: layout.rings.map(g => ({ c: V3(...g.c), n: V3(...g.n), r: g.r, section: g.section })), pads: layout.pads.map(i => w.stars[i]), start: V3(...layout.start),
    next: 0, t0: -1, times: [], splits: [], secT: 0, impacts: 0, resets: 0, done: null, last: null, evs: null, evN: 0 };
}
// the pad the runner goes back to: the one the next ring's section starts from (before the start, the start pad)
const padFor = C => C.pads[C.next < C.rings.length ? C.rings[C.next].section : C.pads.length - 1];
// put a body on a pad, standing still in its middle, a full tank, no rope
export function placeOnPad(s, st) {
  for (const l of [s.line, s.line2]) if (l) releaseLine(s, false, l);
  s.pos.set(st.c.x, st.max.y + R + 0.02, st.c.z); s.vel.set(0, 0, 0); s.spin.set(0, 0, 0); s.grab = true; s.crawl = null; s.absorb = null; s.swing = null; s.hit = null; s.roll = null; s.gas = GRAV.gas;
}
export const coursePlace = s => placeOnPad(s, padFor(W.course));
export function courseReset(s) {
  const C = W.course; if (!C || C.done || s.full) return;
  C.resets++; coursePlace(s); C.last = s.pos.clone(); emit('coursereset', { id: s.id, pad: C.pads.indexOf(padFor(C)), time: C.t0 < 0 ? 0 : W.time - C.t0 });
}
const _d = V3(), _p = V3();
// each tick, after the physics
export function courseStep() {
  const C = W.course, p = W.pilots[0], s = p && p.soldier; if (!s) return;
  // the impacts the runner takes, read off this tick's events (the list is replaced when it is drained)
  if (C.evs !== W.events) { C.evs = W.events; C.evN = 0; }
  for (; C.evN < W.events.length; C.evN++) { const e = W.events[C.evN]; if (e.type === 'impact' && e.id === s.id && C.t0 >= 0 && !C.done) C.impacts++; }
  const st = s.contact && s.contact.star; if (st && st.part === 'pad' && !s.full) s.gas = GRAV.gas; // a pad fills the tank
  if (!C.last) { C.last = s.pos.clone(); return; }
  if (C.t0 < 0 && (Math.hypot(s.pos.x - C.start.x, s.pos.z - C.start.z) > 1.5 || s.pos.y > C.start.y + R + 1.5 || s.line || s.line2)) C.t0 = W.time; // off the start pad: the clock runs
  const g = !C.done && C.next < C.rings.length ? C.rings[C.next] : null;
  if (g && C.t0 >= 0) {
    const a = _d.subVectors(C.last, g.c).dot(g.n), b = _p.subVectors(s.pos, g.c).dot(g.n);
    if ((a > 0) !== (b > 0) && a !== b) { const t = a / (a - b); _p.subVectors(s.pos, C.last).multiplyScalar(t).add(C.last); // where the move went through the ring's plane
      if (_p.distanceToSquared(g.c) <= g.r * g.r) {
        const T = W.time - C.t0, i = C.next; C.times.push(T); C.next++; emit('ring', { id: s.id, index: i, section: g.section, time: T, speed: s.vel.length() });
        const lastOfSection = C.next >= C.rings.length || C.rings[C.next].section !== g.section;
        if (lastOfSection) { C.splits.push(T - C.secT); C.secT = T; }
        if (C.next >= C.rings.length) { C.done = { time: T, splits: C.splits.slice(), impacts: C.impacts, resets: C.resets }; emit('course', { id: s.id, ...C.done }); }
      } }
  }
  C.last.copy(s.pos);
}
