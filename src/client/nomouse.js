// Playing without a mouse: what main.js asks that needs no page. How a held look key steers a blade, and how far the aim help reaches. node --test runs it (test/nomouse.test.mjs).
import { LOOK } from './keylook.js';
import { FLICK } from './swingdir.js';

/* With the guard up the look also turns the blade (swingdir.js guardFlick). A key is all or nothing, so the way it goes says little and how long says all: a tap or a short press only follows him,
   and one held till it is at full speed turns the blade. What the look must have gone in the flick's time for that, in the look's own counts (rad: radians a count) */
export const keyGuard = (across, rad) => 0.8 * LOOK.upDown * across * Math.PI / 180 / rad * FLICK.ms / 1000;

/* The aim help for the look keys: up and down is the slow part with keys, so it reaches far that way and hardly to the sides (degrees; body: half a chest's width in metres, which is wider the nearer he is).
   aim, up: unit vectors, where he aims and the top of his view; to: from his eye to the chest, d metres; zoom: what a scope leaves of it. 1 dead on, 0 or less out of reach */
export const HELP = { side: 1.5, up: 15, body: 0.25 };
export function helpReach(aim, up, to, d, zoom = 1) {
  const [ax, ay, az] = aim, k = ax * up[0] + ay * up[1] + az * up[2], ux = up[0] - ax * k, uy = up[1] - ay * k, uz = up[2] - az * k, n = Math.hypot(ux, uy, uz), f = ax * to[0] + ay * to[1] + az * to[2]; if (n < 1e-6 || f <= 0) return 0;
  const y = (ux * to[0] + uy * to[1] + uz * to[2]) / n, x = ((ay * uz - az * uy) * to[0] + (az * ux - ax * uz) * to[1] + (ax * uy - ay * ux) * to[2]) / n, deg = 180 / Math.PI;
  return 1 - Math.hypot(Math.atan2(x, f) * deg / (HELP.side * zoom + Math.atan(HELP.body / d) * deg), Math.atan2(y, Math.hypot(f, x)) * deg / (HELP.up * zoom));
}

/* The menus by keys: the way a key walks, [right, down], or null. The arrows, for everybody; and, played without a mouse, the keys he looks and moves with (act: what the key does, null with a mouse) */
export const MENU_ARROWS = { ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0] };
const WALKS = { lookU: 'ArrowUp', forward: 'ArrowUp', lookD: 'ArrowDown', back: 'ArrowDown', lookL: 'ArrowLeft', left: 'ArrowLeft', lookR: 'ArrowRight', right: 'ArrowRight' };
export const arrowOf = (code, act = null) => MENU_ARROWS[code] || MENU_ARROWS[WALKS[act]] || null;
