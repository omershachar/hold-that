// The phone's own buttons, where the player wants them: Settings, Controls, Your buttons (the Classic look only: touchlook.js). The sums first (no DOM: test/touchkeys.test.mjs runs them), then the page's half:
// applyKeys puts a layout on the buttons and makeKeysEditor is the screen that drags, sizes and hides them.
// What is stored (SET.touchKeys): { wide, tall }, a phone on its side and standing up, each { all, own: { id: place } } or null (as style.css has them). all: a size over every button at once.
// A place hangs from the nearest corner of the screen inside its notch: { ax, ay: 0 or 1, x, y: px in from that corner, s: its size, 1 as made, off: 1 not shown }
export const KEYS = ['stick', 'tFire', 'tPush', 'tGrab', 'tBlade', 'tTuck', 'tKick', 'tThrow', 'tDown', 'tOrders', 'tLineL', 'tLineR', 'tStow', 'tUse', 'tReload', 'tNade', 'tPause'];
// Scope stands where Throw does: only one of the two is ever there
const TWIN = { tThrow: 'tScope' };
// without these a phone cannot move, or leave
export const ALWAYS = ['stick', 'tPause'];
export const KSIZE = { min: 0.6, max: 1.8 }, KALL = { min: 0.6, max: 1.5 };
// the two sizes together, never under a finger's least nor over the largest
const LEAST = 34; export const drawn = (made, s, all = 1) => Math.max(LEAST, made * clamp(s * all, KSIZE.min, KSIZE.max));
const clamp = (v, a, b) => Math.max(a, Math.min(b, v)), num = (v, a, b, d) => typeof v === 'number' && Number.isFinite(v) ? clamp(v, a, b) : d, two = v => Math.round(v * 100) / 100;
export const sideOf = (W, H) => W >= H ? 'wide' : 'tall';
// a button's size as style.css makes it (--b, --f, the stick with its border): from the shorter side of the screen
// (vmin: 100vmin in px as the page has it, measured: a phone's browser counts it without its toolbar, so innerHeight is not it)
export function madeSize(id, vmin) { const m = vmin / 100; return id === 'stick' ? clamp(28 * m, 96, 120) + 2 : id === 'tFire' ? clamp(19 * m, 64, 84) : id === 'tPause' ? 44 : clamp(14 * m, 48, 64); }
export function cleanKey(id, p) {
  if (!p || typeof p !== 'object' || (p.ax !== 0 && p.ax !== 1) || (p.ay !== 0 && p.ay !== 1)) return null;
  const out = { ax: p.ax, ay: p.ay, x: Math.round(num(p.x, 0, 4000, 0)), y: Math.round(num(p.y, 0, 4000, 0)), s: two(num(p.s, KSIZE.min, KSIZE.max, 1)) }; if (p.off && !ALWAYS.includes(id)) out.off = 1; return out;
}
function cleanSide(v) { if (!v || typeof v !== 'object' || !v.own || typeof v.own !== 'object') return null; const own = {}; for (const id of KEYS) { const p = cleanKey(id, v.own[id]); if (p) own[id] = p; } return Object.keys(own).length ? { all: two(num(v.all, KALL.min, KALL.max, 1)), own } : null; }
export const cleanKeys = v => ({ wide: cleanSide(v && v.wide), tall: cleanSide(v && v.tall) });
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
// every button on the other side of the screen, for the other hand; Pause keeps its corner
export function swapSides(own) { const out = {}; for (const [id, p] of Object.entries(own)) out[id] = id === 'tPause' ? p : { ...p, ax: 1 - p.ax }; return out; }

