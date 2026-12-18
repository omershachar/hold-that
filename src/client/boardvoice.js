// Voice on the Board (0.51.0): a note or an answer said aloud. The recorder is the one in voice.js's way (MediaRecorder, a type the browser makes, the microphone opened by a press and by nothing else), but its result is the audio itself,
// uploaded to the server (POST /api/board/voice, held to its limits there) and named in the change; the play button is one for every place a recording shows. No board rules here: src/net/board.js.
import { BOARD } from '../net/board.js';
import { WORDS } from './words.js';

const V = WORDS.board.voice, ICON = {
  mic: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 15a3.5 3.5 0 0 0 3.5-3.5v-6a3.5 3.5 0 0 0-7 0v6A3.5 3.5 0 0 0 12 15zm6-3.5a1 1 0 1 0-2 0 4 4 0 0 1-8 0 1 1 0 1 0-2 0 6 6 0 0 0 5 5.9V20H9a1 1 0 1 0 0 2h6a1 1 0 1 0 0-2h-2v-2.6a6 6 0 0 0 5-5.9z"/></svg>',
  stop: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="6" y="6" width="12" height="12" rx="2.5"/></svg>',
  play: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5.5v13a1 1 0 0 0 1.5.9l10.5-6.5a1 1 0 0 0 0-1.8L9.5 4.6A1 1 0 0 0 8 5.5z"/></svg>',
  pause: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="6" y="5" width="4" height="14" rx="1.5"/><rect x="14" y="5" width="4" height="14" rx="1.5"/></svg>',
};
export const clock = s => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
// a page over plain http has no microphone at all
export const canRecord = () => !!(navigator.mediaDevices && navigator.mediaDevices.getUserMedia && window.MediaRecorder);
const TYPES = ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4', 'audio/ogg;codecs=opus'], typeOf = () => TYPES.find(t => { try { return MediaRecorder.isTypeSupported(t); } catch { return false; } });

// ---- playing: one recording at a time, whichever button was pressed
let now = null; // { a: the Audio, off: puts its button back }
export function stopVoice() { if (now) { now.a.pause(); now.off(); now = null; } }
// a play button with its length. tag 'span' where a button may not sit inside one (a note is a button): it still takes the keys and says what it is
export function playButton(name, secs, tag = 'button') {
  const b = document.createElement(tag); b.className = 'bd-play'; if (tag === 'button') b.type = 'button'; else { b.setAttribute('role', 'button'); b.tabIndex = 0; }
  const set = (on, at = 0) => { b.innerHTML = (on ? ICON.pause : ICON.play) + '<time></time>'; b.lastChild.textContent = clock(on ? Math.min(secs, at) : secs); b.setAttribute('aria-label', on ? V.pause : V.play({ s: clock(secs) })); b.classList.toggle('on', on); b.style.setProperty('--p', on ? Math.min(1, at / secs) : 0); }; set(false);
  const go = ev => { ev.stopPropagation(); ev.preventDefault(); if (now && now.b === b) { stopVoice(); return; } stopVoice();
    const a = new Audio('/api/board/voice/' + name); now = { a, b, off: () => set(false) }; a.ontimeupdate = () => { if (now && now.a === a) set(true, a.currentTime); }; a.onended = a.onerror = () => { if (now && now.a === a) { now = null; set(false); } };
    set(true, 0); a.play().catch(() => { if (now && now.a === a) { now = null; set(false); } }); };
  b.addEventListener('click', go); b.addEventListener('pointerdown', ev => ev.stopPropagation()); b.addEventListener('keydown', ev => { ev.stopPropagation(); if (tag !== 'button' && (ev.key === 'Enter' || ev.key === ' ')) go(ev); });
  b.addEventListener('dblclick', ev => ev.stopPropagation()); return b;
}

