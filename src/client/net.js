// The browser's side of multiplayer: one WebSocket to a room server, the lobby state, and, once a battle
// starts, a mirror world kept in step with the server's snapshots (see src/net/protocol.js).
import { PROTOCOL, createMirror, applySnapshot, advanceMirror } from '../net/protocol.js';
import { makeNetStat, noteRtt, noteSnap, noteFrame, noteCmd, due, readStat, drawnBefore, jumpsAfter } from './netstat.js';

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
// the link that opens a room in a page: the server's own address and /r/ and the code
export const roomLink = (address, code) => `${serverUrls(address).http}/r/${code}`;
export async function probeServer(address) {
  try {
    const { http } = serverUrls(address); const r = await fetch(http + '/api/info', { cache: 'no-store' });
    if (!r.ok) return null; const info = await r.json(); return info && info.name === 'hold-that' ? info : null;
  } catch { return null; }
}

// a dropped connection in a room is tried again for this long, a little slower each time; the server holds the seat as long (server/rooms.mjs)
export const RETRY_MS = 15_000, RETRY_WAITS = [300, 600, 1000, 1500, 2000];

// extras (extras.js): who hears a { t: 'x' } message, and who is told a connection is up. Nothing is set without them
export const xhook = { message: null, welcome: null };

export class NetClient {
  constructor(handlers) {
    this.h = handlers; this.room = null; this.rooms = []; this.world = null; this.pilot = null; this.side = 0; this.lastSnap = 0; this.rtt = 0; this.lastSend = 0; this.seq = 0;
    this.stat = makeNetStat(performance.now()); this.drawn = []; // the network readout (netstat.js): measured in every live room, sent every 2 s, shown with Shift+N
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
      this.address = address; this.name = name;
      this.welcomed = m => { clearTimeout(slow); if (m.v !== PROTOCOL) { rej(new Error(`That server speaks protocol ${m.v}; this game speaks ${PROTOCOL}. Update one of them.`)); this.close(); return; }
        tokenStore.set(m.token); this.id = m.id; this.send({ t: 'hello', name }); if (xhook.welcome) xhook.welcome(this); this.ws.onclose = () => this.dropped(); res(m); };
    });
  }
  send(m) {
    if (m.t === 'join' || m.t === 'watch') this.asked = m.t;
    if (m.t === 'leave') this.want = null; // a deliberate leave: nothing to come back to
    if (m.t === 'cmd') noteCmd(this.stat);
    if (this.ws && this.ws.readyState === 1) this.ws.send(JSON.stringify(m));
  }
  // the socket went while we were in a room: try again, with the same token, until RETRY_MS are up, then say so
  dropped() {
    this.ws = null; if (!this.want || this.closing) { this.want = null; this.h.closed && this.h.closed(); return; }
    this.retrying = true; this.t0 = performance.now(); this.h.lost && this.h.lost(); this.attempt(0);
  }
  attempt(n) {
    if (!this.retrying) return;
    const left = RETRY_MS - (performance.now() - this.t0); if (left <= 0) return this.giveUp();
    const { ws: url } = serverUrls(this.address), token = tokenStore.get(), ws = new WebSocket(url + (token ? `?token=${encodeURIComponent(token)}` : ''));
    const again = () => { clearTimeout(stuck); if (this.trying === ws) this.trying = null; if (this.ws === ws) this.ws = null; if (this.retrying && !this.ws) setTimeout(() => this.attempt(n + 1), RETRY_WAITS[Math.min(n, RETRY_WAITS.length - 1)]); };
    this.trying = ws; // kept so close() and giveUp() can end a try still in flight
    const stuck = this.stuck = setTimeout(() => { try { ws.close(); } catch { } }, Math.min(4000, left)); // a handshake that never finishes is one more try
    ws.onmessage = e => { let m; try { m = JSON.parse(e.data); } catch { return; } if (this.ws === ws || m.t === 'welcome') this.onMessage(m, ws); };
    ws.onclose = again;
    ws.onerror = () => { };
  }
  // a try still in flight is closed too: its welcome would otherwise arrive on a client already thrown away
  endTry() { clearTimeout(this.stuck); const ws = this.trying; this.trying = null; if (ws && ws !== this.ws) try { ws.close(); } catch { } }
  giveUp() { this.retrying = false; this.want = null; this.endTry(); try { this.ws && this.ws.close(); } catch { } this.ws = null; this.world = null; this.room = null; this.h.closed && this.h.closed(); }
  onMessage(m, from) {
    switch (m.t) {
      case 'welcome':
        if (this.retrying) { // a new socket, the old token: ask for the room again
          if (m.v !== PROTOCOL) return this.giveUp(); clearTimeout(this.stuck); this.trying = null; this.ws = from; this.ws.onclose = () => this.dropped(); tokenStore.set(m.token); this.id = m.id;
          this.send({ t: 'hello', name: this.name }); if (xhook.welcome) xhook.welcome(this);
          // Leave was pressed while we were away: the retry is over, and the leave the old socket never carried goes on this one (its 'left' clears the lobby)
          if (!this.want) { this.back(); this.ws.send(JSON.stringify({ t: 'leave' })); } else this.ws.send(JSON.stringify({ t: this.want.t, code: this.want.code }));
        }
        // a late retry socket's welcome on a client no longer retrying is not ours
        else if (!from || from === this.ws) this.welcomed && this.welcomed(m);
        else try { from.close(); } catch { }
        break;
      case 'rooms': this.rooms = m.list; this.h.rooms && this.h.rooms(m.list); break;
      case 'room': if (m.code) this.want = { t: this.asked === 'watch' ? 'watch' : 'join', code: m.code }; this.room = m; this.back(); this.h.room && this.h.room(m); break;
      case 'start': this.resumed = !!this.retrying; this.back(); this.stat = makeNetStat(performance.now()); this.world = createMirror(m.config); if (m.snap) applySnapshot(this.world, { ...m.snap, ev: [] }, now()); this.lastSnap = now();
        this.pilot = m.pilot; this.side = m.side; this.config = m.config; this.world.selfPilot = m.pilot; this.h.start && this.h.start(m); break;
      case 'snap': if (this.world) { const w = this.world, mine = w.pilots[this.pilot], before = drawnBefore(w.soldiers, mine && mine.soldier, now(), this.drawn); applySnapshot(w, m, now()); jumpsAfter(this.stat, w.soldiers, before); noteSnap(this.stat, performance.now()); this.lastSnap = now(); this.h.snap && this.h.snap(m); } break;
      case 'end': this.h.end && this.h.end(m); break;
      case 'x': if (xhook.message) xhook.message(m); break;
      case 'pong': this.rtt = performance.now() - m.t0; noteRtt(this.stat, this.rtt); break;
      case 'error': if (this.retrying) return this.giveUp(); this.h.error && this.h.error(m.msg); break;
      case 'gone': this.want = null; this.room = null; this.world = null; this.h.gone && this.h.gone(m.msg); break;
      case 'left': this.want = null; this.room = null; this.world = null; this.h.room && this.h.room(null); break;
    }
  }
  // per frame: extrapolate everyone from the last snapshot; send the pilot's command at 30 Hz, or at once
  // when it carries an edge action (a push, the press of fire, an order, a change of line) so it is never held back. Fire held
  // down is not an edge: per frame, a fast display goes over the server's rate limit
  frame(cmd) {
    if (!this.world) return;
    advanceMirror(this.world, now(), 0.35, Math.min(this.rtt, 150) / 1000, null); // everyone, your own suit too, drawn where the server will have him when your command lands: led alone, the others came out right and your own body one trip late, and a cut aimed from there missed (tools/lag-probe-net.cjs: 0 of 6 at 150 ms one way, 6 of 6 with this)
    const t = performance.now(), urgent = cmd && (cmd.push || (cmd.fire && !this.lastFire) || cmd.order || cmd.takeover || cmd.slash || cmd.throw || cmd.swap || cmd.stow || cmd.use || cmd.slot || cmd.last || (cmd.line || 0) !== (this.lastLine || 0));
    this.lastFire = !!cmd && cmd.fire;
    // no commands go while a menu is open, and a line must not stay out behind it: this says let go, over a few frames, since a command the server has not stepped yet can still hold a press
    if (!cmd && this.lastLine) this.linesOff = 4;
    if (!cmd && this.linesOff > 0 && this.lastCmd) { this.linesOff--; this.send({ t: 'cmd', c: { q: this.lastCmd.q, aim: this.lastCmd.aim, line: 0 }, n: ++this.seq }); this.lastSend = t; }
    this.lastLine = cmd ? cmd.line || 0 : 0; if (cmd) this.lastCmd = cmd;
    if (cmd && (urgent || t - this.lastSend > 33)) { this.send({ t: 'cmd', c: cmd, n: ++this.seq }); this.lastSend = t; } // n: the server says in each snapshot the last one it stepped (ack), so the page knows which snapshots have heard its own push or rope yet
    if (t - (this.lastPing || 0) > 500) { this.lastPing = t; this.send({ t: 'ping', t0: t }); } // twice a second: one round trip every 2 s made the jitter a guess from two or three numbers
    noteFrame(this.stat); if (due(this.stat, t)) this.send(readStat(this.stat, t)); // what this page sees of the connection, for the server and for the readout (stat.last)
  }
  back() { if (!this.retrying) return; this.retrying = false; this.h.back && this.h.back(); }
  stale() { return this.world && now() - this.lastSnap > 1.5; }
  close() { this.closing = true; this.retrying = false; this.endTry(); try { this.send({ t: 'leave' }); this.ws && this.ws.close(); } catch { } this.ws = null; this.world = null; this.room = null; }
}
