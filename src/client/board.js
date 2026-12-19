// The board: the whiteboard everybody on this server shares, opened from the title. Notes lie where somebody put them, in Drafts, To do, Doing, Done or a column somebody added; dragged, they go where they are let go; pressed, they open to be written on.
// It is there only where the page's own server keeps one (GET /api/info says board), so a desktop copy with no server has no button for it. What a change may be is src/net/board.js.
import { AREAS, BOARD, CLOTH, layOut, openPlace } from '../net/board.js';
import { WORDS } from './words.js';
import { NEWS, touches } from './news.js';
import { store } from './settings.js';
import { recorder, playButton, stopVoice } from './boardvoice.js';

const $ = id => document.getElementById(id), W = WORDS.board, EVERY = 2500, LINK = /https?:\/\/[^\s<>"']+/g;
// a part of the game has one colour everywhere on the board
const PART_HUES = { board: '#f5dc8a', watch: '#ff9a6b', tell: '#f3b79b', bots: '#b9e3a6', rooms: '#9fd6c8', ghost: '#d3c3f2', lab: '#8fd0a0', touch: '#bfe7f5', arms: '#ff8a8a', look: '#f2b6e0', menu: '#a9c4ff', friends: '#ffd08a' };
const daysAgo = at => Math.max(0, Math.floor((Date.now() - new Date(at).getTime()) / 864e5)), ageWord = at => { const d = daysAgo(at); return d ? W.days({ n: d }) : W.today; };
// text with its links as links (https and http only), everything else as text
function linked(text) { const out = []; let i = 0; for (const m of text.matchAll(LINK)) { if (m.index > i) out.push(text.slice(i, m.index)); const a = document.createElement('a'); a.href = m[0]; a.textContent = m[0].replace(/^https?:\/\//, '').slice(0, 48); a.target = '_blank'; a.rel = 'noopener noreferrer'; out.push(a); i = m.index + m[0].length; } if (i < text.length) out.push(text.slice(i)); return out; }
const hasLink = n => [n.text, ...(n.says || []).map(s => s.text)].some(t => t.search(LINK) >= 0);
// a note's picture, or its film: small on the note (a film stands still there), whole and playing in the opened note
const picOf = (name, big) => { const film = /\.(webm|mp4)$/.test(name), m = document.createElement(film ? 'video' : 'img'); m.src = '/api/board/pic/' + name; if (film) { m.muted = true; m.playsInline = true; m.loop = true; m.preload = 'metadata'; if (big) { m.controls = true; m.autoplay = true; } } else { m.alt = ''; m.loading = 'lazy'; } m.draggable = false; return m; };
const chips = n => touches(n).map(k => { const c = document.createElement('em'); c.textContent = W.parts[k]; c.style.setProperty('--hue', PART_HUES[k]); return c; });
const HUES = ['#bfe7f5', '#f5dc8a', '#b9e3a6', '#f3b79b', '#d3c3f2', '#9fd6c8'], hueOf = by => HUES[[...by].reduce((h, c) => (h * 31 + c.codePointAt(0)) >>> 0, 3) % HUES.length];
// The cloth, wider than a phone upright: one surface with no edge, the columns side by side on it, each as long as it needs. Dragged on an empty place it moves, the wheel (or a pinch) brings it closer
// round the pointer; where it was is kept in this browser. Narrow, the columns are lists one under the other, as they always were. Its pixels: a column is LANE wide, its heading HEAD high, STEP from the next
const PAD = 14, HEAD = 56, LANE = CLOTH.inner + 2 * PAD, STEP = LANE + 28, ZOOM = [0.2, 2.5], OPEN_Z = 1.45;
export function initBoard({ close, sound = () => { } }) {
  const B = { v: -1, notes: [], lanes: [], open: null, drag: null, timer: 0, up: false, busy: 0 }, els = new Map(), area = {}, vp = $('boardAreas'), V = { x: 0, y: 0, z: 1, set: false }, size = { w: 0, h: 0 };
  const listed = () => matchMedia('(max-width:700px)').matches, ids = () => [...AREAS, ...B.lanes.map(l => l.id)], nameOf = a => W.areas[a] || (B.lanes.find(l => l.id === a) || {}).name || '';
  const say = (text, undo = null) => { const s = $('boardNote'); s.textContent = text; if (undo) { const b = document.createElement('button'); b.type = 'button'; b.className = 'bd-undo'; b.setAttribute('aria-label', W.undo); b.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 7L4 12l5 5M4.5 12H15a5 5 0 0 1 0 10h-3"/></svg>'; b.onclick = undo; s.append(b); } };
  const cloth = document.createElement('div'); cloth.className = 'bd-cloth'; vp.append(cloth);
  function column(a) { const box = document.createElement('section'); box.className = 'bd-area'; box.dataset.area = a; const h = document.createElement('h3'), t = document.createElement('b'), n = document.createElement('i'); h.append(t, n); const add = document.createElement('button'); add.className = 'bd-add'; add.textContent = '+'; if (a === 'todo') add.dataset.main = ''; box.classList.toggle('bd-draft', a === 'draft'); add.onclick = () => write(a); h.append(add);
    // a column somebody added goes again only when nothing is in it
    let gone = null; if (!AREAS.includes(a)) { gone = document.createElement('button'); gone.className = 'bd-unlane'; gone.textContent = '×'; gone.onclick = async () => { sound(); await change({ op: 'unlane', id: a }); }; h.append(gone); }
    const pane = document.createElement('div'); pane.className = 'bd-pane'; box.append(h, pane); pane.addEventListener('dblclick', e => { if (e.target === pane) write(a, place(a, e.clientX, e.clientY)); }); return area[a] = { box, pane, n, t, add, gone }; }
  // the column anybody can add, after the last one: a plus, then a name
  const more = document.createElement('div'), moreGo = document.createElement('button'), moreForm = document.createElement('form'), moreName = document.createElement('input'), moreOk = document.createElement('button');
  more.className = 'bd-newlane'; moreGo.className = 'bd-newlane-go'; moreGo.textContent = '+ ' + W.newLane; moreName.className = 'field'; moreName.maxLength = BOARD.lane; moreName.placeholder = W.laneName; moreName.setAttribute('aria-label', W.laneName); moreName.autocomplete = 'off'; moreOk.className = 'btn'; moreOk.type = 'submit'; moreOk.textContent = W.laneAdd; moreForm.hidden = true; moreForm.append(moreName, moreOk); more.append(moreGo, moreForm);
  moreGo.onclick = () => { sound(); moreForm.hidden = false; moreGo.hidden = true; moreName.value = ''; moreName.focus({ preventScroll: true }); };
  const moreShut = () => { const was = !moreForm.hidden; moreForm.hidden = true; moreGo.hidden = false; if (was) moreGo.focus({ preventScroll: true }); return was; };
  moreForm.addEventListener('submit', async e => { e.preventDefault(); const name = moreName.value.trim(); if (!name) { moreName.focus(); return; } const r = await change({ op: 'lane', name }); if (r.ok) { sound(); moreShut(); const at = ids().indexOf(r.id); if (at >= 0 && !listed()) show(at * STEP, 0, LANE, HEAD * 3); } });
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
  async function change(body) { B.busy++; let o; try { o = await ask(body); } catch { o = { ok: false }; } B.busy--; take(o); if (!o.ok) { say(W.why[o.why] || (o.code === 429 ? W.why.often : W.why.lost)); draw(); } return o; }
  async function look() { clearTimeout(B.timer); if (!B.up) return; if (!document.hidden && !B.busy && !B.drag) { try { const o = await ask(); if (!B.busy) take(o); if (B.lost) { B.lost = false; say(''); } } catch { B.lost = true; say(W.why.lost); } } if (B.up) B.timer = setTimeout(look, EVERY); }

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
  // brings a part of the cloth into sight, as it is or a little farther, when it is not
  function show(cx, cy, cw, ch) { const w = vp.clientWidth, h = vp.clientHeight, sx = cx * V.z + V.x, sy = cy * V.z + V.y; if (sx >= 0 && sy >= 0 && sx + cw * V.z <= w && sy + ch * V.z <= h) return; V.x = w / 2 - (cx + cw / 2) * V.z; V.y = Math.min(16, h / 2 - (cy + ch / 2) * V.z); V.set = true; view(); }
  // a film on the cloth plays, muted, while at least half of it is in sight and it is near enough to see; otherwise it stands still
  function films() { const r = vp.getBoundingClientRect(), near = !listed() && V.z >= 0.6; for (const m of cloth.querySelectorAll('.bd-note video')) { const q = m.getBoundingClientRect(), seen = Math.max(0, Math.min(q.right, r.right) - Math.max(q.left, r.left)) * Math.max(0, Math.min(q.bottom, r.bottom) - Math.max(q.top, r.top)), on = near && q.width * q.height > 0 && seen >= q.width * q.height / 2; if (on && m.paused) m.play().catch(() => { }); else if (!on && !m.paused) m.pause(); } }

  const at = new Map(); // where each note is on the cloth: { x, y, w, h, a }
  const place = (a, X, Y) => { const [cx, cy] = toCloth(X, Y), i = ids().indexOf(a); return { x: Math.max(0, Math.min(1, (cx - i * STEP - PAD - CLOTH.w / 2) / (CLOTH.inner - CLOTH.w))), y: Math.max(0, (cy - HEAD - PAD - 20) / CLOTH.yh) }; };
  function draw() {
    const all = ids(), flat = listed(), seen = new Set(), lay = new Map(); let foot = 0;
    for (const a in area) if (!all.includes(a)) { area[a].box.remove(); delete area[a]; } for (const a of all) if (!area[a]) column(a);
    for (const a of all) { const here = B.notes.filter(n => n.area === a), l = layOut(here); for (const [id, r] of l) { lay.set(id, { ...r, a }); foot = Math.max(foot, r.y + r.h); } const c = area[a]; c.n.textContent = String(here.length || ''); c.t.textContent = nameOf(a); c.add.setAttribute('aria-label', W.addTo({ area: nameOf(a) })); if (c.gone) { c.gone.hidden = here.length > 0; c.gone.setAttribute('aria-label', W.unlane({ area: nameOf(a) })); } }
    // every column as long as the longest, and a free row under it to drop on
    const tall = HEAD + 2 * PAD + Math.max(foot + CLOTH.gap + CLOTH.h, 3 * CLOTH.h); more.hidden = B.lanes.length >= BOARD.lanes; size.w = all.length * STEP - (STEP - LANE); size.h = tall; size.fit = HEAD + 2 * PAD + Math.max(foot, CLOTH.h); // (Fit all leaves out the free row)
    all.forEach((a, i) => { const { box, pane } = area[a]; cloth.append(box); box.style.left = flat ? '' : i * STEP + 'px'; box.style.width = flat ? '' : LANE + 'px'; pane.style.height = flat ? '' : tall - HEAD + 'px'; }); (flat ? cloth : zc).append(more); // (the new column's button: at the foot of the list on a phone, in the control at the bottom otherwise)
    const order = flat ? [...B.notes].sort((p, q) => (lay.get(p.id).y - lay.get(q.id).y) || (lay.get(p.id).x - lay.get(q.id).x)) : B.notes;
    for (const n of order) { seen.add(n.id); let e = els.get(n.id); if (!e) { e = document.createElement('button'); e.className = 'bd-note'; e.dataset.id = n.id; e.append(document.createElement('i'), document.createElement('span'), document.createElement('small')); els.set(n.id, e); hold(e); }
      const r = lay.get(n.id), i = all.indexOf(n.area); at.set(n.id, { x: i * STEP + PAD + r.x, y: HEAD + PAD + r.y, w: r.w, h: r.h, a: n.area }); if (B.drag && B.drag.e === e) continue; const pane = area[n.area].pane; if (flat || e.parentNode !== pane) pane.append(e);
      if ((e.dataset.pic || '') !== (n.pic || '')) { e.dataset.pic = n.pic || ''; e.firstChild.replaceChildren(...(n.pic ? [picOf(n.pic)] : [])); } e.classList.toggle('big', !!n.pic); e.children[1].textContent = n.text || (n.voice ? W.voiceNote : ''); e.classList.toggle('said', !!n.voice); if ((e.dataset.voice || '') !== (n.voice || '')) { e.dataset.voice = n.voice || ''; e.querySelector('.bd-play')?.remove(); if (n.voice) e.append(playButton(n.voice, n.secs || 1, 'span')); } e.firstChild.nextSibling.classList.toggle('mute', !n.text); e.children[2].textContent = [n.from || n.by || W.nobody, ageWord(n.at), ...(n.says && n.says.length ? [W.says({ n: n.says.length })] : []), ...(hasLink(n) ? [W.link] : [])].join(' · '); e.dataset.age = daysAgo(n.at) < 1 ? 'new' : daysAgo(n.at) < 7 ? 'week' : 'old'; e.classList.toggle('talked', !!(n.says && n.says.length)); e.style.setProperty('--hue', hueOf(n.from || n.by));
      Object.assign(e.style, flat ? { left: '', top: '', width: '', height: '' } : { left: PAD + r.x + 'px', top: PAD + r.y + 'px', width: r.w + 'px', height: r.h + 'px' }); }
    talk();
    for (const [id, e] of els) if (!seen.has(id)) { e.remove(); els.delete(id); at.delete(id); } $('board').classList.toggle('bare', B.v >= 0 && !B.notes.length);
    // the one moved last lies on top: the order of the list, without taking a note that is held or lit out of the page
    B.notes.forEach((n, i) => { els.get(n.id).style.zIndex = i + 1; }); view();
  }
  // the column under a point of the cloth: the nearest
  const laneAt = cx => { const all = ids(); return all[Math.max(0, Math.min(all.length - 1, Math.floor((cx + (STEP - LANE) / 2) / STEP)))]; };
  // a press that moves carries the note, the cloth sliding along near the edges; one that does not opens it. Narrow (a phone upright), the areas are lists: nothing is carried, a note is moved by its buttons
  function hold(e) {
    let from = null, pt = null, raf = 0; const lit = a => { for (const k in area) area[k].box.classList.toggle('over', k === a); };
    const follow = (f = from) => { const d = [(pt.x - f.x - (V.x - f.vx)) / V.z, (pt.y - f.y - (V.y - f.vy)) / V.z]; e.style.transform = `translate(${d[0]}px,${d[1]}px) rotate(-1.5deg)`; lit(laneAt(f.c.x + d[0] + f.c.w / 2)); return d; };
    let last = 0; const edge = t => { raf = 0; if (!B.drag || B.drag.e !== e) return; const r = vp.getBoundingClientRect(), k = 48, sx = pt.x < r.left + k ? 1 : pt.x > r.right - k ? -1 : 0, sy = pt.y < r.top + k ? 1 : pt.y > r.bottom - k ? -1 : 0, dt = last ? Math.min(0.25, (t - last) / 1000) : 0; last = t; if ((sx || sy) && dt) { V.x += sx * 800 * dt; V.y += sy * 800 * dt; view(); follow(); } raf = requestAnimationFrame(edge); }; // (by time, not by frame: as fast on a slow machine)
    e.addEventListener('pointerdown', ev => { if (ev.button || listed()) return; ev.stopPropagation(); const c = at.get(e.dataset.id); if (!c) return; from = { x: ev.clientX, y: ev.clientY, vx: V.x, vy: V.y, c, t: ev.timeStamp }; pt = { x: ev.clientX, y: ev.clientY }; e.setPointerCapture(ev.pointerId); });
    e.addEventListener('pointermove', ev => { if (!from) return; pt = { x: ev.clientX, y: ev.clientY }; if (!B.drag && Math.hypot(pt.x - from.x, pt.y - from.y) < 10) return; if (!B.drag) { B.drag = { e }; e.classList.add('held'); last = 0; } follow(); if (!raf) raf = requestAnimationFrame(edge); });
    const drop = ev => { if (!from) return; const was = from; from = null; cancelAnimationFrame(raf); raf = 0; if (!B.drag) return; pt = { x: ev.clientX, y: ev.clientY }; const d = follow(was); B.drag = null; e.classList.remove('held'); e.style.transform = ''; lit(null); moved = performance.now(); const n = B.notes.find(m => m.id === e.dataset.id); if (!n || ev.type === 'pointercancel') { draw(); return; }
      // a press with an unsteady hand is a press, not a carry (under 28 px is no carry at all): the note stays where it was and opens (a player tried nine times to open one, and moved it nine times)
      if (Math.hypot(pt.x - was.x, pt.y - was.y) < 28 && V.x === was.vx && V.y === was.vy) { draw(); write(null, null, n.id); return; }
      const cx = was.c.x + d[0], cy = was.c.y + d[1], a = laneAt(cx + was.c.w / 2), i = ids().indexOf(a), room = CLOTH.inner - was.c.w, p = { x: room > 0 ? Math.round(Math.max(0, Math.min(1, (cx - i * STEP - PAD) / room)) * 1000) / 1000 : 0, y: Math.round(Math.max(0, (cy - HEAD - PAD) / CLOTH.yh) * 1000) / 1000 };
      Object.assign(n, { area: a, ...p }); draw(); sound(); change({ op: 'move', id: n.id, area: a, ...p }); };
    let moved = -1e9; e.addEventListener('pointerup', drop); e.addEventListener('pointercancel', drop); e.addEventListener('click', () => { if (performance.now() - moved > 250) write(null, null, e.dataset.id); });
  }
  // the cloth itself: one finger (or the mouse) on an empty place moves it, two bring it closer or farther, the wheel too
  const touch = new Map(); let pan = null;
  // the right button moves it from anywhere (over a note or a column too), and opens no menu
  vp.addEventListener('contextmenu', ev => { if (!listed()) ev.preventDefault(); });
  vp.addEventListener('pointerdown', ev => { if (listed() || ev.target.closest('.bd-zoom')) return; if (ev.button === 2) { if (touch.size) return; } else if (ev.button || ev.target.closest('.bd-note,button,input,form')) return; touch.set(ev.pointerId, { x: ev.clientX, y: ev.clientY }); pan = { moved: false, id: ev.pointerId }; });
  vp.addEventListener('pointermove', ev => { const p = touch.get(ev.pointerId); if (!p || !pan) return; const r = vp.getBoundingClientRect();
    if (touch.size >= 2) { const [a, b] = [...touch.values()], d0 = Math.hypot(a.x - b.x, a.y - b.y), m0 = [(a.x + b.x) / 2, (a.y + b.y) / 2]; touch.set(ev.pointerId, { x: ev.clientX, y: ev.clientY }); const [c, d] = [...touch.values()], m1 = [(c.x + d.x) / 2, (c.y + d.y) / 2]; V.x += m1[0] - m0[0]; V.y += m1[1] - m0[1]; zoomAt(Math.hypot(c.x - d.x, c.y - d.y) / Math.max(1, d0), m1[0] - r.left, m1[1] - r.top); pan.moved = true; return; }
    const dx = ev.clientX - p.x, dy = ev.clientY - p.y; if (!pan.moved && Math.hypot(dx, dy) < 4) return; if (!pan.moved) { pan.moved = true; vp.setPointerCapture(ev.pointerId); vp.classList.add('panning'); } touch.set(ev.pointerId, { x: ev.clientX, y: ev.clientY }); V.x += dx; V.y += dy; V.set = true; view(); });
  const lift = ev => { touch.delete(ev.pointerId); if (!touch.size) { pan = null; vp.classList.remove('panning'); } };
  vp.addEventListener('pointerup', lift); vp.addEventListener('pointercancel', lift);
  vp.addEventListener('wheel', ev => { if (listed() || ev.target.closest('.bd-zoom')) return; ev.preventDefault(); const r = vp.getBoundingClientRect(), dy = ev.deltaY * (ev.deltaMode === 1 ? 16 : 1); zoomAt(Math.exp(-dy * (ev.ctrlKey ? 0.01 : 0.0015)), ev.clientX - r.left, ev.clientY - r.top); }, { passive: false });
  // a note reached by Tab comes into sight; the view itself never scrolls (the cloth moves instead)
  vp.addEventListener('scroll', () => { if (!listed()) vp.scrollTop = vp.scrollLeft = 0; });
  vp.addEventListener('focusin', ev => { if (listed()) return; const n = ev.target.closest('.bd-note'), c = n && at.get(n.dataset.id); if (c) show(c.x, c.y, c.w, c.h); });
  // the small fixed control: farther, closer, everything, as it is
  const zc = document.createElement('div'); zc.className = 'bd-zoom'; const zb = (text, label, go) => { const b = document.createElement('button'); b.type = 'button'; b.textContent = text; b.setAttribute('aria-label', label); b.title = label; b.onclick = () => { sound(); go(); }; zc.append(b); return b; };
  const mid = f => zoomAt(f, vp.clientWidth / 2, vp.clientHeight / 2);
  const zr = document.createElement('output'); zr.id = 'boardZoom'; zc.append(zr); zb('−', W.zoomOut, () => mid(1 / 1.25)); zb('+', W.zoomIn, () => mid(1.25)); zb(W.fit, W.fit, fit); zb('1:1', W.real, () => mid(1 / V.z)); vp.append(zc);
  { const v = store.get('boardView', null); if (v && Number.isFinite(v.x) && Number.isFinite(v.y) && Number.isFinite(v.z)) Object.assign(V, { x: v.x, y: v.y, z: Math.max(ZOOM[0], Math.min(ZOOM[1], v.z)), set: true }); }

  // the answers under the open note, oldest first, and the newest in view: drawn again only when there is another
  function talk() { const n = B.open && B.open.id && B.notes.find(m => m.id === B.open.id), box = $('boardTalk'), pic = $('boardPic'), pk = n && n.pic || ''; if (pic.dataset.k !== pk) { pic.dataset.k = pk; pic.replaceChildren(...(pk ? [picOf(pk, true)] : [])); } pic.hidden = !pk; box.hidden = !n; if (!n) return; const says = n.says || [], key = n.id + ':' + says.length + ':' + (says.length ? says[says.length - 1].at : ''); if (box.dataset.k === key) return; box.dataset.k = key;
    $('boardSays').replaceChildren(...(n.text.search(LINK) >= 0 ? [(() => { const li = document.createElement('li'); li.append(...linked(n.text).filter(x => typeof x !== 'string')); return li; })()] : []), ...says.map(s => { const li = document.createElement('li'), b = document.createElement('b'); b.textContent = s.by || W.nobody; b.style.setProperty('--hue', hueOf(s.by)); li.append(b, ' ', ...linked(s.text)); if (s.voice) li.append(' ', playButton(s.voice, s.secs || 1)); return li; })); $('boardSays').scrollTop = 1e6; }
  async function answer() { const id = B.open && B.open.id, text = $('boardSay').value.trim(); if (!id || B.saying) return; if (!text && !sayRec.pending) { $('boardSay').focus(); return; } B.saying = true; let v = {};
    if (sayRec.pending) { const u = await sayRec.upload(me()); if (!u) { B.saying = false; return; } v = u; } // (a recording that did not go stays, to be sent again)
    const r = await change({ op: 'say', id, text, ...v }); B.saying = false; if (r.ok) { sound(); $('boardSay').value = ''; sayRec.reset(); say(''); } $('boardSay').focus(); }
  const noteRec = recorder(), sayRec = recorder({ onSend: () => answer() }); $('boardRec').append(noteRec.el); $('boardSayRec').append(sayRec.el);
  // the one form: a new note (a: where, p: the place pressed, if one was) or one that is there (id)
  function write(a, p = null, id = null) {
    const n = id && B.notes.find(m => m.id === id); if (id && !n) return; B.open = { a: n ? n.area : a, p, id, r: n && n.r }; sound(); $('boardText').value = n ? n.text : ''; $('boardAway').hidden = !n; $('boardForm').hidden = false;
    $('boardSay').value = ''; noteRec.reset(); sayRec.reset(); $('boardRec').hidden = !!n; $('boardVoice').hidden = !(n && n.voice); $('boardVoice').replaceChildren(...(n && n.voice ? [playButton(n.voice, n.secs || 1)] : [])); $('boardTalk').dataset.k = ''; talk(); $('boardWhere').replaceChildren(...ids().map(k => { const b = document.createElement('button'); b.type = 'button'; b.textContent = nameOf(k); b.setAttribute('aria-pressed', k === B.open.a); b.onclick = () => { B.open.a = k; for (const c of $('boardWhere').children) c.setAttribute('aria-pressed', c === b); }; return b; })); $('boardText').focus(); say('');
  }
  function shut() { const id = B.open && B.open.id; B.open = null; noteRec.reset(); sayRec.reset(); stopVoice(); $('boardForm').hidden = true; (id && els.get(id) || area.todo.box.querySelector('.bd-add')).focus({ preventScroll: true }); }
  // what closing does: nothing changed, nothing sent; else the change is kept, and the form stays only when the server said no
  function dirty() { const o = B.open, text = $('boardText').value.trim(); if (!o) return false; if (!o.id) return !!text || noteRec.pending; const n = B.notes.find(m => m.id === o.id); return !!n && (n.text !== text && (!!text || !n.voice) || n.area !== o.a); }
  async function closeNote() { if (!B.open || B.saving) return; if (dirty()) await save(); else shut(); }
  async function save() {
    const o = B.open, text = $('boardText').value.trim(); if (!o || B.saving) return; const said = !o.id && noteRec.pending; if (!text && !said && !(o.id && (B.notes.find(m => m.id === o.id) || {}).voice)) { shut(); return; } B.saving = true; let r = { ok: true }, v = {};
    if (said) { const u = await noteRec.upload(me()); if (!u) { B.saving = false; return; } v = u; }
    if (!o.id) { const p = o.p || (([x, y]) => ({ x, y }))(openPlace(B.notes, o.a)); r = await change({ op: 'add', text, area: o.a, ...p, ...v }); if (r.ok && !listed()) { const c = at.get(r.id); if (c) show(c.x, c.y, c.w, c.h); } }
    else { const n = B.notes.find(m => m.id === o.id); if (n && n.text !== text && (text || !n.voice)) r = await change({ op: 'edit', id: o.id, text, r: o.r }); if (r.ok && n && n.area !== o.a) r = await change({ op: 'move', id: o.id, area: o.a }); }
    B.saving = false; if (r.why === 'changed') { const n = B.notes.find(m => m.id === o.id); if (n) o.r = n.r; return; } if (r.ok) { sound(); shut(); } } // (what you wrote stays in the form when it was not kept)
  async function away() { const id = B.open && B.open.id; if (!id) return; const r = await change({ op: 'away', id }); if (!r.ok) return; shut(); say('', async () => { say(''); await change({ op: 'back', id }); }); }
  $('boardForm').addEventListener('submit', e => { e.preventDefault(); closeNote(); }); $('boardAway').onclick = away;
  // closing keeps what was changed (there is no Keep button): a click or tap that starts outside the form, Escape, Enter. A press that starts inside and ends outside (a drag across the edge) is not a click outside
  $('boardSayBtn').innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M10 7L4 12l6 5M4.5 12H14a6 6 0 0 1 6 6v1"/></svg><span></span>'; $('boardSayBtn').lastChild.textContent = W.say;
  addEventListener('pointerdown', e => { if (B.up && B.open && !$('boardForm').contains(e.target) && e.isPrimary !== false) closeNote(); }, true);
  $('boardSayBtn').onclick = answer; $('boardSay').maxLength = BOARD.text; $('boardSay').addEventListener('keydown', e => { if (e.key === 'Enter' && !e.isComposing) { e.preventDefault(); answer(); } });
  // what is live, always in sight: the version, when, and its first sentence; pressed, the versions before it, newest first, each with the parts of the game it touched
  const live = NEWS[0]; $('boardLive').firstChild.textContent = `${W.live} v${live.v}`; $('boardLive').children[1].append(ageWord(live.date + 'T12:00:00Z') + ' · ' + live.items[0], ...chips(live));
  $('boardLive').onclick = () => { const h = $('boardHist'), up = h.hidden; sound(); h.hidden = !up; $('boardLive').setAttribute('aria-expanded', up); if (up && !h.firstChild) h.append(...NEWS.slice(0, 14).map((n, i) => { const c = document.createElement('article'), t = document.createElement('h4'), tags = document.createElement('p'), ul = document.createElement('ul'); if (!i) c.className = 'now'; t.textContent = `v${n.v}`; const d = document.createElement('small'); d.textContent = n.date; t.append(d); tags.append(...chips(n)); for (const s of n.items) { const li = document.createElement('li'); li.textContent = s; ul.append(li); } c.append(t, tags, ul); return c; })); };
  $('boardText').maxLength = BOARD.text; $('boardName').maxLength = BOARD.name;
  $('boardText').addEventListener('keydown', e => { if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); closeNote(); } });
  addEventListener('resize', () => { if (B.up) { draw(); if (!V.set && !listed()) start(); } });
  return {
    open() { B.up = true; $('boardName').value = store.get('netName', '') || ''; $('boardForm').hidden = true; B.open = null; say(''); draw(); look(); },
    // the new-note form in Drafts, with words brought from Tell us (cut at the Board's length, at a word)
    compose(text) { this.open(); write('draft'); const t = String(text || '').replace(/\s+/g, ' ').trim(); $('boardText').value = t.length <= BOARD.text ? t : t.slice(0, BOARD.text).replace(/\s+\S*$/, ''); },
    // Esc and the pad's B: out of the form first, then out of the board
    back() { if (moreShut()) return; if (B.open) closeNote(); else { B.up = false; clearTimeout(B.timer); for (const m of cloth.querySelectorAll('video')) m.pause(); stopVoice(); noteRec.reset(); sayRec.reset(); close(); } },
    get state() { return { v: B.v, notes: B.notes.length, lanes: B.lanes.length, writing: !!B.open, view: { x: V.x, y: V.y, z: V.z } }; },
  };
}
// whether the page's own server keeps a board
export async function boardHere() { if (!/^https?:$/.test(location.protocol)) return false; try { return !!(await (await fetch('/api/info', { cache: 'no-store' })).json()).board; } catch { return false; } }
