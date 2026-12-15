// A voice note: the microphone opened by a press and by nothing else, recorded small, and handed back as a data URL. Used by the watch (wrist.js) and by the Tell us screen (tellpanel.js).
import { TELL } from '../net/report.js';

// a page over plain http has no microphone at all
export const canHear = () => !!(navigator.mediaDevices && navigator.mediaDevices.getUserMedia && window.MediaRecorder);
// 'granted', 'prompt' (the browser will ask) or 'denied'. A browser that cannot say is taken as one that will ask
// a browser that cannot be asked how it stands (Firefox) answers what was seen the last time: the microphone opened here once, so it was allowed
const ALLOWED = 'hold-that.heard', seen = () => { try { return localStorage.getItem(ALLOWED) === '1'; } catch { return false; } }, saw = () => { try { localStorage.setItem(ALLOWED, '1'); } catch { } };
export async function hearing() { if (!canHear()) return 'denied'; try { return (await navigator.permissions.query({ name: 'microphone' })).state; } catch { return seen() ? 'granted' : 'prompt'; } }
// the browser's question, asked from a menu so that it never comes up in a fight
export async function askToHear() { try { const s = await navigator.mediaDevices.getUserMedia({ audio: true }); s.getTracks().forEach(t => t.stop()); saw(); return true; } catch { return false; } }

// null: no microphone, or refused. Else recording has begun: { stream, stop(): a promise of { voice: a data URL or null, seconds }, drop() }
export async function listen() {
  let stream = null; try { stream = await navigator.mediaDevices.getUserMedia({ audio: true }); } catch { } if (!stream) return null; saw();
  const off = () => stream.getTracks().forEach(t => t.stop()), parts = [], t0 = performance.now(), webm = 'audio/webm;codecs=opus'; let r;
  try { r = new MediaRecorder(stream, { audioBitsPerSecond: 24000, ...(MediaRecorder.isTypeSupported(webm) ? { mimeType: webm } : {}) }); r.ondataavailable = e => { if (e.data.size) parts.push(e.data); }; r.start(500); } catch { off(); return null; }
  const done = new Promise(ok => { r.onstop = () => { off(); const seconds = Math.max(1, Math.round((performance.now() - t0) / 1000)), f = new FileReader();
    f.onloadend = () => { const d = typeof f.result === 'string' ? f.result : ''; ok({ voice: parts.length && d.length <= TELL.maxVoice ? d : null, seconds }); }; f.readAsDataURL(new Blob(parts, { type: r.mimeType || 'audio/webm' })); }; });
  const stop = () => { if (r.state !== 'inactive') r.stop(); return done; };
  return { stream, done, stop, drop() { stop(); off(); } };
}
