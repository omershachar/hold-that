// The board: the whiteboard everybody on this server shares, opened from the title. Notes lie where somebody put them, in To do, Doing or Done; dragged, they go where they are let go; pressed, they open to be written on.
// It is there only where the page's own server keeps one (GET /api/info says board), so a desktop copy with no server has no button for it. What a change may be is src/net/board.js.
import { AREAS, BOARD, openPlace } from '../net/board.js';
import { WORDS } from './words.js';
import { NEWS, touches } from './news.js';
import { store } from './settings.js';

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
export function initBoard({ close, sound = () => { } }) {
  const B = { v: -1, notes: [], open: null, drag: null, timer: 0, up: false, busy: 0 }, els = new Map(), area = {};
  const say = (text, undo = null) => { const s = $('boardNote'); s.textContent = text; if (undo) { const b = document.createElement('button'); b.className = 'btn ghost'; b.textContent = W.undo; b.onclick = undo; s.append(' ', b); } };
  for (const a of AREAS) { const box = document.createElement('section'); box.className = 'bd-area'; box.dataset.area = a; const h = document.createElement('h3'); h.textContent = W.areas[a]; const n = document.createElement('i'); h.append(n); const add = document.createElement('button'); add.className = 'bd-add'; add.textContent = '+'; add.setAttribute('aria-label', W.addTo({ area: W.areas[a] })); if (a === 'todo') add.dataset.main = ''; box.classList.toggle('bd-draft', a === 'draft'); add.onclick = () => write(a); h.append(add);
    const pane = document.createElement('div'); pane.className = 'bd-pane'; box.append(h, pane); $('boardAreas').append(box); area[a] = { box, pane, n }; pane.addEventListener('dblclick', e => { if (e.target === pane) write(a, place(a, e.clientX, e.clientY)); }); }
  const me = () => $('boardName').value.trim();
  $('boardName').addEventListener('change', () => store.set('netName', me()));

  async function ask(body) {
    const r = await fetch('/api/board?a=4' + (body ? '' : `&v=${B.v}`), body ? { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ ...body, by: me() }) } : { cache: 'no-store' });
    if (r.status === 204) return { ok: true, same: true }; const o = await r.json().catch(() => ({})); return { ...o, code: r.status, ok: r.ok };
  }
  function take(o) { if (Array.isArray(o.notes) && o.v >= B.v) { B.v = o.v; B.notes = o.notes; draw(); } }
  // a change: the answer is the whole board as it now is, so what somebody else did meanwhile arrives with it
  async function change(body) { B.busy++; let o; try { o = await ask(body); } catch { o = { ok: false }; } B.busy--; take(o); if (!o.ok) { say(W.why[o.why] || (o.code === 429 ? W.why.often : W.why.lost)); draw(); } return o; }
  async function look() { clearTimeout(B.timer); if (!B.up) return; if (!document.hidden && !B.busy && !B.drag) { try { const o = await ask(); if (!B.busy) take(o); if (B.lost) { B.lost = false; say(''); } } catch { B.lost = true; say(W.why.lost); } } if (B.up) B.timer = setTimeout(look, EVERY); }

  const size = pane => [Math.max(1, pane.clientWidth - noteW()), Math.max(1, pane.clientHeight - 84)], noteW = () => Math.max(110, Math.min(220, area.todo.pane.clientWidth * 0.46)); // (two always fit side by side)
  const place = (a, X, Y) => { const r = area[a].pane.getBoundingClientRect(), [w, h] = size(area[a].pane); return { x: Math.max(0, Math.min(1, (X - r.left - noteW() / 2) / w)), y: Math.max(0, Math.min(1, (Y - r.top - 30) / h)) }; };
  const put = (e, n) => { const [w, h] = size(area[n.area].pane); e.style.left = `${Math.round(n.x * w)}px`; e.style.top = `${Math.round(n.y * h)}px`; };
  function draw() {
    $('board').style.setProperty('--note', noteW() + 'px'); const seen = new Set(); for (const a of AREAS) area[a].n.textContent = String(B.notes.filter(n => n.area === a).length || '');
    for (const n of B.notes) { seen.add(n.id); let e = els.get(n.id); if (!e) { e = document.createElement('button'); e.className = 'bd-note'; e.dataset.id = n.id; e.append(document.createElement('i'), document.createElement('span'), document.createElement('small')); els.set(n.id, e); hold(e); }
      if (B.drag && B.drag.e === e) continue; const pane = area[n.area].pane; if (e.parentNode !== pane) pane.append(e); if ((e.dataset.pic || '') !== (n.pic || '')) { e.dataset.pic = n.pic || ''; e.firstChild.replaceChildren(...(n.pic ? [picOf(n.pic)] : [])); } e.children[1].textContent = n.text; e.lastChild.textContent = [n.from || n.by || W.nobody, ageWord(n.at), ...(n.says && n.says.length ? [W.says({ n: n.says.length })] : []), ...(hasLink(n) ? [W.link] : [])].join(' · '); e.dataset.age = daysAgo(n.at) < 1 ? 'new' : daysAgo(n.at) < 7 ? 'week' : 'old'; e.classList.toggle('talked', !!(n.says && n.says.length)); e.style.setProperty('--hue', hueOf(n.from || n.by)); put(e, n); }
    talk();
    for (const [id, e] of els) if (!seen.has(id)) { e.remove(); els.delete(id); } $('board').classList.toggle('bare', B.v >= 0 && !B.notes.length);
    // the one moved last lies on top: the order of the list, without taking a note that is held or lit out of the page
    B.notes.forEach((n, i) => { els.get(n.id).style.zIndex = i + 1; });
  }
  // a press that moves carries the note; one that does not opens it. Narrow (a phone upright), the areas are lists: nothing is carried, a note is moved by its buttons
  function hold(e) {
    let from = null; const listed = () => getComputedStyle(e).position === 'static';
    e.addEventListener('pointerdown', ev => { if (ev.button || listed()) return; from = { x: ev.clientX, y: ev.clientY, r: e.getBoundingClientRect() }; e.setPointerCapture(ev.pointerId); });
    e.addEventListener('pointermove', ev => { if (!from) return; const dx = ev.clientX - from.x, dy = ev.clientY - from.y; if (!B.drag && Math.hypot(dx, dy) < 6) return; if (!B.drag) { B.drag = { e }; e.classList.add('held'); } e.style.transform = `translate(${dx}px,${dy}px) rotate(-1.5deg)`; const a = under(ev.clientX); for (const k of AREAS) area[k].box.classList.toggle('over', k === a); });
    const drop = ev => { if (!from) return; const was = from; from = null; if (!B.drag) return; B.drag = null; e.classList.remove('held'); e.style.transform = ''; for (const k of AREAS) area[k].box.classList.remove('over'); moved = performance.now(); const n = B.notes.find(m => m.id === e.dataset.id); if (!n || ev.type === 'pointercancel') { draw(); return; }
      const a = under(ev.clientX), p = place(a, was.r.left + was.r.width / 2 + ev.clientX - was.x, was.r.top + 30 + ev.clientY - was.y); Object.assign(n, { area: a, ...p }); draw(); sound(); change({ op: 'move', id: n.id, area: a, ...p }); };
    let moved = -1e9; e.addEventListener('pointerup', drop); e.addEventListener('pointercancel', drop); e.addEventListener('click', () => { if (performance.now() - moved > 250) write(null, null, e.dataset.id); });
  }
  const under = X => AREAS.reduce((b, a) => { const r = area[a].box.getBoundingClientRect(), d = Math.max(r.left - X, X - r.right, 0); return d < b[1] ? [a, d] : b; }, [AREAS[0], 1e9])[0];

  // the answers under the open note, oldest first, and the newest in view: drawn again only when there is another
  function talk() { const n = B.open && B.open.id && B.notes.find(m => m.id === B.open.id), box = $('boardTalk'), pic = $('boardPic'), pk = n && n.pic || ''; if (pic.dataset.k !== pk) { pic.dataset.k = pk; pic.replaceChildren(...(pk ? [picOf(pk, true)] : [])); } pic.hidden = !pk; box.hidden = !n; if (!n) return; const says = n.says || [], key = n.id + ':' + says.length + ':' + (says.length ? says[says.length - 1].at : ''); if (box.dataset.k === key) return; box.dataset.k = key;
    $('boardSays').replaceChildren(...says.map(s => { const li = document.createElement('li'), b = document.createElement('b'); b.textContent = s.by || W.nobody; b.style.setProperty('--hue', hueOf(s.by)); li.append(b, ' ', ...linked(s.text)); return li; })); $('boardSays').scrollTop = 1e6; }
  async function answer() { const id = B.open && B.open.id, text = $('boardSay').value.trim(); if (!id || B.saying) return; if (!text) { $('boardSay').focus(); return; } B.saying = true; const r = await change({ op: 'say', id, text }); B.saying = false; if (r.ok) { sound(); $('boardSay').value = ''; say(''); } $('boardSay').focus(); }
  // the one form: a new note (a: where, p: the place pressed, if one was) or one that is there (id)
  function write(a, p = null, id = null) {
    const n = id && B.notes.find(m => m.id === id); if (id && !n) return; B.open = { a: n ? n.area : a, p, id, r: n && n.r }; sound(); $('boardText').value = n ? n.text : ''; $('boardAway').hidden = !n; $('boardForm').hidden = false;
    $('boardSay').value = ''; $('boardTalk').dataset.k = ''; talk(); $('boardWhere').replaceChildren(...AREAS.map(k => { const b = document.createElement('button'); b.type = 'button'; b.textContent = W.areas[k]; b.setAttribute('aria-pressed', k === B.open.a); b.onclick = () => { B.open.a = k; for (const c of $('boardWhere').children) c.setAttribute('aria-pressed', c === b); }; return b; })); $('boardText').focus(); say('');
  }
  function shut() { const id = B.open && B.open.id; B.open = null; $('boardForm').hidden = true; (id && els.get(id) || area.todo.box.querySelector('.bd-add')).focus({ preventScroll: true }); }
  async function save() {
    const o = B.open, text = $('boardText').value.trim(); if (!o || B.saving) return; if (!text) { $('boardText').focus(); return; } B.saving = true; let r = { ok: true };
    if (!o.id) { const p = o.p || (([x, y]) => ({ x, y }))(openPlace(B.notes, o.a)); r = await change({ op: 'add', text, area: o.a, ...p }); }
    else { const n = B.notes.find(m => m.id === o.id); if (n && n.text !== text) r = await change({ op: 'edit', id: o.id, text, r: o.r }); if (r.ok && n && n.area !== o.a) r = await change({ op: 'move', id: o.id, area: o.a }); }
    B.saving = false; if (r.why === 'changed') { const n = B.notes.find(m => m.id === o.id); if (n) o.r = n.r; return; } if (r.ok) { sound(); shut(); } } // (what you wrote stays in the form when it was not kept)
  async function away() { const id = B.open && B.open.id; if (!id) return; const r = await change({ op: 'away', id }); if (!r.ok) return; shut(); say(W.gone, async () => { say(''); await change({ op: 'back', id }); }); }
  $('boardForm').addEventListener('submit', e => { e.preventDefault(); save(); }); $('boardAway').onclick = away; $('boardCancel').onclick = shut;
  $('boardSayBtn').onclick = answer; $('boardSay').maxLength = BOARD.text; $('boardSay').placeholder = W.sayHere; $('boardSay').addEventListener('keydown', e => { if (e.key === 'Enter' && !e.isComposing) { e.preventDefault(); answer(); } });
  // what is live, always in sight: the version, when, and its first sentence; pressed, the versions before it, newest first, each with the parts of the game it touched
  const live = NEWS[0]; $('boardLive').firstChild.textContent = `${W.live} v${live.v}`; $('boardLive').children[1].append(ageWord(live.date + 'T12:00:00Z') + ' · ' + live.items[0], ...chips(live));
  $('boardLive').onclick = () => { const h = $('boardHist'), up = h.hidden; sound(); h.hidden = !up; $('boardLive').setAttribute('aria-expanded', up); if (up && !h.firstChild) h.append(...NEWS.slice(0, 14).map((n, i) => { const c = document.createElement('article'), t = document.createElement('h4'), tags = document.createElement('p'), ul = document.createElement('ul'); if (!i) c.className = 'now'; t.textContent = `v${n.v}`; const d = document.createElement('small'); d.textContent = n.date; t.append(d); tags.append(...chips(n)); for (const s of n.items) { const li = document.createElement('li'); li.textContent = s; ul.append(li); } c.append(t, tags, ul); return c; })); };
  $('boardText').maxLength = BOARD.text; $('boardName').maxLength = BOARD.name;
  $('boardText').addEventListener('keydown', e => { if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); save(); } });
  addEventListener('resize', () => { if (B.up) draw(); });
  return {
    open() { B.up = true; $('boardName').value = store.get('netName', '') || ''; $('boardForm').hidden = true; B.open = null; say(''); draw(); look(); },
    // Esc and the pad's B: out of the form first, then out of the board
    back() { if (B.open) shut(); else { B.up = false; clearTimeout(B.timer); close(); } },
    get state() { return { v: B.v, notes: B.notes.length, writing: !!B.open }; },
  };
}
// whether the page's own server keeps a board
export async function boardHere() { if (!/^https?:$/.test(location.protocol)) return false; try { return !!(await (await fetch('/api/info', { cache: 'no-store' })).json()).board; } catch { return false; } }