// ---- recording: press to start, press to stop, then the recording waits to be sent or thrown away
// recorder({ onSend }) -> { el, pending, stop(), reset(), upload(by) }. onSend: where a recording has a button of its own to send it (an answer), called with no arguments
export function recorder({ onSend = null } = {}) {
  const el = document.createElement('div'), btn = document.createElement('button'), msg = document.createElement('p'), chip = document.createElement('div'), S = { state: 'idle', blob: null, secs: 0, r: null, stream: null, t0: 0, tick: 0, cap: 0, done: null, preview: null };
  el.className = 'bd-rec'; btn.type = 'button'; btn.className = 'bd-mic'; msg.className = 'bd-recmsg'; msg.setAttribute('role', 'status'); chip.className = 'bd-recchip'; chip.hidden = true; el.append(btn, chip, msg);
  const say = t => { msg.textContent = t; msg.hidden = !t; }; say('');
  const paint = () => { el.dataset.state = S.state; btn.hidden = S.state === 'ready';
    if (S.state === 'recording') { btn.innerHTML = ICON.stop + '<b></b>'; btn.lastChild.textContent = clock(Math.floor((performance.now() - S.t0) / 1000)); btn.setAttribute('aria-label', V.stop); btn.classList.add('live'); }
    else { btn.innerHTML = ICON.mic + '<b></b>'; btn.lastChild.textContent = V.record; btn.setAttribute('aria-label', V.record); btn.classList.remove('live'); } };
  const clean = () => { clearInterval(S.tick); clearTimeout(S.cap); if (S.stream) S.stream.getTracks().forEach(t => t.stop()); S.stream = null; };
  function showChip() { chip.replaceChildren(); chip.hidden = S.state !== 'ready'; if (S.state !== 'ready') return; if (S.preview) URL.revokeObjectURL(S.preview); S.preview = URL.createObjectURL(S.blob);
    const pv = previewButton(S); const drop = document.createElement('button'); drop.type = 'button'; drop.className = 'bd-recdrop'; drop.textContent = V.discard; drop.onclick = () => reset(); chip.append(pv); if (onSend) { const go = document.createElement('button'); go.type = 'button'; go.className = 'bd-recsend'; go.textContent = V.send; go.onclick = () => onSend(); chip.append(go); } chip.append(drop); }
  function reset() { if (S.r && S.r.state !== 'inactive') { S.r.onstop = null; try { S.r.stop(); } catch { } } clean(); stopVoice(); if (S.preview) URL.revokeObjectURL(S.preview); Object.assign(S, { state: 'idle', blob: null, secs: 0, r: null, preview: null, done: null }); showChip(); paint(); say(''); }
  async function start() {
    if (!canRecord()) { say(V.none); return; }
    say(V.asking); let stream; try { stream = await navigator.mediaDevices.getUserMedia({ audio: true }); } catch (e) { say(e && e.name === 'NotFoundError' ? V.nomic : V.blocked); return; } say('');
    const type = typeOf(), parts = []; let r; try { r = new MediaRecorder(stream, { audioBitsPerSecond: 24000, ...(type ? { mimeType: type } : {}) }); } catch { stream.getTracks().forEach(t => t.stop()); say(V.none); return; }
    stopVoice(); Object.assign(S, { stream, r, state: 'recording', t0: performance.now() }); r.ondataavailable = e => { if (e.data && e.data.size) parts.push(e.data); };
    S.done = new Promise(ok => { r.onstop = () => { clean(); const secs = Math.max(1, Math.min(BOARD.voiceSecs, Math.round((performance.now() - S.t0) / 1000))), blob = new Blob(parts, { type: r.mimeType || type || 'audio/webm' });
      if (!parts.length || !blob.size) { S.state = 'idle'; say(V.empty); } else if (blob.size > BOARD.voiceBytes) { S.state = 'idle'; say(V.big); } else { Object.assign(S, { state: 'ready', blob, secs }); } showChip(); paint(); ok(S.state === 'ready'); }; });
    r.start(500); S.tick = setInterval(paint, 250); S.cap = setTimeout(() => stop(), BOARD.voiceSecs * 1000); paint();
  }
  const stop = () => { if (S.state === 'recording' && S.r.state !== 'inactive') S.r.stop(); return S.done || Promise.resolve(false); };
  btn.onclick = () => { if (S.state === 'recording') stop(); else if (S.state === 'idle') start(); };
  paint();
  // sends what was recorded: { voice, secs }, or null (and the reason is said). A recording still running is stopped first
  async function upload(by) {
    if (S.state === 'recording') await stop(); if (S.state !== 'ready') return null; const base = (S.blob.type || 'audio/webm').split(';')[0]; say(V.sending);
    try { const r = await fetch(`/api/board/voice?s=${S.secs}&by=${encodeURIComponent(by || '')}`, { method: 'POST', headers: { 'content-type': base }, body: S.blob }), o = await r.json().catch(() => ({}));
      if (!r.ok) { say(r.status === 429 ? V.often : r.status === 413 ? V.big : V.lost); return null; } say(''); return { voice: o.voice, secs: o.secs }; } catch { say(V.lost); return null; }
  }
  return { el, get state() { return S.state; }, get pending() { return S.state === 'recording' || S.state === 'ready'; }, stop, reset, upload, say };
}
// a preview plays the recording that is not sent yet
function previewButton(S) {
  const b = document.createElement('button'); b.type = 'button'; b.className = 'bd-play'; const set = on => { b.innerHTML = (on ? ICON.pause : ICON.play) + '<time></time>'; b.lastChild.textContent = clock(S.secs); b.setAttribute('aria-label', on ? V.pause : V.play({ s: clock(S.secs) })); b.classList.toggle('on', on); }; set(false);
  b.onclick = () => { if (now && now.b === b) { stopVoice(); return; } stopVoice(); const a = new Audio(S.preview); now = { a, b, off: () => set(false) }; a.onended = a.onerror = () => { if (now && now.a === a) { now = null; set(false); } }; set(true); a.play().catch(() => { if (now && now.a === a) { now = null; set(false); } }); };
  return b;
}
