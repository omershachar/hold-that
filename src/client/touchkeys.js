// The phone's own buttons, where the player wants them: Settings, Keys, Your buttons (the Classic look only: touchlook.js). The sums first (no DOM: test/touchkeys.test.mjs runs them), then the page's half:
// applyKeys puts a layout and a look on the buttons and makeKeysEditor is the screen that drags, sizes and hides them.
// What is stored (SET.touchKeys): { wide, tall }, a phone on its side and standing up, each { all, own: { id: place } } or null (as style.css has them). all: a size over every button at once.
// and beside them, the same whichever way the phone is held: look, { '*': every button's, id: a button's own } of LOOK's fields, and groups, the player's own commands put together (touchgroups.js).
// A button put away (off) is not on the battle screen: the special button, More (tAll), holds it, and every group that has no place of its own there
// A place hangs from the nearest corner of the screen inside its notch: { ax, ay: 0 or 1, x, y: px in from that corner, s: its size, 1 as made, off: 1 not shown }
import { GROUP_ICONS, BUTTON_ICONS, iconMask } from './touchicons.js';
export const KEYS = ['stick', 'tFire', 'tPush', 'tGrab', 'tBlade', 'tTuck', 'tKick', 'tThrow', 'tDown', 'tOrders', 'tLineL', 'tLineR', 'tStow', 'tUse', 'tReload', 'tNade', 'tPause', 'tAll'];
// a group's button, by its slot; there while its group is
export const GROUPS_MAX = 6, slotOf = id => /^tG[0-5]$/.test(id) ? +id[2] : -1, SLOTS = [0, 1, 2, 3, 4, 5].map(k => `tG${k}`);
// Scope stands where Throw does: only one of the two is ever there
const TWIN = { tThrow: 'tScope' };
// without these a phone cannot move, or leave
export const ALWAYS = ['stick', 'tPause', 'tAll'];
// what Put all away leaves on the screen
export const CORE = [...ALWAYS, 'tFire', 'tPush', 'tGrab'];
export const KSIZE = { min: 0.6, max: 1.8 }, KALL = { min: 0.6, max: 1.5 };
// the two sizes together, never under a finger's least nor over the largest
const LEAST = 34; export const drawn = (made, s, all = 1) => Math.max(LEAST, made * clamp(s * all, KSIZE.min, KSIZE.max));
const clamp = (v, a, b) => Math.max(a, Math.min(b, v)), num = (v, a, b, d) => typeof v === 'number' && Number.isFinite(v) ? clamp(v, a, b) : d, two = v => Math.round(v * 100) / 100;
export const sideOf = (W, H) => W >= H ? 'wide' : 'tall';
// a button's size as style.css makes it (--b, --f, the stick with its border): from the shorter side of the screen
// (vmin: 100vmin in px as the page has it, measured: a phone's browser counts it without its toolbar, so innerHeight is not it)
export function madeSize(id, vmin) { const m = vmin / 100; return id === 'stick' ? clamp(28 * m, 96, 120) + 2 : id === 'tFire' ? clamp(19 * m, 64, 84) : id === 'tPause' || id === 'tAll' ? 44 : clamp(14 * m, 48, 64); }
export function cleanKey(id, p) {
  if (!p || typeof p !== 'object' || (p.ax !== 0 && p.ax !== 1) || (p.ay !== 0 && p.ay !== 1)) return null;
  const out = { ax: p.ax, ay: p.ay, x: Math.round(num(p.x, 0, 4000, 0)), y: Math.round(num(p.y, 0, 4000, 0)), s: two(num(p.s, KSIZE.min, KSIZE.max, 1)) }; if (p.off && !ALWAYS.includes(id)) out.off = 1; return out;
}
function cleanSide(v) { if (!v || typeof v !== 'object' || !v.own || typeof v.own !== 'object') return null; const own = {}; for (const id of [...KEYS, ...SLOTS]) { const p = cleanKey(id, v.own[id]); if (p) own[id] = p; } return Object.keys(own).length ? { all: two(num(v.all, KALL.min, KALL.max, 1)), own } : null; }
// a button's look. sh: its shape ('' as made), c: its colour ('' as made), o: how solid it is, i: words, symbol or both, g: its symbol ('' its own)
export const SHAPES = ['round', 'soft', 'square', 'hex'], COLOURS = { blue: '#4f9fd8', ice: '#7fd6f2', green: '#62c573', amber: '#e0a21b', red: '#e0553a', violet: '#a98be0', white: '#e8eef2' }, FACES = ['both', 'sym', 'word'], SOLID = { min: 0.2, max: 1 };
const LOOK = { sh: '', c: '', o: 1, i: 'both', g: '' }, MADE = { tPause: { i: 'word' }, tAll: { i: 'sym' } };
function cleanLook(v) { const out = {}; if (!v || typeof v !== 'object') return out;
  if (SHAPES.includes(v.sh)) out.sh = v.sh; if (v.c === '' || Object.hasOwn(COLOURS, v.c)) out.c = v.c; if (typeof v.o === 'number') out.o = two(num(v.o, SOLID.min, SOLID.max, 1)); if (FACES.includes(v.i)) out.i = v.i; if (v.g === '' || BUTTON_ICONS.includes(v.g)) out.g = v.g; return out; }
