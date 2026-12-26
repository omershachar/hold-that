// The workbench's recorder: a battle kept as data, not video. The sim replays bit for bit from its seed and what went
// into it, so a recording is the world's config and seed, the command each pilot had on every tick, every edit made to
// the world from outside the rules (a situation's staging: suits placed, a bot's orders written, a style changed), and
// a stateHash every 60 ticks to prove a replay is the same battle. tools/bench-replay.mjs plays it back in plain Node.
// No DOM in here and nothing imported but the config's field list (net/config.js): the page and Node both use it.
//
// Why it starts with the world and never in the middle: the world's random stream is a closure (mulberry in
// src/sim/constants.js) whose position cannot be read or set, so a snapshot of a running world cannot be replayed.
// A recording therefore begins at tick 0 of a fresh world, and "record start" restarts the scenario.
//
// An outside edit is found by describing the world before and after the outside code ran (flat) and keeping what
// differs (diff); a change to one of the rules' data tables while the battle runs (a tuning knob) is kept beside it, on its tick; the replay writes those values into its own world (patch). A world is described as path -> value:
// 'soldiers.3.pos.x' -> 1.5. An object reached a second time is a pointer to the first path it was found at.

import { worldConfig } from '../net/config.js';
// not described: what is drained or rebuilt every tick, what never changes after the world is made, and the pilot's
// command, which is recorded by itself
const SKIP_ROOT = new Set(['events', 'rng', 'enemyCache', 'stars', 'cover']), SKIP_PILOT = new Set(['cmd', 'consumed']);
const enc = v => typeof v === 'number' ? (Number.isFinite(v) && !Object.is(v, -0) ? v : '$n:' + (Object.is(v, -0) ? '-0' : String(v))) : typeof v === 'string' ? (v[0] === '$' ? '$$' + v : v) : v === undefined ? '$u' : v;
const dec = v => typeof v !== 'string' || v[0] !== '$' ? v : v.startsWith('$$') ? v.slice(2) : v === '$u' ? undefined : v.startsWith('$n:') ? (v === '$n:-0' ? -0 : Number(v.slice(3))) : v;
const kind = o => Array.isArray(o) ? 'Array' : o instanceof Map ? 'Map' : (o.constructor && o.constructor.name) || 'Object';

export function flat(world) {
  // breadth first, so an object's path is the shortest one to it (soldiers.3, not soldiers.0.army.soldiers.3), and a parent always comes before what it holds
  const out = new Map(), seen = new Map([[world, '']]), queue = [[world, '', SKIP_ROOT]];
  const leaf = (v, path, skip) => {
    if (v === null || typeof v !== 'object') { if (typeof v !== 'function' && typeof v !== 'symbol') out.set(path, enc(v)); return; }
    if (ArrayBuffer.isView(v) || v instanceof Set) return; // the sim keeps neither in a world; if it ever does, the hashes will say so
    const at = seen.get(v); if (at !== undefined) { out.set(path, '$r:' + at); return; }
    seen.set(v, path); out.set(path, '$c:' + kind(v)); queue.push([v, path, skip]);
  };
  for (let n = 0; n < queue.length; n++) {
    const [o, path, skip] = queue[n], k = kind(o);
    if (k === 'Array') { out.set(path + '.length', o.length); for (let i = 0; i < o.length; i++) leaf(o[i], path + '.' + i, path === 'pilots' ? SKIP_PILOT : null); }
    else if (k === 'Map') { for (const [key, v] of o) if (typeof key === 'string' || typeof key === 'number') leaf(v, path + '.' + key, null); }
    else for (const key in o) { if (skip && skip.has(key)) continue; leaf(o[key], path ? path + '.' + key : key, null); }
  }
  return out;
}

// what to write into a world described by `a` to make it the world described by `b`
export function diff(a, b) {
  const out = [];
  for (const [k, v] of b) if (a.get(k) !== v) out.push([k, v]);
  for (const k of a.keys()) if (!b.has(k)) out.push([k, '$d']);
  return out;
}

