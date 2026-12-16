// The compass along the top of the view: where its marks and its ticks stand. No DOM: test/compass.test.mjs runs it, and main.js (updateCompass) writes what it says.
// A bearing is an angle in the plane of your own view, right of where you look (+) or left, so it holds at any roll. There is no north in a room with no gravity: the ticks are fixed to the room and slide as you turn.
export const SPAN = Math.PI * 0.55; // radians from the middle to either end
export const TICK = Math.PI / 12;   // one every 15 degrees
const dot = (a, b) => a.x * b.x + a.y * b.y + a.z * b.z;
// p: from you to the thing. look, right, up: the view's. b: the bearing; level: 1 well over your view's plane, -1 well under, 0 neither (a fifth of the way there, and 3 m at least)
export function bearing(p, look, right, up) { const d = Math.hypot(p.x, p.y, p.z), h = dot(p, up); return { b: Math.atan2(dot(p, right), dot(p, look)), d, level: Math.abs(h) > Math.max(3, d * 0.2) ? Math.sign(h) : 0 }; }
// how far you have turned since the last frame, round your own up (radians, right +): where the ticks slide to. was: the look of the last frame
export function turned(was, look, right) { return -Math.atan2(dot(was, right), dot(was, look)); }
/* marks: [{ b, w (its label's width, px), keep (never dropped: shown at the end nearest it when it is behind you), ... }], the most important first. W: the strip's width, rows: how many lines of labels.
   Each gets x (its bearing on the strip), tx (its label's middle, inside the strip), row (0 from the top) and end (-1, 1: off that end, or 0). One whose label fits on no row keeps its pip and loses the
   label (row -1). What is off the strip and not to be kept is left out. Nothing printed covers anything else printed */
export function placeMarks(marks, W, rows = 2, gap = 6) {
  const taken = Array.from({ length: rows }, () => []), out = [];
  for (const m of marks) {
    const end = Math.abs(m.b) <= SPAN ? 0 : Math.sign(m.b) || 1; if (end && !m.keep) continue;
    const x = end ? (end > 0 ? W : 0) : W / 2 + m.b / SPAN * (W / 2), half = m.w / 2, tx = Math.max(half + 2, Math.min(W - half - 2, x));
    const row = taken.findIndex(t => t.every(([a, b]) => tx + half + gap <= a || tx - half >= b + gap)); if (row >= 0) taken[row].push([tx - half, tx + half]);
    out.push({ ...m, x, tx, row, end });
  }
  return out;
}
