// More, the phone's special button, and the player's own combos (touchkeys.js keeps both; combos.js runs one). Closed, neither shows anything; open, a panel by the button holds a tile for each thing in it.
import { cleanKeys, lookOf, sideOf, restOf, slotOf, dress } from './touchkeys.js';
import { iconMask, stepIcon } from './touchicons.js';
const el = id => document.getElementById(id);
// how many columns the tiles stand in, so the panel is wider than it is tall
export const columns = (n, W) => Math.max(1, Math.min(n, Math.floor((W - 40) / 66), Math.max(3, Math.ceil(Math.sqrt(n * 2)))));
/* get: the stored layout. down, up: a button's own act, begun and ended (main.js holdBtn), so a tile held is the button held: Push coils, Guard stays up. order(kind, who), canOrder(): whether there are squads here. run(g), release(k, taken): a combo that does it all, begun and let go, or the finger taken away.
   A tile is pressed by the finger's own events, so the other thumb goes on aiming */
export function makeMore({ box, canvas, get, down, up, order, canOrder, run, release, words, onOpen }) {
  let at = null; const held = new Map(), W = () => words();
  const V = () => cleanKeys(get()), side = v => v[sideOf(innerWidth, innerHeight)], group = (v, id) => v.groups.find(g => g.k === slotOf(id));
  // Throw and Scope share a place: the one that is there now
  const real = id => id === 'tThrow' && el('tThrow').hidden && !el('tScope').hidden ? 'tScope' : id, there = id => id[0] === 'x' || !el(real(id)).hidden && (id !== 'tOrders' || canOrder());
  const face = id => { if (id[0] === 'x') return W().names[id]; const b = el(real(id)); return (b.firstChild && b.firstChild.textContent.trim()) || W().names[id]; }, note = id => { if (id[0] === 'x') return ''; const b = el(real(id)); return b.childNodes.length > 1 ? b.lastChild.textContent : ''; };
  const tile = (v, o) => { const b = document.createElement('button'), i = document.createElement('i'), t = document.createElement('b'), s = document.createElement('small'); b.className = 'tkt'; b.append(i, t, s); const like = o.g != null ? `tG${o.g}` : o.id || at;
    dress(b, like, v); b.className = b.className.replace(/tk[is]-\w+/g, ''); b.style.opacity = ''; b.classList.remove('tkp'); // (its shape and words are the panel's, its colour the button's)
    if (o.g != null) { const g = group(v, like); b.dataset.g = o.g; i.style.setProperty('--ki', iconMask(lookOf(v, like).g || g.i)); t.textContent = g.n; s.textContent = g.all ? '' : W().count({ n: g.c.length }); }
    else if (o.id) { b.dataset.b = o.id; i.style.setProperty('--ki', iconMask(lookOf(v, o.id).g || stepIcon({ id: real(o.id) }))); t.textContent = face(o.id); }
    else { b.dataset.o = o.o; b.dataset.who = o.who; i.style.setProperty('--ki', iconMask(o.o)); t.textContent = W().orders[o.o]; s.textContent = W().who({ n: o.who === 'all' ? 0 : o.who + 1 }); }
    return b; };
  const place = from => { const r = el(from).getBoundingClientRect(), p = box.getBoundingClientRect(), S = el('touchsafe').getBoundingClientRect(), fit = (x, a, b) => Math.max(a, Math.min(b, x)), below = r.bottom + 8 + p.height <= S.bottom - 6;
    box.style.left = `${fit(r.left + r.width / 2 - p.width / 2, S.left + 6, Math.max(S.left + 6, S.right - p.width - 6))}px`; box.style.top = `${fit(below ? r.bottom + 8 : r.top - 8 - p.height, S.top + 6, Math.max(S.top + 6, S.bottom - p.height - 6))}px`; };
  // every tile let go of, as if the system took the finger: a tile taken off the page would never hear it lift
  const free = () => { for (const [, h] of held) { if (h.id) up(h.id, { type: 'touchcancel', timeStamp: performance.now() }); if (h.k != null) release(h.k, true); } held.clear(); };
  const draw = from => { free(); const v = V(), list = at === 'tAll' ? restOf(v, side(v)).map(id => slotOf(id) >= 0 ? { g: slotOf(id) } : there(id) ? { id } : null).filter(Boolean) : group(v, at).c;
    const head = document.createElement('div'); head.className = 'hd'; if (at !== 'tAll') { head.textContent = group(v, at).n; if (from === 'tAll') { const b = document.createElement('button'); b.className = 'bk'; b.dataset.back = '1'; b.textContent = W().back; head.prepend(b); } }
    const g = document.createElement('div'); g.className = 'gr'; g.style.setProperty('--n', columns(list.length, innerWidth)); g.append(...list.map(o => tile(v, o))); if (!list.length) g.textContent = W().empty; box.replaceChildren(...(at === 'tAll' ? [] : [head]), g); box.dataset.from = from; box.hidden = false; api.sync(); place(from); };
  const start = (id, from) => { if (!group(V(), id)) return; at = id; draw(from); };
  const api = {
    get open() { return at; },
    toggle(id) { if (at && box.dataset.from === id) { api.close(); return; } api.close(); onOpen(); if (id === 'tAll') { at = id; draw(id); } else start(id, id); },
    close() { free(); at = null; box.hidden = true; },
    // what the buttons say now, said on their tiles
    sync() { if (!at) return; for (const b of box.querySelectorAll('.tkt')) { if (b.dataset.b) { const id = b.dataset.b, q = id[0] === 'x' ? null : el(real(id)), t = face(id), s = note(id); if (b.children[1].textContent !== t) b.children[1].textContent = t; if (b.children[2].textContent !== s) b.children[2].textContent = s; b.classList.toggle('off', !there(id) || !!q && q.classList.contains('off')); } else if (b.dataset.o) b.classList.toggle('off', !canOrder()); } },
  };
  const over = (t, b) => { const e = document.elementFromPoint(t.clientX, t.clientY); return e && b.contains(e); };
  box.addEventListener('touchstart', e => { if (e.cancelable) e.preventDefault(); for (const t of e.changedTouches) { const b = t.target.closest && t.target.closest('button'); if (!b || [...held.values()].some(h => h.b === b)) continue; const h = { b, id: null }; held.set(t.identifier, h); b.classList.add('on'); const g = b.dataset.g != null && group(V(), `tG${b.dataset.g}`); if (g && g.all) { h.k = g.k; run(g); } if (b.dataset.b && there(b.dataset.b)) { h.id = real(b.dataset.b); down(h.id, e); } } }, { passive: false });
  const end = e => { if (e.cancelable) e.preventDefault(); let go = null; for (const t of e.changedTouches) { const h = held.get(t.identifier); if (!h) continue; held.delete(t.identifier); h.b.classList.remove('on'); if (h.id) up(h.id, e); if (h.k != null) release(h.k, e.type === 'touchcancel'); if (e.type === 'touchcancel') continue; if (h.k != null) { if (!held.size && !go) api.close(); continue; }
      const d = h.b.dataset, from = box.dataset.from; if (!h.id && !over(t, h.b)) continue; if (d.back) { go = () => { at = 'tAll'; draw('tAll'); }; continue; } if (d.g != null) { go = () => start(`tG${d.g}`, from); continue; } if (d.o && canOrder()) order(d.o, d.who === 'all' ? 'all' : +d.who); else if (!h.id) continue; if (!held.size && !go) api.close(); } if (go) go(); };
  box.addEventListener('touchend', end, { passive: false }); box.addEventListener('touchcancel', end);
  // a tap on the open battle closes it; a finger that travels is looking about, and leaves it
  let tap = null; canvas.addEventListener('touchstart', e => { const t = e.changedTouches[0]; tap = at ? { id: t.identifier, x: t.clientX, y: t.clientY, t: e.timeStamp } : null; }, { passive: true });
  canvas.addEventListener('touchend', e => { const p = tap; tap = null; const t = p && [...e.changedTouches].find(q => q.identifier === p.id); if (t && !held.size && e.timeStamp - p.t < 250 && Math.hypot(t.clientX - p.x, t.clientY - p.y) < 10) api.close(); }, { passive: true });
  return api;
}