/* ---------- the page ---------- */
const PROPS = ['left', 'top', 'right', 'bottom', 'width', 'height', 'transform', 'transformOrigin', 'boxSizing'], el = id => document.getElementById(id);
// the screen inside its notch, read off a box style.css lays there (#touchsafe)
const safe = () => { const r = el('touchsafe').getBoundingClientRect(); return r.width ? { left: r.left, top: r.top, right: r.right, bottom: r.bottom } : { left: 0, top: 0, right: innerWidth, bottom: innerHeight }; };
const vmin = () => el('touchsafe').firstElementChild.getBoundingClientRect().width || Math.min(innerWidth, innerHeight);
// on: whether the look in force has these buttons on the screen (Classic); in the others they are in the fan, and nothing is put on them
export function applyKeys(v, on) {
  const side = on ? cleanKeys(v)[sideOf(innerWidth, innerHeight)] : null, S = side && safe(), vm = vmin(); document.body.classList.toggle('tkown', !!side);
  for (const id of KEYS) for (const e of [el(id), el(TWIN[id])]) { if (!e) continue; e.classList.add('tk'); const p = side && side.own[id]; e.classList.toggle('tkoff', !!(p && p.off)); for (const k of PROPS) e.style[k] = ''; if (!p) continue;
    const made = madeSize(id, vm), r = keyRect(p, made, S, side.all);
    Object.assign(e.style, { left: `${r.left}px`, top: `${r.top}px`, right: 'auto', bottom: 'auto' });
    // the stick is made larger, not scaled: its knob's travel is counted in its own px
    if (id === 'stick') { e.style.width = e.style.height = `${r.width}px`; e.style.boxSizing = 'border-box'; } else { e.style.transform = `scale(${r.width / made})`; e.style.transformOrigin = '0 0'; } }
}
/* the editor. get, set: the stored layout; save: after a change is finished; changed: to redraw the bar. A press on a button takes it up and a drag moves it; a tap on the open screen is every button at once.
   The buttons themselves hear nothing while it is open: pad, over them, takes every finger */
export function makeKeysEditor({ pad, get, set, save, changed }) {
  let on = false, lit = null, drag = null, past = [], sizing = false;
  const side = () => sideOf(innerWidth, innerHeight), kept = () => cleanKeys(get())[side()], seen = id => { const r = el(id).getBoundingClientRect(); return { left: r.left, top: r.top, width: r.width, height: r.height }; };
  // the layout with every button in it: the first change makes them all the player's own, each where it is seen
  const full = () => { const k = kept(), all = k ? k.all : 1, own = { ...(k ? k.own : {}) }, S = safe(); for (const id of KEYS) if (!own[id]) own[id] = keyAt(seen(id), S, 1, all); return { all, own }; };
  const put = v => { set({ ...cleanKeys(get()), [side()]: v }); applyKeys(get(), true); light(lit); };
  const keep = () => { past.push(JSON.stringify(cleanKeys(get()))); if (past.length > 40) past.shift(); };
  const light = id => { lit = id; for (const k of KEYS) el(k).classList.toggle('lit', k === id); changed(); };
  const done = () => { sizing = false; save(); changed(); };
  const hit = (x, y) => { let best = null, bd = 1e9; for (const id of KEYS) { const r = seen(id), d = Math.hypot(x - r.left - r.width / 2, y - r.top - r.height / 2) - (id === lit ? 6 : 0); if (d < r.width / 2 + 10 && d < bd) { bd = d; best = id; } } return best; };
  const api = {
    low: false, drop() { light(null); }, // low: the bar stands at the foot of the screen
    get on() { return on; }, get lit() { return lit; }, get dragging() { return !!drag && drag.moved; }, get canUndo() { return past.length > 0; }, get own() { return !!kept(); },
    isOff: id => !!(kept() && (kept().own[id] || {}).off), size: () => { const k = kept(); return !k ? 1 : lit ? (k.own[lit] || { s: 1 }).s : k.all; }, range: () => lit ? KSIZE : KALL, rect: seen,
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
    reset() { if (!kept()) return; keep(); put(null); done(); },
    undo() { if (!past.length) return; set(JSON.parse(past.pop())); applyKeys(get(), true); light(lit); done(); },
    redraw() { if (on) { drag = null; applyKeys(get(), true); light(lit); } },
  };
  pad.addEventListener('pointerdown', e => { if (!on || e.target !== pad || drag) return; e.preventDefault(); const id = hit(e.clientX, e.clientY); light(id); if (!id) return; try { pad.setPointerCapture(e.pointerId); } catch (err) { } drag = { id, p: e.pointerId, x: e.clientX, y: e.clientY, r: seen(id), moved: false }; });
  pad.addEventListener('pointermove', e => { if (!drag || e.pointerId !== drag.p) return; const dx = e.clientX - drag.x, dy = e.clientY - drag.y; if (!drag.moved) { if (Math.hypot(dx, dy) < 5) return; keep(); drag.v = full(); drag.moved = true; }
    const v = drag.v, was = v.own[drag.id]; v.own[drag.id] = { ...keyAt({ ...drag.r, left: drag.r.left + dx, top: drag.r.top + dy }, safe(), was.s, v.all), ...(was.off ? { off: 1 } : {}) }; put(v); });
  const up = e => { if (!drag || e.pointerId !== drag.p) return; const moved = drag.moved; drag = null; if (moved) done(); else changed(); };
  pad.addEventListener('pointerup', up); pad.addEventListener('pointercancel', up);
  return api;
}
