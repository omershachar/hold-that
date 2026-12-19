// The moving hints of the sandbox, no DOM at load: for each switch (and for the keys whose picture says too little: roll, upright, the map's reach) a tiny drawing in a 72 by 44 box that plays what changes, about two seconds,
// looping. No sentence is in one. Each is the SVG text of its own, built from the same pictures the keys wear (sbxicons.js art) and animated with the drawing's own animate tags, so a hint needs no clock and no style sheet;
// a player who asked for less motion gets the last frame still (still: true). A hint is shown by sbxui.js under a switch the pointer is on, and for a moment after the switch is turned on.
import { art } from './sbxicons.js';

export const HINT_SECONDS = 2;
const dur = `${HINT_SECONDS}s`;
// a picture placed at x, y in the hint's box, k times its own size, in colour c; `anim` is the animate tags that move it (in the hint's units)
const at = (id, x, y, k, anim = '', c = '#e8eef2') => `<g color="${c}">${anim ? `<g>${anim}` : ''}<g transform="translate(${x} ${y}) scale(${k})">${art(id, 1.8 / k)}</g>${anim ? '</g>' : ''}</g>`;
const tag = (name, attr, values, keyTimes, extra = '') => `<${name} attributeName="${attr}" ${name === 'animateTransform' ? `type="${extra}"` : ''} values="${values}" keyTimes="${keyTimes}" dur="${dur}" repeatCount="indefinite" calcMode="linear"/>`;
const move = (values, keyTimes) => tag('animateTransform', 'transform', values, keyTimes, 'translate');
const fade = (values, keyTimes) => tag('animate', 'opacity', values, keyTimes);
const GREEN = '#7fd98f', WHITE = '#e8eef2', GOLD = '#ffd45c', BLUE = '#8fd3ff';
const line = (d, c = WHITE, w = 1.6, anim = '') => `<path d="${d}" fill="none" stroke="${c}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round">${anim}</path>`;
// a mouse seen from above, with one button lit while `on` (times as keyTimes of the loop): left, middle (the wheel) or right
const mouse = (x, y, button, on) => { const b = { left: 'M0 9a7 7 0 0 1 7-7v8H0z', middle: 'M5.500 2.500h3v6h-3z', right: 'M14 9a7 7 0 0 0-7-7v8h7z' }[button];
  return `<g transform="translate(${x} ${y})"><rect x="0" y="0" width="14" height="22" rx="7" fill="none" stroke="${WHITE}" stroke-width="1.4" opacity=".8"/>`
    + `<path d="${b}" fill="${GREEN}" opacity="0">${fade(on.map(([, v]) => v).join(';'), on.map(([t]) => t).join(';'))}</path></g>`; };
const ring = (cx, cy, r0, r1, c, t0, t1) => `<circle cx="${cx}" cy="${cy}" r="${r0}" fill="none" stroke="${c}" stroke-width="1.5" opacity="0"><animate attributeName="r" values="${r0};${r0};${r1};${r1}" keyTimes="0;${t0};${t1};1" dur="${dur}" repeatCount="indefinite"/><animate attributeName="opacity" values="0;0;.9;0;0" keyTimes="0;${t0};${(t0 + t1) / 2};${t1};1" dur="${dur}" repeatCount="indefinite"/></circle>`;
const rot = (values, keyTimes, cx, cy) => `<animateTransform attributeName="transform" type="rotate" values="${values.map(v => `${v} ${cx} ${cy}`).join(';')}" keyTimes="${keyTimes}" dur="${dur}" repeatCount="indefinite"/>`;