export const lookOf = (v, id) => { const L = (v && v.look) || {}; return { ...LOOK, ...L['*'], ...MADE[id], ...L[id] }; };
// a group: { k: its slot, n: its name, i: its symbol, all: 1 when a tap does every command in turn, c: its commands, each { id } (a button's own act) or { o: an order, who: 'all' or a squad, 0 to 4 } }
export const ORDERS = ['hold', 'gate', 'follow', 'spread', 'lock'], ACTS = KEYS.filter(id => !['stick', 'tPause', 'tAll', 'tOrders'].includes(id));
const cleanCmd = c => !c || typeof c !== 'object' ? null : ACTS.includes(c.id) ? { id: c.id } : ORDERS.includes(c.o) ? { o: c.o, who: Number.isInteger(c.who) && c.who >= 0 && c.who < 5 ? c.who : 'all' } : null;
function cleanGroups(v) { const seen = new Set(), out = []; for (const g of Array.isArray(v) ? v : []) { if (!g || !Number.isInteger(g.k) || g.k < 0 || g.k >= GROUPS_MAX || seen.has(g.k)) continue; seen.add(g.k);
  out.push({ k: g.k, n: String(g.n ?? '').slice(0, 14), i: GROUP_ICONS.includes(g.i) ? g.i : GROUP_ICONS[0], all: g.all ? 1 : 0, c: (Array.isArray(g.c) ? g.c : []).map(cleanCmd).filter(Boolean).slice(0, 12) }); } return out; }
