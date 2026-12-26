// Settings, Keys: the keyboard, the mouse and the controller drawn as they lie under your hands, each key wearing what it does. Only markup from data: main.js says what is on a key and hears the clicks.
//   about(code) and about(button): { icon, name, group (0 to 3), combo, fixed, off } or null for a key with nothing on it
import { ICONS } from './touchicons.js';
import { BROWSER_KEYS } from './keys.js';

const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
// the symbol of each action of keys.js: the phone's own where it has one, so an action looks the same everywhere
const SAME = { push: 'tPush', grab: 'tGrab', tuck: 'tTuck', lineL: 'tLineL', lineR: 'tLineR', stow: 'tStow', use: 'tUse', slot1: 'xGun', slot2: 'tBlade', slot3: 'xRifle', slot4: 'tNade', slot5: 'xPistol', reload: 'tReload', last: 'xLast', nade: 'tNade', throw: 'tThrow', follow: 'follow', hold: 'hold', gate: 'gate', spread: 'spread', lock: 'lock', fire: 'tFire', blade: 'tBlade', kick: 'tKick' };
const HEAD = '<circle cx="8" cy="8" r="3.500"/><path d="M2 20c0-4.500 2.500-7 6-7s6 2.500 6 7"/>', squad = n => HEAD + '<text x="19" y="12" text-anchor="middle" font-size="11" font-weight="700" fill="currentColor" stroke="none">' + n + '</text>';
const OWN = {
  forward: '<path d="M12 20V5M5.500 11.500L12 5l6.500 6.500"/>', back: '<path d="M12 4v15M5.500 12.500L12 19l6.500-6.500"/>', left: '<path d="M20 12H5M11.500 5.500L5 12l6.500 6.500"/>', right: '<path d="M4 12h15M12.500 5.500L19 12l-6.500 6.500"/>',
  lay: '<path d="M4 17h16l-2-5H6zM12 12V8M8 5l1.500 1.500M16 5l-1.500 1.500M12 3v2"/>', detonate: '<path d="M12 2l2 6 5.500-3-3 5.500 6 2-6 1.500 3 5.500-5.500-3-2 6-2-6-5.500 3 3-5.500-6-1.500 6-2-3-5.500 5.500 3z"/>',
  orders: HEAD + '<path d="M16 8h6M16 12.500h6M16 17h6"/>', talk: '<path d="M9 5.500a3 3 0 0 1 6 0V11a3 3 0 0 1-6 0zM5 11a7 7 0 0 0 14 0M12 18v3.500"/>', replay: '<path d="M4 4v6h6M4.500 10a8 8 0 1 1-.5 5M10.500 9v6l5-3z"/>', view: '<path d="M2 12c3-5 6-7 10-7s7 2 10 7c-3 5-6 7-10 7s-7-2-10-7z"/><circle cx="12" cy="12" r="3"/>',
  watch: '<circle cx="12" cy="12" r="6.500"/><path d="M9 6l.700-4h4.600L15 6M9 18l.700 4h4.600l.700-4M12 9v3l2 1.500"/>', ghost: '<path d="M5 21V10a7 7 0 0 1 14 0v11l-3.500-2.500L12 21l-3.500-2.500zM9.500 10v1M14.500 10v1"/>', inspect: '<circle cx="10.500" cy="10.500" r="6.500"/><path d="M15.500 15.500L21 21"/>',
  film: '<path d="M3 6h12v12H3zM15 10.500l6-3.500v10l-6-3.500"/>', help: '<path d="M8 8.500a4 4 0 1 1 5.500 3.700c-1 .5-1.500 1.300-1.500 2.800M12 19v.500"/>', map: '<path d="M3 6l6-2 6 2 6-2v14l-6 2-6-2-6 2zM9 4v14M15 6v14"/>', mapRange: '<circle cx="12" cy="12" r="3"/><circle cx="12" cy="12" r="9"/>',
  mute: '<path d="M4 9h4l5-4v14l-5-4H4zM17 9l4 6M21 9l-4 6"/>', restart: '<path d="M20 9A8.500 8.500 0 1 0 20.500 14M20.500 3.500V9H15"/>', squad1: squad(1), squad2: squad(2), squad3: squad(3), squad4: squad(4), squad5: squad(5), squadAll: HEAD + '<path d="M19 7v8M15.500 9l7 4M22.500 9l-7 4"/>',
  lookL: '<path d="M9 7l-5 5 5 5M4 12h8"/><circle cx="17" cy="12" r="3"/>', lookR: '<path d="M15 7l5 5-5 5M20 12h-8"/><circle cx="7" cy="12" r="3"/>', lookU: '<path d="M7 9l5-5 5 5M12 4v8"/><circle cx="12" cy="17" r="3"/>', lookD: '<path d="M7 15l5 5 5-5M12 20v-8"/><circle cx="12" cy="7" r="3"/>',
  lookSlow: '<circle cx="12" cy="12" r="2.500"/><path d="M12 7v-2M12 17v2M7 12h-2M17 12h2"/><circle cx="12" cy="12" r="10" stroke-dasharray="2 4"/>', turnBack: '<path d="M7 20V10a5 5 0 0 1 10 0v9M12.500 15l4.500 4.500 4.500-4.500"/>', levelView: '<path d="M2 12h5M17 12h5"/><circle cx="12" cy="12" r="4"/>',
  pause: '<path d="M8 5v14M16 5v14"/>', look: '<circle cx="12" cy="12" r="2.500"/><path d="M12 2v4M12 18v4M2 12h4M18 12h4"/>', move: '<path d="M12 3v18M3 12h18M9 6l3-3 3 3M9 18l3 3 3-3M6 9l-3 3 3 3M18 9l3 3-3 3"/>', wheel: '<path d="M3 9h13l-4-4M21 15H8l4 4"/>',
};
export const drawn = id => OWN[id] || ICONS[SAME[id] || id] || '';
export const icon = id => drawn(id) ? '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.900" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + drawn(id) + '</svg>' : '';

