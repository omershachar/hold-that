// The keyboard: what each action is bound to, kept in this browser. Everything else asks here, so a rebind reaches the
// controls, the hints, the help screen and the tutorial's words at once.
import { store } from './settings.js';

export const ACTIONS = [
  ['Move', [['forward', 'Forward: crawl, or trim in the air', 'KeyW'], ['back', 'Back: crawl, or brake in the air', 'KeyS'], ['left', 'Left', 'KeyA'], ['right', 'Right', 'KeyD'],
    ['push', 'Push off where you look (hold to charge). In the air: kick', 'Space'], ['grab', 'Grab: hold on, catch, swing, grip a body', 'ShiftLeft'], ['tuck', 'Tuck your knees', 'KeyC'],
    ['setdown', 'Set down: the enemy gate is under your feet', 'KeyR'], ['rollL', 'Roll left', 'KeyQ'], ['rollR', 'Roll right', 'KeyE'], ['freeze', 'Freeze your own legs', 'KeyF']]],
  ['Weapons', [['swap', 'Swap gun and blade', 'KeyV'], ['throw', 'Throw the blade', 'KeyT']]],
  ['Orders', [['follow', 'Follow me', 'KeyZ'], ['hold', 'Hold that star', 'KeyX'], ['gate', 'Rush the gate', 'KeyG'], ['spread', 'Spread out', 'KeyB'], ['lock', 'Lock on me: fly as one block', 'KeyL']]],
  ['View', [['help', 'Quick help', 'KeyH'], ['map', 'Tactical map', 'Tab'], ['mute', 'Sound on or off', 'KeyM']]],
];
const DEFAULTS = Object.fromEntries(ACTIONS.flatMap(([, list]) => list.map(([id, , code]) => [id, code])));
export const KEY = { ...DEFAULTS, ...store.get('keys', {}) };
const save = () => store.set('keys', KEY);

export const actionOf = code => { for (const id in KEY) if (KEY[id] === code) return id; return code === 'ShiftRight' && KEY.grab === 'ShiftLeft' ? 'grab' : null; };
// bind a key. A key already in use swaps with the action it came from, so nothing is ever left with no key
export function rebind(id, code) { const other = actionOf(code); if (other && other !== id) KEY[other] = KEY[id]; KEY[id] = code; save(); }
export function resetKeys() { Object.assign(KEY, DEFAULTS); save(); }
export const held = (keys, id) => keys.has(KEY[id]) || (id === 'grab' && KEY.grab === 'ShiftLeft' && keys.has('ShiftRight'));

// a code as a person reads it
export function keyName(code) {
  if (code.startsWith('Key')) return code.slice(3);
  if (code.startsWith('Digit')) return code.slice(5);
  return ({ ShiftLeft: 'Shift', ShiftRight: 'R Shift', ControlLeft: 'Ctrl', ControlRight: 'R Ctrl', AltLeft: 'Alt', AltRight: 'R Alt', ArrowUp: '↑', ArrowDown: '↓', ArrowLeft: '←', ArrowRight: '→', Semicolon: ';', Quote: "'", Comma: ',', Period: '.', Slash: '/', Backquote: '`', BracketLeft: '[', BracketRight: ']', Backslash: '\\', Minus: '-', Equal: '=' })[code] || code;
}
export const kbd = id => `<kbd>${keyName(KEY[id])}</kbd>`;
