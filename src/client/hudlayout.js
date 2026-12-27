// Where each panel of the battle screen stands, and how the player moves it. The sums first (no DOM: test/hudlayout.test.mjs runs them), then the page's half: applyLayout puts a layout on the panels and
// makeEditor is the screen that drags, sizes and hides them.
// A panel a layout says nothing of stays where style.css has it. One it places hangs from the nearest of nine points of the screen (ax, ay: 0, 0.5 or 1 of it), so a corner stays a corner on another window:
// { ax, ay, x, y (px from that point), s (its size, 1 as made), off (1: not shown) }
export const PANELS = ['left', 'compass', 'gatehud', 'mapbox', 'killfeed', 'suit', 'rounds', 'orders', 'wstrip', 'feed'];
export const SIZE = { min: 0.6, max: 1.8, step: 0.1 };
// the ready ones. standard: the owner's own arrangement (2026-12-16): the map large low on the left, the rounds in the corner low on the right, the compass, the score and the weapons where style.css has them,
// and no objective, suit, hits or orders panel (the orders show while one is given, over the rounds: main.js updateOrdersFold). corners: every panel in its corner, as style.css has them. cockpit: the map and the suit low on
// the left, where a driver's dials are, and the top left clear. bare: the compass, the clock, a small map and the rounds
export const PRESETS = {
  standard: { left: { off: 1 }, suit: { off: 1 }, killfeed: { off: 1 }, orders: { off: 1, ax: 1, ay: 1, x: -12, y: -104, s: 1 }, mapbox: { ax: 0, ay: 1, x: 16, y: -12, s: 1.2 }, rounds: { ax: 1, ay: 1, x: -2, y: -2, s: 1 } },
  corners: {},
  cockpit: { mapbox: { ax: 0, ay: 1, x: 14, y: -12, s: 1.1 }, suit: { ax: 0, ay: 1, x: 250, y: -12, s: 1 }, killfeed: { ax: 1, ay: 0, x: -14, y: 70, s: 1 }, rounds: { ax: 1, ay: 1, x: -14, y: -12, s: 1.2 }, orders: { ax: 1, ay: 1, x: -14, y: -150, s: 1 } },
  bare: { left: { off: 1 }, suit: { off: 1 }, killfeed: { off: 1 }, orders: { off: 1, ax: 1, ay: 1, x: -12, y: -104, s: 1 }, feed: { off: 1 }, mapbox: { ax: 1, ay: 0, x: -14, y: 12, s: 0.8 } },
};
export const PRESET_IDS = Object.keys(PRESETS);
const num = (v, lo, hi, d) => Number.isFinite(+v) && v !== null && v !== '' ? Math.max(lo, Math.min(hi, +v)) : d, third = v => v === 0 || v === 0.5 || v === 1 ? v : null;
// one panel's place as it may be kept: nothing a page stored can put a panel out of reach or at no size
export function cleanPlace(p) {
  if (!p || typeof p !== 'object') return null; const out = {}; if (p.off) out.off = 1;
  if (third(p.ax) != null && third(p.ay) != null) Object.assign(out, { ax: p.ax, ay: p.ay, x: Math.round(num(p.x, -4000, 4000, 0)), y: Math.round(num(p.y, -4000, 4000, 0)), s: Math.round(num(p.s, SIZE.min, SIZE.max, 1) * 100) / 100 });
  return Object.keys(out).length ? out : null;
}
// what is stored (SET.hud): { preset, own }: own is the player's own arrangement, over the preset it started from, or null
export function cleanLayout(v) {
  const preset = v && PRESET_IDS.includes(v.preset) ? v.preset : 'standard'; if (!v || !v.own || typeof v.own !== 'object') return { preset, own: null };
  const own = {}; for (const id of PANELS) { const p = cleanPlace(v.own[id]); if (p) own[id] = p; } return { preset, own };
}
// left: a left-hander's. His gun and sword come up from the low left, where a right-hander's map stands, so what a ready layout hangs along the foot of the screen changes sides with them. An arrangement of his own stays where he put it
let leftSide = false;
const across = P => Object.fromEntries(Object.entries(P).map(([id, p]) => [id, p.ay === 1 && p.ax !== 0.5 ? { ...p, ax: 1 - p.ax, x: -p.x || 0 } : p]));
export const placesOf = (v, left = leftSide) => { const l = cleanLayout(v); return l.own || (left ? across(PRESETS[l.preset]) : PRESETS[l.preset]); };
// a panel seen at r ({ left, top, width, height }, px) in a window W by H, hung from the point nearest its middle, and kept on the screen
export function placeAt(r, W, H, s = 1) {
  const at = (c, n) => c < n / 3 ? 0 : c > n * 2 / 3 ? 1 : 0.5, left = Math.max(0, Math.min(Math.max(0, W - r.width), r.left)), top = Math.max(0, Math.min(Math.max(0, H - r.height), r.top)), ax = at(left + r.width / 2, W), ay = at(top + r.height / 2, H);
  return { ax, ay, x: Math.round(left + ax * r.width - ax * W), y: Math.round(top + ay * r.height - ay * H), s };
}
// and back: where it is in that window (w, h: its size as made)
// (tidy: keep rectOf: the tests put a panel back where it was with it)
export const rectOf = (p, w, h, W, H) => ({ left: p.ax * W + p.x - p.ax * w * p.s, top: p.ay * H + p.y - p.ay * h * p.s, width: w * p.s, height: h * p.s });

