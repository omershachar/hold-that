// The symbols on the phone's buttons (touchkeys.js), drawn as strokes in a box of 24. They go on a button as a mask, so a symbol takes the colour of the button's words and the words themselves stay untouched under it
const ARROW = 'M8 12h12M15 7l5 5-5 5';
export const ICONS = {
  tFire: '<circle cx="12" cy="12" r="6.5"/><path d="M12 2v6M12 16v6M2 12h6M16 12h6"/>', tPush: `<path d="M4 3v18"/><path d="${ARROW}"/>`,
  tGrab: '<path d="M7 12V6.5a1.5 1.5 0 0 1 3 0V11M10 11V4.5a1.5 1.5 0 0 1 3 0V11M13 11V5.5a1.5 1.5 0 0 1 3 0V12M16 12V8.5a1.5 1.5 0 0 1 3 0V14a7 7 0 0 1-7 7h-.5a6 6 0 0 1-5-2.7L3.8 14a1.5 1.5 0 0 1 2.4-1.8L7 13.5"/>',
  tBlade: '<path d="M20 4l-1 5-9 9-4-4 9-9zM4 14l6 6M7 17l-4 4"/>', tTuck: '<circle cx="15" cy="6" r="2.5"/><path d="M12 9c-5 0-8 3-8 6.5S7 21 11 21s6-2 6-5-2-4-5-4M17 14l3-3"/>', tKick: '<path d="M8 3v9l-4 5v4h16v-3l-8-3V3zM4 17h7"/>',
  tThrow: '<path d="M3 19C5 9 12 6 20 8M15 3l5 5-5 4"/>', tScope: '<circle cx="12" cy="12" r="9"/><path d="M12 3v7M12 14v7M3 12h7M14 12h7"/>', tOrders: '<path d="M6 22V3h13l-3.5 4.5L19 12H6"/>',
  tLineL: '<path d="M21 21c-7 0-3-8-9-9S9 5 4 4M4 10V4h6"/>', tLineR: '<path d="M3 21c7 0 3-8 9-9s3-7 8-8M20 10V4h-6"/>', tStow: '<path d="M7 21V10L3.500 4M7 10l3-6M17 21V10l3.500-6M17 10l-3-6"/>', tUse: '<circle cx="12" cy="12" r="9"/><path d="M12 8v8M8 12h8"/>',
  tReload: '<path d="M20 9A8.500 8.500 0 1 0 20.500 14M20.500 3.500V9H15"/>', tNade: '<circle cx="11" cy="15" r="6.500"/><path d="M9 8.500V5h5v3.500M14 5h3l3 4"/>', tAll: '<path d="M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM14 14h6v6h-6z"/>',
  xGun: '<path d="M3 7h17v5h-8l-1 3H8l-1.500 5H3.500L5 12H3zM20 7v3"/>', xPistol: '<path d="M5 6h15v5h-9l-1 3H8l-1.500 6H3L5 11zM11 11v3h3v-3"/>', xRifle: '<path d="M2 11h20M9 11V8h6v3M7 11l-1 5H3l1-5M13 11l-1.500 5"/>', xLast: '<path d="M4 9h13l-4-4M20 15H7l4 4"/>',
  // the orders, and what a group may wear
  follow: '<circle cx="8" cy="7" r="3"/><path d="M2.500 20c0-5 2-7.500 5.500-7.500M13 16h8M17.500 12l4 4-4 4"/>', hold: '<path d="M12 2l8 10-8 10-8-10zM4 12h16M12 2v20"/>', gate: '<path d="M14 3h6v18h-6M3 12h12M10.500 7.500L15 12l-4.500 4.500"/>',
  spread: '<path d="M9 9L3 3M3 8V3h5M15 9l6-6M16 3h5v5M9 15l-6 6M3 16v5h5M15 15l6 6M21 16v5h-5"/>', lock: '<path d="M5 11h14v10H5zM8 11V7.500a4 4 0 0 1 8 0V11"/>',
  star: '<path d="M12 2.500l2.900 6.200 6.600.8-4.900 4.600 1.300 6.700L12 17.500l-5.900 3.300 1.300-6.700L2.500 9.500l6.600-.8z"/>', shield: '<path d="M12 2.500l8 3V12c0 5-3.500 8-8 9.500C7.500 20 4 17 4 12V5.500z"/>', bolt: '<path d="M13 2L5 13.500h6L10 22l9-12h-6.500z"/>', heart: '<path d="M12 20.500C5 15.500 3 12 3 8.500a4.500 4.500 0 0 1 9-1 4.500 4.500 0 0 1 9 1c0 3.500-2 7-9 12z"/>',
  // a console's faces
  pA: '<path d="M5 20L12 4l7 16M7.500 14.500h9"/>', pB: '<path d="M7 4v16h6.500a4.300 4.300 0 0 0 0-8.500H7M7 4h5.500a3.700 3.700 0 0 1 0 7.500"/>', pX: '<path d="M6 4l12 16M18 4L6 20"/>', pY: '<path d="M5 4l7 9 7-9M12 13v7"/>',
  pCross: '<path d="M5 5l14 14M19 5L5 19"/>', pCircle: '<circle cx="12" cy="12" r="8"/>', pSquare: '<path d="M5 5h14v14H5z"/>', pTri: '<path d="M12 4l9 15.500H3z"/>',
  // the editor's own
  size: '<path d="M4 14v6h6M20 10V4h-6M4 20l7-7M20 4l-7 7"/>', shape: '<circle cx="8.500" cy="8.500" r="5.500"/><path d="M11 11h10v10H11z"/>', colour: '<path d="M12 2.500c4 5 6.500 8 6.500 11.500a6.500 6.500 0 0 1-13 0C5.500 10.500 8 7.500 12 2.500z"/>', clear: '<circle cx="12" cy="12" r="9"/><path d="M12 3v18M12 8h7.500M12 12h9M12 16h7.500"/>', symbol: '<path d="M4 20L10 5l6 15M6 15h8M19 4v6M16 7h6"/>',
  bin: '<path d="M4 7h16M9 7V4h6v3M6 7l1 14h10l1-14M10 11v6M14 11v6"/>', back: '<path d="M15 4l-8 8 8 8"/>', all: '<circle cx="6" cy="6" r="3"/><circle cx="18" cy="6" r="3"/><circle cx="6" cy="18" r="3"/><circle cx="18" cy="18" r="3"/>', groups: '<path d="M3 7h7l2 2h9v11H3z"/>', try: '<path d="M7 4l13 8-13 8z"/>',
  undo: '<path d="M4 9h10a6 6 0 0 1 0 12H8M8.500 4.500L4 9l4.500 4.500"/>', reset: '<path d="M4 9a8.500 8.500 0 1 1-.500 5M3.500 3.500V9H9"/>', swap: '<path d="M3 8h17M16 4l4 4-4 4M21 16H4M8 12l-4 4 4 4"/>', bar: '<path d="M8 4v16M4 8l4-4 4 4M16 20V4M12 16l4 4 4-4"/>',
};
export const GROUP_ICONS = ['star', 'shield', 'bolt', 'heart', 'gate', 'hold', 'follow', 'spread', 'lock', 'tFire', 'tBlade', 'tNade', 'tLineL', 'tPush', 'tTuck', 'tGrab'];
// every symbol a button can take
export const BUTTON_ICONS = Object.keys(ICONS).filter(k => !['size', 'shape', 'colour', 'clear', 'symbol', 'undo', 'reset', 'swap', 'bar', 'bin', 'back', 'all', 'groups', 'try'].includes(k));
// a combo's step, by the symbol it wears
const SAME = { xKnife: 'tBlade', xNades: 'tNade', xScope: 'tScope', xWall: 'tGrab', xView: 'tScope' }; export const stepIcon = c => c.o || SAME[c.id] || c.id;
export const iconSvg = k => ICONS[k] ? `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.900" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICONS[k]}</svg>` : '';
export const iconMask = k => ICONS[k] ? `url("data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="#000" stroke-width="1.900" stroke-linecap="round" stroke-linejoin="round">${ICONS[k]}</svg>`)}")` : 'none';
