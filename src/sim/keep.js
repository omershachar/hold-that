// A world written down and read back: everything it holds, to the last bit, so the one read back steps on exactly as the one written would have (stateHash agrees for good). For a page that comes into a world which is already going.
// Not in it: the ways across a street (ways.js), large and worked out again in a moment. Whoever goes on with the world he wrote as well, side by side with the one read back, forgets them there too: delete w.ways.
// It is read into a world made from the same config: what that one holds is kept as an object and given the other's values, so whoever points at a soldier or a box still does. A function in a world is its dice, whose state is
// written (mulberry's), or something its config made, which the world read into has of its own. A table of the code (tables.js) is written as its name, and the one read back points at the code's own: never copied, never written to.
import * as THREE from 'three';
import { mulberry } from './constants.js';
import { movesOf } from './moves.js';
import { tableName, tableOf } from './tables.js';

const V = THREE.Vector3, Q = THREE.Quaternion;
// a value in place: a number, a text, true, false and null as they are; [n] an object, by its number; ['t', name] a table of the code; the rest by a letter
const ODD = new Map([['u', undefined], ['n', NaN], ['i', Infinity], ['j', -Infinity], ['z', -0]]);
const plain = v => v === undefined ? ['u'] : typeof v !== 'number' ? v : v !== v ? ['n'] : v === Infinity ? ['i'] : v === -Infinity ? ['j'] : Object.is(v, -0) ? ['z'] : v;

export function writeWorld(w) {
  const ids = new Map(), list = [], out = [];
  const at = v => { if (typeof v === 'function') return v.dice ? ['r', v.dice()] : ['f']; if (v === null || typeof v !== 'object') return plain(v); let n = ids.get(v); if (n === undefined) { const t = tableName(v); if (t !== undefined) return ['t', t]; n = list.length; ids.set(v, n); list.push(v); } return [n]; };
  at(w);
  for (let n = 0; n < list.length; n++) { const v = list[n];
    if (v instanceof V) out.push(['v', plain(v.x), plain(v.y), plain(v.z)]); else if (v instanceof Q) out.push(['q', plain(v._x), plain(v._y), plain(v._z), plain(v._w)]);
    else if (Array.isArray(v)) { const more = Object.keys(v).length > v.length || Object.keys(v).some(k => !/^\d+$/.test(k)) ? Object.keys(v).filter(k => !/^\d+$/.test(k)) : []; out.push(['a', Array.from(v, at), ...(more.length ? [more.map(k => [k, at(v[k])])] : [])]); }
    else if (ArrayBuffer.isView(v)) out.push(['b', v.constructor.name, Array.from(v, plain)]); else if (v instanceof Map) out.push(['m', [...v].map(([k, x]) => [at(k), at(x)])]); else if (v instanceof Set) out.push(['s', [...v].map(at)]);
    else { const up = Object.getPrototypeOf(v); if (up !== Object.prototype && up !== null) throw new Error(`a world holds something made over another that has no name: ${Object.keys(v).slice(0, 6)}`); /* (half of it would be lost: tables.js) */
      out.push(['o', Object.keys(v).map(k => [k, at(v[k])])]); }
  }
  return JSON.stringify(out);
}

export function readWorld(w, text) {
  const rows = JSON.parse(text), made = new Array(rows.length), used = new Set(), VIEWS = { Uint8Array, Int8Array, Uint16Array, Int16Array, Uint32Array, Int32Array, Float32Array, Float64Array }, todo = [];
  const like = (r, o) => { if (!o || typeof o !== 'object' || used.has(o) || tableName(o) !== undefined) return false; switch (r[0]) { case 'v': return o instanceof V; case 'q': return o instanceof Q; case 'a': return Array.isArray(o); case 'b': return o.constructor.name === r[1] && o.length === r[2].length; case 'm': return o instanceof Map; case 's': return o instanceof Set; default: return !Array.isArray(o) && !(o instanceof V) && !(o instanceof Q) && !ArrayBuffer.isView(o) && !(o instanceof Map) && !(o instanceof Set); } };
  const fresh = r => { switch (r[0]) { case 'v': return new V(); case 'q': return new Q(); case 'a': return []; case 'b': return new (Object.hasOwn(VIEWS, r[1]) ? VIEWS[r[1]] : Array)(r[2].length); case 'm': return new Map(); case 's': return new Set(); default: return {}; } };
  const get = (x, old) => { if (!Array.isArray(x)) return x; const k = x[0]; if (typeof k === 'number') { if (made[k] === undefined) { const o = like(rows[k], old) ? old : fresh(rows[k]); used.add(o); made[k] = o; todo.push(k); } return made[k]; } if (k === 'r') { const f = typeof old === 'function' && old.dice ? old : mulberry(0); f.dice(x[1]); return f; } if (k === 't') { const t = tableOf(x[1]); if (t === undefined) throw new Error('no world has that'); return t; } if (k === 'f') return typeof old === 'function' ? old : undefined; if (!ODD.has(k)) throw new Error('no world has that'); return ODD.get(k); };
  const key = n => { if (typeof n !== 'string' || n === '__proto__' || n === 'constructor' || n === 'prototype') throw new Error('no world has that'); return n; }, own = (o, n) => Object.hasOwn(o, n) ? o[n] : undefined;
  get([0], w);
  while (todo.length) { const k = todo.pop(), r = rows[k], o = made[k]; switch (r[0]) {
    case 'v': o.set(get(r[1]), get(r[2]), get(r[3])); break; case 'q': o.set(get(r[1]), get(r[2]), get(r[3]), get(r[4])); break;
    case 'a': { const was = o.slice(); o.length = r[1].length; r[1].forEach((x, i) => { o[i] = get(x, was[i]); }); const keep = new Map(r[2] || []); for (const n of Object.keys(o)) if (!/^\d+$/.test(n) && !keep.has(n)) delete o[n]; for (const [n, x] of keep) o[key(n)] = get(x, own(o, n)); break; }
    case 'b': r[2].forEach((x, i) => { o[i] = get(x); }); break; case 'm': { const was = new Map(o); o.clear(); for (const [a, b] of r[1]) { const key = get(a); o.set(key, get(b, was.get(key))); } break; } case 's': o.clear(); for (const a of r[1]) o.add(get(a)); break;
    default: { const names = new Set(r[1].map(e => e[0])); for (const n of Object.keys(o)) if (!names.has(n)) delete o[n]; for (const [n, x] of r[1]) o[key(n)] = get(x, own(o, n)); } } }
  // every room of it, the halls inside a city too (halls.js): new lists, for what the rules keep about a room, its grid, is found again by the list; how a body moves there, where a text from before tables.js has a copy of it; and a hall's way back
  for (const r of [w, ...(Array.isArray(w.halls) ? w.halls : [])]) { if (!r || !Array.isArray(r.stars)) continue; r.stars = r.stars.slice(); if (Array.isArray(r.cover)) r.cover = r.cover.slice();
    if (r.mv && tableName(r.mv) === undefined) r.mv = movesOf({ ...r, gravity: r.mvDown ? 1 : 0 }); if (r !== w && !r.outer) Object.defineProperty(r, 'outer', { value: w, enumerable: false }); }
  return w;
}