export const HINTS = {
  // Shift grabs, and uses what is there: a hand goes to the crate, closes, and the crate gives
  grabuse: at('crate', 38, 8, 1.3, move('0 0;0 0;0 -4;0 -4;0 0', '0;.45;.6;.85;1')) + at('grab', 4, 10, 1.3, move('0 0;18 0;18 0;18 0;0 0', '0;.4;.6;.85;1'), GOLD) + at('tick', 46, 0, 0.9, fade('0;0;1;1;0', '0;.5;.6;.85;1'), GREEN),
  // hands as weapon 0: the weapon goes, the bare hands are what you hold
  hands: at('slot1', 24, 8, 1.4, move('0 0;0 0;0 8;0 8;0 0', '0;.25;.5;.9;1') + fade('1;1;0;0;1', '0;.25;.5;.9;1')) + at('stow', 24, 8, 1.4, fade('0;0;1;1;0', '0;.4;.6;.9;1'), GREEN),
  // free hands: the mouse button throws a rope from the hand
  ropes: at('stow', 6, 10, 1.3, '', WHITE) + at('lineR', 24, 2, 1.5, move('-6 10;0 0;0 0;-6 10', '0;.3;.8;1') + fade('0;1;1;0', '0;.3;.8;1'), GREEN) + mouse(52, 10, 'left', [[0, 0], [.15, 0], [.2, 1], [.5, 1], [.55, 0], [1, 0]]),
  // the wheel pressed: one rope, held while it is down, let go with it
  wheel: at('lineR', 14, 2, 1.7, move('0 12;0 0;0 0;0 12', '0;.25;.7;.8') + fade('0;1;1;0;0', '0;.25;.7;.8;1'), GREEN) + mouse(46, 10, 'middle', [[0, 0], [.15, 0], [.2, 1], [.7, 1], [.75, 0], [1, 0]]),
  // mines on one key: a tap lays one, a hold sets them off
  mines: `<rect x="6" y="14" width="16" height="16" rx="4" fill="none" stroke="${WHITE}" stroke-width="1.4" opacity=".8"><animate attributeName="y" values="14;16;14;14;16;16;14;14" keyTimes="0;.08;.16;.4;.46;.78;.84;1" dur="${dur}" repeatCount="indefinite"/></rect>`
    + `<circle cx="14" cy="22" r="11" fill="none" stroke="${GREEN}" stroke-width="2" stroke-dasharray="69" opacity="0" transform="rotate(-90 14 22)"><animate attributeName="stroke-dashoffset" values="69;69;0;0" keyTimes="0;.4;.78;1" dur="${dur}" repeatCount="indefinite"/><animate attributeName="opacity" values="0;0;1;1;0;0" keyTimes="0;.4;.41;.78;.8;1" dur="${dur}" repeatCount="indefinite"/></circle>`
    + line('M32 38h38', WHITE, 1.4) + at('lay', 44, 12, 1.1, move('0 -12;0 -12;0 0;0 0', '0;.05;.2;1') + fade('0;1;1;1;0;0', '0;.05;.2;.78;.8;1'), GOLD) + at('detonate', 42, 8, 1.5, fade('0;0;1;0;0', '0;.78;.86;.99;1'), '#ff7a59'),
  // the brace: the other hand comes to the weapon and the shaking spread closes
  brace: at('slot1', 22, 6, 1.5) + `<circle cx="36" cy="18" r="16" fill="none" stroke="${GREEN}" stroke-width="1.5" opacity=".9"><animate attributeName="r" values="17;17;6;6;17" keyTimes="0;.15;.65;.9;1" dur="${dur}" repeatCount="indefinite"/></circle>` + at('grab', 40, 8, 1.1, move('14 14;14 14;0 6;0 6;14 14', '0;.15;.55;.9;1') + fade('0;0;1;1;0', '0;.15;.5;.9;1'), GOLD),
  // the floor: the body drops from the middle of the room onto a line and stays there
  floor: line('M10 38h52', WHITE, 1.6) + at('dummy', 28, 4, 1.6, move('0 -22;0 -22;0 0;0 0;0 -22', '0;.1;.4;.85;1'), GREEN) + at('floor', 4, 6, 0.9, fade('0;0;1;1;0', '0;.35;.45;.85;1'), GOLD),
  // the crouch: a body stands, goes low while the key is down, and stands again
  crouch: line('M10 38h52', WHITE, 1.6) + at('dummy', 18, 4, 1.6, `<animateTransform attributeName="transform" type="translate" values="0 0;0 0;0 9;0 9;0 0" keyTimes="0;.2;.4;.75;1" dur="${dur}" repeatCount="indefinite"/>`, GREEN) + at('tuck', 44, 8, 1.4, fade('.35;.35;1;1;.35', '0;.2;.4;.75;1'), GOLD),
  // the ice: the tuck key goes down and the knees come up, the ice takes them, the key comes up and the knees stay
  ice: `<rect x="6" y="14" width="16" height="16" rx="4" fill="none" stroke="${WHITE}" stroke-width="1.4" opacity=".8"><animate attributeName="y" values="14;16;16;14;14" keyTimes="0;.1;.5;.6;1" dur="${dur}" repeatCount="indefinite"/></rect>`
    + line('M32 38h38', WHITE, 1.4) + at('dummy', 36, 6, 1.5, move('0 0;0 0;0 -3;0 -3;0 -3', '0;.3;.45;.9;1'), GREEN) + at('ice', 52, 2, 1.1, fade('0;0;1;1;1', '0;.4;.5;.9;1'), BLUE),
  // the hologram: a shape stands up from its plate and is scanned
  holo: line('M16 38h40', WHITE, 1.6) + at('holo', 24, 6, 1.5, `<animateTransform attributeName="transform" type="translate" values="0 8;0 0;0 0;0 8" keyTimes="0;.4;.85;1" dur="${dur}" repeatCount="indefinite"/>` + fade('0;1;1;0', '0;.4;.85;1'), BLUE) + line('M20 36h32', BLUE, 1.4, `<animateTransform attributeName="transform" type="translate" values="0 0;0 -26;0 0" keyTimes="0;.5;1" dur="${dur}" repeatCount="indefinite"/><animate attributeName="opacity" values=".9;.3;.9" dur="${dur}" repeatCount="indefinite"/>`),
  // Use with nothing to use: you turn upright instead
  uprightuse: `<rect x="6" y="14" width="16" height="16" rx="4" fill="none" stroke="${WHITE}" stroke-width="1.4" opacity=".8"><animate attributeName="y" values="14;14;16;14;14" keyTimes="0;.3;.38;.46;1" dur="${dur}" repeatCount="indefinite"/></rect>` + at('use', 9, 17, 0.4, '', GOLD)
    + line('M32 38h38', WHITE, 1.4) + at('dummy', 36, 6, 1.5, rot([80, 80, 0, 0], '0;.4;.75;1', 54, 24), GREEN),
  // Caps speaks: the key goes down and the voice goes out
  capstalk: `<rect x="4" y="16" width="28" height="14" rx="4" fill="none" stroke="${WHITE}" stroke-width="1.4" opacity=".8"><animate attributeName="y" values="16;18;18;16;16" keyTimes="0;.1;.7;.8;1" dur="${dur}" repeatCount="indefinite"/></rect>` + at('talk', 36, 8, 1.3, fade('.4;1;1;.4;.4', '0;.1;.7;.8;1'), GREEN) + ring(48, 20, 8, 16, GREEN, 0.15, 0.6) + ring(48, 20, 8, 16, GREEN, 0.4, 0.9),
  // the keys that say too little: roll turns the view round its axis
  rollL: line('M6 22h60', WHITE, 1.6, rot([0, 0, -28, -28, 0], '0;.15;.6;.85;1', 36, 22)) + at('rollL', 27, 4, 0.8, '', GOLD),
  rollR: line('M6 22h60', WHITE, 1.6, rot([0, 0, 28, 28, 0], '0;.15;.6;.85;1', 36, 22)) + at('rollR', 27, 4, 0.8, '', GOLD),
  // upright: the tilted body comes round to its feet on the floor
  setdown: line('M10 38h52', WHITE, 1.6) + at('dummy', 24, 6, 1.5, rot([80, 80, 0, 0], '0;.2;.65;1', 42, 24), GREEN),
  // the map's reach: the circle round you grows
  mapRange: at('map', 24, 2, 1.1, '', WHITE) + ring(36, 22, 4, 20, GOLD, 0.1, 0.7) + ring(36, 22, 4, 20, GOLD, 0.4, 0.95),
};
// the actions whose key shows its hint when pressed, in place of its word
export const KEY_HINTS = { rollL: 'rollL', rollR: 'rollR', setdown: 'setdown', mapRange: 'mapRange' };
// the hint's SVG: 144 by 88 on a dark card; still: the loop is left out (a player who asked for less motion)
export const hintSvg = (id, still = false) => { const h = HINTS[id]; if (!h) return ''; const body = still ? h.replace(/<animate[A-Za-z]*\b[^>]*\/>/g, '') : h;
  return `<svg viewBox="0 0 72 44" width="144" height="88" aria-hidden="true" class="hint-art">${body}</svg>`; };
