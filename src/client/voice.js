// A voice note: the microphone opened by a press and by nothing else, recorded small, and handed back as a data URL. Used by the watch (wrist.js) and by the Tell us screen (tellpanel.js).
import { TELL } from '../net/report.js';
import { canRecord, startRecording } from './util.js';

// 'granted', 'prompt' (the browser will ask) or 'denied'. A browser that cannot say is taken as one that will ask
// a browser that cannot be asked how it stands (Firefox) answers what was seen the last time: the microphone opened here once, so it was allowed
const ALLOWED = 'hold-that.heard', seen = () => { try { return localStorage.getItem(ALLOWED) === '1'; } catch { return false; } }, saw = () => { try { localStorage.setItem(ALLOWED, '1'); } catch { } };
export async function hearing() { if (!canRecord()) return 'denied'; try { return (await navigator.permissions.query({ name: 'microphone' })).state; } catch { return seen() ? 'granted' : 'prompt'; } }
// the browser's question, asked from a menu so that it never comes up in a fight
export async function askToHear() { try { const s = await navigator.mediaDevices.getUserMedia({ audio: true }); s.getTracks().forEach(t => t.stop()); saw(); return true; } catch { return false; } }

// null: no microphone, or refused. Else recording has begun: { stream, stop(): a promise of { voice: a data URL or null, seconds, ms (how long it truly was), peak (the loudest it got, 0 to 1, or null when the browser could not measure) }, drop() }
export async function listen() {
  let stream = null; try { stream = await navigator.mediaDevices.getUserMedia({ audio: true }); } catch { } if (!stream) return null; saw();
  const off = () => stream.getTracks().forEach(t => t.stop()), t0 = performance.now(); let r, ended = () => { };
  try { r = startRecording(stream, ['audio/webm;codecs=opus'], blob => ended(blob)); } catch { off(); return null; }
  // the loudest moment, so that a recording of nothing is known for one (sampled ten times a second; null when the browser cannot measure, which is never held against it)
  let peak = 0, sampled = 0, meter = 0, ac = null;
  try { ac = new (window.AudioContext || window.webkitAudioContext)(); ac.resume().catch(() => { }); const an = ac.createAnalyser(), buf = new Float32Array(an.fftSize = 1024); ac.createMediaStreamSource(stream).connect(an);
    meter = setInterval(() => { if (ac.state !== 'running') return; an.getFloatTimeDomainData(buf); sampled++; for (const x of buf) peak = Math.max(peak, Math.abs(x)); }, 100); } catch { ac = null; }
  const done = new Promise(ok => { ended = blob => { off(); clearInterval(meter); if (ac) ac.close().catch(() => { }); const ms = Math.round(performance.now() - t0), at = sampled >= 2 ? Math.round(peak * 1000) / 1000 : null; const seconds = Math.max(1, Math.round((performance.now() - t0) / 1000)), f = new FileReader();
    f.onloadend = () => { const d = typeof f.result === 'string' ? f.result : ''; ok({ voice: blob.size && d.length <= TELL.maxVoice ? d : null, seconds, ms, peak: at }); }; f.readAsDataURL(blob); }; });
  const stop = () => { if (r.state !== 'inactive') r.stop(); return done; };
  return { stream, done, stop, drop() { stop(); off(); clearInterval(meter); } };
}