// make: (name) => a new object of that class; the replay gives it three's Vector3 and Quaternion
export function patch(world, edits, make = () => ({})) {
  const get = (o, k) => o instanceof Map ? o.get(o.has(k) ? k : +k) : o[k], put = (o, k, v) => { if (o instanceof Map) o.set(o.has(k) || Number.isNaN(+k) ? k : +k, v); else o[k] = v; };
  const find = path => { let o = world; if (path) for (const k of path.split('.')) { if (o == null) return undefined; o = get(o, k); } return o; };
  const split = path => { const i = path.lastIndexOf('.'); return [find(i < 0 ? '' : path.slice(0, i)), path.slice(i + 1)]; };
  const later = [];
  for (const [path, v] of edits) {
    if (typeof v === 'string' && v.startsWith('$r:')) { later.push([path, v.slice(3)]); continue; }
    const [o, k] = split(path); if (o == null) continue; // its parent went in the same edit
    if (v === '$d') { if (o instanceof Map) o.delete(o.has(k) ? k : +k); else if (!Array.isArray(o)) delete o[k]; continue; }
    if (typeof v === 'string' && v.startsWith('$c:')) { const name = v.slice(3), old = get(o, k); if (old === null || typeof old !== 'object' || kind(old) !== name) put(o, k, name === 'Array' ? [] : name === 'Map' ? new Map() : make(name)); continue; }
    put(o, k, dec(v));
  }
  for (const [path, to] of later) { const [o, k] = split(path); if (o != null) put(o, k, find(to)); }
}

// what createWorld was given, read back off the world it made
export const configOf = w => { const { versus, ...c } = worldConfig(w); return { ...c, seats: w.pilots.map(p => p.army.side), ...(w.cfgGiants === false ? { giants: false } : {}), ...(w.ambush === true ? { ambush: true } : {}), ...(w.mind ? { mind: w.mind } : {}), ...(w.hands ? { hands: w.hands } : {}), ...(w.freeHands ? { freeHands: true } : {}), ...(w.roll ? { roll: true } : {}), ...(w.reelRope ? { reelRope: true } : {}), ...(w.wallMoves ? { wallMoves: true } : {}) }; }; // (the config's own fields are net/config.js's; giants: only a world made with none says so: createWorld's giants: false; ambush: only a world it took effect in)

// A recorder for one world, made as the world is made and before its first tick.
//   before(w) just before every tick and after(w) just after it (the debug hook's tap calls both);
//   outside(fn) around any code that writes to the world from outside the rules;
//   done(extra) is the recording.
// (tidy: keep makeRecorder: makes the recordings the replay is tested on)
export function makeRecorder(world, { hash, tune = null, every = 60, meta = {} }) {
  const cfg = configOf(world), steps = [], hashes = [[world.tick, hash(world)]], last = world.pilots.map(() => ({ c: '', k: null }));
  let pending = [], tabs = [], on = true;
  return {
    get ticks() { return steps.length; }, get on() { return on; },
    // an edit whose paths are known, without describing the whole world twice: [['gravity', 14], ['soldiers.0.vel.y', 3.2]]
    edit(pairs) { if (on) for (const [k, v] of pairs) pending.push([k, enc(v)]); },
    // a number of the rules' data tables changed while it runs (the workbench's tuning knobs): ['LINE.reel', 20]. The replay writes it before the same tick
    table(path, v) { if (on) tabs.push([path, v]); },
    outside(fn) { if (!on) return fn(); const a = flat(world), r = fn(), d = diff(a, flat(world)); if (d.length) pending.push(...d); return r; },
    before(w) {
      if (!on || w !== world) return; let s = 0;
      w.pilots.forEach((p, i) => { const l = last[i] || (last[i] = { c: '', k: null }), c = JSON.stringify(p.cmd); if (c !== l.c) { l.c = c; ((s || (s = {})).c || (s.c = {}))[i] = JSON.parse(c); } if (p.consumed !== l.k) { l.k = p.consumed; ((s || (s = {})).k || (s.k = {}))[i] = p.consumed; } });
      if (pending.length) { (s || (s = {})).p = pending; pending = []; }
      if (tabs.length) { (s || (s = {})).t = tabs; tabs = []; }
      steps.push(s);
    },
    after(w) { if (on && w === world && w.tick % every === 0) hashes.push([w.tick, hash(w)]); },
    done(extra = {}) { on = false; return { kind: 'hold-that-bench', v: 1, ...meta, ...extra, cfg, tune, ticks: steps.length, steps, hashes: [...hashes, [world.tick, hash(world)]] }; },
  };
}
