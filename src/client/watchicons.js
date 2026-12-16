// The watch's pictures: one for every app and every row, in a 24 by 24 box, drawn as lines (d) with parts filled in (f). No words are needed to read the dial; wristdraw.js puts the name of the chosen one under it.
// An id with no picture of its own gets the app's. No DOM at load: node --test reads the list (test/watchicons.test.mjs).
const man = (x, y, k = 1) => `M${x - 1.6 * k} ${y}a${1.6 * k} ${1.6 * k} 0 1 0 ${3.2 * k} 0a${1.6 * k} ${1.6 * k} 0 1 0 ${-3.2 * k} 0zM${x - 2.6 * k} ${y + 7.2 * k}v${-1.8 * k}a${2.6 * k} ${2.9 * k} 0 0 1 ${5.2 * k} 0v${1.8 * k}z`;
const dot = (x, y, r = 1.3) => `M${x - r} ${y}a${r} ${r} 0 1 0 ${2 * r} 0a${r} ${r} 0 1 0 ${-2 * r} 0z`;
const FRAME = 'M3 5h18v14H3z', EYE = 'M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12z';
export const ICONS = {
  // the apps
  map: { d: 'M12 3a9 9 0 1 0 0 18a9 9 0 0 0 0-18zM12 12L6 5.6M12 12l6-6.4', f: 'M12 9.5l2.2 5L12 13.4l-2.2 1.1z' }, orders: { d: 'M3 9v6h3l7 4V5L6 9zM16.5 9a4.5 4.5 0 0 1 0 6M19 6a9 9 0 0 1 0 12' }, play: { f: 'M7 4.5v15l12.5-7.5z' },
  go: { d: 'M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM14 14h6v6h-6z' }, screen: { d: `${FRAME}M9 22h6`, f: 'M5 14h4v3H5zM15 14h4v3h-4zM9.5 7h5v1.6h-5z' }, look: { d: EYE, f: dot(12, 12, 3) }, sound: { d: 'M15.5 8.5a5 5 0 0 1 0 7M18.5 5.5a9.2 9.2 0 0 1 0 13', f: 'M3 9v6h4l5.5 4.5v-15L7 9z' },
  tell: { d: 'M12 17.5V21M8.5 21h7M6 11.5a6 6 0 0 0 12 0', f: 'M12 3a3.2 3.2 0 0 0-3.2 3.2v5a3.2 3.2 0 0 0 6.4 0v-5A3.2 3.2 0 0 0 12 3z' }, arrange: { d: 'M12 3v18M3 12h18M9.5 5.5L12 3l2.5 2.5M9.5 18.5L12 21l2.5-2.5M5.5 9.5L3 12l2.5 2.5M18.5 9.5L21 12l-2.5 2.5' },
  '<': { d: 'M10 5.5L3.8 12l6.2 6.5M4.5 12H20' }, '|': { d: `${EYE}M4 20.5L20 3.5` },
  // orders
  follow: { f: `${man(17, 5, 1.15)}${man(8.5, 7.5, 0.85)}${man(3.6, 9.5, 0.65)}` }, hold: { d: 'M12 2.8l5.6 9.2L12 21.2 6.4 12zM6.4 12h11.2M2.5 7V3.5H6M21.5 7V3.5H18M2.5 17v3.5H6M21.5 17v3.5H18' }, gate: { d: 'M13 3h8v18h-8M2.5 12h12M10.5 7.5L15 12l-4.5 4.5' },
  spread: { d: 'M9.5 9.5L4 4M4 8V4h4M14.5 9.5L20 4M16 4h4v4M9.5 14.5L4 20M4 16v4h4M14.5 14.5L20 20M20 16v4h-4' }, lock: { d: 'M12 5.5a6.5 6.5 0 1 0 0 13a6.5 6.5 0 0 0 0-13zM12 2v5M12 17v5M2 12h5M17 12h5', f: dot(12, 12, 1.6) },
  // the battle
  again: { d: 'M19.5 12a7.5 7.5 0 1 1-2.4-5.5M17.6 2.5v4.4h-4.4' }, pause: { f: 'M6.5 4.5h4v15h-4zM13.5 4.5h4v15h-4z' }, resume: { f: 'M7 4.5v15l12.5-7.5z' }, leave: { d: 'M13.5 4H5v16h8.5M9.5 12H21M17 7.8l4.2 4.2-4.2 4.2' },
  'mode-hull': { d: 'M2.5 13.5l3-6 5-2h6l5 4-2 7.5-5.5 2.5H7zM2.5 13.5h18M10.5 5.5l1 8-2 6', f: dot(16, 10, 1.4) }, 'mode-duel': { d: 'M4 4l12.5 12.5M20 4L7.5 16.5M14 19l5-5M10 19l-5-5M17.5 17.5L20.5 20.5M6.5 17.5l-3 3' },
  'mode-tdm': { d: 'M12 3v18', f: `${man(6.6, 5, 0.95)}${man(6.6, 14, 0.85)}${man(17.4, 5, 0.95)}${man(17.4, 14, 0.85)}` }, 'mode-ctf': { d: 'M5.5 2.5v19', f: 'M5.5 3.5h13.5l-3.6 4.5 3.6 4.5H5.5z' },
  'mode-survival': { d: 'M12 2.8a8 8 0 0 0-5 14.2v3.7h10V17a8 8 0 0 0-5-14.2zM10.2 20.5v-2.6M13.8 20.5v-2.6', f: `${dot(8.9, 11, 1.8)}${dot(15.1, 11, 1.8)}M12 13.2l1.2 2.3h-2.4z` }, 'mode-command': { d: 'M12 3a9 9 0 1 0 0 18a9 9 0 0 0 0-18zM12 7.5a4.5 4.5 0 1 0 0 9a4.5 4.5 0 0 0 0-9z', f: dot(12, 12, 1.5) },
  'mode-army': { f: [4.2, 9.4, 14.6, 19.8].flatMap(x => [4.5, 9.5, 14.5, 19.5].map(y => dot(x, y, 1.5))).join('') },
  // the other screens
  'to-settings': { d: 'M4 6.5h9M17.5 6.5H20M4 12h2.5M11 12h9M4 17.5h9M17.5 17.5H20', f: `${dot(15.2, 6.5, 2.3)}${dot(8.8, 12, 2.3)}${dot(15.2, 17.5, 2.3)}` }, 'to-help': { d: 'M8.2 8.6a3.9 3.9 0 1 1 5.6 3.6c-1.3.7-1.8 1.4-1.8 3', f: dot(12, 19, 1.5) }, 'to-modes': { d: 'M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4z', f: 'M14 14h6v6h-6z' },
  'to-mp': { d: 'M12 3a9 9 0 1 0 0 18a9 9 0 0 0 0-18zM3 12h18M12 3c-5 5-5 13 0 18M12 3c5 5 5 13 0 18' }, 'to-dress': { d: 'M8.5 3.5L3 6.5l1.8 4.6 2.7-1V20.5h9V10.1l2.7 1L21 6.5l-5.5-3a3.6 3.6 0 0 1-7 0z' }, 'to-first': { d: 'M3 13.5L21 4l-5.5 16.5-4-6.8zM11.5 13.7L21 4' },
  'to-train': { d: 'M12 4L2 9l10 5 10-5zM6 11.2v5.3c3.3 3 8.7 3 12 0v-5.3' }, 'to-practice': { d: 'M12 3a9 9 0 1 0 0 18a9 9 0 0 0 0-18zM12 12l8-8', f: dot(12, 12, 2) }, 'to-news': { f: 'M12 2.5l2.6 6.3 6.9.6-5.2 4.5 1.6 6.7L12 17l-5.9 3.6 1.6-6.7-5.2-4.5 6.9-.6z' },
  // the screen's panels
  all: { d: FRAME, f: 'M5 7h3v3H5zM10 7h4v2h-4zM16 7h3v3h-3zM5 14h3v3H5zM10 15h4v2h-4zM16 14h3v3h-3z' }, left: { d: 'M5 6.5l1.6 1.6L9.4 5M5 13l1.6 1.6 2.8-3.1M12.5 7H20M12.5 13.5H20M5.5 19.5H20' }, compass: { d: 'M2.5 9h19M5 9v4M8.5 9v2.5M12 9v5M15.5 9v2.5M19 9v4', f: 'M12 16l2.4 4.5H9.6z' },
  gatehud: { d: 'M3 6h18v12H3zM12 6v12M6.5 9.5L8 9v6M16 9.5h2.4V12H16v3h2.4' }, mapbox: { d: 'M12 3a9 9 0 1 0 0 18a9 9 0 0 0 0-18zM12 12L6 5.6M12 12l6-6.4', f: 'M12 9.5l2.2 5L12 13.4l-2.2 1.1z' }, killfeed: { d: 'M4 4l5 5M20 4l-5 5M4 20l5-5M20 20l-5-5' }, suit: { d: 'M8.5 8.5h7l1.5 6h-2v6.5H9v-6.5H7z', f: dot(12, 4.8, 2.5) },
  rounds: { d: 'M7 21V9.5C7 6 9 3 9 3s2 3 2 6.5V21zM14 21V9.5C14 6 16 3 16 3s2 3 2 6.5V21zM7 17h4M14 17h4' }, wstrip: { d: 'M2.5 7h15l1-1.5h3V10H17l-1 1.5h-3.5L11 17H7l1.2-5.5H2.5z' }, feed: { d: 'M3.5 4.5h17v11H12l-4.5 4.5v-4.5h-4zM7 8.5h10M7 11.5h6' }, preview: { d: 'M12 4a8 8 0 1 0 0 16a8 8 0 0 0 0-16zM12 8.5a3.5 3.5 0 1 0 0 7a3.5 3.5 0 0 0 0-7z' },
  // the look and the sound
  comic: { d: 'M12 2.5l2.3 4.6 4.6-2.2-1.3 4.9 4.4 2.4-4.5 2.2 1.2 5-4.8-1.9L12 21.8l-2.2-4.3-4.8 1.9 1.3-5L2 12.2l4.4-2.4-1.3-4.9 4.6 2.2z', f: dot(12, 12, 2.2) }, motion: { d: 'M2.5 8h8M4.5 12H13M2.5 16h8M13.5 5.5L20.5 12l-7 6.5' }, hints: { d: 'M9 17.5h6M10 21h4M12 3a6.5 6.5 0 0 0-3.8 11.8c.6.5.8 1.2.8 2.7h6c0-1.5.2-2.2.8-2.7A6.5 6.5 0 0 0 12 3z' },
  mapTurn: { d: 'M19.8 9A8.4 8.4 0 0 0 5 7.5M4.2 15A8.4 8.4 0 0 0 19 16.5M5 3.5v4h4M19 20.5v-4h-4', f: 'M12 8l2.6 7L12 13.6 9.4 15z' }, quality: { d: 'M7 3.5h10l4.5 6L12 21 2.5 9.5zM2.5 9.5h19M8.5 9.5L12 21l3.5-11.5L12 3.5z' }, fov: { d: 'M12 20L2.5 6.5M12 20l9.5-13.5M4.5 5.5a15 15 0 0 1 15 0', f: dot(12, 20, 1.6) },
  sens: { d: 'M12 3a5.5 5.5 0 0 0-5.5 5.5v7a5.5 5.5 0 0 0 11 0v-7A5.5 5.5 0 0 0 12 3zM12 3v7M6.5 10h11' }, musicOn: { d: 'M9 17.5V5l11-2v12.5', f: `${dot(6.3, 17.5, 2.8)}${dot(17.3, 15.5, 2.8)}` }, music: { d: 'M8 17V7.5l7-1.5v9M18.5 8a6 6 0 0 1 0 8', f: `${dot(5.9, 17, 2.3)}${dot(12.9, 15, 2.3)}` }, sfx: { d: 'M15.5 8.5a5 5 0 0 1 0 7M18.5 5.5a9.2 9.2 0 0 1 0 13', f: 'M3 9v6h4l5.5 4.5v-15L7 9z' },
  // what the watch itself says
  yes: { d: 'M4.5 12.5l5 5 10-11' }, no: { d: 'M6 6l12 12M18 6L6 18' }, broken: { d: 'M12 3L2.5 20h19zM12 9.5v5', f: dot(12, 17.3, 1.1) }, unfair: { d: 'M12 4v16M7 20h10M4 7.5L20 5M4 7.5L1.8 14h4.5zM20 5l-2.2 6.5h4.5z' }, idea: { d: 'M9 17.5h6M10 21h4M12 3a6.5 6.5 0 0 0-3.8 11.8c.6.5.8 1.2.8 2.7h6c0-1.5.2-2.2.8-2.7A6.5 6.5 0 0 0 12 3z' }, love: { f: 'M12 20.5S3 15 3 8.8A4.8 4.8 0 0 1 12 6.500a4.800 4.800 0 0 1 9 2.300C21 15 12 20.500 12 20.500z' },
};
ICONS.note = ICONS.tell; ICONS.on = ICONS.tell; ICONS.ok = ICONS['<'];
// a colour an app: what belongs to it wears it, on the ring, in the middle and while you talk
export const HUE = { map: '#9fe3ff', orders: '#5fb4ff', play: '#ff9a4d', go: '#d9e4ea', screen: '#5fe0c0', look: '#d79bff', sound: '#ffd45c', tell: '#ff6b5e', arrange: '#9fb0ba' };
export const iconOf = (id, app) => ICONS[id] || ICONS[app] || ICONS.go;
