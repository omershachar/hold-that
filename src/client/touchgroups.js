// More, the phone's special button, and the player's own groups of commands (touchkeys.js keeps both). Closed, neither shows anything; open, a panel by the button holds a tile for each thing in it.
// makeMore is that panel in a battle, makeGroupSheet the page in the editor that puts groups together
import { cleanKeys, lookOf, sideOf, restOf, slotOf, dress, ORDERS, ACTS, GROUPS_MAX } from './touchkeys.js';
import { GROUP_ICONS, iconMask, iconSvg } from './touchicons.js';
const el = id => document.getElementById(id), GAP = 450, TAP = 90;
// how many columns the tiles stand in, so the panel is wider than it is tall
export const columns = (n, W) => Math.max(1, Math.min(n, Math.floor((W - 40) / 66), Math.max(3, Math.ceil(Math.sqrt(n * 2)))));
/* get: the stored layout. down, up: a button's own act, begun and ended (main.js holdBtn), so a tile held is the button held: Push coils, Guard stays up. order(kind, who), canOrder(): whether there are squads here.
   A tile is pressed by the finger's own events, so the other thumb goes on aiming */
export function makeMore({ box, canvas, get, down, up, order, canOrder, words, onOpen }) {
  let at = null, run = 0; const held = new Map(), W = () => words();
  const V = () => cleanKeys(get()), side = v => v[sideOf(innerWidth, innerHeight)], group = (v, id) => v.groups.find(g => g.k === slotOf(id));
  // Throw and Scope share a place: the one that is there now
  const real = id => id === 'tThrow' && el('tThrow').hidden && !el('tScope').hidden ? 'tScope' : id, there = id => !el(real(id)).hidden && (id !== 'tOrders' || canOrder());
  const face = id => { const b = el(real(id)); return (b.firstChild && b.firstChild.textContent.trim()) || W().names[id]; }, note = id => { const b = el(real(id)); return b.childNodes.length > 1 ? b.lastChild.textContent : ''; };
  const tile = (v, o) => { const b = document.createElement('button'), i = document.createElement('i'), t = document.createElement('b'), s = document.createElement('small'); b.className = 'tkt'; b.append(i, t, s); const like = o.g != null ? `tG${o.g}` : o.id || at;
    dress(b, like, v); b.className = b.className.replace(/tk[is]-\w+/g, ''); b.style.opacity = ''; b.classList.remove('tkp'); // (its shape and words are the panel's, its colour the button's)
    if (o.g != null) { const g = group(v, like); b.dataset.g = o.g; i.style.setProperty('--ki', iconMask(lookOf(v, like).g || g.i)); t.textContent = g.n; s.textContent = g.all ? W().runs : W().count({ n: g.c.length }); }
    else if (o.id) { b.dataset.b = o.id; i.style.setProperty('--ki', iconMask(lookOf(v, o.id).g || real(o.id))); t.textContent = face(o.id); }
    else { b.dataset.o = o.o; b.dataset.who = o.who; i.style.setProperty('--ki', iconMask(o.o)); t.textContent = W().orders[o.o]; s.textContent = W().who({ n: o.who === 'all' ? 0 : o.who + 1 }); }
    return b; };
  const place = from => { const r = el(from).getBoundingClientRect(), p = box.getBoundingClientRect(), S = el('touchsafe').getBoundingClientRect(), fit = (x, a, b) => Math.max(a, Math.min(b, x)), below = r.bottom + 8 + p.height <= S.bottom - 6;
    box.style.left = `${fit(r.left + r.width / 2 - p.width / 2, S.left + 6, Math.max(S.left + 6, S.right - p.width - 6))}px`; box.style.top = `${fit(below ? r.bottom + 8 : r.top - 8 - p.height, S.top + 6, Math.max(S.top + 6, S.bottom - p.height - 6))}px`; };
  // every tile let go of, as if the system took the finger: a tile taken off the page would never hear it lift
  const free = () => { for (const [, h] of held) if (h.id) up(h.id, { type: 'touchcancel', timeStamp: performance.now() }); held.clear(); };
  const draw = from => { free(); const v = V(), list = at === 'tAll' ? restOf(v, side(v)).map(id => slotOf(id) >= 0 ? { g: slotOf(id) } : there(id) ? { id } : null).filter(Boolean) : group(v, at).c;
    const head = document.createElement('div'); head.className = 'hd'; if (at !== 'tAll') { head.textContent = group(v, at).n; if (from === 'tAll') { const b = document.createElement('button'); b.className = 'bk'; b.dataset.back = '1'; b.textContent = W().back; head.prepend(b); } }
    const g = document.createElement('div'); g.className = 'gr'; g.style.setProperty('--n', columns(list.length, innerWidth)); g.append(...list.map(o => tile(v, o))); if (!list.length) g.textContent = W().empty; box.replaceChildren(...(at === 'tAll' ? [] : [head]), g); box.dataset.from = from; box.hidden = false; api.sync(); place(from); };
  const stop = () => { run++; };
  // every command of a group in its turn: a tap of each, a moment apart, until the panel or the battle says stop
  const all = async g => { const me = ++run, wait = ms => new Promise(r => setTimeout(r, ms)); for (const c of g.c) { if (me !== run) return; if (c.o) { if (canOrder()) order(c.o, c.who); } else if (there(c.id)) { const id = real(c.id); down(id, { type: 'touchstart', timeStamp: performance.now() }); await wait(TAP); up(id, { type: me === run ? 'touchend' : 'touchcancel', timeStamp: performance.now() }); } await wait(GAP); } };
  const start = (id, from) => { const g = group(V(), id); if (!g) return; if (g.all) { api.close(); all(g); return; } at = id; draw(from); };
  const api = {
    get open() { return at; },
    toggle(id) { stop(); if (at && box.dataset.from === id) { api.close(); return; } api.close(); onOpen(); if (id === 'tAll') { at = id; draw(id); } else start(id, id); },
    close() { free(); at = null; box.hidden = true; },
    stop() { stop(); api.close(); },
    // what the buttons say now, said on their tiles
    sync() { if (!at) return; for (const b of box.querySelectorAll('.tkt')) { if (b.dataset.b) { const id = b.dataset.b, q = el(real(id)), t = face(id), s = note(id); if (b.children[1].textContent !== t) b.children[1].textContent = t; if (b.children[2].textContent !== s) b.children[2].textContent = s; b.classList.toggle('off', !there(id) || q.classList.contains('off')); } else if (b.dataset.o) b.classList.toggle('off', !canOrder()); } },
  };
  const over = (t, b) => { const e = document.elementFromPoint(t.clientX, t.clientY); return e && b.contains(e); };
  box.addEventListener('touchstart', e => { if (e.cancelable) e.preventDefault(); for (const t of e.changedTouches) { const b = t.target.closest && t.target.closest('button'); if (!b || [...held.values()].some(h => h.b === b)) continue; const h = { b, id: null }; held.set(t.identifier, h); b.classList.add('on'); if (b.dataset.b && there(b.dataset.b)) { h.id = real(b.dataset.b); down(h.id, e); } } }, { passive: false });
  const end = e => { if (e.cancelable) e.preventDefault(); let go = null; for (const t of e.changedTouches) { const h = held.get(t.identifier); if (!h) continue; held.delete(t.identifier); h.b.classList.remove('on'); if (h.id) up(h.id, e); if (e.type === 'touchcancel') continue;
      const d = h.b.dataset, from = box.dataset.from; if (!h.id && !over(t, h.b)) continue; if (d.back) { go = () => { at = 'tAll'; draw('tAll'); }; continue; } if (d.g != null) { go = () => start(`tG${d.g}`, from); continue; } if (d.o && canOrder()) order(d.o, d.who === 'all' ? 'all' : +d.who); else if (!h.id) continue; if (!held.size && !go) api.close(); } if (go) go(); };
  box.addEventListener('touchend', end, { passive: false }); box.addEventListener('touchcancel', end);
  // a tap on the open battle closes it; a finger that travels is looking about, and leaves it
  let tap = null; canvas.addEventListener('touchstart', e => { const t = e.changedTouches[0]; tap = at ? { id: t.identifier, x: t.clientX, y: t.clientY, t: e.timeStamp } : null; }, { passive: true });
  canvas.addEventListener('touchend', e => { const p = tap; tap = null; const t = p && [...e.changedTouches].find(q => q.identifier === p.id); if (t && !held.size && e.timeStamp - p.t < 250 && Math.hypot(t.clientX - p.x, t.clientY - p.y) < 10) api.close(); }, { passive: true });
  return api;
}
/* the page of the editor that makes groups. ed: the editor (its groups, and group(f) to change them); words; done: back to the buttons */
export function makeGroupSheet({ box, ed, words, done, click }) {
  let sel = 0; const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c])), W = () => words();
  const cur = list => list.find(g => g.k === sel) || null;
  const draw = () => { const w = W(), G = ed.groups, g = cur(G) || G[0]; if (g) sel = g.k;
    const cmd = (c, i) => `<div class="cmd"><span>${iconSvg(c.o || c.id)}${esc(c.o ? w.orders[c.o] : w.names[c.id])}</span>${c.o ? `<select data-who="${i}" aria-label="${esc(w.whoLabel)}">${['all', 0, 1, 2, 3, 4].map(k => `<option value="${k}"${k === c.who ? ' selected' : ''}>${esc(w.who({ n: k === 'all' ? 0 : k + 1 }))}</option>`).join('')}</select>` : ''}<button data-cut="${i}" aria-label="${esc(w.cut)}">×</button></div>`;
    box.innerHTML = `<div class="gl">${G.map(x => `<button data-sel="${x.k}" aria-pressed="${g && x.k === g.k}">${iconSvg(x.i)}<b>${esc(x.n)}</b></button>`).join('')}${G.length < GROUPS_MAX ? `<button data-new class="new">+ ${esc(w.new)}</button>` : ''}<button class="btn" id="tkGroupsDone" data-done>${esc(w.done)}</button></div><div class="gd">${g ? `<div class="ln"><input id="tkGroupName" maxlength="14" aria-label="${esc(w.name)}" value="${esc(g.n)}"><button data-del>${esc(w.del)}</button></div>
      <div class="ln ics">${GROUP_ICONS.map(k => `<button data-icon="${k}" aria-pressed="${k === g.i}">${iconSvg(k)}</button>`).join('')}</div>
      <div class="ln"><button data-all="0" aria-pressed="${!g.all}">${esc(w.opens)}</button><button data-all="1" aria-pressed="${!!g.all}">${esc(w.doesAll)}</button><button data-out aria-pressed="${!ed.isOff(`tG${g.k}`)}">${esc(w.out)}</button></div>
      ${g.c.map(cmd).join('')}<h3>${esc(w.addOrder)}</h3><div class="ln">${ORDERS.map(o => `<button data-add-o="${o}">${iconSvg(o)}${esc(w.orders[o])}</button>`).join('')}</div><h3>${esc(w.addAct)}</h3><div class="ln">${ACTS.map(a => `<button data-add="${a}">${iconSvg(a)}${esc(w.names[a])}</button>`).join('')}</div>` : `<p>${esc(w.first)}</p>`}</div>`; };
  const api = { open(k) { if (k != null) sel = k; box.hidden = false; draw(); }, close() { box.hidden = true; box.innerHTML = ''; }, get on() { return !box.hidden; } };
  const at = () => box.querySelector('.gd').scrollTop, change = f => { const y = at(); ed.group(G => { const g = cur(G); if (g) f(g, G); }); draw(); box.querySelector('.gd').scrollTop = y; };
  box.addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; const d = b.dataset; click();
    if ('done' in d) { api.close(); done(); } else if ('sel' in d) { sel = +d.sel; draw(); } else if ('new' in d) { ed.group(G => { const used = new Set(G.map(g => g.k)); sel = [0, 1, 2, 3, 4, 5].find(k => !used.has(k)); G.push({ k: sel, n: W().fresh({ n: sel + 1 }), i: GROUP_ICONS[sel], all: 0, c: [] }); }); draw(); }
    else if ('del' in d) { ed.group(G => { G.splice(G.findIndex(g => g.k === sel), 1); }); draw(); } else if (d.icon) change(g => { g.i = d.icon; }); else if (d.all) change(g => { g.all = +d.all; }); else if ('out' in d) { ed.pick(`tG${sel}`); ed.hide(); draw(); }
    else if (d.cut) change(g => { g.c.splice(+d.cut, 1); }); else if (d.addO) change(g => { g.c.push({ o: d.addO, who: 'all' }); }); else if (d.add) change(g => { g.c.push({ id: d.add }); }); });
  box.addEventListener('change', e => { const i = e.target.dataset.who; if (i != null) change(g => { g.c[i].who = e.target.value === 'all' ? 'all' : +e.target.value; }); });
  // a name typed: one thing to undo, and the page is not drawn again under the keyboard
  let typing = false; box.addEventListener('focusout', () => { typing = false; });
  box.addEventListener('input', e => { if (e.target.id !== 'tkGroupName') return; ed.group(G => { cur(G).n = e.target.value; }, typing); typing = true; box.querySelector(`[data-sel="${sel}"] b`).textContent = e.target.value; });
  return api;
}
