// On the wall: in a room with gravity, a press of the player's own puts him on a wall within reach and keeps him there, with no key held (the page holds Grab for him: the rules know nothing of it).
// The same press again takes him off, and so does leaving the wall. It never turns the view and never moves him: his keys are his from the tick of the press.
// Nothing here touches the page or the rules: test/wallwalk.test.mjs runs it.
// reach: how near the wall is for a press where he stands, past the body: he is against it (in the air it is the hand's own reach, the rules' REACH, and Grab alone catches). lean: the ticks the press leans him into that wall, which is how a hand
// gets on it from the floor; never once a hand is on it. off: seconds off the wall that end it (a ledge's round is shorter). go: seconds a press has to get a hand on the wall it found.
// sure: seconds a hand is on it before it counts as held (one tick's touch in passing is not a hold)
export const WALL = { reach: 0.1, lean: 3, off: 0.25, go: 0.25, sure: 0.03 };
// on: the press is in force. had: the wall has been held since
// lean: ticks of the press's lean left. goes: this tick is one of them
export const newWall = () => ({ on: false, had: false, offT: 0, heldT: 0, lean: 0, goes: false });
const end = S => { S.on = S.had = S.goes = false; S.offT = S.heldT = S.lean = 0; };
// whether the press does anything now: only where there is gravity, and only with a wall within reach (near) or one to let go of
export const wallAble = (S, { gravity, near }) => !!gravity && (S.on || !!near);
// the press: 'on', 'off' or null (nothing to do: no wall within reach)
export function wallDown(S, { gravity = true, near }) {
  if (!wallAble(S, { gravity, near })) return null;
  if (S.on) { end(S); return 'off'; }
  S.on = true; S.had = S.goes = false; S.offT = S.heldT = 0; S.lean = WALL.lean; return 'on';
}
// one tick while it is on. steep: he is on something too steep to stand on, by a hand or a crawl. hand: a hand has closed on it, which ends the lean. Leaving the wall ends it (true): the roof reached, a jump off, a wall never reached
export function wallStep(S, { steep, hand = steep, dt }) {
  if (!S.on) return false;
  S.goes = !hand && S.lean > 0; if (hand) S.lean = 0; else if (S.lean > 0) S.lean--;
  if (steep) { S.heldT += dt; if (S.heldT > WALL.sure) { S.had = true; S.offT = 0; } return false; }
  S.heldT = 0; S.offT += dt; if (S.offT < (S.had ? WALL.off : WALL.go)) return false; end(S); return true;
}
// the press's lean into the wall, this tick: three ticks at most, and from then on every key is his
export const wallGoes = S => S.on && S.goes;
