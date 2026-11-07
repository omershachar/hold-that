// The keyboard: what each action is bound to, kept in this browser. Everything else asks here, so a rebind reaches the
// controls, the hints, the help screen and the tutorial's words at once.
import { store } from './settings.js';

export const ACTIONS = [
  ['Move', [['forward', 'Forward: crawl, or trim in the air', 'KeyW'], ['back', 'Back: crawl, or brake in the air', 'KeyS'], ['left', 'Left', 'KeyA'], ['right', 'Right', 'KeyD'],
    ['push', 'Push off where you look (hold to charge). In the air: kick', 'Space'], ['grab', 'Grab: hold on, catch, swing, grip a body', 'ShiftLeft'], ['tuck', 'Tuck your knees', 'KeyC'],
    ['lineL', 'Line to the crosshair, left hand (hold): reels you in, let go to fly off', 'KeyQ'], ['lineR', 'Line to the crosshair, right hand (hold)', 'KeyE'],
    ['setdown', 'Set down: the enemy gate is under your feet', 'KeyR'], ['rollL', 'Roll the view left', 'BracketLeft'], ['rollR', 'Roll the view right', 'BracketRight'], ['freeze', 'Freeze your own legs', 'KeyF'], ['stow', 'Hands: weapon on its clip, both hands free. Again, or the trigger, takes it out', 'KeyY']]],
  ['Weapons', [['swap', 'Swap gun and blade', 'KeyV'], ['throw', 'Throw the blade', 'KeyT']]],
  ['Orders', [['follow', 'Follow me', 'KeyZ'], ['hold', 'Hold that star', 'KeyX'], ['gate', 'Rush the gate', 'KeyG'], ['spread', 'Spread out', 'KeyB'], ['lock', 'Lock on me: fly as one block', 'KeyL']]],
  ['View', [['help', 'Quick help', 'KeyH'], ['map', 'Tactical map', 'Tab'], ['mute', 'Sound on or off', 'KeyM']]],
];
const DEFAULTS = Object.fromEntries(ACTIONS.flatMap(([, list]) => list.map(([id, , code]) => [id, code])));
// a keymap saved before an action existed. Q and E were the roll's: on such a map they go to the line and the roll goes to its new keys. Anything else a person chose stays, and a new action it is in the way of takes a free key
const SPARE = ['BracketLeft', 'BracketRight', 'Semicolon', 'Quote', 'Comma', 'Period', 'KeyY', 'KeyU', 'KeyI', 'KeyO', 'KeyP', 'KeyJ', 'KeyK', 'KeyN'];
export function settleKeys(saved) {
  const kept = { ...saved }; if (!('lineL' in kept) && !('lineR' in kept)) for (const id of ['rollL', 'rollR']) if (kept[id] === 'KeyQ' || kept[id] === 'KeyE') delete kept[id];
  const out = { ...kept }, used = new Set(Object.values(kept));
  for (const id in DEFAULTS) if (!(id in kept)) { const code = !used.has(DEFAULTS[id]) ? DEFAULTS[id] : SPARE.find(c => !used.has(c)); out[id] = code; used.add(code); }
  return out;
}
export const KEY = settleKeys(store.get('keys', {}));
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
// the pad's buttons, and whether a pad was the last thing touched: while it was, the same words name those instead
export const input = { pad: false, ps: false, touch: false };
const PAD = { forward: 'L stick ↑', back: 'L stick ↓', left: 'L stick ←', right: 'L stick →', push: 'A', grab: 'LB', tuck: 'X', setdown: 'Y', lineL: 'hold RB, R stick ←', lineR: 'hold RB', freeze: 'B',
  swap: 'L3', stow: 'hold L3', throw: 'hold LT', follow: 'D-pad ↑', hold: 'D-pad ↓', spread: 'D-pad ←', gate: 'D-pad →', lock: 'R3', help: 'Back', fire: 'RT', blade: 'LT', look: 'R stick', pause: 'Start', toons: 'RB' };
