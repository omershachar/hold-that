// The board: the whiteboard everybody on this server shares, opened from the title. A column (Drafts, To do, Doing, Done or one somebody added) is a list of equal slots; a note dragged shows the slot it will land in, and pressed, it opens to be written on.
// It is there only where the page's own server keeps one (GET /api/info says board), so a desktop copy with no server has no button for it. What a change may be is beside/services/board/rules.js.
import { AREAS, BOARD, CLOTH, TAGS, inOrder, slotAt, slotY, tagParts, tagsIn } from './rules.js';
import { WORDS } from '../../../src/client/words.js';
import { NEWS, touches } from '../news/news.js';
import { store } from '../../../src/client/settings.js';
import { recorder, playButton, stopVoice } from './boardvoice.js';

const $ = id => document.getElementById(id), W = WORDS.board, EVERY = 2500, LINK = /https?:\/\/[^\s<>"']+/g;
// a part of the game has one colour everywhere on the board
const PART_HUES = { board: '#f5dc8a', watch: '#ff9a6b', tell: '#f3b79b', bots: '#b9e3a6', rooms: '#9fd6c8', ghost: '#d3c3f2', lab: '#8fd0a0', touch: '#bfe7f5', arms: '#ff8a8a', look: '#f2b6e0', menu: '#a9c4ff', friends: '#ffd08a' };
const daysAgo = at => Math.max(0, Math.floor((Date.now() - new Date(at).getTime()) / 864e5)), ageWord = at => { const d = daysAgo(at); return d ? W.days({ n: d }) : W.today; };
// the tags (rules.js), each in its colour. Only in the test room, where the agents read the Board: anywhere else @claude is a word like another, for nobody would answer it
const TAGGED = !!(import.meta.env && import.meta.env.VITE_TRY), TAG_HUES = { omer: '#f5dc8a', hillel: '#9fd6c8', claude: '#ffb08a', gemini: '#a9c4ff' };
const tagged = text => TAGGED ? tagParts(text).map(p => { if (typeof p === 'string') return p; const m = document.createElement('mark'); m.className = 'bd-tag'; m.textContent = p.text; m.style.setProperty('--hue', TAG_HUES[p.tag]); return m; }) : [text];
// text with its links as links (https and http only) and its tags as tags, everything else as text
function linked(text) { const out = []; let i = 0; for (const m of text.matchAll(LINK)) { if (m.index > i) out.push(...tagged(text.slice(i, m.index))); const a = document.createElement('a'); a.href = m[0]; a.textContent = m[0].replace(/^https?:\/\//, '').slice(0, 48); a.target = '_blank'; a.rel = 'noopener noreferrer'; out.push(a); i = m.index + m[0].length; } if (i < text.length) out.push(...tagged(text.slice(i))); return out; }
// Hebrew and Arabic read from the right, whoever's name stands before them
const wayOf = t => /^[^A-Za-z]*[\p{Script=Hebrew}\p{Script=Arabic}]/u.test(t || '') ? 'rtl' : 'ltr';
// the link that opens the Board at one note, on the address this page came from. A page that is not on https has no clipboard of its own: the old way, from a field
export const NOTE_LINK = /^#board(?:\/([a-z0-9]{4,12}))?$/, linkTo = id => `${location.origin}${location.pathname}#board/${id}`;
async function copied(text, near) { try { await navigator.clipboard.writeText(text); return true; } catch { const t = document.createElement('textarea'); t.value = text; t.style.cssText = 'position:fixed;opacity:0'; near.append(t); t.select(); let ok = false; try { ok = document.execCommand('copy'); } catch { } t.remove(); return ok; } }
const hasLink = n => [n.text, ...(n.says || []).map(s => s.text)].some(t => t.search(LINK) >= 0);
// a note's picture, or its film: small on the note (a film stands still there), whole and playing in the opened note
const picOf = (name, big) => { const film = /\.(webm|mp4)$/.test(name), m = document.createElement(film ? 'video' : 'img'); m.src = '/api/board/pic/' + name; if (film) { m.muted = true; m.playsInline = true; m.loop = true; m.preload = 'metadata'; if (big) { m.controls = true; m.autoplay = true; } } else { m.alt = ''; m.loading = 'lazy'; } m.draggable = false; return m; };
const chips = n => touches(n).map(k => { const c = document.createElement('em'); c.textContent = W.parts[k]; c.style.setProperty('--hue', PART_HUES[k]); return c; });
const HUES = ['#bfe7f5', '#f5dc8a', '#b9e3a6', '#f3b79b', '#d3c3f2', '#9fd6c8'], hueOf = by => HUES[[...by].reduce((h, c) => (h * 31 + c.codePointAt(0)) >>> 0, 3) % HUES.length];
// The cloth, wider than a phone upright: one surface with no edge, the columns side by side on it, all as long as the longest. Dragged on an empty place it moves, the wheel (or a pinch) brings it closer
// round the pointer; where it was is kept in this browser. Narrow, the columns are one under the other. Its pixels: a column is LANE wide, its heading HEAD high (style.css says the same)
const PAD = 14, HEAD = 56, LANE = CLOTH.w + 2 * PAD, ZOOM = [0.2, 2.5], OPEN_Z = 1.45;
// a note is carried only on purpose: with a mouse after CARRY px (under that it is a press with an unsteady hand, and opens the note), with a finger after HOLD ms without moving SLIP px (sooner it is a scroll).
// Done shows its newest FOLD notes, and the rest behind their number
const CARRY = 28, HOLD = 400, SLIP = 10, FOLD = 6;
// useSetup(share): puts a card's settings on (sharepage.js) and gives back the way to undo it
export function initBoard({ close, sound = () => { }, useSetup = null }) {
  const B = { v: -1, notes: [], lanes: [], open: null, press: null, drag: null, skip: false, old: false, timer: 0, up: false, busy: 0 }, els = new Map(), area = {}, vp = $('boardAreas'), V = { x: 0, y: 0, z: 1, set: false }, size = { w: 0, h: 0 };
  const listed = () => matchMedia('(max-width:700px)').matches, ids = () => [...AREAS, ...B.lanes.map(l => l.id)], nameOf = a => W.areas[a] || (B.lanes.find(l => l.id === a) || {}).name || '';
  // word: what the undo arrow says beside it, where it says anything
  const say = (text, undo = null, word = '') => { const s = $('boardNote'); s.textContent = text; if (undo) { const b = document.createElement('button'); b.type = 'button'; b.className = 'bd-undo'; b.setAttribute('aria-label', word || W.undo); b.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 7L4 12l5 5M4.5 12H15a5 5 0 0 1 0 10h-3"/></svg>'; if (word) { b.classList.add('named'); b.append(word); } b.onclick = undo; s.append(b); } };
  const cloth = document.createElement('div'); cloth.className = 'bd-cloth'; vp.append(cloth);
  function column(a) { const box = document.createElement('section'); box.className = 'bd-area'; box.dataset.area = a; const h = document.createElement('h3'), t = document.createElement('b'), n = document.createElement('i'); h.append(t, n); const add = document.createElement('button'); add.className = 'bd-add'; add.textContent = '+'; if (a === 'todo') add.dataset.main = ''; box.classList.toggle('bd-draft', a === 'draft'); add.onclick = () => write(a); h.append(add);
    // a column somebody added goes again only when nothing is in it
    let gone = null; if (!AREAS.includes(a)) { gone = document.createElement('button'); gone.className = 'bd-unlane'; gone.textContent = '×'; gone.onclick = async () => { sound(); await change({ op: 'unlane', id: a }); }; h.append(gone); }
    const pane = document.createElement('div'); pane.className = 'bd-pane'; box.append(h, pane); pane.addEventListener('dblclick', e => { if (e.target === pane) write(a); });
    let older = null; if (a === 'done') { older = document.createElement('button'); older.type = 'button'; older.className = 'bd-older'; older.onclick = () => { sound(); B.old = !B.old; draw(); }; pane.append(older); } return area[a] = { box, pane, n, t, add, gone, older }; }
  // the column anybody can add, after the last one: a plus, then a name
  const more = document.createElement('div'), moreGo = document.createElement('button'), moreForm = document.createElement('form'), moreName = document.createElement('input'), moreOk = document.createElement('button');
  more.className = 'bd-newlane'; moreGo.className = 'bd-newlane-go'; moreGo.textContent = '+ ' + W.newLane; moreName.className = 'field'; moreName.maxLength = BOARD.lane; moreName.placeholder = W.laneName; moreName.setAttribute('aria-label', W.laneName); moreName.autocomplete = 'off'; moreOk.className = 'btn'; moreOk.type = 'submit'; moreOk.textContent = W.laneAdd; moreForm.hidden = true; moreForm.append(moreName, moreOk); more.append(moreGo, moreForm);
  moreGo.onclick = () => { sound(); moreForm.hidden = false; moreGo.hidden = true; moreName.value = ''; moreName.focus({ preventScroll: true }); };
  const moreShut = () => { const was = !moreForm.hidden; moreForm.hidden = true; moreGo.hidden = false; if (was) moreGo.focus({ preventScroll: true }); return was; };
  moreForm.addEventListener('submit', async e => { e.preventDefault(); const name = moreName.value.trim(); if (!name) { moreName.focus(); return; } const r = await change({ op: 'lane', name }); if (r.ok) { sound(); moreShut(); if (area[r.id]) show(area[r.id].box, HEAD * 3); } });
  for (const a of AREAS) column(a);
  $('boardName').setAttribute('aria-label', W.name); $('boardBack').setAttribute('aria-label', W.back); $('boardBack').title = W.back;
  const me = () => $('boardName').value.trim();
  $('boardName').addEventListener('change', () => store.set('netName', me()));

  async function ask(body) {
    const r = await fetch('/api/board?a=5' + (body ? '' : `&v=${B.v}`), body ? { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ ...body, by: me() }) } : { cache: 'no-store' });
    if (r.status === 204) return { ok: true, same: true }; const o = await r.json().catch(() => ({})); return { ...o, code: r.status, ok: r.ok };
  }
  function take(o) { if (Array.isArray(o.notes) && o.v >= B.v) { B.v = o.v; B.notes = o.notes; B.lanes = Array.isArray(o.lanes) ? o.lanes : []; draw(); if (!V.set && !listed()) start(); } }
  // a change: the answer is the whole board as it now is, so what somebody else did meanwhile arrives with it
  async function change(body, why = W.why) { B.busy++; let o; try { o = await ask(body); } catch { o = { ok: false }; } B.busy--; take(o); if (!o.ok) { say(why[o.why] || (o.code === 429 ? W.why.often : W.why.lost)); draw(); } return o; }
  async function look() { clearTimeout(B.timer); if (!B.up) return; if (!document.hidden && !B.busy && !B.drag) { try { const o = await ask(); if (!B.busy) take(o); if (B.want && o.ok && !seek()) { B.want = null; say(W.linkGone); } if (B.lost) { B.lost = false; say(''); } } catch { B.lost = true; say(W.why.lost); } } if (B.up) B.timer = setTimeout(look, EVERY); }

  // the view: a point of the cloth (cx, cy) is on screen at (cx * z + x, cy * z + y) from the corner of the view
  const toCloth = (X, Y) => { const r = vp.getBoundingClientRect(); return [(X - r.left - V.x) / V.z, (Y - r.top - V.y) / V.z]; };
  let keep = 0;
  function view() {
    if (listed()) { cloth.style.transform = ''; vp.style.backgroundSize = vp.style.backgroundPosition = ''; films(); return; }
    const w = vp.clientWidth, h = vp.clientHeight, m = 80; V.x = Math.min(w - m, Math.max(m - size.w * V.z, V.x)); V.y = Math.min(h - m, Math.max(m - size.h * V.z, V.y)); // (never lost: some of it always shows)
    cloth.style.transform = `translate(${V.x}px,${V.y}px) scale(${V.z})`; vp.style.backgroundSize = `${18 * V.z}px ${18 * V.z}px`; vp.style.backgroundPosition = `${V.x}px ${V.y}px`; $('boardZoom').textContent = Math.round(V.z * 100) + '%';
    clearTimeout(keep); keep = setTimeout(() => store.set('boardView', { x: Math.round(V.x), y: Math.round(V.y), z: Math.round(V.z * 1000) / 1000 }), 300); films();
  }
  const zoomAt = (f, sx, sy) => { const z = Math.max(ZOOM[0], Math.min(ZOOM[1], V.z * f)); V.x = sx - (sx - V.x) * z / V.z; V.y = sy - (sy - V.y) * z / V.z; V.z = z; V.set = true; view(); };
  // everything in sight, as close as it fits (and never closer than as it is), above the controls so they cover nothing
  function fit() { const w = vp.clientWidth, h = vp.clientHeight, m = 16; if (!w || !h) return; const low = zc.offsetHeight + 12; V.z = Math.max(ZOOM[0], Math.min(1, (w - 2 * m) / size.w, (h - 2 * m - low) / size.fit)); V.x = (w - size.w * V.z) / 2; V.y = Math.max(m, (h - low - size.fit * V.z) / 2); V.set = true; view(); }
  // the first view: close enough to read from the chair (145%), the first column at the left; one column wide at most on a narrow window. Where the player left it last time is kept instead (V.set)
  function start() { const w = vp.clientWidth, h = vp.clientHeight, m = 16; if (!w || !h) return; V.z = Math.max(ZOOM[0], Math.min(OPEN_Z, (w - 2 * m) / LANE)); V.x = m; V.y = m; view(); }
  // brings a note or a column (the first ch pixels of it) into sight when it is not
  function show(e, ch = e.offsetHeight) { if (listed()) { e.scrollIntoView({ block: 'nearest' }); return; } let cx = 0, cy = 0; for (let p = e; p && p !== cloth; p = p.offsetParent) { cx += p.offsetLeft; cy += p.offsetTop; } const cw = e.offsetWidth, w = vp.clientWidth, h = vp.clientHeight, sx = cx * V.z + V.x, sy = cy * V.z + V.y; if (sx >= 0 && sy >= 0 && sx + cw * V.z <= w && sy + ch * V.z <= h) return; V.x = w / 2 - (cx + cw / 2) * V.z; V.y = Math.min(16, h / 2 - (cy + ch / 2) * V.z); V.set = true; view(); }
  cloth.addEventListener('focusin', e => { if (B.up && !B.drag && document.body.matches('.keymode,.padmode')) show(e.target); }); // (walked with keys or a pad: the cloth slides to what is lit)
  // a film on the cloth plays, muted, while at least half of it is in sight and it is near enough to see; otherwise it stands still
  function films() { const r = vp.getBoundingClientRect(), near = !listed() && V.z >= 0.6; for (const m of cloth.querySelectorAll('.bd-note video')) { const q = m.getBoundingClientRect(), seen = Math.max(0, Math.min(q.right, r.right) - Math.max(q.left, r.left)) * Math.max(0, Math.min(q.bottom, r.bottom) - Math.max(q.top, r.top)), on = near && q.width * q.height > 0 && seen >= q.width * q.height / 2; if (on && m.paused) m.play().catch(() => { }); else if (!on && !m.paused) m.pause(); } }

  // puts e where it belongs among its brothers, and touches nothing that is there already (a film goes on, the lit button stays lit)
  const seat = (box, e, before) => { if (e.parentNode !== box || e.nextSibling !== before) box.insertBefore(e, before); };
  function draw() {
    if (B.drag) return; const all = ids(), flat = listed(), lit = document.activeElement, there = new Set(B.notes.map(n => n.id));
    for (const a in area) if (!all.includes(a)) { area[a].box.remove(); delete area[a]; } for (const a of all) if (!area[a]) column(a);
    for (const [id, e] of els) if (!there.has(id)) { e.remove(); els.delete(id); }
    more.hidden = B.lanes.length >= BOARD.lanes; if (more.parentNode !== (flat ? cloth : zc)) (flat ? cloth : zc).append(more); // (the new column's button: at the foot of the list on a phone, in the control at the bottom otherwise)
    for (let i = all.length - 1, next = flat ? more : null; i >= 0; i--) { seat(cloth, area[all[i]].box, next); next = area[all[i]].box; }
    for (const a of all) {
      const here = inOrder(B.notes, a), c = area[a]; c.n.textContent = String(here.length || ''); c.t.textContent = nameOf(a); c.add.setAttribute('aria-label', W.addTo({ area: nameOf(a) })); if (c.gone) { c.gone.hidden = here.length > 0; c.gone.setAttribute('aria-label', W.unlane({ area: nameOf(a) })); }
      if (c.older) { c.older.hidden = here.length <= FOLD; c.older.textContent = W.older({ n: here.length - FOLD }); c.older.setAttribute('aria-expanded', B.old); }
      for (const n of here) paint(n);
      for (let i = here.length - 1, next = c.older; i >= 0; i--) { const e = els.get(here[i].id); e.hidden = !!c.older && !B.old && i >= FOLD; seat(c.pane, e, next); next = e; }
    }
    if (lit && lit !== document.activeElement && cloth.contains(lit) && !lit.hidden) lit.focus({ preventScroll: true });
    talk(); $('board').classList.toggle('bare', B.v >= 0 && !B.notes.length); size.w = cloth.offsetWidth; size.h = cloth.offsetHeight; size.fit = size.h - CLOTH.h - CLOTH.gap; view(); // (Fit all leaves out the free slot under the longest column)
  }
  // what is on a note
  function paint(n) {
    let e = els.get(n.id); if (!e) { e = document.createElement('button'); e.className = 'bd-note'; e.dataset.id = n.id; e.append(document.createElement('i'), document.createElement('span'), document.createElement('small')); els.set(n.id, e); hold(e); }
    if ((e.dataset.pic || '') !== (n.pic || '')) { e.dataset.pic = n.pic || ''; e.firstChild.replaceChildren(...(n.pic ? [picOf(n.pic)] : [])); }
    e.children[1].dir = wayOf(n.text); e.children[1].replaceChildren(...tagged(n.text || (n.voice ? W.voiceNote : ''))); e.children[1].classList.toggle('mute', !n.text); e.classList.toggle('said', !!n.voice); e.classList.toggle('setup', !!n.setup);
    if ((e.dataset.voice || '') !== (n.voice || '')) { e.dataset.voice = n.voice || ''; e.querySelector('.bd-play')?.remove(); if (n.voice) e.append(playButton(n.voice, n.secs || 1, 'span')); }
    e.children[2].textContent = [n.from || n.by || W.nobody, ageWord(n.at), ...(n.says && n.says.length ? [W.says({ n: n.says.length })] : []), ...(hasLink(n) ? [W.link] : [])].join(' · '); e.dataset.age = daysAgo(n.at) < 1 ? 'new' : daysAgo(n.at) < 7 ? 'week' : 'old'; e.classList.toggle('talked', !!(n.says && n.says.length)); e.style.setProperty('--hue', hueOf(n.from || n.by));
  }

  // ---- carrying a note. B.press is the button or finger that is down on one; B.drag the note in the air: a copy under the pointer, and an empty slot where it will land, the others making room in their order
  const within = (r, p) => p.x >= r.left && p.x < r.right && p.y >= r.top && p.y < r.bottom, lit = a => { for (const k in area) area[k].box.classList.toggle('over', k === a); };
  function hold(e) {
    e.addEventListener('pointerdown', ev => { if (ev.button || !ev.isPrimary || B.drag) return; B.skip = false; const p = B.press = { e, id: ev.pointerId, x: ev.clientX, y: ev.clientY, at: { x: ev.clientX, y: ev.clientY }, mouse: ev.pointerType === 'mouse', timer: 0 }; if (p.mouse) e.setPointerCapture(ev.pointerId); else p.timer = setTimeout(() => { if (B.press === p) raise(); }, HOLD); });
    e.addEventListener('pointermove', ev => { const p = B.press; if (!p || p.id !== ev.pointerId) return; p.at = { x: ev.clientX, y: ev.clientY }; if (B.drag) { aim(); return; } const far = Math.hypot(p.at.x - p.x, p.at.y - p.y); if (p.mouse ? far >= CARRY : far > SLIP) { if (p.mouse) raise(); else letGo(); } });
    e.addEventListener('pointerup', ev => { const p = B.press; if (!p || p.id !== ev.pointerId) return; if (B.drag) { p.at = { x: ev.clientX, y: ev.clientY }; aim(); land(true); } letGo(); });
    e.addEventListener('pointercancel', ev => { if (B.press && B.press.id === ev.pointerId) { land(false); letGo(); } });
    // (once a finger has picked a note up, the page under it does not scroll)
    e.addEventListener('touchmove', ev => { if (B.drag) ev.preventDefault(); }, { passive: false });
    // (the click that ends a carry or a pan is not a press; one from the keyboard, detail 0, always is)
    e.addEventListener('click', ev => { const skip = B.skip && ev.detail; B.skip = false; if (!skip) write(null, e.dataset.id); });
  }
  function letGo() { if (B.press) clearTimeout(B.press.timer); B.press = null; }
  const others = (a, id) => inOrder(B.notes, a).filter(n => n.id !== id);
  function raise() {
    const p = B.press, e = p.e, n = B.notes.find(m => m.id === e.dataset.id); if (!n || touch.size > 1) { letGo(); return; } touch.clear(); pan = null; vp.classList.remove('panning'); B.skip = true;
    const r = e.getBoundingClientRect(), copy = e.cloneNode(true), slot = document.createElement('div'); copy.classList.add('bd-lift'); copy.setAttribute('aria-hidden', 'true'); copy.tabIndex = -1; copy.style.width = e.offsetWidth + 'px'; slot.className = 'bd-slot';
    B.drag = { e, id: n.id, copy, slot, z: r.width / e.offsetWidth, dx: p.x - r.left, dy: p.y - r.top, home: { a: n.area, i: inOrder(B.notes, n.area).indexOf(n) }, to: null, raf: 0, last: 0 }; e.before(slot); e.classList.add('held'); $('board').append(copy); aim(); B.drag.raf = requestAnimationFrame(edge);
  }
  // the copy to the pointer, the empty slot to where it would land: over no column that is where it came from
  function aim() {
    const d = B.drag, p = B.press.at; d.copy.style.transform = `translate(${p.x - d.dx}px,${p.y - d.dy}px) scale(${d.z}) rotate(-1.5deg)`;
    const a = within(vp.getBoundingClientRect(), p) && ids().find(k => within(area[k].box.getBoundingClientRect(), p)); d.to = null;
    if (a) { const pane = area[a].pane, r = pane.getBoundingClientRect(); d.to = { a, i: slotAt((p.y - r.top) * pane.offsetHeight / r.height - PAD, others(a, d.id).filter(n => !els.get(n.id).hidden).length) }; }
    const s = d.to || d.home, after = others(s.a, d.id)[s.i]; const next = after ? els.get(after.id) : area[s.a].older; if (d.slot.parentNode !== area[s.a].pane || (d.slot.nextSibling !== next && !(d.slot.nextSibling === d.e && d.e.nextSibling === next))) area[s.a].pane.insertBefore(d.slot, next); lit(a);
  }
  // carried toward an edge, the cloth (narrow, the page) slides along (by time, not by frame: as fast on a slow machine): not for a note that was only picked up there, and no further than its own end
  function edge(t) {
    const d = B.drag; if (!d) return; const flat = listed(), r = flat ? { left: -1e9, right: 1e9, top: 0, bottom: innerHeight } : vp.getBoundingClientRect(), q = B.press, p = q.at, k = Math.min(48, (r.bottom - r.top) / 7), m = 16, w = vp.clientWidth, h = vp.clientHeight, dt = d.last ? Math.min(0.25, (t - d.last) / 1000) : 0; d.last = t;
    const sx = p.x < r.left + k && p.x < q.x - SLIP && V.x < m ? 1 : p.x > r.right - k && p.x > q.x + SLIP && V.x + size.w * V.z > w - m ? -1 : 0, sy = p.y < r.top + k && p.y < q.y - SLIP && (flat || V.y < m) ? 1 : p.y > r.bottom - k && p.y > q.y + SLIP && (flat || V.y + size.h * V.z > h - m) ? -1 : 0;
    if ((sx || sy) && dt) { if (flat) $('board').scrollTop -= sy * 600 * dt; else { V.x += sx * 800 * dt; V.y += sy * 800 * dt; view(); } aim(); } d.raf = requestAnimationFrame(edge);
  }
  // let go (yes) or cancelled: only a slot in a column, and another one than it came from, is a move. Everything else puts it back
  function land(yes) {
    const d = B.drag; if (!d) return; B.drag = null; cancelAnimationFrame(d.raf); d.copy.remove(); d.slot.remove(); d.e.classList.remove('held'); lit(null); letGo();
    if (yes && d.to && !(d.to.a === d.home.a && d.to.i === d.home.i)) move(d.id, d.to.a, d.to.i); else draw();
  }
  // a note to another slot (i; none: where the server puts a new one), shown at once, taken back when the server did not keep it, and an Undo offered: to between the notes it was between, unless somebody changed it since
  async function move(id, a, i = null) {
    const n = B.notes.find(m => m.id === id); if (!n) { draw(); return { ok: false }; } const list = inOrder(B.notes, n.area), k = list.indexOf(n), was = { area: n.area, x: n.x, y: n.y }, prev = list[k - 1], next = list[k + 1], place = i == null ? {} : { x: 0, y: slotY(others(a, id), a, i) };
    if (i != null) { Object.assign(n, { area: a, ...place }); draw(); sound(); } const o = await change({ op: 'move', id, area: a, ...place }); if (!o.ok) { Object.assign(n, was); draw(); return o; }
    const r = (B.notes.find(m => m.id === id) || {}).r;
    say('', async () => { say(''); const l = others(was.area, id), at = m => m ? l.findIndex(q => q.id === m.id) : -1, j = at(next) >= 0 ? at(next) : at(prev) >= 0 ? at(prev) + 1 : Math.min(k, l.length); sound(); await change({ op: 'move', id, area: was.area, x: 0, y: slotY(l, was.area, j), r }, { ...W.why, changed: W.why.since }); }, W.undoMove); return o;
  }
  // the cloth itself: one finger (or the mouse) on an empty place moves it, two bring it closer or farther, the wheel too
  const touch = new Map(); let pan = null;
  // the right button moves it from anywhere (over a note or a column too), and opens no menu
  vp.addEventListener('contextmenu', ev => { if (!listed() || ev.target.closest('.bd-note')) ev.preventDefault(); }); // (a finger held on a note picks it up, and opens no menu either)
  // (a finger that begins on a note and moves at once moves the cloth: only one held still picks the note up)
  vp.addEventListener('pointerdown', ev => { if (listed() || B.drag || ev.target.closest('.bd-zoom')) return; const on = ev.target.closest('.bd-note'), finger = on && ev.pointerType !== 'mouse' && !ev.target.closest('.bd-play'); if (ev.button === 2) { if (touch.size) return; } else if (ev.button || (!finger && ev.target.closest('.bd-note,button,input,form'))) return; touch.set(ev.pointerId, { x: ev.clientX, y: ev.clientY }); pan = { moved: false, id: ev.pointerId, slip: finger ? SLIP : 4 }; });
  vp.addEventListener('pointermove', ev => { const p = touch.get(ev.pointerId); if (!p || !pan) return; const r = vp.getBoundingClientRect();
    if (touch.size >= 2) { const [a, b] = [...touch.values()], d0 = Math.hypot(a.x - b.x, a.y - b.y), m0 = [(a.x + b.x) / 2, (a.y + b.y) / 2]; touch.set(ev.pointerId, { x: ev.clientX, y: ev.clientY }); const [c, d] = [...touch.values()], m1 = [(c.x + d.x) / 2, (c.y + d.y) / 2]; V.x += m1[0] - m0[0]; V.y += m1[1] - m0[1]; zoomAt(Math.hypot(c.x - d.x, c.y - d.y) / Math.max(1, d0), m1[0] - r.left, m1[1] - r.top); pan.moved = B.skip = true; return; }
    const dx = ev.clientX - p.x, dy = ev.clientY - p.y; if (!pan.moved && Math.hypot(dx, dy) < pan.slip) return; if (!pan.moved) { pan.moved = B.skip = true; vp.setPointerCapture(ev.pointerId); vp.classList.add('panning'); } touch.set(ev.pointerId, { x: ev.clientX, y: ev.clientY }); V.x += dx; V.y += dy; V.set = true; view(); });
  const lift = ev => { touch.delete(ev.pointerId); if (!touch.size) { pan = null; vp.classList.remove('panning'); } };
  vp.addEventListener('pointerup', lift); vp.addEventListener('pointercancel', lift);
  vp.addEventListener('wheel', ev => { if (listed() || ev.target.closest('.bd-zoom')) return; ev.preventDefault(); const r = vp.getBoundingClientRect(), dy = ev.deltaY * (ev.deltaMode === 1 ? 16 : 1); zoomAt(Math.exp(-dy * (ev.ctrlKey ? 0.01 : 0.0015)), ev.clientX - r.left, ev.clientY - r.top); }, { passive: false });
  // a note reached by Tab comes into sight; the view itself never scrolls (the cloth moves instead)
  vp.addEventListener('scroll', () => { if (!listed()) vp.scrollTop = vp.scrollLeft = 0; });
  vp.addEventListener('focusin', ev => { if (listed()) return; const n = ev.target.closest('.bd-note'); if (n && !B.press) show(n); });
  // the small fixed control: farther, closer, everything, as it is
  const zc = document.createElement('div'); zc.className = 'bd-zoom'; const zb = (text, label, go) => { const b = document.createElement('button'); b.type = 'button'; b.textContent = text; b.setAttribute('aria-label', label); b.title = label; b.onclick = () => { sound(); go(); }; zc.append(b); return b; };
  const mid = f => zoomAt(f, vp.clientWidth / 2, vp.clientHeight / 2);
  const zr = document.createElement('output'); zr.id = 'boardZoom'; zc.append(zr); zb('−', W.zoomOut, () => mid(1 / 1.25)); zb('+', W.zoomIn, () => mid(1.25)); zb(W.fit, W.fit, fit); zb('1:1', W.real, () => mid(1 / V.z)); vp.append(zc);
  { const v = store.get('boardView', null); if (v && Number.isFinite(v.x) && Number.isFinite(v.y) && Number.isFinite(v.z)) Object.assign(V, { x: v.x, y: v.y, z: Math.max(ZOOM[0], Math.min(ZOOM[1], v.z)), set: true }); }

  // the answers under the open note, oldest first, and the newest in view: drawn again only when there is another
  function talk() { const n = B.open && B.open.id && B.notes.find(m => m.id === B.open.id), box = $('boardTalk'), pic = $('boardPic'), pk = n && n.pic || ''; if (pic.dataset.k !== pk) { pic.dataset.k = pk; pic.replaceChildren(...(pk ? [picOf(pk, true)] : [])); } pic.hidden = !pk; box.hidden = !n; if (!n) return; const says = n.says || [], key = n.id + ':' + says.length + ':' + (says.length ? says[says.length - 1].at : ''); if (box.dataset.k === key) return; box.dataset.k = key;
    $('boardSays').replaceChildren(...(n.text.search(LINK) >= 0 ? [(() => { const li = document.createElement('li'); li.append(...linked(n.text).filter(x => x.tagName === 'A')); return li; })()] : []), ...says.map(s => { const li = document.createElement('li'), b = document.createElement('b'); b.textContent = s.by || W.nobody; b.style.setProperty('--hue', hueOf(s.by)); li.dir = wayOf(s.text); li.append(b, ' ', ...linked(s.text)); if (s.voice) li.append(' ', playButton(s.voice, s.secs || 1)); return li; })); $('boardSays').scrollTop = 1e6; }
  async function answer() { const id = B.open && B.open.id, text = $('boardSay').value.trim(); if (!id || B.saying) return; if (!text && !sayRec.pending) { $('boardSay').focus(); return; } B.saying = true; let v = {};
    if (sayRec.pending) { const u = await sayRec.upload(me()); if (!u) { B.saying = false; return; } v = u; } // (a recording that did not go stays, to be sent again)
    const r = await change({ op: 'say', id, text, ...v }); B.saying = false; if (r.ok) { sound(); $('boardSay').value = ''; sayRec.reset(); say(''); } $('boardSay').focus(); }
  const noteRec = recorder(), sayRec = recorder({ onSend: () => answer() }); $('boardRec').append(noteRec.el); $('boardSayRec').append(sayRec.el);
  // the one form: a new note (a: its column) or one that is there (id)
  function write(a, id = null) {
    const n = id && B.notes.find(m => m.id === id); if (id && !n) return; B.open = { a: n ? n.area : a, id, r: n && n.r }; sound(); $('boardText').value = n ? n.text : ''; $('boardAway').hidden = $('boardMove').hidden = !n; $('boardForm').hidden = false;
    if (TAGGED) $('boardForm').querySelector(n ? '.bd-say' : '.bd-head').append($('boardTags')); $('boardSay').value = ''; noteRec.reset(); sayRec.reset(); $('boardRec').hidden = !!n; $('boardUse').hidden = !(n && n.setup && useSetup); $('boardVoice').hidden = !(n && n.voice); $('boardVoice').replaceChildren(...(n && n.voice ? [playButton(n.voice, n.secs || 1)] : [])); $('boardTalk').dataset.k = ''; talk(); $('boardWhere').replaceChildren(...ids().map(k => { const b = document.createElement('button'); b.type = 'button'; b.textContent = nameOf(k); b.setAttribute('aria-pressed', k === B.open.a); b.onclick = () => { B.open.a = k; for (const c of $('boardWhere').children) c.setAttribute('aria-pressed', c === b); }; return b; })); $('boardText').focus(); say('');
  }
  // a note a link asked for: opened to be read, from its first answer, with no keyboard coming up over it on a phone
  function seek() { const n = B.notes.find(m => m.id === B.want); if (!n) return false; B.want = null; if (B.open && B.open.id === n.id) return true; if (els.get(n.id)?.hidden) { B.old = true; draw(); } if (els.get(n.id)) show(els.get(n.id)); write(n.area, n.id); $('boardSays').scrollTop = 0; $('boardClose').focus({ preventScroll: true }); return true; }
  $('boardClose').onclick = () => closeNote(); $('boardClose').setAttribute('aria-label', W.close);
  $('boardLink').onclick = async () => { const id = B.open && B.open.id, b = $('boardLink'); if (!id) return; sound(); if (!await copied(linkTo(id), $('boardForm'))) { $('boardSay').value = linkTo(id); $('boardSay').select(); return; } b.textContent = W.linkCopied; b.focus({ preventScroll: true }); setTimeout(() => { b.textContent = W.copyLink; }, 1600); };
  $('boardUse').onclick = () => { const n = B.open && B.notes.find(m => m.id === B.open.id); if (!n || !n.setup) return; sound(); const back = useSetup(n.setup); shut(); say(WORDS.set.share.taken, () => { sound(); back(); say(''); }, WORDS.set.share.undo); };
  function shut() { const id = B.open && B.open.id; B.open = null; noteRec.reset(); sayRec.reset(); stopVoice(); $('boardForm').hidden = true; (id && els.get(id) && !els.get(id).hidden && els.get(id) || area.todo.box.querySelector('.bd-add')).focus({ preventScroll: true }); }
  // what closing does: nothing changed, nothing sent; else the change is kept, and the form stays only when the server said no
  function dirty() { const o = B.open, text = $('boardText').value.trim(); if (!o) return false; if (!o.id) return !!text || noteRec.pending; const n = B.notes.find(m => m.id === o.id); return !!n && (n.text !== text && (!!text || !n.voice) || n.area !== o.a); }
  async function closeNote() { if (!B.open || B.saving) return; if (dirty()) await save(); else shut(); }
  async function save() {
    const o = B.open, text = $('boardText').value.trim(); if (!o || B.saving) return; const said = !o.id && noteRec.pending; if (!text && !said && !(o.id && (B.notes.find(m => m.id === o.id) || {}).voice)) { shut(); return; } B.saving = true; let r = { ok: true }, v = {};
    if (said) { const u = await noteRec.upload(me()); if (!u) { B.saving = false; return; } v = u; }
    if (!o.id) { r = await change({ op: 'add', text, area: o.a, ...v }); if (r.ok && els.get(r.id)) show(els.get(r.id)); }
    else { const n = B.notes.find(m => m.id === o.id); if (n && n.text !== text && (text || !n.voice)) r = await change({ op: 'edit', id: o.id, text, r: o.r }); if (r.ok && n && n.area !== o.a) r = await move(o.id, o.a); }
    B.saving = false; if (r.why === 'changed') { const n = B.notes.find(m => m.id === o.id); if (n) o.r = n.r; return; } if (r.ok) { sound(); shut(); } } // (what you wrote stays in the form when it was not kept)
  async function away() { const id = B.open && B.open.id; if (!id) return; const r = await change({ op: 'away', id }); if (!r.ok) return; shut(); say('', async () => { say(''); await change({ op: 'back', id }); }); }
  $('boardForm').addEventListener('submit', e => { e.preventDefault(); closeNote(); }); $('boardAway').onclick = away;
  // closing keeps what was changed (there is no Keep button): a click or tap that starts outside the form, Escape, Enter. A press that starts inside and ends outside (a drag across the edge) is not a click outside
  $('boardSayBtn').innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M10 7L4 12l6 5M4.5 12H14a6 6 0 0 1 6 6v1"/></svg><span></span>'; $('boardSayBtn').lastChild.textContent = W.say;
  addEventListener('pointerdown', e => { if (B.up && B.open && !$('boardForm').contains(e.target) && e.isPrimary !== false) closeNote(); }, true);
  // whom it is for, one press each: under the text of a new note, under the answer of one that is there
  if (TAGGED) { const row = document.createElement('div'); row.id = 'boardTags'; row.setAttribute('role', 'group'); row.setAttribute('aria-label', W.tags);
    row.append(...TAGS.map(t => { const b = document.createElement('button'); b.type = 'button'; b.className = 'bd-tag'; b.textContent = '@' + t; b.style.setProperty('--hue', TAG_HUES[t]);
      b.onclick = () => { const f = $(B.open && B.open.id ? 'boardSay' : 'boardText'), v = f.value.trimEnd(); if (!tagsIn(v).includes(t) && v.length + t.length + 2 <= BOARD.text) f.value = `${v}${v && ' '}@${t} `; sound(); f.focus(); }; return b; })); $('boardForm').querySelector('.bd-head').append(row); }
  $('boardSayBtn').onclick = answer; $('boardSay').maxLength = BOARD.text; $('boardSay').addEventListener('keydown', e => { if (e.key === 'Enter' && !e.isComposing) { e.preventDefault(); answer(); } });
  // what is live, always in sight: the version, when, and its first sentence; pressed, the versions before it, newest first, each with the parts of the game it touched
  const live = NEWS[0]; $('boardLive').firstChild.textContent = `${W.live} v${live.v}`; $('boardLive').children[1].append(ageWord(live.date + 'T12:00:00Z') + ' · ' + live.items[0], ...chips(live));
  $('boardLive').onclick = () => { const h = $('boardHist'), up = h.hidden; sound(); h.hidden = !up; $('boardLive').setAttribute('aria-expanded', up); if (up && !h.firstChild) h.append(...NEWS.slice(0, 14).map((n, i) => { const c = document.createElement('article'), t = document.createElement('h4'), tags = document.createElement('p'), ul = document.createElement('ul'); if (!i) c.className = 'now'; t.textContent = `v${n.v}`; const d = document.createElement('small'); d.textContent = n.date; t.append(d); tags.append(...chips(n)); for (const s of n.items) { const li = document.createElement('li'); li.textContent = s; ul.append(li); } c.append(t, tags, ul); return c; })); };
  $('boardText').maxLength = BOARD.text; $('boardName').maxLength = BOARD.name;
  $('boardText').addEventListener('keydown', e => { if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); closeNote(); } });
  addEventListener('resize', () => { if (B.up) { draw(); if (!V.set && !listed()) start(); } });
  return {
    open() { B.up = true; $('boardName').value = store.get('netName', '') || ''; $('boardForm').hidden = true; B.open = null; say(''); draw(); look(); },
    // the Board at one note: a link's
    goTo(id) { B.want = id; if (!B.up) this.open(); else if (!seek()) look(); },
    // the new-note form in Drafts, with words brought from Tell us (cut at the Board's length, at a word)
    compose(text) { this.open(); write('draft'); const t = String(text || '').replace(/\s+/g, ' ').trim(); $('boardText').value = t.length <= BOARD.text ? t : t.slice(0, BOARD.text).replace(/\s+\S*$/, ''); },
    // Esc and the pad's B: a note in the air goes back, else out of the form first, then out of the board
    back() { if (B.drag) { land(false); return; } if (moreShut()) return; if (B.open) closeNote(); else { B.up = false; clearTimeout(B.timer); for (const m of cloth.querySelectorAll('video')) m.pause(); stopVoice(); noteRec.reset(); sayRec.reset(); close(); } },
    get state() { return { v: B.v, notes: B.notes.length, lanes: B.lanes.length, writing: !!B.open, view: { x: V.x, y: V.y, z: V.z } }; },
  };
}
// whether the page's own server keeps a board
export async function boardHere() { if (!/^https?:$/.test(location.protocol)) return false; try { return !!(await (await fetch('/api/info', { cache: 'no-store' })).json()).board; } catch { return false; } }
