// Settings, Extras, "Your settings": what this player changed, under his name, to send, to put on the Board, or to bring in; and for the host, the button that makes it everyone's default (src/net/share.js, /api/setup)
import { $ } from './page.js'; import { esc } from './util.js'; import { WORDS } from './words.js'; import { store } from './settings.js'; import { BOARD } from '../net/board.js';
import { cleanShare, readShare, countOf } from '../net/share.js'; import { shareSays, cardText } from './sharesays.js';

const post = async (url, method, body) => { try { const r = await fetch(url, { method, headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) }), o = await r.json().catch(() => ({})); return { ...o, code: r.status, ok: r.ok }; } catch { return { ok: false }; } };
// everyone's default as this page's server has it, and whether this browser is the host's; null with no such server
export async function askEveryone() { if (!/^https?:$/.test(location.protocol)) return null; try { const r = await fetch('/api/setup', { cache: 'no-store' }); if (!r.ok) return null; const o = await r.json(); return o && 'setup' in o ? { setup: o.setup && cleanShare(o.setup), host: !!o.host } : null; } catch { return null; } }
// a card in the Board's column for settings, which is made when there is none (the To do column when there may be no more). Its id, or null
async function putCard(share) {
  const name = WORDS.set.share.lane, at = '/api/board?a=5', by = share.name, find = o => (o.lanes || []).find(l => l.name.toLowerCase() === name.toLowerCase());
  let o; try { o = await (await fetch(at, { cache: 'no-store' })).json(); } catch { return null; } let area = find(o)?.id;
  if (!area) { const r = await post(at, 'POST', { op: 'lane', name, by }); area = r.ok ? r.id : find(r)?.id || 'todo'; }
  const r = await post(at, 'POST', { op: 'add', area, by, text: cardText(shareSays(share, WORDS), BOARD.text), setup: share }); return r.ok ? r.id : null;
}
/* mine(): what the player changed, all(): the same against the game's own; take(share): puts one on and gives back the way to undo it; heard(setup): everyone's default was changed from here; board: whether there is one, goTo(id): to a card on it */
export function makeSharePage({ box, mine, all, take, heard, goTo, sound }) {
  let host = false, every = null, board = false, sheet = '', note = '', act = null, busy = false; const W = () => WORDS.set.share;
  const chip = (f, t, more = '') => `<button type="button" class="chip" data-f="${f}" ${busy ? 'disabled' : ''} ${more}>${esc(t)}</button>`;
  function draw(focus) {
    const w = W(), m = mine(), says = shareSays(m, WORDS), any = countOf(m) > 0, was = box.querySelector('#shareName'), f = focus || box.contains(document.activeElement) && document.activeElement.dataset.f, typed = was && was === document.activeElement;
    if (typed) return;
    box.innerHTML = `<h3>${esc(w.title)}</h3><div class="shr"><label for="shareName">${esc(w.name)}</label><input class="field" id="shareName" data-f="name" maxlength="20" autocomplete="off" spellcheck="false" value="${esc(store.get('netName', '') || '')}"></div>
      <p class="shl">${any ? says.map(s => `<span>${esc(s)}</span>`).join('') : esc(w.none)}</p>
      <div class="shb">${board && any ? chip('share', w.share) : ''}${any ? chip('copy', w.copy) : ''}${chip('paste', w.paste, `aria-expanded="${sheet === 'in'}"`)}</div>
      ${sheet ? `<textarea class="field" id="shareText" data-f="text" rows="4" spellcheck="false" autocapitalize="off" autocomplete="off" aria-label="${esc(w.paste)}" placeholder="${esc(w.here)}" ${sheet === 'in' ? '' : 'readonly'}>${sheet === 'in' ? '' : esc(JSON.stringify(m, null, 1))}</textarea>` : ''}
      ${host ? `<h3>${esc(w.every)}</h3><p class="shl" id="shareEvery">${every && countOf(every) ? shareSays(every, WORDS).map(s => `<span>${esc(s)}</span>`).join('') : esc(w.everyNone)}</p><div class="shb">${chip('all', w.all)}${every ? chip('own', w.own) : ''}</div>` : ''}
      <p class="shn" role="status">${esc(note)}${act ? chip('act', act.word) : ''}</p>`;
    const e = f && box.querySelector(`[data-f="${f}"]`); if (e) e.focus({ preventScroll: true });
  }
  const say = (t, a = null, focus) => { note = t; act = a; draw(focus); };
  const undoable = (t, back) => say(t, { word: W().undo, go: () => { back(); say(''); } }, 'act');
  async function setAll(share) { const before = every, r = await post('/api/setup', 'PUT', { setup: share }); if (!r.ok) { say(r.code === 403 ? W().notHost : W().lost); return; } every = r.setup; heard(every); say(share ? W().allDone : W().ownDone, { word: W().undo, go: async () => { const b = await post('/api/setup', 'PUT', { setup: before }); if (b.ok) { every = b.setup; heard(every); say(''); } else say(W().lost); } }, 'act'); }
  const GO = {
    async share() { const id = await putCard(mine()); say(id ? W().shared : W().lost, id ? { word: W().see, go: () => goTo(id) } : null, 'act'); },
    async copy() { const t = JSON.stringify(mine(), null, 1); try { await navigator.clipboard.writeText(t); sheet = ''; say(W().copied); } catch { sheet = 'out'; say(W().copyIt); const a = $('shareText'); a.focus(); a.select(); } },
    paste() { sheet = sheet === 'in' ? '' : 'in'; say('', null, sheet ? 'text' : 'paste'); }, all: () => setAll(all()), own: () => setAll(null), act: () => act && act.go(),
  };
  box.addEventListener('click', async e => { const b = e.target.closest('button[data-f]'); if (!b || busy || !GO[b.dataset.f]) return; sound(); busy = true; try { await GO[b.dataset.f](); } finally { busy = false; for (const x of box.querySelectorAll('button')) x.disabled = false; } });
  box.addEventListener('change', e => { if (e.target.id === 'shareName') store.set('netName', e.target.value.trim().slice(0, 20)); });
  box.addEventListener('input', e => { if (e.target.id !== 'shareText' || sheet !== 'in' || !e.target.value.trim()) return; const s = readShare(e.target.value); if (!s) { box.querySelector('.shn').textContent = W().bad; return; } sheet = ''; undoable(W().taken, take(s)); });
  return { draw: () => draw(), use: take, has(b) { board = b; if (box.offsetParent) this.open(); }, open() { sheet = ''; note = ''; act = null; draw(); if (board) askEveryone().then(o => { host = !!o && o.host; every = o && o.setup; draw(); }); } };
}
