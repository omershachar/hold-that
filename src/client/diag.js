// Diagnostics log: batches of events shipped to the server every 2 s when served over http(s) from
// something that is not claude.ai. Opened as a file, it stays silent.
const DLOG = { on: location.protocol.startsWith('http') && !/claude\.ai$/.test(location.hostname), buf: [], sid: Math.random().toString(36).slice(2, 8), seq: 0 };

export function dlog(ev, data) {
  if (!DLOG.on) return;
  DLOG.buf.push({ t: +(performance.now() / 1000).toFixed(2), ev, ...(data || {}) });
  if (DLOG.buf.length > 400) DLOG.buf.splice(0, DLOG.buf.length - 400);
}
function dflush() {
  if (!DLOG.on || !DLOG.buf.length) return; const batch = DLOG.buf.splice(0, DLOG.buf.length);
  try { fetch('/log', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ sid: DLOG.sid, seq: DLOG.seq++, ua: navigator.userAgent, events: batch }), keepalive: true }).catch(() => { }); } catch (e) { }
}
setInterval(dflush, 2000); window.addEventListener('pagehide', dflush);
window.addEventListener('error', e => dlog('error', { msg: String(e.message), src: `${e.filename}:${e.lineno}` }));
window.addEventListener('unhandledrejection', e => dlog('rejection', { msg: String(e.reason && e.reason.message || e.reason) }));
dlog('load', { url: location.href, w: innerWidth, h: innerHeight, dpr: devicePixelRatio, touch: matchMedia('(pointer: coarse)').matches });
