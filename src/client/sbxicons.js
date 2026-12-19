// The sandbox's pictures: one small drawing for every action a key can do, in a 24 by 24 box, as the watch's are (watchicons.js): lines (d) and filled parts (f), `flip` mirrors it, `txt` is a digit or mark
// in the corner. No words are needed to read them. Four colour groups tint the keys (move, fight, tools, other). No DOM at load: node --test reads the table (test/sandbox-icons.test.mjs).
import { ICONS } from './watchicons.js';

const dot = (x, y, r = 1.3) => `M${x - r} ${y}a${r} ${r} 0 1 0 ${2 * r} 0a${r} ${r} 0 1 0 ${-2 * r} 0z`;
const man = (x, y, k = 1) => `M${x - 1.6 * k} ${y}a${1.6 * k} ${1.6 * k} 0 1 0 ${3.2 * k} 0a${1.6 * k} ${1.6 * k} 0 1 0 ${-3.2 * k} 0zM${x - 2.6 * k} ${y + 7.2 * k}v${-1.8 * k}a${2.6 * k} ${2.9 * k} 0 0 1 ${5.2 * k} 0v${1.8 * k}z`;
const ROPE = { d: 'M6 21c0-7 9-6 9-13M11.500 9.500L15 4l3.500 5.500' }, SQUAD = { f: man(11, 4, 1.45) };
export const PIC = {
  forward: { d: 'M12 20V5M6 11l6-6 6 6' }, back: { d: 'M12 4v15M6 13l6 6 6-6' }, left: { d: 'M20 12H5M11 6l-6 6 6 6' }, right: { d: 'M4 12h15M13 6l6 6-6 6' },
  push: { f: 'M3 3h2.500v18H3z', d: 'M9 12h12M16 7l5 5-5 5' },
  grab: { d: 'M8 12V6.500a1.500 1.500 0 0 1 3 0V11M11 10V4.500a1.500 1.500 0 0 1 3 0V10M14 10V5.500a1.500 1.500 0 0 1 3 0V14c0 4-2 7-6 7-3 0-4.500-1.500-5.500-3.500L3.500 13.500A1.500 1.500 0 0 1 6 12z' },
  tuck: { d: 'M12 4a8 8 0 1 0 0 16a8 8 0 0 0 0-16zM12 8a4 4 0 0 0 0 8' },
  lineL: ROPE, lineR: { ...ROPE, flip: true },
  setdown: { f: man(12, 3, 1.5), d: 'M3 21.500h18' },
  rollL: { d: 'M4.500 12a7.500 7.500 0 1 0 2.400-5.500M6.400 2.500v4.400h4.400' }, rollR: { d: 'M4.500 12a7.500 7.500 0 1 0 2.400-5.500M6.400 2.500v4.400h4.400', flip: true },
  stow: { f: 'M3 12a3.500 3.500 0 0 1 7 0v6H3zM14 12a3.500 3.500 0 0 1 7 0v6h-7z', d: 'M12 3v3M8 3.500l1 2.500M16 3.500l-1 2.500' },
  use: { d: 'M4 8l8-4 8 4v9l-8 4-8-4zM4 8l8 4 8-4M12 12v9' },
  slot1: ICONS['arms-guns'], slot2: ICONS['arms-blades'], slot3: ICONS['arms-sniper'], slot4: ICONS.nades,
  reload: { d: 'M8 3h7v13.500l1.500 4.500h-7L8 16.500zM8 8h7M12 11v4M10 13h4' },
  last: { d: 'M4 8h14M14 4l4 4-4 4M20 16H6M10 12l-4 4 4 4' },
  nade: ICONS.nades, lay: { d: 'M3 17h18M12 17V9', f: 'M5 17a7 4 0 0 1 14 0zM11 6h2v3h-2z' },
  detonate: { d: 'M12 2.500v4M12 17.500v4M2.500 12h4M17.500 12h4M5.300 5.300l2.800 2.800M15.900 15.900l2.800 2.800M18.700 5.300l-2.800 2.800M8.100 15.900l-2.800 2.800', f: dot(12, 12, 3.200) },
  throw: { d: 'M3 19C6 8 13 5 20 6M16 3l4 3-3.500 3.500', f: dot(5, 18, 2.400) },
  style: { f: 'M4 14h4v6H4zM10 9h4v11h-4zM16 4h4v16h-4z' },
  follow: ICONS.follow, hold: ICONS.hold, gate: ICONS.gate, spread: ICONS.spread, lock: ICONS.lock, talk: ICONS.tell,
  squad1: { ...SQUAD, txt: '1' }, squad2: { ...SQUAD, txt: '2' }, squad3: { ...SQUAD, txt: '3' }, squad4: { ...SQUAD, txt: '4' }, squad5: { ...SQUAD, txt: '5' }, squadAll: { ...SQUAD, txt: '*' },
  ghost: { d: 'M5 21V11a7 7 0 0 1 14 0v10l-3-2-2 2-2-2-2 2-2-2z', f: dot(9.500, 11, 1.300) + dot(14.500, 11, 1.300) },
  help: { d: 'M3 6h18v12H3zM6.500 9.500h1.500M11.200 9.500h1.500M16 9.500h1.500M7 14.500h10' },
  orders: ICONS.orders, map: ICONS.map, mapRange: ICONS.mapRange, mute: { d: 'M3 9.500v5h4l5 4v-13l-5 4zM16 9l5 6M21 9l-5 6' },
  tune: { d: 'M9 18V5l10-2v13', f: dot(6.500, 18, 2.600) + dot(16.500, 16, 2.600) }, restart: ICONS.again,
  // the mouse and the room's own: the shot, the blade, the watch, the hologram, the wheel; leaving; the keys that move
  fire: { d: 'M12 3a9 9 0 1 0 0 18a9 9 0 0 0 0-18zM12 1.500v5M12 17.500v5M1.500 12h5M17.500 12h5', f: dot(12, 12, 1.800) },
  blade: { d: 'M4 20L19 5M14 4.500h5.500V10M7 14.500l4 4M3.500 20.500l2-2' },
  watch: { d: 'M8 3h8l1 4H7zM8 21h8l1-4H7zM7 7h10v10H7zM12 9.500V12l2 1.500' },
  holo: { d: 'M12 2.500l6 6-6 6-6-6zM3 21h18M8 21l2-5M16 21l-2-5' },
  wheel: { d: 'M12 3v6M12 15v6M9 6l3-3 3 3M9 18l3 3 3-3' },
  leave: ICONS.leave, cycle: { d: 'M4 7h12l-3-3M20 17H8l3 3' }, edit: { d: 'M4 20l1-4L16.500 4.500l3 3L8 19zM14 7l3 3' }, undo: { d: 'M9 6L4 11l5 5M4 11h10a6 6 0 0 1 0 12h-3' }, cues: { d: 'M12 3a9 9 0 1 0 0 18a9 9 0 0 0 0-18z', f: 'M10 8v8l6-4z' }, tick: { d: 'M4 13l5 5L20 6' }, skip: { d: 'M4 5l8 7-8 7zM13 5l8 7-8 7z' },
  // the drafts' pictures: two small ones of the keys' own, side by side (parts: the picture, where it sits in the 24 box, how big)
  hands: { parts: [{ id: 'stow', x: 0, y: 0, k: 1 }] },
  grabuse: { parts: [{ id: 'use', x: 0, y: 10, k: 0.58 }, { id: 'grab', x: 9.500, y: 0, k: 0.58 }] },
  ropes: { parts: [{ id: 'stow', x: 0, y: 0, k: 0.62 }, { id: 'lineR', x: 10, y: 9.500, k: 0.62 }] },
  wheelrope: { parts: [{ id: 'wheel', x: 0, y: 0, k: 0.62 }, { id: 'lineR', x: 10, y: 9.500, k: 0.62 }] },
  minekey: { parts: [{ id: 'lay', x: 0, y: 10, k: 0.58 }, { id: 'detonate', x: 9.500, y: 0, k: 0.58 }] },
  brace: { parts: [{ id: 'fire', x: 0, y: 0, k: 0.74 }, { id: 'grab', x: 10.500, y: 10.500, k: 0.54 }] },
  // the floor: a body standing on a line, the arrows down
  floor: { f: dot(12, 5.500, 2.200), d: 'M3 21h18M12 8.500v6M12 14.500l-2.500 5.500M12 14.500l2.500 5.500M5 6v5M3 9l2 2 2-2M19 6v5M17 9l2 2 2-2' },
  // the crouch: a body folded low over the floor, and the arrow that takes it there
  crouch: { f: dot(9, 10.500, 2.300), d: 'M3 21h18M5.500 21c0-3.500 1.500-6 3.500-6s4 1.500 4 4M16 5v8M13 10l3 3 3-3' },
  // the ice: a snowflake over two legs
  ice: { d: 'M12 2v10M7.700 4.500l8.600 5M16.300 4.500l-8.600 5M9 14v7M15 14v7M9 14h6' },
  crate: { d: 'M4 8l8-4 8 4v9l-8 4-8-4zM4 8l8 4 8-4M12 12v9' }, dummy: { f: man(12, 4, 1.7) },
  // the two keys-only drafts: Use that turns you upright when there is nothing to use, and Caps that speaks
  uprightuse: { parts: [{ id: 'use', x: 0, y: 10, k: 0.58 }, { id: 'setdown', x: 9.500, y: 0, k: 0.58 }] },
  capstalk: { parts: [{ id: 'talk', x: 0, y: 0, k: 1 }] },
};
// which colour group a key's action is in
const G = { move: ['forward', 'back', 'left', 'right', 'push', 'grab', 'tuck', 'lineL', 'lineR', 'setdown', 'rollL', 'rollR'], fight: ['slot1', 'slot2', 'slot3', 'slot4', 'reload', 'last', 'nade', 'lay', 'detonate', 'throw', 'style', 'fire', 'blade', 'wheel'], tools: ['use', 'stow', 'ghost', 'watch', 'holo', 'hands'] };
export const GROUP = Object.fromEntries(Object.entries(G).flatMap(([g, l]) => l.map(a => [a, g])));
export const groupOf = a => GROUP[a] || 'other';
// the SVG text of an icon: the one for the action, or a plain square when there is none
const draw = (p, sw = 1.8) => `${p.d ? `<path d="${p.d}" fill="none" stroke="currentColor" stroke-width="${sw}" stroke-linecap="round" stroke-linejoin="round"/>` : ''}${p.f ? `<path d="${p.f}" fill="currentColor"/>` : ''}`;
const flipped = p => p.flip ? ' transform="matrix(-1 0 0 1 24 0)"' : '';
export const drawable = p => !!p && !!(p.d || p.f || (p.parts && p.parts.every(q => drawable(PIC[q.id]))));
// the drawing of one picture in its 24 box, at the line width sw (a picture drawn small keeps its lines thick enough)
export const art = (id, sw = 1.8) => { const p = PIC[id] || { d: 'M5 5h14v14H5z' };
  return p.parts ? p.parts.map(q => { const o = PIC[q.id] || {}; return `<g transform="translate(${q.x} ${q.y}) scale(${q.k})"><g${flipped(o)}>${draw(o, sw / q.k)}</g></g>`; }).join('') + (p.d || p.f ? draw(p, sw) : '') : `<g${flipped(p)}>${draw(p, sw)}</g>`; };
export function iconSvg(id, size = 24) {
  const p = PIC[id] || { d: 'M5 5h14v14H5z' };
  const inner = art(id);
  return `<svg viewBox="0 0 24 24" width="${size}" height="${size}" aria-hidden="true" class="pic">${inner}${p.txt ? `<text x="19" y="21" font-size="11" font-weight="700" text-anchor="middle" fill="currentColor">${p.txt}</text>` : ''}</svg>`;
}
