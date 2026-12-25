// On the wall: in a room with gravity, a press of the player's own puts him on a wall within reach and keeps him there, with no key held (the page holds Grab for him: the rules know nothing of it).
// Nothing here touches the page or the rules: test/wallwalk.test.mjs runs it. Four ways of it, to choose between in the test room:
//   a: a press puts you on the wall, the same press again takes you off; the view never turns.   b: the same, and the view turns so the wall is the floor, because he pressed.
//   c: on the wall only while the press is held; the view never turns.   d: no press at all: Grab and the move keys, as it was.
// reach: how far a hand finds a wall (the rules' REACH, past the body). off: seconds off the wall that end it (a ledge's round is shorter). go: seconds a press has to reach a wall it found. sure: seconds a hand is on it before it counts as held (one tick's touch in passing is not a hold)
export const WALL = { ways: ['a', 'b', 'c', 'd'], off: 0.25, go: 0.6, sure: 0.03 };
export const wayOf = v => WALL.ways.includes(v) ? v : 'a';
// on: the press is in force. had: the wall has been held since. to: the way to the wall found at the press
export const newWall = () => ({ on: false, had: false, offT: 0, heldT: 0, to: [0, 0, 0] });
const end = S => { S.on = S.had = false; S.offT = S.heldT = 0; };
// whether the press does anything now: only where there is gravity, only in a way that has a press, and only with a wall within reach (near) or one to let go of
export const wallAble = (S, { way, gravity, near }) => !!gravity && way !== 'd' && (S.on || !!near);
// the press: 'on', 'off' or null (nothing to do). near: the unit way to the wall within reach, or null
export function wallDown(S, { way, gravity = true, near }) {
  if (!wallAble(S, { way, gravity, near })) return null;
  if (S.on) { if (way === 'c') return null; end(S); return 'off'; }
  S.on = true; S.had = false; S.offT = S.heldT = 0; S.to = [near.x, near.y, near.z]; return 'on';
}
// the press let go: only the held way ends with it
export function wallUp(S, { way }) { if (way !== 'c' || !S.on) return null; end(S); return 'off'; }
// one tick while it is on. steep: a hand is on something too steep to stand on. Leaving the wall ends it (true): the roof reached, a jump off, a wall never reached
export function wallStep(S, { steep, dt }) {
  if (!S.on) return false;
  if (steep) { S.heldT += dt; if (S.heldT > WALL.sure) { S.had = true; S.offT = 0; } return false; }
  S.heldT = 0; S.offT += dt; if (S.offT < (S.had ? WALL.off : WALL.go)) return false; end(S); return true;
}
// until the wall is held the press walks him to it; after that the move keys are his
export const wallGoes = S => S.on && !S.had;
// only way b turns the view, and only once the wall is held
export const wallTurns = (S, way) => S.on && S.had && way === 'b';
