// The sandbox's key setups: which key does what in each, as plain data. A setup is only a re-binding of the actions of keys.js (ACTIONS); nothing here touches the DOM or the saved keys.
// Three: Today (the player's own saved keys), Standard (the keys research's layout A, bindings only) and Yours so far (a copy of Today the player changes inside the sandbox).
// A setup is a full map { action: code }: an action it does not use is NONE, a code no key event ever carries, so it is bound to nothing and shown as a dash.
import { ACTIONS } from './keys.js';

export const NONE = 'None';
export const SETUP_IDS = ['today', 'standard', 'mine'];
// what the left hand reaches without looking while the right is on the mouse: the number row to 5, Tab, Caps, the four letter rows' left halves, Shift and Space
export const LEFT_REACH = ['Backquote', 'Digit1', 'Digit2', 'Digit3', 'Digit4', 'Digit5', 'Tab', 'CapsLock', 'KeyQ', 'KeyW', 'KeyE', 'KeyR', 'KeyT', 'KeyA', 'KeyS', 'KeyD', 'KeyF', 'KeyG', 'ShiftLeft', 'KeyZ', 'KeyX', 'KeyC', 'KeyV', 'KeyB', 'Space'];
// keys the other hand may press for what is never needed in the middle of a fight (the key card, the map, the voice key)
export const EITHER_HAND = ['KeyH', 'KeyM', 'KeyK'];
// what a fight needs at once: these all sit in the left hand's reach in Standard
export const FIGHT = ['forward', 'back', 'left', 'right', 'push', 'grab', 'tuck', 'lineL', 'lineR', 'stow', 'use', 'slot1', 'slot2', 'slot3', 'slot4', 'reload', 'last', 'nade', 'lay', 'detonate', 'throw', 'follow'];
export const ALL_ACTIONS = ACTIONS.flatMap(([, list]) => list.map(([id]) => id));

// Standard: layout A of the keys research with the owner's answers that are only keys. Hands on the grave key, mines laid on X (setting them off is on V until X can do both), Use on F,
// the orders but Follow me left to Command Mode (Caps) and the watch, Backspace free (no restart key). Whatever is not in this table is bound to nothing
export const STANDARD = { forward: 'KeyW', back: 'KeyS', left: 'KeyA', right: 'KeyD', push: 'Space', grab: 'ShiftLeft', tuck: 'KeyC', lineL: 'KeyQ', lineR: 'KeyE', stow: 'Backquote',
  use: 'KeyF', slot1: 'Digit1', slot2: 'Digit2', slot3: 'Digit3', slot4: 'Digit4', reload: 'KeyR', last: 'Tab', nade: 'KeyG', lay: 'KeyX', detonate: 'KeyV', throw: 'KeyT',
  follow: 'KeyZ', talk: 'KeyK', help: 'KeyH', map: 'KeyM' };

// the rows of the setup panel that are not keys alone: what the owner asked for and what it needs from the rules or the page before it can be tried. The words are WORDS.sbx.needs[id]
export const NEEDS = ['useGrab', 'mines', 'hands', 'upright', 'caps', 'ropes', 'wheelRope', 'melee', 'ghost', 'style'];

// the map a setup gives: today's is the player's saved keys as they were when the sandbox was entered; mine's is what they changed it to there (today's where nothing was changed)
export function setupKeys(id, today, mine) {
  if (id === 'standard') return Object.fromEntries(ALL_ACTIONS.map(a => [a, STANDARD[a] ?? NONE]));
  if (id === 'mine') return { ...today, ...(mine || {}) };
  return { ...today };
}
// bind a key in a map, as rebind() does: a key already in use swaps with the action it came from. Returns a new map; NONE is never a key anyone can press
export function bindIn(map, action, code) {
  if (!code || code === NONE) return { ...map };
  const out = { ...map }, other = Object.keys(out).find(id => id !== action && out[id] === code);
  if (other) out[other] = out[action] ?? NONE; out[action] = code; return out;
}
// actions of a map sharing one key: [] for a map where every key does one thing
export function clashes(map) { const seen = new Map(), out = []; for (const [a, c] of Object.entries(map)) { if (c === NONE) continue; if (seen.has(c)) out.push([seen.get(c), a, c]); else seen.set(c, a); } return out; }
// the actions a setup binds differently from today's: what the panel lists as changed
export const changed = (map, today) => ALL_ACTIONS.filter(a => map[a] !== today[a]);

// put a setup in the live key map (the object keys.js exports) and take it out again. The saved keys are the player's: `store` is only read to see they are the same on the way out.
// enter() keeps the map and what was saved; leave() puts the map back and, if something wrote the sandbox's keys over the saved ones meanwhile (a rebind in Settings), the saved ones back
export function makeKeyHolder(live, store) {
  let kept = null, saved = null;
  const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
  return {
    get today() { return kept; }, get inside() { return !!kept; },
    enter() { if (kept) return; kept = { ...live }; saved = { keys: store.get('keys', null), v: store.get('keysV', null) }; },
    use(map) { if (!kept) return; for (const id of Object.keys(live)) live[id] = map[id] ?? NONE; },
    leave() { if (!kept) return; for (const id of Object.keys(live)) delete live[id]; Object.assign(live, kept);
      if (!same(store.get('keys', null), saved.keys)) store.set('keys', saved.keys ?? {}); if (!same(store.get('keysV', null), saved.v)) store.set('keysV', saved.v ?? 1); kept = null; saved = null; },
  };
}
