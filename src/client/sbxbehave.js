// What the sandbox's behaviour drafts decide, as plain functions and one small state machine, no DOM and no clock of their own. The page asks them where it turns a key, a button or the wheel into the command
// (main.js), only inside the sandbox and only when the draft's switch is on: a draft that is off, or a battle that is not the sandbox, never reaches these, so the rules and the recordings are the game's own.
// None of them touches the rules: each answers with a command the rules already know (use, stow, a slot, a rope, lay, detonate).

// 1. Grab and Use on one key. A fresh press uses what can be used in reach (his crate, a machine gun) unless he is already holding on (a surface, a body): holding wins, so a grip is never dropped for a crate
export const SHIFT = { use: 'use', grab: 'grab' };
export function shiftPress({ usable, holding }) { return usable && !holding ? SHIFT.use : SHIFT.grab; }

// 2. Hands as weapon 0 (when they are free is the rules' own handsFree, twohand.js). The ring the wheel goes through, hands first; the step from where he is
export const HANDS = 'hands';
export const ringOf = (has, handsOn) => handsOn ? [HANDS, ...has] : has.slice();
export function ringStep(has, current, dir, handsOn) {
  const ring = ringOf(has, handsOn); if (ring.length < 2) return null;
  const i = ring.indexOf(current), to = ring[((i < 0 ? 0 : i) + dir + ring.length) % ring.length]; return to === current ? null : to;
}

// 3. One rope held on the wheel press: the right hand's, shot where he looks while the wheel is down, let go with it. The watch and the hologram go to a key under the left hand that nothing else has
// (the first of these that has no action in the keys in force; where every one has, B: its order, Spread out, is one a fight does not need)
export const WATCH_KEYS = ['KeyB', 'KeyV', 'KeyG', 'KeyC', 'KeyT', 'KeyZ', 'KeyX', 'KeyR'];
export const watchKeyIn = map => WATCH_KEYS.find(c => !Object.values(map).includes(c)) || 'KeyB';
// ...or the one the player chose, while no action has taken it since
export const watchKeyOf = (map, chosen) => chosen && !Object.values(map).includes(chosen) ? chosen : watchKeyIn(map);

// 4. Mines on one key: a tap lays (on its release), a hold of MINE_HOLD seconds sets them off (at that moment, once), a tap with the bag empty sets them off too. Times are the caller's, in seconds
export const MINE_HOLD = 0.4;
export function makeMineKey({ hold = MINE_HOLD } = {}) {
  let at = null, fired = false;
  return {
    get down() { return at != null; },
    press(t) { if (at != null) return null; at = t; fired = false; return null; },
    // each tick while the key is down: 'detonate' once, when the hold is long enough
    tick(t) { if (at == null || fired || t - at < hold) return null; fired = true; return 'detonate'; },
    // let go: a tap is 'lay' (or 'detonate' with nothing left to lay); a hold has already done its work
    release(t, bagEmpty) { if (at == null) return null; const was = at, done = fired; at = null; fired = false; if (done || t - was >= hold) return done ? null : 'detonate'; return bagEmpty ? 'detonate' : 'lay'; },
    // 0 to 1: the radial fill of the key while it is held
    progress(t) { return at == null ? 0 : Math.min(1, Math.max(0, (t - at) / hold)); },
    cancel() { at = null; fired = false; },
  };
}