export const cleanKeys = v => { const look = {}; for (const id of ['*', ...KEYS, ...SLOTS]) { const l = cleanLook(v && v.look && v.look[id]); if (Object.keys(l).length) look[id] = l; } return { wide: cleanSide(v && v.wide), tall: cleanSide(v && v.tall), look, groups: cleanGroups(v && v.groups) }; };
// the buttons there are: the game's, and one for each group
export const idsOf = v => [...KEYS, ...((v && v.groups) || []).map(g => `tG${g.k}`)];
// whether a button is put away on this side (side: the layout of the way the phone is held). A group is, until it is given a place on the screen
export const isAway = (side, id) => { const p = side && side.own[id]; return slotOf(id) >= 0 ? !p || !!p.off : !!(p && p.off); };
// what More holds: the groups first, then the buttons
export const restOf = (v, side) => { const ids = idsOf(v).filter(id => !ALWAYS.includes(id) && isAway(side, id)); return [...ids.filter(id => slotOf(id) >= 0), ...ids.filter(id => slotOf(id) < 0)]; };
const steel = [28, 33, 38], rgb = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));
export const fillOf = c => { const q = rgb(COLOURS[c]); return `rgba(${steel.map((s, i) => Math.round(s + (q[i] - s) * 0.42)).join(',')},.9)`; };
// S: the part of the screen that can be used, { left, top, right, bottom }. A button seen at r, hung from its corner and kept on the screen; the top corners only for what is in the top quarter, so a tall
// stack of buttons stays one stack
export function keyAt(r, S, s = 1, all = 1) {
  const left = clamp(r.left, S.left, Math.max(S.left, S.right - r.width)), top = clamp(r.top, S.top, Math.max(S.top, S.bottom - r.height)), ax = left + r.width / 2 < (S.left + S.right) / 2 ? 0 : 1, ay = top + r.height / 2 < S.top + (S.bottom - S.top) / 4 ? 0 : 1;
  return { ax, ay, x: Math.round((ax ? S.right - left - r.width : left - S.left) / all), y: Math.round((ay ? S.bottom - top - r.height : top - S.top) / all), s };
}
const freeRect = (p, made, S, all) => { const w = drawn(made, p.s, all), x = p.x * all, y = p.y * all; return { left: p.ax ? S.right - x - w : S.left + x, top: p.ay ? S.bottom - y - w : S.top + y, width: w, height: w }; };
// and back: where it is on this screen, never off it
export function keyRect(p, made, S, all = 1) { const r = freeRect(p, made, S, all); return { ...r, left: clamp(r.left, S.left, Math.max(S.left, S.right - r.width)), top: clamp(r.top, S.top, Math.max(S.top, S.bottom - r.height)) }; }
// the size for every button at once: as asked, or the largest under it at which none leaves the screen, crosses into the other thumb's half or meets one it stood clear of
export function fitAll(own, k, S, vmin) {
  const ids = Object.keys(own).filter(id => !own[id].off), at = (id, q) => freeRect(own[id], madeSize(id, vmin), S, q), meet = (a, b) => Math.hypot(a.left + a.width / 2 - b.left - b.width / 2, a.top + a.height / 2 - b.top - b.height / 2) < (a.width + b.width) / 2;
  const clear = []; for (let i = 0; i < ids.length; i++) for (let j = i + 1; j < ids.length; j++) if (!meet(at(ids[i], 1), at(ids[j], 1))) clear.push([ids[i], ids[j]]);
  const mid = (S.left + S.right) / 2, ok = q => clear.every(([a, b]) => !meet(at(a, q), at(b, q))) && ids.every(id => { const p = own[id], r = at(id, q), at1 = at(id, 1), over = r => p.ax ? r.left < mid : r.left + r.width > mid;
    return r.left >= S.left - 1 && r.top >= S.top - 1 && r.left + r.width <= S.right + 1 && r.top + r.height <= S.bottom + 1 && (!over(r) || over(at1)); });
  let q = clamp(k, KALL.min, KALL.max); while (q > 1 && !ok(q)) q -= 0.05; return two(Math.max(q, Math.min(k, 1)));
}
/* the layouts to start from: a console's controller laid under the thumbs (standard: as the game makes them). The four faces stand where they do on the machine and do what they do on a controller here:
   the lower Push, the right one Reload, the left one Tuck, the upper one Grenade; the trigger, Fire, is over them. What a controller has no button for is in More */
