// Tell us: the screen over a battle where a player reports a bug or an idea, by words or by voice, with the picture of the battle and where it was
// (src/net/report.js). It is there only where a report has somewhere to go: a page whose own server keeps an inbox (GET /api/info says
// inbox: true) sends it, and the desktop game, which has no server, saves it as one file the player passes on. The microphone
// is asked for by a press of Record and never before. main.js owns the state: it opens this, and is told when it closes.
import { makeReport, battleMeta, usableVoice, TELL } from '../net/report.js';
import { store } from './settings.js';
import { WORDS } from './words.js';
import { listen } from './voice.js';
import { canRecord } from './util.js';

const T = { way: null, rec: null, voice: null, shot: null, seconds: 0, timer: 0, kind: 'bug', ctx: null, busy: false, version: '', closed: () => { }, toBoard: null, board: false, hear: null, visit: 0, gh: null, ghSure: false };
const $ = id => document.getElementById(id), W = WORDS.tell;
const desktop = () => window.holdthatDesktop && window.holdthatDesktop.saveReport ? window.holdthatDesktop : null;
const github = () => desktop() && desktop().github ? desktop().github : null;
export const tellOn = () => !!T.way; // known a moment after the page's start: until then, and where there is no way, F5 stays the browser's own

export async function initTell({ version, ready, closed, toBoard = null }) {
  T.version = version; T.closed = closed; T.toBoard = toBoard;
  $('tellText').placeholder = W.text; $('tellText').maxLength = TELL.maxText; $('tellShot').alt = W.picture;
  for (const [id, word, n] of [['tellName', W.name, TELL.maxName], ['tellContact', W.contact, TELL.maxContact]]) { $(id).placeholder = word; $(id).setAttribute('aria-label', word); $(id).maxLength = n; }
  $('tellText').setAttribute('aria-label', W.text);
  for (const b of $('tellKinds').children) b.onclick = () => kind(b.dataset.kind);
  $('tellRec').onclick = () => { if (T.rec) stop(); else if (!T.busy) record(); }; $('tellSend').onclick = tellSend; $('tellClose').onclick = closeTell; $('tellPlay').onclick = play; $('tellDrop').onclick = discard; $('tellBoard').onclick = onBoard;
  $('tellText').addEventListener('input', sendable);
  if (desktop()) { T.way = 'file'; ghInit(); }
  else if (/^https?:$/.test(location.protocol)) { try { const info = await (await fetch('/api/info', { cache: 'no-store' })).json(); if (info.inbox) T.way = 'server'; T.board = !!info.board; } catch { } }
  ready();
}
function kind(k) { T.kind = k; ghUnsure(); for (const b of $('tellKinds').children) b.setAttribute('aria-pressed', b.dataset.kind === k); }

// c: { canvas, world, side, online, room }: the canvas as it was just drawn
export function openTell(c) {
  T.ctx = c; T.voice = null; stopHear(); T.seconds = 0; T.busy = false; T.visit++; kind('bug');
  // never wider than 1600: a 4K screen's picture would be over what a report may hold
  try { const k = Math.min(1, 1600 / c.canvas.width), p = document.createElement('canvas'); p.width = Math.round(c.canvas.width * k); p.height = Math.round(c.canvas.height * k); p.getContext('2d').drawImage(c.canvas, 0, 0, p.width, p.height); T.shot = p.toDataURL('image/jpeg', 0.7); if (T.shot.length > TELL.maxShot) T.shot = null; } catch { T.shot = null; }
  $('tellShot').hidden = !T.shot; if (T.shot) $('tellShot').src = T.shot; else $('tellShot').removeAttribute('src');
  $('tellText').value = ''; $('tellName').value = store.get('tellName', ''); $('tellContact').value = store.get('tellContact', '');
  $('tellRecRow').hidden = !canRecord(); // plain http has no microphone
  $('tellRec').textContent = W.record; $('tellSec').textContent = ''; $('tellSend').disabled = false; $('tellSend').textContent = T.way === 'file' ? W.save : W.send; $('tellNote').textContent = T.way === 'file' ? W.noteFile : W.note;
  T.sent = false; if (T.draft) { T.voice = T.draft.voice; $('tellText').value = T.draft.text; if (T.voice) { $('tellSec').textContent = T.draft.note; $('tellRec').textContent = W.again; } } // (closed without sending: what was said is still here)
  T.ghSure = false; ghShow(); mineShow(); reviewShow(); $('tellBoardRow').hidden = !(T.board && T.toBoard && T.way === 'server');
}
export function closeTell() { const text = $('tellText').value; T.draft = !T.sent && (T.voice || text.trim()) ? { voice: T.voice, text, note: $('tellSec').textContent } : null; T.visit++; stop(); stopHear(); T.rec = null; T.voice = null; $('tellRecRow').classList.remove('live'); T.closed(); }

