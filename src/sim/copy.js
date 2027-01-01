// One world made the same as another, in place and quickly: for a page that keeps two of them, one stepped only by what is certain and one ahead of it (src/client/ahead.js). keep.js does the same through a text, which takes fifty times as long and is for a page on another computer.
// Both are made from the same config, and twins() says once which object of the one is which of the other: a soldier, a box, an army stay the same objects for good, so whoever points at one still does. What both hold already, the very same object, is a table of the rules' own: it is never written to.
// The boxes of a room are thousands and hardly ever change: they are looked at, not walked, and one that did change is filed again in the grid (grid.js).
import * as THREE from 'three';
import { mulberry } from './constants.js';
import { tableName } from './tables.js';
import { gridOfList, changeBox, appendBox } from './grid.js';

const V = THREE.Vector3, Q = THREE.Quaternion, BOX = ['part', 'minor', 'seat', 'put'], NONE = new Set(), FOR_GOOD = Infinity;
const isRoom = v => Array.isArray(v.stars) && Array.isArray(v.soldiers); // (a world, and one inside it: a hall)
const isObject = v => v !== null && typeof v === 'object';
const kind = v => v instanceof V ? 2 : v instanceof Q ? 3 : Array.isArray(v) ? 1 : ArrayBuffer.isView(v) ? 4 : v instanceof Map ? 5 : v instanceof Set ? 6 : 7;
const rooms = (a, b, f) => { const was = new Set(); while (a && b && isRoom(a) && isRoom(b) && !was.has(a)) { was.add(a); f(a, b); a = a.inner; b = b.inner; } };

// which object of `from` is which of `to`: both just made by the same config, or read from the same text
export function twins(from, to) {
  const of = new Map(), all = [[from, to]];
  while (all.length) { const [a, b] = all.pop(); if (of.has(a)) continue; if (a === b) { of.set(a, { b, at: FOR_GOOD }); for (const k of a instanceof Map ? [...a.keys(), ...a.values()] : a instanceof Set ? a : ArrayBuffer.isView(a) ? [] : Object.values(a)) if (isObject(k)) all.push([k, k]); continue; }
    const k = kind(a); if (!isObject(b) || kind(b) !== k || k === 4 && b.length !== a.length) continue; of.set(a, { b, at: 0 });
    if (k === 1 || k === 7) for (const n of Object.keys(a)) { if (isObject(a[n]) && Object.hasOwn(b, n)) all.push([a[n], b[n]]); } else if (k === 5) for (const [n, v] of a) if (isObject(v) && !isObject(n) && b.has(n)) all.push([v, b.get(n)]); }
  return { of, turn: 0, boxes: new Map() };
}

// own: the names of what the page itself keeps on a soldier (his picture's), left as they are
export function copyWorld(from, to, T, own = NONE) {
  const of = T.of, turn = ++T.turn, todo = [];
  const get = (a, old) => {
    if (typeof a === 'function') { if (!a.dice) return typeof old === 'function' ? old : undefined; const f = typeof old === 'function' && old.dice ? old : mulberry(0); f.dice(a.dice()); return f; }
    let e = of.get(a); if (e !== undefined && e.at >= turn) return e.b; if (e === undefined && tableName(a) !== undefined) { of.set(a, { b: a, at: FOR_GOOD }); return a; } const k = kind(a);
    if (e === undefined || k === 4 && e.b.length !== a.length) of.set(a, e = { b: k === 2 ? new V() : k === 3 ? new Q() : k === 1 ? [] : k === 4 ? new a.constructor(a.length) : k === 5 ? new Map() : k === 6 ? new Set() : Object.create(Object.getPrototypeOf(a)), at: 0 });
    e.at = turn; const b = e.b; if (k === 2) { b.x = a.x; b.y = a.y; b.z = a.z; } else if (k === 3) b.set(a._x, a._y, a._z, a._w); else if (k === 4) b.set(a); else todo.push(k, a, b); return b;
  };
  // a room's boxes first, so that whoever names one finds it
  rooms(from, to, (a, b) => { const S = a.stars; let L = b.stars; if (L.length > S.length) L = b.stars = L.slice(0, S.length); gridOfList(L); let n = T.boxes.get(S) || 0;
    for (let i = 0; i < S.length; i++) { const s = S[i], sc = s.c, sh = s.h; let t = L[i];
      if (t === undefined) { t = { ...s, c: sc.clone(), h: sh.clone(), min: s.min.clone(), max: s.max.clone() }; L.push(t); appendBox(L, t); of.set(s, { b: t, at: FOR_GOOD }); continue; }
      const c = t.c, h = t.h; if (c.y !== sc.y || c.x !== sc.x || c.z !== sc.z || h.x !== sh.x || h.y !== sh.y || h.z !== sh.z) changeBox(L, t, sc.x, sc.y, sc.z, sh.x, sh.y, sh.z);
      if (t.part !== s.part || t.seat !== s.seat || t.put !== s.put || t.minor !== s.minor) for (const k of BOX) if (Object.hasOwn(s, k)) t[k] = s[k]; else delete t[k];
      if (i >= n) of.set(s, { b: t, at: FOR_GOOD }); }
    T.boxes.set(S, S.length); of.set(S, { b: L, at: FOR_GOOD }); });
  get(from);
  while (todo.length) { const b = todo.pop(), a = todo.pop(), k = todo.pop();
    if (k === 7) {
      const bare = Object.getPrototypeOf(a) === Object.prototype; let more = 0; // (a soldier has near two hundred names: each is asked for no more than it must be)
      for (const n in a) { if (!bare && !Object.hasOwn(a, n)) continue; more--; const v = a[n]; b[n] = typeof v === 'object' && v !== null ? get(v) : typeof v === 'function' ? get(v, b[n]) : v; }
      for (const n in b) more++;
      if (more !== 0) for (const n in b) if (!Object.hasOwn(a, n) && Object.hasOwn(b, n) && !own.has(n)) delete b[n];
    } else if (k === 1) { const n = a.length; if (b.length > n) b.length = n; for (let i = 0; i < n; i++) { const v = a[i]; b[i] = typeof v === 'object' && v !== null ? get(v) : typeof v === 'function' ? get(v, b[i]) : v; } if (a === from.cover) { of.get(a).at = FOR_GOOD; continue; } /* (a list of most of the boxes, made new when it changes) */ const ks = Object.keys(a); for (let i = n; i < ks.length; i++) b[ks[i]] = isObject(a[ks[i]]) ? get(a[ks[i]]) : a[ks[i]]; }
    else if (k === 5) { b.clear(); for (const [n, v] of a) b.set(isObject(n) ? get(n) : n, isObject(v) ? get(v) : v); } else { b.clear(); for (const v of a) b.add(isObject(v) ? get(v) : v); }
  }
  // (what has gone out of the world is let go)
  if (turn % 600 === 0) for (const [a, e] of of) if (e.at < turn) of.delete(a);
  T.seen = of.size; return to;
}

// the ways worked out across the room (ways.js) are large, and worked out a little in every tick: the world that is ahead reads the other's, and works out none
export function lendWays(from, to, was) { if (was.ways === from.ways && was.to === to) return; was.ways = from.ways; was.to = to; if (from.ways) Object.defineProperty(to, 'ways', { value: Object.create(from.ways, { lent: { value: true } }), enumerable: false, configurable: true }); else delete to.ways; }
