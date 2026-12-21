// Which way a swing sweeps, from the hand that pressed it. No DOM, no WebGL: main.js feeds it the look's movement, node --test checks it (test/swingdir.test.mjs).
// The rules sweep a blade the way the command's move says, in the soldier's own right (x) and up (y), fixed in the room from the press on (blade.startArc).
// A mouse flicked as the button goes down was not read at all: the swing went the keys' way (none: right to left) while the view turned under it, so a flick down
// showed a blade rising up the screen, the opposite of the hand. Now a flick in the moment before the press is the swing's way, and the keys are only asked when the hand is still.
// The screen's y grows downward; the swing's up is the screen's up, whatever the look's invert setting does to the view.

// ms: how far back a flick is read; min: how far the pointer must have gone in that time (px, the look's own units) to count as one
export const FLICK = { ms: 120, min: 6 };
export const flickBuffer = () => ({ s: [] });
// a look movement of dx, dy (screen px, y down) at time t (ms)
export function noteLook(b, dx, dy, t) { if (!(Number.isFinite(dx) && Number.isFinite(dy))) return; b.s.push([dx, dy, t]); while (b.s.length && t - b.s[0][2] > FLICK.ms) b.s.shift(); if (b.s.length > 64) b.s.shift(); }
// the flick at time t as a swing's way ([right, up], unit length), or null when the hand was still
export function flickOf(b, t) {
  let x = 0, y = 0; for (const [dx, dy, at] of b.s) if (t - at <= FLICK.ms) { x += dx; y += dy; }
  const n = Math.hypot(x, y); return n < FLICK.min ? null : [x / n, -y / n];
}
// the move a command carries on the tick of a swing's press: the flick's way, else the keys'
export const swingMove = (move, flick) => flick ? [flick[0], flick[1]] : move;
