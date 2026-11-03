// Diagnostics log: batches of events shipped to the page's own server every 2 s, and only once that
// server has said (GET /api/info) that its operator turned collection on. Off everywhere else: a
// static host, the desktop app, a server that does not collect.
const DLOG = { on: false, buf: [], sid: Math.random().toString(36).slice(2, 8), seq: 0, timer: 0 };

export function dlog(ev, data) {
  DLOG.buf.push({ t: +(performance.now() / 1000).toFixed(2), ev, ...(data || {}) });
  if (DLOG.buf.length > 400) DLOG.buf.splice(0, DLOG.buf.length - 400);
}
function dflush() {
  if (!DLOG.on || !DLOG.buf.length) return; const batch = DLOG.buf.splice(0, DLOG.buf.length);
  try { fetch('/log', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ sid: DLOG.sid, seq: DLOG.seq++, ua: navigator.userAgent, events: batch }), keepalive: true }).catch(() => { }); } catch (e) { }
}
// events from before the server answered are kept (the buffer is bounded), so the load itself is logged
export function enableDiagnostics() {
  if (DLOG.on) return; DLOG.on = true;
  DLOG.timer = setInterval(dflush, 2000); window.addEventListener('pagehide', dflush);
}
window.addEventListener('error', e => dlog('error', { msg: String(e.message), src: `${e.filename}:${e.lineno}` }));
window.addEventListener('unhandledrejection', e => dlog('rejection', { msg: String(e.reason && e.reason.message || e.reason) }));
dlog('load', { w: innerWidth, h: innerHeight, dpr: devicePixelRatio, touch: matchMedia('(pointer: coarse)').matches });