/* the keyboard: a row is codes, each one unit wide unless [code, width]; a number is a gap. Its right block (home keys and arrows) stands beside the main one */
const D = n => 'Digit' + n, K = s => [...s].map(c => 'Key' + c), F = (a, b) => Array.from({ length: b - a + 1 }, (_, i) => 'F' + (a + i));
export const MAIN = [
  ['Escape', 1, ...F(1, 4), 0.5, ...F(5, 8), 0.5, ...F(9, 12)],
  ['Backquote', ...[1, 2, 3, 4, 5, 6, 7, 8, 9, 0].map(D), 'Minus', 'Equal', ['Backspace', 2]],
  [['Tab', 1.5], ...K('QWERTYUIOP'), 'BracketLeft', 'BracketRight', ['Backslash', 1.5]],
  [['CapsLock', 1.75], ...K('ASDFGHJKL'), 'Semicolon', 'Quote', ['Enter', 2.25]],
  [['ShiftLeft', 2.25], ...K('ZXCVBNM'), 'Comma', 'Period', 'Slash', ['ShiftRight', 2.75]],
  [['ControlLeft', 1.25], ['MetaLeft', 1.25], ['AltLeft', 1.25], ['Space', 6.25], ['AltRight', 1.25], ['MetaRight', 1.25], ['ContextMenu', 1.25], ['ControlRight', 1.25]],
];
export const SIDE = [[], ['Insert', 'Home', 'PageUp'], ['Delete', 'End', 'PageDown'], [], [1, 'ArrowUp', 1], ['ArrowLeft', 'ArrowDown', 'ArrowRight']];
const codeOf = k => Array.isArray(k) ? k[0] : k;
export const DRAWN = new Set([...MAIN, ...SIDE].flatMap(r => r.filter(k => typeof k !== 'number').map(codeOf)));
// what no action may go on: Esc is the way out, the others are the browser's own
export const FIXED_KEYS = ['Escape', ...BROWSER_KEYS];
const NAMES = { Comma: ',', Period: '.', Escape: 'Esc', ContextMenu: 'Menu', MetaLeft: 'Win', MetaRight: 'Win', ControlRight: 'Ctrl', AltRight: 'Alt', ShiftRight: 'Shift' };
export const capName = (code, keyName) => NAMES[code] || keyName(code);
function cap(k, S) {
  if (typeof k === 'number') return '<i class="gap" style="--w:' + k + '"></i>';
  const code = codeOf(k), w = Array.isArray(k) ? k[1] : 1, a = S.about(code), name = capName(code, S.keyName), dead = FIXED_KEYS.includes(code) || !!(a && a.fixed);
  return '<button class="cap' + (a ? ' g' + (a.group ?? 3) : ' none') + (a && a.combo ? ' combo' : '') + (dead ? ' dead' : '') + (S.sel === code ? ' sel' : '') + '" data-code="' + code + '" style="--w:' + w + '" tabindex="-1" aria-label="' + esc(name + (a ? ': ' + a.name : '')) + '"><b>' + esc(name) + '</b>' + (a ? icon(a.icon) : '') + (a && a.more ? '<em>+' + a.more + '</em>' : '') + '</button>';
}
// S.mouse null: played without one, so it is drawn empty and crossed out
// bound: every key in use, so one no drawing has (a key of another country's keyboard) still gets a cap of its own under the board
export function keyboardHtml(S, bound = []) {
  const rows = MAIN.map((r, y) => '<div class="kr">' + r.map(k => cap(k, S)).join('') + '<i class="gap" style="--w:.35"></i>' + (SIDE[y].length ? SIDE[y].map(k => cap(k, S)).join('') : '<i class="gap" style="--w:3"></i>') + '</div>').join('');
  const other = [...new Set(bound)].filter(c => c && !DRAWN.has(c)), M = S.mouse;
  return '<div class="kb">' + rows + (other.length ? '<div class="kr more">' + other.map(c => cap([c, 1.5], S)).join('') + '</div>' : '') + '</div>'
    + (!M ? '<div class="ms off" aria-hidden="true"></div>' : '<div class="ms" aria-hidden="true"><i data-mouse="0">' + icon(M[0].icon) + '</i><i data-mouse="1">' + icon(M[1].icon) + '</i><i data-mouse="2">' + icon(M[2].icon) + '</i><span>' + icon('look') + '</span></div>');
}

