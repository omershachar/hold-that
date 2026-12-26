// On the wall: in a room with gravity, a press of the player's own puts him on a wall within reach and keeps him there, with no key held (the page holds Grab for him: the rules know nothing of it).
// The same press again takes him off, and so does leaving the wall. It never turns the view, and all it moves him is the step to the wall: a key of his own away from it ends that, and from there on his keys are his.
// Nothing here touches the page or the rules: test/wallwalk.test.mjs runs it.
// reach: how near the wall is for a press where he stands, past the body: a step away (in the air it is the hand's own reach, the rules' REACH, and Grab alone catches). lean: the ticks the press leans him into a wall he is against, which is how a hand
// gets on it from the floor; from a step away it is as many more as the walk there takes (acc: m/s2, how a walk gathers speed), and never one once a hand is on it. off: seconds off the wall that end it (a ledge's round is shorter). go: seconds a press has, past its lean, to get a hand on the wall it found.
// touch: a wall nearer than this he is against. sure: seconds a hand is on it before it counts as held (one tick's touch in passing is not a hold)
export const WALL = { reach: 0.7, lean: 3, touch: 0.1, acc: 25, off: 0.25, go: 0.25, sure: 0.03 };
// how long the press leans him, in ticks, for a wall this far past the body
export const wallLean = gap => WALL.lean + (gap > WALL.touch ? Math.ceil(Math.sqrt(2 * gap / WALL.acc) * 60) : 0);
// on: the press is in force. had: the wall has been held since
// lean: ticks of the press's lean left. goes: this tick is one of them
export const newWall = () => ({ on: false, had: false, offT: 0, heldT: 0, lean: 0, goes: false, go: WALL.go });
const end = S => { S.on = S.had = S.goes = false; S.offT = S.heldT = S.lean = 0; };
// whether the press does anything now: only where there is gravity, and only with a wall within reach (near) or one to let go of
export const wallAble = (S, { gravity, near }) => !!gravity && (S.on || !!near);
// the press: 'on', 'off' or null (nothing to do: no wall within reach)
export function wallDown(S, { gravity = true, near, gap = 0 }) {
  if (!wallAble(S, { gravity, near })) return null;
  if (S.on) { end(S); return 'off'; }
  S.on = true; S.had = S.goes = false; S.offT = S.heldT = 0; S.lean = wallLean(gap); S.go = WALL.go + (S.lean - WALL.lean) / 60; return 'on';
}
// one tick while it is on. away: a move key of his own points away from the wall, which ends a press that has not got him there yet. steep: he is on something too steep to stand on, by a hand or a crawl. hand: a hand has closed on it, which ends the lean. Leaving the wall ends it (true): the roof reached, a jump off, a wall never reached
export function wallStep(S, { steep, hand = steep, away = false, dt }) {
  if (!S.on) return false; if (away && !steep && !S.had) { end(S); return true; }
  if (steep) S.lean = Math.min(S.lean, WALL.lean); // (he is at the wall: what was left of the walk there is not a climb)
  S.goes = !hand && S.lean > 0; if (hand) S.lean = 0; else if (S.lean > 0) S.lean--;
  if (steep) { S.heldT += dt; if (S.heldT > WALL.sure) { S.had = true; S.offT = 0; } return false; }
  S.heldT = 0; S.offT += dt; if (S.offT < (S.had ? WALL.off : S.go)) return false; end(S); return true;
}
// the press's lean into the wall, this tick: as short as the way there, and from then on every key is his
export const wallGoes = S => S.on && S.goes;
