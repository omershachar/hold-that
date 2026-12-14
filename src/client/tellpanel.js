// Tell us (F5): the panel over the battle. Opening it takes the picture first (the screen as the player saw it) and starts the
// microphone at once, so a player can just talk; F5 again, or Send, stops and sends. What is sent is src/net/report.js's report.
// Only where the page's own server keeps an inbox (GET /api/info says inbox: true). A proof of concept: its words are here, not in words.js yet.
import { makeReport, TELL } from '../net/report.js';
import { store } from './settings.js';

const T = { open: false, rec: null, chunks: [], voice: null, shot: null, t0: 0, timer: 0, kind: 'idea', ctx: null, el: null, on: null };
const $ = id => document.getElementById(id);
const esc = s => String(s).replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const asDataUrl = blob => new Promise(ok => { const r = new FileReader(); r.onload = () => ok(r.result); r.onerror = () => ok(null); r.readAsDataURL(blob); });

// the desktop app's page comes from its own files (app://), with no server behind it to ask
export async function tellAvailable() { if (T.on != null) return T.on; if (!/^https?:$/.test(location.protocol)) return T.on = false; try { const j = await (await fetch('/api/info', { cache: 'no-store' })).json(); T.on = !!j.inbox; } catch { T.on = false; } return T.on; }
export const tellOpen = () => T.open;
export const tellOn = () => T.on === true; // known from the page's start: where there is no inbox, F5 stays the browser's own

// get: () => { world, side, online, room, version, shoot }: shoot() draws a frame and returns the canvas as a JPEG data URL
export async function toggleTell(get) {
  if (T.open) { if (T.rec && T.rec.state === 'recording') stopVoice(); else send(); return; }
  if (!(await tellAvailable())) return;
  const c = get(); T.ctx = c; T.voice = null; T.chunks = [];
  try { T.shot = c.shoot(); if (T.shot && T.shot.length > TELL.maxShot) T.shot = null; } catch { T.shot = null; }
  build(); T.open = true; if (document.pointerLockElement) document.exitPointerLock();
  startVoice();
}

function build() {
  if (!T.el) { T.el = document.createElement('div'); T.el.id = 'tell'; document.body.appendChild(T.el); }
  const m = T.ctx.world, sizes = m ? (() => { const s = m.soldiers, side = T.ctx.side; return `${s.filter(x => x.army.side === side).length} v ${s.filter(x => x.army.side !== side).length}`; })() : '';
  T.el.innerHTML = `<div class="tell-card" role="dialog" aria-label="Tell us">
    <div class="tell-head"><b>Tell us</b><span>${esc(m ? `${m.arena || m.battle} · ${m.map} · ${sizes}` : '')} · v${esc(T.ctx.version)}</span></div>
    <div class="tell-body">${T.shot ? `<img class="tell-shot" src="${T.shot}" alt="The screen as you saw it">` : '<div class="tell-shot none">No picture</div>'}
      <div class="tell-side"><div class="tell-kinds">${TELL.kinds.map(k => `<button data-k="${k}" class="${k === T.kind ? 'on' : ''}">${k === 'bug' ? 'Bug' : k === 'idea' ? 'Idea' : 'Other'}</button>`).join('')}</div>
        <div class="tell-rec" id="tellRec"><i></i><span id="tellSec">Starting the microphone…</span><button id="tellStop">Stop</button></div>
        <textarea id="tellText" maxlength="${TELL.maxText}" placeholder="Or type it: what you see, what you'd want"></textarea>
        <div class="tell-who"><input id="tellName" maxlength="${TELL.maxName}" placeholder="Your name" value="${esc(store.get('tellName', ''))}"><input id="tellContact" maxlength="${TELL.maxContact}" placeholder="GitHub, Discord or email, for questions" value="${esc(store.get('tellContact', ''))}"></div>
      </div></div>
    <div class="tell-foot"><span id="tellMsg">Sent with it: this picture, the mode, the map, both sides' sizes, the build.</span><button id="tellCancel">Cancel</button><button id="tellSend" class="go">Send (F5)</button></div>
    ${mine().length ? `<div class="tell-mine" id="tellMine">Your reports: …</div>` : ''}</div>`;
  T.el.querySelectorAll('[data-k]').forEach(b => b.onclick = () => { T.kind = b.dataset.k; T.el.querySelectorAll('[data-k]').forEach(x => x.classList.toggle('on', x === b)); });
  $('tellStop').onclick = stopVoice; $('tellCancel').onclick = close; $('tellSend').onclick = send;
  T.el.onkeydown = e => { e.stopPropagation(); if (e.code === 'Escape') close(); if (e.code === 'F5') { e.preventDefault(); toggleTell(); } };
  showMine();
}

