// Which thrown blades are drawn when there are more than the renderer holds (render.js renderBlades). No DOM, no WebGL, so node --test runs it.
// A blade stuck in a wall, a suit or a giant stays where it is (the ones in giants are never taken out of the world), so drawn in the world's order
// they would fill the cap and a sword thrown after them would not be drawn at all. Every live one (flying, loose, on a rope) comes first; the stuck
// ones fill what is left, the newest kept: the world's list is oldest first (blade.js pushes), so the oldest are the ones left out.
export const isStuck = b => b.state === 'stuck' || b.state === 'in';
// fills `out` (reused: nothing is allocated) with at most `max` blades, the live ones first, and returns it
export function bladesToDraw(blades, max, out) {
  out.length = 0; let stuck = 0;
  for (const b of blades) { if (isStuck(b)) stuck++; else if (out.length < max) out.push(b); }
  let skip = Math.max(0, stuck - (max - out.length));
  for (const b of blades) if (isStuck(b)) { if (skip > 0) { skip--; continue; } out.push(b); }
  return out;
}