/* ---------- the page ---------- */
const PROPS = ['position', 'left', 'top', 'right', 'bottom', 'margin', 'width', 'transform', 'transformOrigin'];
// on: whether this screen takes a layout at all (a phone and a narrow window keep the one made for them)
export function applyLayout(v, on, left = leftSide, doc = document) {
  leftSide = !!left;
  const P = on ? placesOf(v) : {};
  for (const id of PANELS) { const el = doc.getElementById(id), p = P[id]; if (!el) continue; el.classList.toggle('hudoff', !!(p && p.off)); el.dataset.ax = p && p.ax != null ? p.ax : '';
    if (!p || p.ax == null) { for (const k of PROPS) el.style[k] = ''; continue; }
    Object.assign(el.style, { position: 'fixed', left: `calc(${p.ax * 100}vw + ${p.x}px)`, top: `calc(${p.ay * 100}vh + ${p.y}px)`, right: 'auto', bottom: 'auto', margin: '0', width: id === 'compass' ? '' : 'max-content', transform: `translate(${-p.ax * 100}%,${-p.ay * 100}%) scale(${p.s})`, transformOrigin: `${p.ax * 100}% ${p.ay * 100}%` }); }
}
/* the editor. get, set: the stored layout; names: each panel's name; changed: after every change (to redraw the buttons). A press on a panel takes it up, a drag moves it, its corner or the wheel sizes it;
   N lights the next one (Shift+N the one before), the arrows move the one lit, + and - size it, H hides it */