export const PRESETS = ['standard', 'xbox', 'playstation', 'switch'];
const FACED = { xbox: [['pA', 'green'], ['pB', 'red'], ['pX', 'blue'], ['pY', 'amber']], playstation: [['pCross', 'blue'], ['pCircle', 'red'], ['pSquare', 'violet'], ['pTri', 'green']], switch: [['pB', 'white'], ['pA', 'white'], ['pY', 'white'], ['pX', 'white']] };
export function presetOf(kind, vmin) {
  const look = {}; if (!FACED[kind]) return { look, wide: null, tall: null }; ['tPush', 'tReload', 'tTuck', 'tNade'].forEach((id, i) => { const [g, c] = FACED[kind][i]; look[id] = { g, c }; });
  const b = madeSize('tPush', vmin), f = madeSize('tFire', vmin), st = madeSize('stick', vmin), u = b * 0.86, c = b + 8, up = 2 * u + c;
  const side = wide => { const own = {}, at = (id, ax, x, y, off) => { own[id] = { ax, ay: 1, x: Math.round(16 + x), y: Math.round(10 + y), s: 1, ...(off ? { off: 1 } : {}) }; };
    at('stick', 0, 0, 0); at('tPush', 1, u, 0); at('tReload', 1, 0, u); at('tTuck', 1, 2 * u, u); at('tNade', 1, u, 2 * u); at('tFire', 1, 0, up); at('tLineR', 1, f + 8, up + (f - b) / 2);
    if (wide) { at('tBlade', 1, 2 * u + c, 0); at('tGrab', 1, 2 * u + c, c); at('tUse', 1, 2 * u + c, 2 * c); at('tLineL', 0, st + 10, 0); at('tKick', 0, st + 10, c); at('tThrow', 0, st + 10, 2 * c); at('tOrders', 0, 0, st + 22); at('tDown', 0, st + 10 + c, 0, 1); at('tStow', 0, st + 10 + c, c, 1); }
    else { const y = up + f + 8, l = st + 22; at('tGrab', 1, 0, y); at('tBlade', 1, c, y); at('tUse', 1, 2 * c, y); at('tLineL', 0, 0, l); at('tKick', 0, c, l); at('tOrders', 0, 0, l + c); at('tThrow', 0, c, l + c); at('tDown', 0, 0, l + 2 * c, 1); at('tStow', 0, c, l + 2 * c, 1); }
    return { all: 1, own }; };
  return { look, wide: side(true), tall: side(false) };
}
// every button on the other side of the screen, for the other hand; Pause and More keep their corner
export function swapSides(own) { const out = {}; for (const [id, p] of Object.entries(own)) out[id] = id === 'tPause' || id === 'tAll' ? p : { ...p, ax: 1 - p.ax }; return out; }

/* ---------- the page ---------- */
const PROPS = ['left', 'top', 'right', 'bottom', 'width', 'height', 'transform', 'transformOrigin', 'boxSizing'], el = id => document.getElementById(id);
// the screen inside its notch, read off a box style.css lays there (#touchsafe)
const safe = () => { const r = el('touchsafe').getBoundingClientRect(); return r.width ? { left: r.left, top: r.top, right: r.right, bottom: r.bottom } : { left: 0, top: 0, right: innerWidth, bottom: innerHeight }; };
const vmin = () => el('touchsafe').firstElementChild.getBoundingClientRect().width || Math.min(innerWidth, innerHeight);
const iconOf = (v, id) => slotOf(id) >= 0 ? v.groups.find(g => g.k === slotOf(id)).i : id;
// a look on one element: a battle's button, or its tile in More
export function dress(e, id, v, icon) {
  const L = lookOf(v, id), stick = id === 'stick'; for (const s of SHAPES) e.classList.toggle(`tks-${s}`, !stick && L.sh === s); for (const f of FACES) e.classList.toggle(`tki-${f}`, !stick && id !== 'tPause' && L.i === f);
  e.classList.toggle('tkc', !!L.c); e.classList.toggle('tkp', L.o < 1); const S = e.style; S.setProperty('--ki', stick || id === 'tPause' ? 'none' : iconMask(L.g || icon)); S.setProperty('--ko', L.o); if (L.c) { S.setProperty('--ke', COLOURS[L.c]); S.setProperty('--kf', fillOf(L.c)); }
}
const undress = e => { for (const c of [...e.classList]) if (/^tk([ipsc]|off|$)/.test(c)) e.classList.remove(c); for (const k of ['--ki', '--ko', '--ke', '--kf']) e.style.removeProperty(k); for (const k of PROPS) e.style[k] = ''; };
// on: whether the look in force has these buttons on the screen (Classic); in the others they are in the fan, and nothing is put on them
export function applyKeys(stored, on) {
  const v = cleanKeys(stored), side = on ? v[sideOf(innerWidth, innerHeight)] : null, S = side && safe(), vm = vmin(), ids = idsOf(v), b = document.body; b.classList.toggle('tkown', !!side);
  const rest = on ? restOf(v, side) : []; b.classList.toggle('tkmore', rest.length > 0); el('tAll').hidden = !rest.length;
  for (const id of [...KEYS, ...SLOTS]) for (const e of [el(id), el(TWIN[id])]) { if (!e) continue; undress(e); const g = slotOf(id); if (g >= 0) { e.hidden = !on || !ids.includes(id); if (!e.hidden) e.textContent = v.groups.find(q => q.k === g).n; } if (!on || !ids.includes(id)) continue;
    e.classList.add('tk'); dress(e, id, v, e.id === 'tScope' ? 'tScope' : iconOf(v, id)); e.classList.toggle('tkoff', isAway(side, id)); const p = side && side.own[id]; if (!p) continue;
    const made = madeSize(id, vm), r = keyRect(p, made, S, side.all);
    Object.assign(e.style, { left: `${r.left}px`, top: `${r.top}px`, right: 'auto', bottom: 'auto' });
    // the stick is made larger, not scaled: its knob's travel is counted in its own px
    if (id === 'stick') { e.style.width = e.style.height = `${r.width}px`; e.style.boxSizing = 'border-box'; } else { e.style.transform = `scale(${r.width / made})`; e.style.transformOrigin = '0 0'; } }
}
/* the editor. get, set: the stored layout; save: after a change is finished; changed: to redraw the bar. A press on a button takes it up and a drag moves it; a tap on the open screen is every button at once.
   The buttons themselves hear nothing while it is open: pad, over them, takes every finger */