const PS = { A: 'Cross', B: 'Circle', X: 'Square', Y: 'Triangle', LB: 'L1', RB: 'R1', LT: 'L2', RT: 'R2', Back: 'Share', Start: 'Options' };
export const padName = id => !PAD[id] ? '' : input.ps ? PAD[id].replace(/\b(LB|RB|LT|RT|Back|Start|[ABXY])\b/, m => PS[m]) : PAD[id];
// the buttons on a touch screen, by the names they carry. No roll, no map, no mute there: those have no name
const TOUCH = { forward: 'Move stick ↑', back: 'Move stick ↓', left: 'Move stick ←', right: 'Move stick →', push: 'Push', grab: 'Grab', tuck: 'Tuck', setdown: 'Set down', freeze: 'Frz legs', lineL: 'Line L', lineR: 'Line R',
  swap: 'Gun', stow: 'Hands', throw: 'hold Blade', follow: 'Orders: Follow me', hold: 'Orders: Hold that star', spread: 'Orders: Spread out', gate: 'Orders: Rush the gate', lock: 'Orders: Lock on me', help: 'II, then Help', fire: 'Fire', blade: 'Blade', look: 'Drag', pause: 'II', toons: 'Tap a toon' };
export const touchName = id => TOUCH[id];
export const kbd = id => `<kbd>${input.pad && PAD[id] ? padName(id) : input.touch && TOUCH[id] ? TOUCH[id] : keyName(KEY[id])}</kbd>`;
// the four move keys together
export const kbdMove = () => input.pad ? '<kbd>L stick</kbd>' : input.touch ? '<kbd>Move stick</kbd>' : ['forward', 'left', 'back', 'right'].map(kbd).join('');
// the words in a briefing are written for a keyboard; with a pad or on a phone they name those buttons instead
export const forTouch = t => input.pad ? String(t).replace(/\bShift\b/g, padName('grab')).replace(/\bWASD\b/g, 'L stick').replace(/Space\b/g, padName('push')).replace(/right click|RMB/gi, padName('blade')).replace(/left click/gi, padName('fire')).replace(/Move the mouse/g, `Move the ${padName('look')}`).replace(/ Drag on a phone\./, '').replace(/\bEsc\b/g, padName('pause')).replace(/<kbd>1<\/kbd>.*<kbd>6<\/kbd> all/, `<kbd>${padName('toons')}</kbd> steps through the toons`)
  : input.touch ? String(t).replace(/\bShift\b/g, 'Grab').replace(/\bWASD\b/g, 'the Move stick').replace(/Hold right click, or <kbd>[^<]*<\/kbd>, to throw/, 'Hold the same button to throw').replace(/right click|RMB/gi, '<kbd>Blade</kbd>').replace(/your trigger cuts too and/, '<kbd>Fire</kbd> reads <kbd>Cut</kbd> and').replace(/left click to fire/gi, 'Tap <kbd>Fire</kbd>').replace(/Move the mouse/g, 'Drag anywhere').replace(/ Drag on a phone\./, '').replace(/\bEsc\b/g, 'II')
    .replace(/\bPress R\b/g, 'Press Set down').replace(/tuck with C\b/g, 'tap Tuck').replace(/\((X|B|G)\)/g, '(Orders)').replace(/\(F\)/g, '(Frz legs)').replace(/\(the blade key/g, '(hold the Flag button').replace(/the blade key/g, 'the Flag button').replace(/<kbd>Push<\/kbd> jumps you/, '<kbd>Fire</kbd> jumps you')
    .replace(/press <kbd>Orders: Hold that star<\/kbd>: your toon holds it\. <kbd>1<\/kbd>.*<kbd>Orders: Lock on me<\/kbd> lock/, 'press <kbd>Orders</kbd>, then Hold that star: your toon holds it. The row on the panel picks a toon, or All for the whole army. Follow, gate, spread and lock are there too: lock') : t;
