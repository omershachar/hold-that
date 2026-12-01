// The world currently being stepped. Every public sim entry point binds its world first, so the
// internals can read W.* instead of threading a parameter through every helper. Single-threaded,
// so a server can host many rooms by stepping them one after another.
import { setRoomSize, dcos, dlog } from './constants.js';

export let W = null;
export function bind(w) { W = w; setRoomSize(w.map); return w; }

// all randomness inside the sim comes from the world's seeded stream (never Math.random), so a
// world replays bit-for-bit from its seed plus its command log
export const rand = (a = 1, b) => b === undefined ? W.rng() * a : a + W.rng() * (b - a);
export const gauss = () => { let u = 0, v = 0; while (!u) u = W.rng(); while (!v) v = W.rng(); return Math.sqrt(-2 * dlog(u)) * dcos(2 * Math.PI * v); };

// presentation events (shots, freezes, pushes, log lines). The client turns them into sound,
// particles and HUD; the room server sends them with each snapshot. Positions are copied, never shared.
export function emit(type, data) { W.events.push({ type, t: W.time, ...data }); }
// side: only that side's players see it (null: everyone). pilot: only that one player sees it
export function log(text, cls = '', side = null, pilot = null) { emit('log', { text, cls, side, pilot }); }