export function makeKeysEditor({ pad, get, set, save, changed }) {
  let on = false, lit = null, drag = null, past = [], sizing = false;
  const side = () => sideOf(innerWidth, innerHeight), all = () => cleanKeys(get()), kept = () => all()[side()], ids = () => idsOf(all()), seen = id => { const r = el(id).getBoundingClientRect(); return { left: r.left, top: r.top, width: r.width, height: r.height }; };
  // the layout with every button in it: the first change makes them all the player's own, each where it is seen
  const full = () => { const k = kept(), all = k ? k.all : 1, own = { ...(k ? k.own : {}) }, S = safe(); for (const id of ids()) if (!own[id]) own[id] = slotOf(id) >= 0 ? { ...keyAt(home(slotOf(id), S), S, 1, all), off: 1 } : keyAt(seen(id), S, 1, all); return { all, own }; },
    // where a group's button first stands when it gets one: under the crosshair, in a row
    home = (k, S) => { const w = madeSize('tG0', vmin()); return { left: (S.left + S.right) / 2 + (k - 3) * (w + 6) + 3, top: S.top + (S.bottom - S.top) * 0.58, width: w, height: w }; };
  const put = v => store({ ...all(), [side()]: v }), store = v => { set(v); applyKeys(get(), true); light(lit && ids().includes(lit) ? lit : null); };
  const keep = () => { past.push(JSON.stringify(cleanKeys(get()))); if (past.length > 40) past.shift(); };
  const light = id => { lit = id; for (const k of [...KEYS, ...SLOTS]) el(k).classList.toggle('lit', k === id); changed(); };
  const done = () => { sizing = false; save(); changed(); };
  const hit = (x, y) => { let best = null, bd = 1e9; for (const id of ids()) { const r = seen(id); if (!r.width) continue; const d = Math.hypot(x - r.left - r.width / 2, y - r.top - r.height / 2) - (id === lit ? 6 : 0); if (d < r.width / 2 + 10 && d < bd) { bd = d; best = id; } } return best; };
  const api = {
    low: false, drop() { light(null); }, pick: id => light(id), // low: the bar stands at the foot of the screen
    get on() { return on; }, get lit() { return lit; }, get dragging() { return !!drag && drag.moved; }, get canUndo() { return past.length > 0; }, get own() { return !!kept() || Object.keys(all().look).length > 0; }, get groups() { return all().groups; },
    isOff: id => isAway(kept(), id), look: () => lookOf(all(), lit || '*'),
    // one field of the look: the lit button's, or every button's at once (and then none keeps one of its own)
    dress(k, val, more) { if (!more || !sizing) keep(); sizing = !!more; const v = all(), L = v.look; if (lit) L[lit] = { ...L[lit], [k]: val }; else { for (const id of Object.keys(L)) delete L[id][k]; L['*'] = { ...L['*'], [k]: val }; } store(v); if (!more) done(); },
    preset(kind) { keep(); store({ ...all(), ...presetOf(kind, vmin()) }); done(); },
    // the groups: f changes the list it is given
    group(f, quiet) { if (!quiet) keep(); const v = all(); f(v.groups); const live = idsOf(v); for (const s of ['wide', 'tall']) if (v[s]) for (const id of SLOTS) if (!live.includes(id)) delete v[s].own[id]; for (const id of SLOTS) if (!live.includes(id)) delete v.look[id]; store(v); done(); },
    putAll(away) { keep(); const v = full(); for (const id of ids()) if (!CORE.includes(id) && (away || slotOf(id) < 0)) { const p = { ...v.own[id] }; if (away) p.off = 1; else delete p.off; v.own[id] = p; } put(v); done(); }, get anyOff() { return restOf(all(), kept()).some(id => slotOf(id) < 0); }, size: () => { const k = kept(); return !k ? 1 : lit ? (k.own[lit] || { s: 1 }).s : k.all; }, range: () => lit ? KSIZE : KALL, rect: seen,
    open() { on = true; past = []; api.low = false; document.body.classList.add('touchedit'); applyKeys(get(), true); light(null); },
    close() { if (!on) return; on = false; drag = null; light(null); document.body.classList.remove('touchedit'); save(); },
    // from the slider: many small steps, one thing to undo
    resize(s) { if (!sizing) { keep(); sizing = true; } const v = full(), S = safe();
      if (!lit) v.all = fitAll(v.own, s, S, vmin());
      else { const p = v.own[lit], r = seen(lit), n = clamp(s, KSIZE.min, KSIZE.max), w = drawn(madeSize(lit, vmin()), n, v.all); v.own[lit] = { ...keyAt({ left: r.left + (r.width - w) / 2, top: r.top + (r.height - w) / 2, width: w, height: w }, S, n, v.all), ...(p.off ? { off: 1 } : {}) }; }
      put(v); },
    done,
    hide() { if (!lit || ALWAYS.includes(lit)) return; keep(); const v = full(), p = { ...v.own[lit] }; if (p.off) delete p.off; else p.off = 1; v.own[lit] = p; put(v); done(); },
    swap() { keep(); const v = full(); v.own = swapSides(v.own); put(v); done(); },
    reset() { if (!api.own) return; keep(); store({ ...all(), [side()]: null, look: {} }); done(); }, // (the groups stay: they are work, not a layout)
    undo() { if (!past.length) return; store(JSON.parse(past.pop())); done(); },
    redraw() { if (on) { drag = null; applyKeys(get(), true); light(lit); } },
  };
  // the bar moves as a finger comes down on the open screen, and the click made from that touch would press whatever of it came under the finger
  pad.addEventListener('touchend', e => { if (e.target === pad && e.cancelable) e.preventDefault(); }, { passive: false });
  pad.addEventListener('pointerdown', e => { if (!on || e.target !== pad || drag) return; e.preventDefault(); const id = hit(e.clientX, e.clientY); light(id); if (!id) return; try { pad.setPointerCapture(e.pointerId); } catch (err) { } drag = { id, p: e.pointerId, x: e.clientX, y: e.clientY, r: seen(id), moved: false }; });
  pad.addEventListener('pointermove', e => { if (!drag || e.pointerId !== drag.p) return; const dx = e.clientX - drag.x, dy = e.clientY - drag.y; if (!drag.moved) { if (Math.hypot(dx, dy) < 5) return; keep(); drag.v = full(); drag.moved = true; }
    const v = drag.v, was = v.own[drag.id]; v.own[drag.id] = { ...keyAt({ ...drag.r, left: drag.r.left + dx, top: drag.r.top + dy }, safe(), was.s, v.all), ...(was.off ? { off: 1 } : {}) }; put(v); });
  const up = e => { if (!drag || e.pointerId !== drag.p) return; const moved = drag.moved; drag = null; if (moved) done(); else changed(); };
  pad.addEventListener('pointerup', up); pad.addEventListener('pointercancel', up);
  return api;
}