/* the controller, from the front, its places in per cent of the drawing. The shoulders lie along its top edge */
export const PAD_AT = { 6: [20, 6, 'tr'], 7: [80, 6, 'tr'], 4: [20, 17, 'sh'], 5: [80, 17, 'sh'], 8: [43, 40, 'sm'], 9: [57, 40, 'sm'], 10: [23, 44, 'st'], 11: [62, 68, 'st'], 12: [38, 58, 'dp'], 13: [38, 78, 'dp'], 14: [31.5, 68, 'dp'], 15: [44.5, 68, 'dp'], 3: [77, 33, 'fc'], 0: [77, 59, 'fc'], 2: [68.5, 46, 'fc'], 1: [85.5, 46, 'fc'] };
const BODY = '<svg class="body" viewBox="0 0 600 400" aria-hidden="true"><path d="M150 88c-52 0-78 26-92 82L28 300c-10 44 4 84 40 88 34 4 56-24 78-58 14-22 30-32 56-32h196c26 0 42 10 56 32 22 34 44 62 78 58 36-4 50-44 40-88l-30-130c-14-56-40-82-92-82-20 0-30 10-46 10H196c-16 0-26-10-46-10z"/></svg>';
export function padHtml(S) {
  return BODY + Object.entries(PAD_AT).map(([i, [x, y, kind]]) => { const a = S.about(+i), n = S.padName(+i);
    return '<button class="pb ' + kind + (a ? ' g' + (a.group ?? 3) : ' none') + (a && a.combo ? ' combo' : '') + (a && a.fixed ? ' dead' : '') + (S.sel === +i ? ' sel' : '') + '" data-at="' + i + '" style="left:' + x + '%;top:' + y + '%" tabindex="-1" aria-label="' + esc(n + (a ? ': ' + a.name : '')) + '"><b>' + esc(kind === 'dp' ? '' : n) + '</b>' + (a ? icon(a.icon) : '') + '</button>'; }).join('');
}