async function record() {
  const visit = T.visit, gone = () => visit !== T.visit || T.busy, t0 = () => Math.floor((performance.now() - at) / 1000); let at = 0;
  $('tellRec').disabled = true; const v = await listen(); $('tellRec').disabled = false;
  if (gone()) { if (v) v.drop(); return; } // closed or sent while the browser was asking
  if (!v) { $('tellSec').textContent = W.noMic; return; }
  T.voice = null; at = performance.now();
  // done: the voice is ready to send. tellSend waits for it
  // done: the recording is over. It is never sent by the press that ended it: it is shown (its length, Play, Discard) and waits for Send. One that is too short or has nothing in it is not offered at all
  const done = v.done.then(r => { clearInterval(T.timer); if (visit !== T.visit) return; T.rec = null; $('tellRecRow').classList.remove('live'); const ok = usableVoice(r), s = r.seconds;
    T.voice = ok ? r.voice : null; T.heard = ok ? r : null; $('tellRec').textContent = ok ? W.again : W.record; $('tellSec').textContent = ok ? W.ready({ s }) : r.voice ? W.nothingHeard : W.noMic; reviewShow(); });
  T.rec = { stop: v.stop, done }; $('tellRecRow').classList.add('live'); $('tellRec').textContent = W.stop; $('tellSec').textContent = W.live({ s: 0 }); stopHear(); reviewShow();
  T.timer = setInterval(() => { $('tellSec').textContent = W.live({ s: t0() }); if (t0() >= TELL.maxSeconds) stop(); }, 250);
}
function stop() { const v = T.rec; if (!v) return Promise.resolve(); v.stop(); return v.done; }
// what is on the screen about a recording: Play and Discard once there is one, and Send only when there is something to send and no recording running
function reviewShow() { $('tellReview').hidden = !T.voice || !!T.rec; $('tellPlay').textContent = T.hear ? W.pause : W.play; sendable(); }
function sendable() { if (T.busy) return; $('tellSend').disabled = !!T.rec || (!T.voice && !$('tellText').value.trim()); }
function stopHear() { if (T.hear) { T.hear.pause(); T.hear = null; } }
function play() { if (T.hear) { stopHear(); reviewShow(); return; } if (!T.voice) return; const a = T.hear = new Audio(T.voice); a.onended = () => { if (T.hear === a) { T.hear = null; reviewShow(); } }; a.play().catch(() => { T.hear = null; }); reviewShow(); }
function discard() { stopHear(); T.voice = null; T.heard = null; $('tellSec').textContent = ''; $('tellRec').textContent = W.record; reviewShow(); }
// the words go to the Board's new-note form, which anybody on this server can read. The Board is another screen: this one is closed first
function onBoard() { const text = $('tellText').value.trim(), go = T.toBoard; T.sent = true; closeTell(); if (go) go(text); }
// F5 on this screen: it ends a recording, or goes to Send. It never sends
export function tellKey() { if (T.rec) { stop(); return; } $('tellSend').focus(); }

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
  if (T.busy || T.rec) return; // a recording still running is stopped by its own button, and what it holds is sent by a press after that, never by the same one
  T.busy = true; $('tellSend').disabled = true; const visit = T.visit, note = $('tellNote'), again = word => { if (visit !== T.visit) return; note.textContent = word; T.busy = false; reviewShow(); };
  const text = $('tellText').value, name = $('tellName').value, contact = $('tellContact').value; if (!text.trim() && !T.voice) { again(W.empty); return; }
  store.set('tellName', name); store.set('tellContact', contact); const c = T.ctx;
  const body = makeReport({ kind: T.kind, text, name, contact, shot: T.shot, voice: T.voice, world: c.world, side: c.side, ctx: buildOf(c) });
  if (T.way !== 'file') note.textContent = W.sending;
  const r = await sendReport(body); if (visit !== T.visit) return; if (!r.ok) { again(W[r.why]); return; }
  if (r.file) { T.sent = true; note.textContent = W.saved({ file: r.file }); return; } // it stays on the screen until the player has read it: the file still has to be passed on
  T.sent = true; note.textContent = W.sent; setTimeout(() => { if (visit === T.visit) closeTell(); }, 1600);
}