export function makeEditor({ get, set, names, changed }) {
  let on = false, lit = null, drag = null; const el = id => document.getElementById(id);
  // the first change makes the arrangement the player's own, and holds every panel where it is seen: the ones left alone do not slide into the gap
  const own = () => { const v = cleanLayout(get()); if (v.own) return { preset: v.preset, own: { ...v.own } }; const P = placesOf(v), all = {}; for (const id of PANELS) if (!(P[id] && P[id].ax != null) && !seen(id).width) { if (P[id] && P[id].off) all[id] = { off: 1 }; } else all[id] = P[id] && P[id].ax != null ? { ...P[id] } : { ...placeAt(seen(id), innerWidth, innerHeight, 1), ...(P[id] && P[id].off ? { off: 1 } : {}) }; return { preset: v.preset, own: all }; };
  const seen = id => { const r = el(id).getBoundingClientRect(); return { left: r.left, top: r.top, width: r.width, height: r.height }; };
  const put = (id, p) => { const v = own(); if (p) v.own[id] = p; else delete v.own[id]; set(cleanLayout(v)); applyLayout(get(), true); changed(); };
  const placed = id => { const p = placesOf(get())[id]; return p && p.ax != null ? p : { ...placeAt(seen(id), innerWidth, innerHeight, 1), ...(p && p.off ? { off: 1 } : {}) }; };
  const light = id => { lit = id; for (const p of PANELS) el(p).classList.toggle('lit', p === id); changed(); };
  const api = {
    get lit() { return lit; }, get on() { return on; },
    // these panels hidden, or shown where the layout has them (the watch's Screen app)
    show(ids, yes) { const v = own(); for (const id of ids) { const p = { ...(v.own[id] || {}) }; if (yes) delete p.off; else p.off = 1; if (Object.keys(p).length) v.own[id] = p; else delete v.own[id]; } set(cleanLayout(v)); applyLayout(get(), true); changed(); },
    isOff: id => !!(placesOf(get())[id] || {}).off, sizeOf: id => (placesOf(get())[id] || {}).s || 1,
    open() { on = true; document.body.classList.add('hudedit'); for (const id of PANELS) { el(id).dataset.name = names[id]; } light('mapbox'); },
    close() { on = false; drag = null; document.body.classList.remove('hudedit'); for (const id of PANELS) el(id).classList.remove('lit'); lit = null; },
    size(d) { if (!lit) return; const p = placed(lit); put(lit, { ...p, s: Math.max(SIZE.min, Math.min(SIZE.max, Math.round((p.s + d) * 100) / 100)) }); },
    nudge(dx, dy) { if (!lit) return; const r = seen(lit), p = placed(lit); put(lit, { ...placeAt({ ...r, left: r.left + dx, top: r.top + dy }, innerWidth, innerHeight, p.s), ...(p.off ? { off: 1 } : {}) }); },
    next(d) { const l = PANELS.filter(id => seen(id).width); if (l.length) light(l[(l.indexOf(lit) + d + l.length) % l.length]); },
    hide() { if (!lit) return; const p = { ...(own().own[lit] || {}) }; if (p.off) delete p.off; else p.off = 1; put(lit, cleanPlace(p)); },
    preset(id) { set({ preset: id, own: null }); applyLayout(get(), true); changed(); },
    key(e) { const n = e.shiftKey ? 20 : 4, to = { ArrowLeft: [-n, 0], ArrowRight: [n, 0], ArrowUp: [0, -n], ArrowDown: [0, n] }[e.code]; if (to) api.nudge(...to); else if (e.key === '+' || e.key === '=') api.size(SIZE.step); else if (e.key === '-') api.size(-SIZE.step); else if (e.code === 'KeyN') api.next(e.shiftKey ? -1 : 1); else if (e.code === 'KeyH') api.hide(); else return false; return true; },
  };
  addEventListener('pointerdown', e => { if (!on) return; const t = e.target.closest && PANELS.map(el).find(p => p.contains(e.target)); if (!t) return; e.preventDefault(); light(t.id); const r = seen(t.id), p = placed(t.id);
    drag = { id: t.id, x: e.clientX, y: e.clientY, r, p, size: e.clientX > r.left + r.width - 18 && e.clientY > r.top + r.height - 18 }; }, true);
  addEventListener('pointermove', e => { if (!drag) return; const dx = e.clientX - drag.x, dy = e.clientY - drag.y, { r, p } = drag, off = p.off ? { off: 1 } : {};
    if (drag.size) { const s = Math.max(SIZE.min, Math.min(SIZE.max, p.s * Math.max(0.2, (r.width + dx) / r.width))), k = s / p.s; put(drag.id, { ...placeAt({ left: r.left, top: r.top, width: r.width * k, height: r.height * k }, innerWidth, innerHeight, s), ...off }); }
    else if (Math.abs(dx) + Math.abs(dy) > 2) put(drag.id, { ...placeAt({ ...r, left: r.left + dx, top: r.top + dy }, innerWidth, innerHeight, p.s), ...off }); });
  for (const k of ['pointerup', 'pointercancel']) addEventListener(k, () => { drag = null; });
  addEventListener('wheel', e => { if (on && lit && el(lit).contains(e.target)) api.size(e.deltaY < 0 ? SIZE.step : -SIZE.step); }, { passive: true });
  // the panels' own buttons do nothing while they are being arranged
  addEventListener('click', e => { if (on && PANELS.some(id => el(id).contains(e.target))) { e.stopPropagation(); e.preventDefault(); } }, true);
  return api;
}
