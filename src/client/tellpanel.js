// Tell us: the screen over a battle where a player reports a bug or an idea, by words or by voice, with the picture of the battle and where it was
// (src/net/report.js). It is there only where a report has somewhere to go: a page whose own server keeps an inbox (GET /api/info says
// inbox: true) sends it, and the desktop game, which has no server, saves it as one file the player passes on. The microphone
// is asked for by a press of Record and never before. main.js owns the state: it opens this, and is told when it closes.
import { makeReport, TELL } from '../net/report.js';
import { store } from './settings.js';
import { WORDS } from './words.js';
import { canHear, listen } from './voice.js';

const T = { way: null, rec: null, voice: null, shot: null, seconds: 0, timer: 0, kind: 'bug', ctx: null, busy: false, version: '', closed: () => { }, visit: 0 };
const $ = id => document.getElementById(id), W = WORDS.tell;
const desktop = () => window.holdthatDesktop && window.holdthatDesktop.saveReport ? window.holdthatDesktop : null;
export const tellOn = () => !!T.way; // known a moment after the page's start: until then, and where there is no way, F5 stays the browser's own

export async function initTell({ version, ready, closed }) {
  T.version = version; T.closed = closed;
  $('tellText').placeholder = W.text; $('tellText').maxLength = TELL.maxText; $('tellShot').alt = W.picture;
  for (const [id, word, n] of [['tellName', W.name, TELL.maxName], ['tellContact', W.contact, TELL.maxContact]]) { $(id).placeholder = word; $(id).setAttribute('aria-label', word); $(id).maxLength = n; }
  $('tellText').setAttribute('aria-label', W.text);
  for (const b of $('tellKinds').children) b.onclick = () => kind(b.dataset.kind);
  $('tellRec').onclick = () => { if (T.rec) stop(); else if (!T.busy) record(); }; $('tellSend').onclick = tellSend; $('tellClose').onclick = closeTell;
  if (desktop()) T.way = 'file';
  else if (/^https?:$/.test(location.protocol)) { try { if ((await (await fetch('/api/info', { cache: 'no-store' })).json()).inbox) T.way = 'server'; } catch { } }
  ready();
}
function kind(k) { T.kind = k; for (const b of $('tellKinds').children) b.setAttribute('aria-pressed', b.dataset.kind === k); }

// c: { canvas, world, side, online, room }: the canvas as it was just drawn
export function openTell(c) {
  T.ctx = c; T.voice = null; T.seconds = 0; T.busy = false; T.visit++; kind('bug');
  // never wider than 1600: a 4K screen's picture would be over what a report may hold
  try { const k = Math.min(1, 1600 / c.canvas.width), p = document.createElement('canvas'); p.width = Math.round(c.canvas.width * k); p.height = Math.round(c.canvas.height * k); p.getContext('2d').drawImage(c.canvas, 0, 0, p.width, p.height); T.shot = p.toDataURL('image/jpeg', 0.7); if (T.shot.length > TELL.maxShot) T.shot = null; } catch { T.shot = null; }
  $('tellShot').hidden = !T.shot; if (T.shot) $('tellShot').src = T.shot; else $('tellShot').removeAttribute('src');
  $('tellText').value = ''; $('tellName').value = store.get('tellName', ''); $('tellContact').value = store.get('tellContact', '');
  $('tellRecRow').hidden = !canHear(); // plain http has no microphone
  $('tellRec').textContent = W.record; $('tellSec').textContent = ''; $('tellSend').disabled = false; $('tellSend').textContent = T.way === 'file' ? W.save : W.send; $('tellNote').textContent = T.way === 'file' ? W.noteFile : W.note;
  mineShow();
}
export function closeTell() { T.visit++; stop(); T.rec = null; T.voice = null; $('tellRecRow').classList.remove('live'); T.closed(); }

