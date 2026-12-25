// The hand and guard cue: what your free hand and your blade are doing, read off your own suit, so the crosshair can show it with light and no words.
// No DOM and no renderer, so tests can run it. main.js feeds it your suit each frame (handTick) and your events (handEvent); handhud.js draws it.
//   grab: 'off', 'reach' (Grab held, nothing a hand could close on), 'near' (a press now would catch a body the rules would take, or Grab is down on a surface not gripped yet),
//         'grip' (holding the surface), 'held' (holding a body), 'no' (Grab held with no hand to grab with: arms frozen, a flag in both hands, held yourself)
//   guard: 'off', 'up' (the blade is up: it stops what comes from the front), 'no' (the button is held and the blade is not up: knocked down, mid-swing, arms frozen)
//   flash: the last thing that happened to the hand or the guard, for HANDCUE.flash seconds: 'catch', 'grip', 'slip', 'miss' (a press that closed on nothing it was over), 'parry', 'block',
//          'take' (a weapon taken out of the air or off a frozen body held)
//   A loose weapon the rules would hand you (loose.js looseNear, asked by main.js) lights the ring 'near' as a body does
// Nothing is allocated per frame: one cue object, changed in place.
export const HANDCUE = { flash: 0.6, miss: 0.25, regrip: 0.6 }; // regrip: a grip lost and taken again sooner than this is the same grip (a hand on a wall flickers between ticks): no new flash or sound

export const makeHandCue = () => ({ grab: 'off', guard: 'off', flash: null, flashT: -1e9, who: null, wasGrip: false, gripOffT: -1e9, wasWant: false, pressT: -1e9, pressNear: false });

// the body a press of Grab would catch now, as world.js and physics.js decide it: the nearest body in reach (bodyInReach), taken on a fresh press whoever it is, and while the button is held
// only if it is frozen, an orb or an enemy (a flight past a teammate does not catch him). `near` is that nearest body or null; `held`: Grab already down
export const catchable = (s, near, held) => !!(s && near && !near.dormant && near !== s && !near.heldBy && near.mount == null && (!held || near.full || near.orb || (near.army && s.army && near.army.side !== s.army.side)));

const noHand = s => !!(s.fr && s.fr.arms) || !!s.carry || !!s.heldBy;

// s: your suit; near: the rules' body in reach (bodyInReach) or null; guardHeld: the guard button is down; now: seconds (any clock that only goes forward);
// item: the loose weapon Grab would take now (loose.js looseNear, when your hands can take one), or null
export function handTick(cue, s, near, guardHeld, now, item = null) {
  if (!s) { cue.grab = cue.guard = 'off'; cue.who = null; cue.wasGrip = cue.wasWant = false; return cue; }
  const want = !!s.wantGrab, grip = !!(s.grab && s.contact), held = !!s.hold;
  const body = catchable(s, near, want) ? near : item && !noHand(s) ? item : null;
  cue.who = held ? s.hold : body;
  // (a surface you only touch is 'near' while Grab is down and has not gripped yet: lit all the time you stand on one, the ring would say nothing)
  cue.grab = held ? 'held' : grip ? 'grip' : want && noHand(s) ? 'no' : body || (want && s.contact) ? 'near' : want ? 'reach' : 'off';
  if (!grip && cue.wasGrip) cue.gripOffT = now;
  if (grip && !cue.wasGrip && !held && now - cue.gripOffT > HANDCUE.regrip) flashOn(cue, 'grip', now);
  // a fresh press over a body that has not closed on it in a moment: the hand missed (the body was leaving too fast, or turning too hard to hold)
  if (want && !cue.wasWant) { cue.pressT = now; cue.pressNear = !!body && body !== item; if (noHand(s)) flashOn(cue, 'miss', now); }
  if (want && cue.pressNear && !held && now - cue.pressT >= HANDCUE.miss) { cue.pressNear = false; flashOn(cue, 'miss', now); }
  if (held || !want) cue.pressNear = false;
  cue.wasGrip = grip; cue.wasWant = want;
  cue.guard = s.guard ? 'up' : guardHeld && s.blade && !s.zombie && !s.carry ? 'no' : 'off';
  return cue;
}

// your events: a catch, a slip, a stop by your guard. myId: your suit's id
export function handEvent(cue, e, myId, now) {
  if (!e || e.id !== myId) return cue;
  if (e.type === 'hold') { cue.pressNear = false; flashOn(cue, 'catch', now); }
  else if (e.type === 'slip') flashOn(cue, 'slip', now);
  else if (e.type === 'guard') flashOn(cue, e.keen ? 'parry' : 'block', now);
  else if ((e.type === 'pickup' && (e.weapon || e.mag)) || e.type === 'loot') { cue.pressNear = false; flashOn(cue, 'take', now); }
  return cue;
}
function flashOn(cue, kind, now) { cue.flash = kind; cue.flashT = now; }
// how much of the flash is left, 1 just now to 0 gone; and the kind still showing, or null
export const flashLeft = (cue, now) => cue.flash ? Math.max(0, 1 - (now - cue.flashT) / HANDCUE.flash) : 0;
// (tidy: keep flashKind: how the tests read the flash)
export const flashKind = (cue, now) => flashLeft(cue, now) > 0 ? cue.flash : null;
// whether the flash is the hand's or the guard's
export const GUARD_FLASH = ['parry', 'block'];
