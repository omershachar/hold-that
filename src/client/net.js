// The browser's side of multiplayer: one WebSocket to a room server, the lobby state, and, once a battle
// starts, a mirror world kept in step with the server's snapshots (see src/net/protocol.js).
import { PROTOCOL, createMirror, applySnapshot, advanceMirror } from '../net/protocol.js';

const now = () => performance.now() / 1000;
// the seat token is per tab: a reload gets its seat back, a second tab is a second player
const tokenStore = { get() { try { return sessionStorage.getItem('hold-that.netToken') || ''; } catch { return ''; } }, set(v) { try { sessionStorage.setItem('hold-that.netToken', v); } catch { } } };

// where the room server is: the page's own origin when it was served by one; otherwise (the desktop app,
// a static host) whatever address the player typed in
function serverUrls(address) {
  const base = address ? new URL(/^[a-z]+:\/\//i.test(address) ? address : `http://${address}`) : new URL(location.href);
  const http = `${base.protocol === 'https:' || base.protocol === 'wss:' ? 'https' : 'http'}://${base.host}`;
  return { http, ws: http.replace(/^http/, 'ws') + '/ws' };
}
export async function probeServer(address) {
  try {
    const { http } = serverUrls(address); const r = await fetch(http + '/api/info', { cache: 'no-store' });
    if (!r.ok) return null; const info = await r.json(); return info && info.name === 'hold-that' ? info : null;
  } catch { return null; }
}

export class NetClient {
  constructor(handlers) {
    this.h = handlers; this.room = null; this.rooms = []; this.world = null; this.pilot = null; this.side = 0; this.lastSnap = 0; this.rtt = 0; this.lastSend = 0;
  }
  connect(address, name) {
    const { ws } = serverUrls(address), token = tokenStore.get();
    this.ws = new WebSocket(ws + (token ? `?token=${encodeURIComponent(token)}` : ''));
    this.ws.onmessage = e => { let m; try { m = JSON.parse(e.data); } catch { return; } this.onMessage(m); };
    return new Promise((res, rej) => {
      // the promise settles however the attempt ends: a socket closed before its welcome, or a handshake that never finishes,
      // would leave it pending, and Connect would hand back that same pending try until a reload
      const fail = msg => { clearTimeout(slow); rej(new Error(msg)); };
      const slow = setTimeout(() => { fail('That server did not answer.'); this.close(); }, 30_000);
      this.ws.onclose = () => { fail('Could not reach that server.'); this.ws = null; this.h.closed && this.h.closed(); };
      this.ws.onerror = () => fail('Could not reach that server.');
      this.welcomed = m => { clearTimeout(slow); if (m.v !== PROTOCOL) { rej(new Error(`That server speaks protocol ${m.v}; this game speaks ${PROTOCOL}. Update one of them.`)); this.close(); return; }
        tokenStore.set(m.token); this.id = m.id; this.send({ t: 'hello', name }); res(m); };
    });
  }
  send(m) { if (this.ws && this.ws.readyState === 1) this.ws.send(JSON.stringify(m)); }
  onMessage(m) {
    switch (m.t) {
      case 'welcome': this.welcomed && this.welcomed(m); break;
      case 'rooms': this.rooms = m.list; this.h.rooms && this.h.rooms(m.list); break;
      case 'room': this.room = m; this.h.room && this.h.room(m); break;
      case 'start': this.world = createMirror(m.config); if (m.snap) applySnapshot(this.world, { ...m.snap, ev: [] }, now()); this.lastSnap = now();
        this.pilot = m.pilot; this.side = m.side; this.config = m.config; this.h.start && this.h.start(m); break;
      case 'snap': if (this.world) { applySnapshot(this.world, m, now()); this.lastSnap = now(); this.h.snap && this.h.snap(m); } break;
      case 'end': this.h.end && this.h.end(m); break;
      case 'pong': this.rtt = performance.now() - m.t0; break;
      case 'error': this.h.error && this.h.error(m.msg); break;
      case 'gone': this.room = null; this.world = null; this.h.gone && this.h.gone(m.msg); break;
      case 'left': this.room = null; this.world = null; this.h.room && this.h.room(null); break;
    }
  }
  // per frame: extrapolate everyone from the last snapshot; send the pilot's command at 30 Hz, or at once
  // when it carries an edge action (a push, the press of fire, an order, a change of line) so it is never held back. Fire held
  // down is not an edge: per frame, a fast display goes over the server's rate limit
  frame(cmd) {
    if (!this.world) return;
    advanceMirror(this.world, now(), 0.35);
    const t = performance.now(), urgent = cmd && (cmd.push || (cmd.fire && !this.lastFire) || cmd.order || cmd.takeover || cmd.slash || cmd.throw || cmd.swap || cmd.stow || cmd.use || cmd.slot || cmd.last || (cmd.line || 0) !== (this.lastLine || 0));
    this.lastFire = !!cmd && cmd.fire;
    // no commands go while a menu is open, and a line must not stay out behind it: this says let go, over a few frames, since a command the server has not stepped yet can still hold a press
    if (!cmd && this.lastLine) this.linesOff = 4;
    if (!cmd && this.linesOff > 0 && this.lastCmd) { this.linesOff--; this.send({ t: 'cmd', c: { q: this.lastCmd.q, aim: this.lastCmd.aim, line: 0 } }); this.lastSend = t; }
    this.lastLine = cmd ? cmd.line || 0 : 0; if (cmd) this.lastCmd = cmd;
    if (cmd && (urgent || t - this.lastSend > 33)) { this.send({ t: 'cmd', c: cmd }); this.lastSend = t; }
    if (t - (this.lastPing || 0) > 2000) { this.lastPing = t; this.send({ t: 'ping', t0: t }); }
  }
  stale() { return this.world && now() - this.lastSnap > 1.5; }
  close() { try { this.send({ t: 'leave' }); this.ws && this.ws.close(); } catch { } this.ws = null; this.world = null; this.room = null; }
}
