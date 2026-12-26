// Combos: one press that does several things, the player's own. Made in Settings, Keys, Combos (combopage.js), kept with the phone's buttons (touchkeys.js, groups), and begun by a key, a controller's button or a button on the phone.
// Nothing here touches the page: test/combos.test.mjs runs it. A combo only presses what a player could press, one press of his for one run of it, and nothing in it repeats
import { cleanKeys, cleanMine, GROUPS_MAX } from './touchkeys.js'; import { KEYBOARDS, keyboardNow } from './keys.js';

// d: when a step begins, from the one before it: with it, or so long after it ended. h: how long it is held; the last, as long as the player holds the combo's own button
export const LATER = [0, 0.12, 0.5, 1, 2], HOLDS = [0.09, 0.5, 1, 0.09], WITH = 0, THEN = 1, MINE = 3;
export const delayOf = c => c.d ?? THEN, holdOf = c => c.h ?? 0;
// each step's time from the press: { at, end, mine }
export function planOf(list) { let at = 0, end = 0; return list.map((c, i) => { const d = delayOf(c); at = !i ? 0 : d === WITH ? at : end + LATER[d]; const mine = !c.o && holdOf(c) === MINE, e = at + (c.o ? 0 : HOLDS[holdOf(c)]); end = !i || d !== WITH ? e : Math.max(end, e); return { at, end: e, mine }; }); }
/* down(id), up(id, cancelled): a move pressed and let go; order(kind, who); able(id): whether that move can be made now (no id: whether any can). tick(dt) is the clock, called only while the battle goes on */
export function makeRunner({ down, up, order, able, canOrder }) {
  const runs = new Map();
  const end = (s, cancelled) => { if (s.on) { s.on = false; up(s.c.id, cancelled); } s.done = true; };
  const api = {
    get busy() { return runs.size > 0; }, runs: k => runs.has(k),
    start(g) { api.stop(g.k); if (!g.c.length) return; const plan = planOf(g.c); runs.set(g.k, { t: 0, held: true, steps: g.c.map((c, i) => ({ c, ...plan[i], on: false, done: false })) }); api.tick(0); },
    release(k) { const r = runs.get(k); if (r) r.held = false; },
    // one, or all of them: what is held is let go as if taken away, so no push and no throw comes of it
    stop(k) { for (const [q, r] of [...runs]) if (k === undefined || q === k) { for (const s of r.steps) end(s, true); runs.delete(q); } },
    tick(dt) { for (const [k, r] of [...runs]) { r.t += dt;
      for (const s of r.steps) { if (s.done) continue;
        if (s.on) { if (!able()) end(s, true); else if (r.t >= s.end && !(s.mine && r.held)) end(s, false); continue; } // (pressed in an earlier tick, so the rules have had a step to see it)
        if (r.t < s.at) continue; if (s.c.o) { if (canOrder()) order(s.c.o, s.c.who); s.done = true; } else if (able(s.c.id)) { s.on = true; s.end = Math.max(s.end, r.t + s.end - s.at); down(s.c.id); } else s.done = true; }
      if (r.steps.every(s => s.done)) runs.delete(k); } },
  }; return api; }
