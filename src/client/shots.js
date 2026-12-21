// The camera shots: where a camera stands and what it looks at, for one soldier in a battle. One path for the ghost's Inspect
// and for the filming tools (window.__holdthat.shot), so what the tools film is what a player sees: the same bodies, sword and suit,
// drawn by the same renderer. No DOM and no renderer here, so tests can run it. Vectors are [x, y, z] arrays.
// orbit: yourself from outside, behind you along the ghost's look (the mouse turns it round you, the wheel brings it nearer or farther).
// wide: the room, orbiting the middle of everyone. chase: behind the subject's flight. close: round the subject at 4 m. fp: the subject's own eyes
export const SHOTS = ['orbit', 'wide', 'chase', 'close', 'fp'];
// r, up: metres out and above. turn: radians a second round. back: metres behind. ease: how much of the way to its place the chase camera goes a frame; cut: further than this it jumps
export const SHOT = { orbit: { dist: 5, near: 1.5, far: 40 }, wide: { r: 42, up: 14, turn: 0.25 }, chase: { back: 7, up: 2, ease: 0.25, cut: 15 }, close: { r: 4, up: 0.8, turn: 0.4 }, eye: 0.6 };
const add = (a, b, k = 1) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k], len = v => Math.hypot(v[0], v[1], v[2]), unit = v => { const l = len(v); return l > 1e-9 ? v.map(x => x / l) : [0, 0, 1]; };
// the middle of a list of points: what the wide shot circles
export const middle = ps => { const c = [0, 0, 0]; for (const p of ps) for (let i = 0; i < 3; i++) c[i] += p[i] / ps.length; return c; };
// kind: one of SHOTS. sub: { pos, vel, fwd, up }. o: { t (seconds, for the turning shots), center (wide), look (orbit: the forward of the look), dist (orbit), prev, was (the last camera point and its kind, for the chase's ease) }.
// Answers { p, t, up, hide }: the camera's place, the point it looks at, its up (null: the world's), and whether the subject's own body is left undrawn (only from its eyes)
export function shotCam(kind, sub, o = {}) {
  const t = o.t || 0;
  if (kind === 'wide') { const c = o.center || sub.pos, a = t * SHOT.wide.turn; return { p: [c[0] + Math.cos(a) * SHOT.wide.r, c[1] + SHOT.wide.up, c[2] + Math.sin(a) * SHOT.wide.r], t: [...c], up: null, hide: false }; }
  if (kind === 'chase') { const d = len(sub.vel) > 0.5 ? unit(sub.vel) : unit(sub.fwd); let p = add(add(sub.pos, d, -SHOT.chase.back), [0, SHOT.chase.up, 0]);
    if (o.prev && o.was === 'chase' && len(add(p, o.prev, -1)) < SHOT.chase.cut) p = add(o.prev, add(p, o.prev, -1), SHOT.chase.ease); return { p, t: [...sub.pos], up: null, hide: false }; }
  if (kind === 'close') { const a = t * SHOT.close.turn; return { p: add(sub.pos, [Math.cos(a) * SHOT.close.r, SHOT.close.up, Math.sin(a) * SHOT.close.r]), t: [...sub.pos], up: null, hide: false }; }
  if (kind === 'fp') { const u = unit(sub.up || [0, 1, 0]), p = add(sub.pos, u, SHOT.eye); return { p, t: add(p, unit(sub.fwd)), up: u, hide: true }; }
  // orbit
  const d = Math.min(SHOT.orbit.far, Math.max(SHOT.orbit.near, o.dist || SHOT.orbit.dist)); return { p: add(sub.pos, unit(o.look || sub.fwd), -d), t: [...sub.pos], up: null, hide: false };
}
// a soldier as a subject: where it is drawn (rpos on a mirror), how it moves, where it faces
export const subjectOf = s => ({ pos: (s.rpos || s.pos).toArray(), vel: s.vel.toArray(), fwd: s.fwd.toArray(), up: s.up ? s.up.toArray() : [0, 1, 0] });