async function record() {
  const visit = T.visit, gone = () => visit !== T.visit || T.busy, t0 = () => Math.floor((performance.now() - at) / 1000); let at = 0;
  $('tellRec').disabled = true; const v = await listen(); $('tellRec').disabled = false;
  if (gone()) { if (v) v.drop(); return; } // closed or sent while the browser was asking
  if (!v) { $('tellSec').textContent = W.noMic; return; }
  T.voice = null; at = performance.now();
  // done: the voice is ready to send. tellSend waits for it
  const done = v.done.then(({ voice, seconds: s }) => { clearInterval(T.timer); if (visit !== T.visit) return; T.voice = voice; T.rec = null; $('tellRecRow').classList.remove('live'); $('tellRec').textContent = voice ? W.again : W.record; $('tellSec').textContent = voice ? W.kept({ s }) : W.noMic; });
  T.rec = { stop: v.stop, done }; $('tellRecRow').classList.add('live'); $('tellRec').textContent = W.stop; $('tellSec').textContent = W.live({ s: 0 });
  T.timer = setInterval(() => { $('tellSec').textContent = W.live({ s: t0() }); if (t0() >= TELL.maxSeconds) stop(); }, 250);
}
function stop() { const v = T.rec; if (!v) return Promise.resolve(); v.stop(); return v.done; }

// one report on its way: { ok, file (the desktop game's: where it was saved) } or { ok: false, why: a word of WORDS.tell }
// quiet (the watch): the desktop game saves it and opens no folder over the fight; the pause's Your notes does (openNotes)
export async function sendReport(body, quiet = false) {
  if (T.way === 'file') { const file = await desktop().saveReport(JSON.stringify(body), quiet).catch(() => null); if (file) store.set('tellKept', true); return file ? { ok: true, file } : { ok: false, why: 'notSaved' }; }
  try {
    const res = await fetch('/api/report', { signal: AbortSignal.timeout(20000), method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
    if (!res.ok) return { ok: false, why: res.status === 429 ? 'often' : res.status === 507 ? 'full' : 'failed' };
    store.set('tellMine', [(await res.json()).id, ...mine()].slice(0, 20)); return { ok: true };
  } catch { return { ok: false, why: 'failed' }; }
}
export const tellKeeps = () => T.way === 'file', hasNotes = () => tellKeeps() && !!window.holdthatDesktop.openReports && !!store.get('tellKept', false), openNotes = () => window.holdthatDesktop.openReports();
// the report as a battle stands right now, for the watch: no words yet, and the name the player last gave. c: as openTell's
export const reportNow = c => makeReport({ kind: 'other', name: store.get('tellName', ''), contact: store.get('tellContact', ''), world: c.world, side: c.side, ctx: buildOf(c) });
const buildOf = c => ({ version: T.version, online: c.online, room: c.room, ua: navigator.userAgent, screen: `${innerWidth}x${innerHeight}@${devicePixelRatio}` });

export async function tellSend() {
  if (T.busy) return; T.busy = true; $('tellSend').disabled = true; const visit = T.visit, note = $('tellNote'), again = word => { if (visit !== T.visit) return; note.textContent = word; T.busy = false; $('tellSend').disabled = false; };
  await stop(); if (visit !== T.visit) return;
  const text = $('tellText').value, name = $('tellName').value, contact = $('tellContact').value; if (!text.trim() && !T.voice) { again(W.empty); return; }
  store.set('tellName', name); store.set('tellContact', contact); const c = T.ctx;
  const body = makeReport({ kind: T.kind, text, name, contact, shot: T.shot, voice: T.voice, world: c.world, side: c.side, ctx: buildOf(c) });
  if (T.way !== 'file') note.textContent = W.sending;
  const r = await sendReport(body); if (visit !== T.visit) return; if (!r.ok) { again(W[r.why]); return; }
  if (r.file) { note.textContent = W.saved({ file: r.file }); return; } // it stays on the screen until the player has read it: the file still has to be passed on
  note.textContent = W.sent; setTimeout(() => { if (visit === T.visit) closeTell(); }, 1600);
}

const mine = () => { const m = store.get('tellMine', []); return Array.isArray(m) ? m.filter(x => typeof x === 'string') : []; };
// what became of this player's last reports, with the questions asked about them
async function mineShow() {
  const box = $('tellMine'), visit = T.visit; box.textContent = ''; if (T.way !== 'server' || !mine().length) return;
  const rows = (await Promise.all(mine().slice(0, 3).map(id => fetch(`/api/report/${id}`, { cache: 'no-store' }).then(r => r.ok ? r.json() : null).catch(() => null)))).filter(Boolean); if (visit !== T.visit || !rows.length) return;
  const line = t => { const d = document.createElement('div'); d.textContent = t; box.append(d); }; line(W.mine);
  for (const r of rows) { line(`${r.id}: ${W.status[r.status] || r.status}`); for (const q of r.questions) line(q.q); }
}
