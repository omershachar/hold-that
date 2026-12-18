// The keyboard the sandbox draws and what a map of keys puts on it, no DOM. A key shows the picture of the action it carries; Caps is the game's own (orders), and says so.
import { NONE, ALL_ACTIONS } from './keysetups.js';

export const ROWS = [['Backquote', 'Digit1', 'Digit2', 'Digit3', 'Digit4', 'Digit5', 'Digit6', 'Digit7', 'Digit8', 'Digit9', 'Digit0', 'Minus', 'Equal'],
  ['Tab', 'KeyQ', 'KeyW', 'KeyE', 'KeyR', 'KeyT', 'KeyY', 'KeyU', 'KeyI', 'KeyO', 'KeyP', 'BracketLeft', 'BracketRight'],
  ['CapsLock', 'KeyA', 'KeyS', 'KeyD', 'KeyF', 'KeyG', 'KeyH', 'KeyJ', 'KeyK', 'KeyL', 'Semicolon', 'Quote'],
  ['ShiftLeft', 'KeyZ', 'KeyX', 'KeyC', 'KeyV', 'KeyB', 'KeyN', 'KeyM', 'Comma', 'Period', 'Slash'], ['Space']];
export const BOARD = ROWS.flat();
// the keys that are the game's own, not an action's: what Caps does outside a fight's keys
export const FIXED = { CapsLock: 'orders' };
// code -> action for a map of actions to codes: the first action of a key wins (a clash is two actions on one key, shown by clashes())
export function keyActions(map) { const out = new Map(); for (const id of ALL_ACTIONS) { const c = map[id]; if (c && c !== NONE && !out.has(c)) out.set(c, id); } return out; }
// the actions that have no key on the drawn board: the tray of the edit mode
export const unbound = map => { const on = keyActions(map); return ALL_ACTIONS.filter(a => !BOARD.includes(map[a]) || on.get(map[a]) !== a); };
// the pictures that fly when a setup is switched: [action, from code, to code] for each action on a key in both maps that is on another key in the second
export function moved(prev, next) { const out = []; for (const a of ALL_ACTIONS) { const p = prev[a], n = next[a]; if (p && n && p !== NONE && n !== NONE && p !== n && BOARD.includes(p) && BOARD.includes(n)) out.push([a, p, n]); } return out; }