async function startVoice() {
  const sec = $('tellSec'), rec = $('tellRec');
  try {
    const stream = await navigator.mediaDevices.getUserMedia({ audio: true }); if (!T.open) { stream.getTracks().forEach(t => t.stop()); return; }
    const r = T.rec = new MediaRecorder(stream, MediaRecorder.isTypeSupported('audio/webm;codecs=opus') ? { mimeType: 'audio/webm;codecs=opus', audioBitsPerSecond: 24000 } : {});
    r.ondataavailable = e => e.data.size && T.chunks.push(e.data);
    r.onstop = async () => { stream.getTracks().forEach(t => t.stop()); clearInterval(T.timer); const blob = new Blob(T.chunks, { type: r.mimeType || 'audio/webm' }); const d = await asDataUrl(blob); T.voice = d && d.length <= TELL.maxVoice ? d.replace(/^data:audio\/webm;[^,]*base64,/, 'data:audio/webm;base64,') : null;
      if (rec) { rec.classList.remove('live'); sec.textContent = T.voice ? `Voice note, ${Math.round((performance.now() - T.t0) / 1000)} s` : 'No voice note'; } };
    r.start(500); T.t0 = performance.now(); rec.classList.add('live');
    T.timer = setInterval(() => { const s = (performance.now() - T.t0) / 1000; sec.textContent = `Listening… ${s.toFixed(0)} s (F5 to stop)`; if (s >= TELL.maxSeconds) stopVoice(); }, 250);
  } catch { if (sec) sec.textContent = 'No microphone: type it instead'; $('tellStop') && ($('tellStop').hidden = true); $('tellText') && $('tellText').focus(); }
}
function stopVoice() { if (T.rec && T.rec.state === 'recording') T.rec.stop(); }

async function send() {
  stopVoice(); await new Promise(ok => { const w = () => (!T.rec || T.rec.state === 'inactive') && (T.voice !== null || !T.chunks.length || T.waited > 20) ? ok() : (T.waited = (T.waited || 0) + 1, setTimeout(w, 50)); w(); }); T.waited = 0;
  const text = $('tellText').value, name = $('tellName').value, contact = $('tellContact').value, msg = $('tellMsg');
  if (!text.trim() && !T.voice) { msg.textContent = 'Say something, or type it.'; return; }
  store.set('tellName', name); store.set('tellContact', contact);
  const c = T.ctx, body = makeReport({ kind: T.kind, text, name, contact, shot: T.shot, voice: T.voice, world: c.world, side: c.side,
    ctx: { version: c.version, branch: c.branch, online: c.online, room: c.room, ua: navigator.userAgent, screen: `${innerWidth}x${innerHeight}@${devicePixelRatio}` } });
  msg.textContent = 'Sending…'; $('tellSend').disabled = true;
  try { const res = await fetch('/api/report', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) }), j = await res.json();
    if (!res.ok) throw new Error(j.error || res.status);
    store.set('tellMine', [j.id, ...mine()].slice(0, 20));
    msg.innerHTML = `Thanks. Report <b>${esc(j.id)}</b> is in. Questions about it show here (F5).`; setTimeout(close, 2600);
  } catch (e) { msg.textContent = `Not sent: ${e.message}. Try again.`; $('tellSend').disabled = false; }
}

const mine = () => { const m = store.get('tellMine', []); return Array.isArray(m) ? m.filter(x => typeof x === 'string') : []; };
// what became of what this player sent: the agent's questions, and the branch to play when there is one
async function showMine() {
  const box = $('tellMine'); if (!box) return;
  const rows = await Promise.all(mine().slice(0, 5).map(id => fetch(`/api/report/${id}`, { cache: 'no-store' }).then(r => r.ok ? r.json() : null).catch(() => null)));
  box.innerHTML = 'Your reports: ' + rows.filter(Boolean).map(r => `<div><b>${esc(r.id)}</b> ${esc(r.status)}${r.branch ? ` · play <code>${esc(r.branch)}</code>` : ''}${r.questions.map(q => `<div class="tell-q">Asked: ${esc(q.q)}</div>`).join('')}</div>`).join('');
}

function close() { stopVoice(); clearInterval(T.timer); T.open = false; if (T.el) T.el.innerHTML = ''; }
