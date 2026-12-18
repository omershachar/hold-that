// Small helpers the client files share, each written once. No DOM at import: node --test loads this (test/util.test.mjs).

// text made safe to put inside innerHTML (and inside a quoted attribute); null and undefined are nothing
export const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

// seconds as m:ss (never below 0:00, the seconds cut, not rounded): 75.9 -> '1:15'
export const clock = s => { s = Math.max(0, Math.floor(s)); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };

// can this page record from a microphone? A page over plain http has none at all
export const canRecord = () => !!(navigator.mediaDevices && navigator.mediaDevices.getUserMedia && window.MediaRecorder);
