// The keyboard: what each action is bound to, kept in this browser. Everything else asks here, so a rebind reaches the
// controls, the hints, the help screen and the tutorial's words at once.
import { store } from './settings.js';

export const ACTIONS = [
  ['Move', [['forward', 'Forward: crawl, or trim in the air', 'KeyW'], ['back', 'Back: crawl, or brake in the air', 'KeyS'], ['left', 'Left', 'KeyA'], ['right', 'Right', 'KeyD'],
    ['push', 'Push off where you look (hold to charge). In the air: kick', 'Space'], ['grab', 'Grab: hold on, catch, swing, grip a body', 'ShiftLeft'], ['tuck', 'Tuck your knees', 'KeyC'],
    ['lineL', 'Rope, left hand (hold)', 'KeyQ'], ['lineR', 'Rope, right hand (hold)', 'KeyE'],
    ['setdown', 'Set down: the enemy gate is under your feet (with the guard held: throw the blade)', 'KeyR'], ['rollL', 'Roll the view left', 'BracketLeft'], ['rollR', 'Roll the view right', 'BracketRight'], ['stow', 'Hands: weapon on its clip, both hands free. Again, or the trigger, takes it out', 'KeyY']]],
  ['Weapons', [['swap', 'Swap weapon: the next one you carry', 'KeyV'], ['throw', 'Throw the blade', 'KeyT'], ['style', 'Blade style: fast, medium, strong (experimental: real swing)', 'KeyN']]],
  ['Orders', [['follow', 'Follow me', 'KeyZ'], ['hold', 'Hold that star', 'KeyX'], ['gate', 'Rush the gate', 'KeyG'], ['spread', 'Spread out', 'KeyB'], ['lock', 'Lock on me: fly as one block', 'KeyL']]],
  ['View', [['help', 'The key card: every key at a glance, over the battle. Again, or held and let go, puts it away', 'KeyH'], ['map', 'Tactical map', 'Tab'], ['mute', 'Sound on or off', 'KeyM'], ['tune', 'Sandbox and tuning panel', 'F2'], ['restart', 'Restart on the spot (a battle of your own)', 'Backspace']]],
];
// what the real swing adds (an experiment): listed and bindable only where the swing is on
export const SWING_ACTIONS = ['style'];
// Set down and the two roll keys: a setting, off unless asked for. Off, they are listed nowhere, cannot be bound and their keys do nothing
export const ROLL_ACTIONS = ['setdown', 'rollL', 'rollR'];
export const actionsFor = (swingOn, rollOn) => { const off = [...(swingOn ? [] : SWING_ACTIONS), ...(rollOn ? [] : ROLL_ACTIONS)]; return off.length ? ACTIONS.map(([group, list]) => [group, list.filter(([id]) => !off.includes(id))]) : ACTIONS; };
// the fighting styles of the swing, in the order the Blade style action goes through them, and as the command carries one (1 fast, 2 medium, 3 strong)
export const STYLE_ORDER = ['fast', 'medium', 'strong'];
export const nextStyle = style => STYLE_ORDER[(STYLE_ORDER.indexOf(style) + 1) % STYLE_ORDER.length];
export const styleCode = style => STYLE_ORDER.indexOf(style) + 1 || 2;
const DEFAULTS = Object.fromEntries(ACTIONS.flatMap(([, list]) => list.map(([id, , code]) => [id, code])));
// a keymap saved before an action existed. Q and E were the roll's: on such a map they go to the ropes and the roll goes to its new keys. Anything else a person chose stays, and a new action it is in the way of takes a free key.
// An action that is gone (freezing your own legs was on F) is dropped from a saved map, so its key is free again
const SPARE = ['BracketLeft', 'BracketRight', 'Semicolon', 'Quote', 'Comma', 'Period', 'KeyY', 'KeyU', 'KeyI', 'KeyO', 'KeyP', 'KeyJ', 'KeyK', 'KeyN'];
// Ctrl, Alt and the system key are the browser's: held with a move key they are its shortcuts, which a page cannot stop (Ctrl+W closes the tab,
// Ctrl+S and Ctrl+D open a dialog that takes the mouse, Alt alone goes to the browser's menu). None of them can be an action's key, and a saved map that has one gets its default back
export const BROWSER_KEYS = ['ControlLeft', 'ControlRight', 'AltLeft', 'AltRight', 'MetaLeft', 'MetaRight', 'OSLeft', 'OSRight'];
export function settleKeys(saved) {
  const kept = { ...saved }; for (const id in kept) if (!(id in DEFAULTS) || BROWSER_KEYS.includes(kept[id])) delete kept[id];
  if (!('lineL' in kept) && !('lineR' in kept)) for (const id of ['rollL', 'rollR']) if (kept[id] === 'KeyQ' || kept[id] === 'KeyE') delete kept[id];
  const out = { ...kept }, used = new Set(Object.values(kept));
  for (const id in DEFAULTS) if (!(id in kept)) { const code = !used.has(DEFAULTS[id]) ? DEFAULTS[id] : SPARE.find(c => !used.has(c)); out[id] = code; used.add(code); }
  return out;
}
export const KEY = settleKeys(store.get('keys', {}));
const save = () => store.set('keys', KEY);

