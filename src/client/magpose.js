// Changing a magazine, as it is drawn: where the gun, the hand and the two magazines are at each moment of a change. The rules have the stages (ammo.js changeAt, constants.AMMO's keep and drop: `out`, `in`
// and `t`, seconds from the start) and this only fills the time between them, so what is seen is what is true: the magazine leaves the gun when the rules take it out and is home when they put it in.
// No DOM and no renderer, so a test can run it; render.js draws it in your own hands and in every other suit's.
import { clamp } from '../sim/index.js';

const smooth = t => { const u = clamp(t, 0, 1); return u * u * (3 - 2 * u); };
// seconds: raise the gun comes up in, pull the old magazine slides out in, (away: the hand takes it to the belt, what is left of the gap), swap the hand is empty at the belt for, fetch the new one comes up from the belt in, push it goes home in, jolt the gun kicks for.
// span: the seconds between out and in these were made for (the gun's, kept): a longer change stretches them
// These are what a player's eye has to read: the magazine sliding out, the hand carrying it off, the new one coming up, the push home. Each is long enough to see at 60 frames a second (the slide
// out and the push home were 11 and 10 frames, which reads as a blink), and the time between the rules' stages is spent on them, so the change still takes what the rules say
export const CHANGE = { raise: 0.34, pull: 0.26, fetch: 0.5, push: 0.2, jolt: 0.24, span: 1.4, dropFetch: 0.55, swap: 0.04 };
export const newPose = () => ({ gun: 0, hand: 0, belt: 1, slide: 0, held: null, seated: true, flick: 0, jolt: 0, light: 1 });
/* at: seconds into the change (changeAt), or null when there is none. C: its plan. drop: the old one is let go. from: the second it started at (a change that found no magazine in the gun starts where one is out).
   out: gun 0 to 1, how far it is up and turned to show its magazine well; hand 0 to 1, how far the left hand has left what it did for this; belt 0 at the well, 1 at the belt; slide 0 home in the gun,
   1 clear of it; held: the magazine in the hand ('old', 'new' or null); seated: one is in the gun; flick 0 to 1, the throw of the wrist that lets a dropped one go; jolt 0 to 1, the knock of the new one
   going home; light 0 to 1, how much of the new count the gun has lit */
export function changePose(at, C, drop, from = 0, out = newPose()) {
  if (at == null || !C) return Object.assign(out, { gun: 0, hand: 0, belt: 1, slide: 0, held: null, seated: true, flick: 0, jolt: 0, light: 1 });
  const gap = C.in - C.out, k = Math.max(0.7, Math.min(1.4, gap / CHANGE.span)), pull = CHANGE.pull * k, fetch = drop ? gap * CHANGE.dropFetch : CHANGE.fetch * k, push = CHANGE.push, since = at - from;
  const up = smooth(since / Math.min(CHANGE.raise, Math.max(0.12, C.out - from > 0 ? C.out - from : CHANGE.raise))), bring = C.in - push - fetch, away = Math.max(0.2, bring - C.out - pull - CHANGE.swap); // away: the old one is on its way to the belt until the new one is taken from it, so a magazine is in the hand the whole time
  out.gun = up * (1 - smooth((at - C.in - 0.1) / Math.max(0.15, C.t - C.in - 0.1))); out.hand = up * (1 - smooth((at - C.in - 0.06) / 0.28));
  out.seated = at < C.out || at >= C.in; out.held = null; out.slide = 0; out.belt = drop || from > 0 ? 1 : 0;
  if (at >= C.out && at < C.in) {
    out.belt = 1; out.slide = 1;
    if (!drop && from < C.out && at < C.out + pull + away) { out.held = 'old'; out.slide = smooth((at - C.out) / pull); out.belt = smooth((at - C.out - pull) / away); }
    if (at >= bring) { out.held = 'new'; out.belt = 1 - smooth((at - bring) / fetch); const u = clamp((at - C.in + push) / push, 0, 1); out.slide = 1 - u * u; }
  } else if (at >= C.in) out.belt = 0;
  const f = (at - C.out + 0.14) / 0.36; out.flick = drop && from < C.out && f > 0 && f < 1 ? Math.sin(Math.PI * f) : 0;
  const j = (at - C.in) / CHANGE.jolt; out.jolt = j >= 0 && j < 1 ? Math.sin(Math.min(1, j * 4) * Math.PI / 2) * (1 - j) * (1 - j) : 0;
  out.light = at < C.out ? 1 : at < C.in ? 0 : clamp((at - C.in) / Math.max(0.1, C.t - C.in), 0, 1); return out;
}
// rounds to light: all of them, or on the way up to them after a change
export const litRounds = (n, light) => Math.round(n * clamp(light, 0, 1));
// few enough left to warn of, and how a magazine's window is coloured: 'ok', 'low' or 'none'
export const LOW = { gun: 5, m24: 1, pistol: 3 }; // (one burst left)
export const magTone = (kind, n) => n <= 0 ? 'none' : n <= (LOW[kind] ?? 0) ? 'low' : 'ok';
// a magazine put at its place in a weapon (g: its group, M: the weapon's MAG row with where it goes, how far it leans and how long it is), `slide` of its length out of the well. The whole turn is set, not only
// the lean: the one in the hand is given the world's turn each frame (render.js), and a turn left in its y and z is carried into the next frame's, so it spun, and the glove that follows it went round it
export function seatMag(g, M, slide = 0) { g.rotation.set(-M.lean, 0, 0); g.position.copy(M.at); g.position.y -= slide * M.len * Math.cos(M.lean); g.position.z -= slide * M.len * Math.sin(M.lean); }