const mine = () => { const m = store.get('tellMine', []); return Array.isArray(m) ? m.filter(x => typeof x === 'string') : []; };
// what became of this player's last reports, with the questions asked about them
async function mineShow() {
  const box = $('tellMine'), visit = T.visit; box.textContent = ''; if (T.way !== 'server' || !mine().length) return;
  const rows = (await Promise.all(mine().slice(0, 3).map(id => fetch(`/api/report/${id}`, { cache: 'no-store' }).then(r => r.ok ? r.json() : null).catch(() => null)))).filter(Boolean); if (visit !== T.visit || !rows.length) return;
  const line = t => { const d = document.createElement('div'); d.textContent = t; box.append(d); }; line(W.mine);
  for (const r of rows) { line(`${r.id}: ${W.status[r.status] || r.status}`); for (const q of r.questions) line(q.q); }
}

// Tell us on GitHub, the desktop game only (desktop/github.cjs, which holds the token: the page is told who is signed in and nothing more).
// With no client id there T.gh.on is false and none of it shows. A known contributor posts the words straight to GitHub after a second press
// that says it is public and under their name; anyone else signed in gets GitHub's own page, filled in, in their browser. Save stays as it is
async function ghInit() {
  const g = github(); if (!g) return;
  // the code on the screen goes when the sign-in ends, yes or no
  g.onChange(s => { const was = T.gh; T.gh = s; if (was && was.code && !s.code && $('tellNote').textContent === W.gh.code({ code: was.code })) $('tellNote').textContent = s.signedIn ? '' : W.gh.notIn; ghShow(); });
  $('tellGh').onclick = ghPress; $('tellGhOut').onclick = async () => { T.gh = await g.signOut().catch(() => T.gh); ghShow(); };
  $('tellText').addEventListener('input', ghUnsure);
  T.gh = await g.state().catch(() => null); ghShow();
}
function ghUnsure() { if (!T.ghSure) return; T.ghSure = false; ghShow(); $('tellNote').textContent = ''; }
function ghShow() {
  const s = T.gh, on = !!(s && s.on), b = $('tellGh'), G = W.gh; b.hidden = !on; $('tellGhWho').hidden = !(on && s.signedIn); if (!on) return;
  $('tellGhLogin').textContent = s.signedIn ? G.as({ login: s.login }) : '';
  b.disabled = !s.signedIn && !!s.code; b.textContent = !s.signedIn ? (s.code ? G.waiting : G.signIn) : !s.contributor ? G.open : T.ghSure ? G.sure : G.post;
}
const ghReport = () => { const c = T.ctx || {}, m = battleMeta(c.world, c.side) || {}; return { kind: T.kind, text: $('tellText').value, version: T.version, where: [m.battle, m.map].filter(Boolean).join(' on ') }; };
async function ghPress() {
  const g = github(), s = T.gh, note = $('tellNote'), G = W.gh, visit = T.visit; if (!g || !s || !s.on || T.busy) return;
  if (!s.signedIn) { const r = await g.signIn().catch(() => null); if (visit !== T.visit) return; note.textContent = r ? G.code({ code: r.code }) : G.failed; return; }
  if (!$('tellText').value.trim()) { note.textContent = W.empty; return; }
  if (!s.contributor) { note.textContent = await g.open(ghReport()).catch(() => false) ? G.opened : G.failed; return; }
  if (!T.ghSure) { T.ghSure = true; ghShow(); note.textContent = G.public({ login: s.login }); return; }
  T.busy = true; $('tellGh').disabled = true; $('tellSend').disabled = true; note.textContent = G.posting;
  // a recording still running is stopped first, as Save does: the microphone does not stay open behind a post
  await stop(); if (visit !== T.visit) return;
  const r = await g.post(ghReport()).catch(() => ({ ok: false, why: 'failed' }));
  // a category GitHub does not have yet: the report is kept the way it always is, as the file
  const kept = r.why === 'noCategory' ? await sendReport(makeReport({ kind: T.kind, text: $('tellText').value, name: $('tellName').value, contact: $('tellContact').value, shot: T.shot, voice: T.voice, world: T.ctx.world, side: T.ctx.side, ctx: buildOf(T.ctx) })) : null;
  if (visit !== T.visit) return; T.busy = false; T.ghSure = false; $('tellSend').disabled = false; ghShow();
  if (r.ok) { note.textContent = G.posted; const a = document.createElement('a'); a.href = r.url; a.target = '_blank'; a.rel = 'noopener'; a.textContent = r.url.replace(/^https:\/\/github\.com\//, ''); note.append(a); return; }
  note.textContent = kept && kept.ok ? G.noPlace({ name: r.name, file: kept.file }) : r.why === 'notContributor' ? G.notIn : G.failed;
}