export const actionOf = code => { for (const id in KEY) if (KEY[id] === code) return id; return code === 'ShiftRight' && KEY.grab === 'ShiftLeft' ? 'grab' : null; };
// bind a key. A key already in use swaps with the action it came from, so nothing is ever left with no key. False: a browser's key (BROWSER_KEYS), refused
export function rebind(id, code) { if (BROWSER_KEYS.includes(code)) return false; const other = actionOf(code); if (other && other !== id) KEY[other] = KEY[id]; KEY[id] = code; save(); return true; }
export function resetKeys() { Object.assign(KEY, DEFAULTS); save(); }
export const held = (keys, id) => keys.has(KEY[id]) || (id === 'grab' && KEY.grab === 'ShiftLeft' && keys.has('ShiftRight'));

// a code as a person reads it
export function keyName(code) {
  if (code.startsWith('Key')) return code.slice(3);
  if (code.startsWith('Digit')) return code.slice(5);
  return ({ ShiftLeft: 'Shift', ShiftRight: 'R Shift', ControlLeft: 'Ctrl', ControlRight: 'R Ctrl', AltLeft: 'Alt', AltRight: 'R Alt', ArrowUp: '↑', ArrowDown: '↓', ArrowLeft: '←', ArrowRight: '→', Semicolon: ';', Quote: "'", Comma: ',', Period: '.', Slash: '/', Backquote: '`', BracketLeft: '[', BracketRight: ']', Backslash: '\\', Minus: '-', Equal: '=' })[code] || code;
}
// the pad's buttons, and whether a pad was the last thing touched: while it was, the same words name those instead
export const input = { pad: false, ps: false, touch: false };
const PAD = { forward: 'L stick ↑', back: 'L stick ↓', left: 'L stick ←', right: 'L stick →', push: 'A', grab: 'LB', tuck: 'X', setdown: 'Y', lineL: 'hold RB, R stick ←', lineR: 'hold RB', line2: 'R3',
  swap: 'L3', stow: 'hold L3', throw: 'LT + Y', style: 'LT + B', follow: 'D-pad ↑', hold: 'D-pad ↓', spread: 'D-pad ←', gate: 'D-pad →', lock: 'R3', help: 'Back', fire: 'RT', blade: 'LT', scope: 'hold LT', look: 'R stick', pause: 'Start', toons: 'RB', skip: 'B' };
const PS = { A: 'Cross', B: 'Circle', X: 'Square', Y: 'Triangle', LB: 'L1', RB: 'R1', LT: 'L2', RT: 'R2', Back: 'Share', Start: 'Options' };
export const padName = id => !PAD[id] ? '' : input.ps ? PAD[id].replace(/\b(LB|RB|LT|RT|Back|Start|[ABXY])\b/, m => PS[m]) : PAD[id];
// the buttons on a touch screen, by the names they carry. No roll, no map, no mute there: those have no name
const TOUCH = { forward: 'Move stick ↑', back: 'Move stick ↓', left: 'Move stick ←', right: 'Move stick →', push: 'Push', grab: 'Grab', tuck: 'Tuck', setdown: 'Set down', lineL: 'Rope L', lineR: 'Rope R',
  swap: 'Gun', stow: 'Hands', throw: 'Throw', style: 'Style', follow: 'Orders: Follow me', hold: 'Orders: Hold that star', spread: 'Orders: Spread out', gate: 'Orders: Rush the gate', lock: 'Orders: Lock on me', help: 'II, then Help', fire: 'Fire', blade: 'Blade', scope: 'Scope', look: 'Drag', pause: 'II', toons: 'Tap a squad' };
export const touchName = id => TOUCH[id];
export const kbd = id => `<kbd>${input.pad && PAD[id] ? padName(id) : input.touch && TOUCH[id] ? TOUCH[id] : keyName(KEY[id])}</kbd>`;
// the four move keys together
export const kbdMove = () => input.pad ? '<kbd>L stick</kbd>' : input.touch ? '<kbd>Move stick</kbd>' : ['forward', 'left', 'back', 'right'].map(kbd).join('');
