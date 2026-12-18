// Small helpers the client files share, each written once. No DOM at import: node --test loads this (test/util.test.mjs).

// text made safe to put inside innerHTML (and inside a quoted attribute); null and undefined are nothing
export const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

// seconds as m:ss (never below 0:00, the seconds cut, not rounded): 75.9 -> '1:15'
export const clock = s => { s = Math.max(0, Math.floor(s)); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };

// can this page record from a microphone? A page over plain http has none at all
export const canRecord = () => !!(navigator.mediaDevices && navigator.mediaDevices.getUserMedia && window.MediaRecorder);

// A recording begun on a microphone stream, the one way both voice paths (Tell us, voice.js; the Board, boardvoice.js) make theirs: MediaRecorder at 24 kbit/s in the first of `types` the browser makes
// (none of them: its own), a piece every half second. onstop(blob) is called when it ends, the blob empty when nothing was caught. Returns the recorder, already started; throws where the browser cannot record this stream
export function startRecording(stream, types, onstop) {
  const type = types.find(t => { try { return MediaRecorder.isTypeSupported(t); } catch { return false; } }), parts = [], r = new MediaRecorder(stream, { audioBitsPerSecond: 24000, ...(type ? { mimeType: type } : {}) });
  r.ondataavailable = e => { if (e.data && e.data.size) parts.push(e.data); };
  r.onstop = () => onstop(new Blob(parts, { type: r.mimeType || type || 'audio/webm' }));
  r.start(500); return r;
}
