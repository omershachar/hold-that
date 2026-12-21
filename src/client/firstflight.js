// The first flight: what a brand-new player's first Play starts instead of a battle. Five steps of the Launch Room, about a minute, and then
// the drill begins by itself. No DOM and no renderer here (test/firstflight.test.mjs); main.js runs the steps with the tutorial's own checks.

// the steps, by the tutorial's ids, in order. `balls` asks for FIRST_BALLS lit or FIRST_SHOTS fired, not the full tutorial's five lit
export const FIRST_STEPS = ['look', 'push', 'catch', 'balls', 'gate'], FIRST_BALLS = 1, FIRST_SHOTS = 5;
// how long "You are ready." stands before the drill starts, and the intro card of the first flight (shorter than a battle's)
export const FIRST_READY = 1.5, FIRST_INTRO = 0.8;
// whether this player has flown before, from what the weightless game has stored: the flag itself (set by finishing or skipping the first flight),
// or what only its own battles leave behind: a drill's standing, an arena's, a drill unlocked. Nothing of the giants' game counts (its bests, or a
// lesson, which is learned in either game): somebody who has only hunted giants has never flown, and Play still starts with the first flight
export function hasFlown(st = {}) {
  const any = o => !!o && typeof o === 'object' && Object.keys(o).length > 0;
  return st.flown === true || any(st.standings) || any(st.arenaStandings) || (Number.isFinite(st.unlocked) && st.unlocked > 1);
}
// how close to the far gate's middle ends the first flight's last step: a clumsy flight that reaches its mouth has made it (m)
export const FIRST_GATE_R = 12;
// the first battle a new player ever plays: how long the nearest enemy carries a mark (s)
export const FIRST_MARK = 15;
// the star the first flight marks: the nearest one in front of you (within about 45 degrees of where you face), else the nearest of all.
// main.js asks again as you fly and moves the mark only to a star much nearer than the marked one, so the mark is always one you can reach.
// stars: [{ c: {x,y,z} }], pos and fwd: {x,y,z}, fwd of length 1. Returns the star, or null with none
export function guideStar(stars, pos, fwd) {
  let best = null, bd = Infinity, any = null, ad = Infinity;
  for (const st of stars) { const dx = st.c.x - pos.x, dy = st.c.y - pos.y, dz = st.c.z - pos.z, d = Math.hypot(dx, dy, dz); if (d < 1e-6) continue;
    if (d < ad) { ad = d; any = st; } if ((dx * fwd.x + dy * fwd.y + dz * fwd.z) / d > 0.7 && d < bd) { bd = d; best = st; } }
  return best && bd <= ad * 2.5 ? best : any; // one ahead, unless something else is far nearer
}
// a side's colour as a word a new player can match to what is on screen, from its colour number (0xrrggbb)
export function colourWord(hex) {
  const r = (hex >> 16 & 255) / 255, g = (hex >> 8 & 255) / 255, b = (hex & 255) / 255, mx = Math.max(r, g, b), mn = Math.min(r, g, b), d = mx - mn;
  if (d < 0.12) return mx > 0.8 ? 'white' : mx < 0.25 ? 'black' : 'grey';
  const h = (mx === r ? ((g - b) / d + 6) % 6 : mx === g ? (b - r) / d + 2 : (r - g) / d + 4) * 60;
  return h < 20 || h >= 335 ? 'red' : h < 45 ? 'orange' : h < 70 ? 'yellow' : h < 165 ? 'green' : h < 200 ? 'teal' : h < 255 ? 'blue' : h < 290 ? 'purple' : 'pink';
}
// the text of a prompt's line without the markup round a key's name: a tag is a < with at least one character before the next >.
// It is only ever measured, never put into the page, so it is a scan rather than a sanitizer: no regex for a "<script" to survive
export function stripTags(html) {
  const s = String(html); let out = '', i = 0;
  while (i < s.length) { const lt = s.indexOf('<', i); if (lt < 0) { out += s.slice(i); break; } out += s.slice(i, lt);
    const gt = s.indexOf('>', lt + 1); if (gt > lt + 1) i = gt + 1; else { out += '<'; i = lt + 1; } }
  return out;
}
// the visible length of a prompt's line: its text without the markup, a named character (&middot;) counted as one
export function shownLength(html) {
  const s = stripTags(html); let n = 0;
  for (let i = 0; i < s.length; i++) { n++; if (s[i] !== '&') continue; let j = i + 1; while (j < s.length && s[j] >= 'a' && s[j] <= 'z') j++; if (j > i + 1 && s[j] === ';') i = j; }
  return n;
}