// the combo a press begins. on: [held first, ..., pressed last] or [pressed], and every one before the last has to be down; one asked for with more held goes before one asked for with fewer
export function begunBy(groups, dev, code, isHeld) { let best = null; for (const g of groups) { const on = g[dev]; if (!on || !on.length || !g.c.length || on.at(-1) !== code || !on.slice(0, -1).every(isHeld)) continue; if (!best || on.length > best[dev].length) best = g; } return best; }
// a press given to one combo is taken from any other that had it
export function bindTo(groups, k, dev, on) { for (const g of groups) if (g.k === k) { if (on) g[dev] = on; else delete g[dev]; } else if (on && g[dev] && g[dev].join() === on.join()) delete g[dev]; }
export const freeSlot = groups => { for (let k = 0; k < GROUPS_MAX; k++) if (!groups.some(g => g.k === k)) return k; return -1; };
// some to start from: a tap adds one, and it is the player's to change
export const READY = [
  { n: 'pull', i: 'tLineL', c: [{ id: 'tLineL', h: MINE }, { id: 'tLineR', d: WITH, h: MINE }] },
  { n: 'rush', i: 'gate', c: [{ o: 'gate', who: 'all' }, { id: 'tPush', d: WITH, h: 1 }] },
  { n: 'split', i: 'spread', c: [{ o: 'gate', who: 0 }, { o: 'gate', who: 1, d: WITH }, { o: 'hold', who: 2, d: WITH }, { o: 'hold', who: 3, d: WITH }, { o: 'follow', who: 4, d: WITH }] },
  { n: 'duck', i: 'tNade', c: [{ id: 'tNade' }, { id: 'tTuck' }] },
  // on the wall (wallwalk.js), where there is gravity. key: the keys it comes with, when nothing else of the player's has them
  // (Shift, Ctrl and C: a special, so that Shift and C are the regular moves' again. Ctrl is the browser's key and no move's, and may only be held for a combo: touchkeys.js)
  { n: 'wall', i: 'tGrab', c: [{ id: 'xWall', h: MINE }], key: ['ShiftLeft', 'ControlLeft', 'KeyC'] },
  // the wall as the floor (wallview.js): only on a wall
  { n: 'view', i: 'tScope', c: [{ id: 'xView', h: MINE }], key: ['ShiftLeft', 'KeyV'] },
];
// is it the keys a ready one comes with? They are turned over for the right hand when the left has the mouse (main.js chordOf); what is kept stays as it was
export const readyChord = key => READY.some(r => r.key && r.key.join() === key.join());
// the wall press was Shift and C for a day (2026-12-26): one kept so moves to the keys it comes with now, unless something else of the player's has them
export function wallMoved(groups) { const to = READY.find(r => r.n === 'wall').key; let n = 0; for (const g of groups) if (g.key && g.key.join() === 'ShiftLeft,KeyC' && g.c.length === 1 && g.c[0].id === 'xWall' && !groups.some(q => q.key && q.key.join() === to.join())) { g.key = [...to]; n++; } return n; }
/* a setup as a code, to carry to another device or give to a friend: the keys, the controller, the phone's buttons and the combos. Read back, every part goes through its own cleaner (the caller's, for keys and pad), so a code can hold nothing else */
const MARK = 'HT1.';
export const setupCode = s => MARK + btoa(unescape(encodeURIComponent(JSON.stringify(s)))).replace(/=+$/, '');
export function readSetup(text) { const t = String(text).replace(/\s+/g, ''); if (!t.startsWith(MARK) || t.length > 60000) return null; try { const v = JSON.parse(decodeURIComponent(escape(atob(t.slice(MARK.length))))); if (v && (keyboardNow(v.noMouse) !== v.noMouse || typeof v.noMouse === 'string' && Object.hasOwn(KEYBOARDS, v.noMouse) && !(v.kv >= 5))) { v.noMouse = keyboardNow(v.noMouse); v.keys = { ...KEYBOARDS[v.noMouse] }; v.kv = 5; } if (!v || typeof v !== 'object' || !['keys', 'pad', 'touch'].some(k => v[k] && typeof v[k] === 'object')) return null;
  return { keys: v.keys && typeof v.keys === 'object' ? Object.fromEntries(Object.entries(v.keys).filter(([, c]) => typeof c === 'string' && c !== 'Escape' && /^[A-Z][A-Za-z0-9]{1,19}$/.test(c))) : null, pad: v.pad && typeof v.pad === 'object' ? v.pad : null, touch: cleanKeys(v.touch), mine: cleanMine(v.mine), ...(Number.isInteger(v.kv) ? { kv: v.kv } : {}), ...(v.mouseLeft === 1 && !v.noMouse ? { mouseLeft: 1 } : {}), ...(typeof v.noMouse === 'string' && Object.hasOwn(KEYBOARDS, v.noMouse) ? { noMouse: v.noMouse, ...(Number.isFinite(v.turnSpeed) ? { turnSpeed: Math.min(300, Math.max(60, v.turnSpeed)) } : {}), ...([0, 1].includes(v.keyAim) ? { keyAim: v.keyAim } : {}) } : {}) }; } catch (e) { return null; } }
