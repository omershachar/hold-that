// Multiplayer rooms: each room owns one authoritative world and steps it at 60 Hz; every client gets a
// snapshot 20 times a second. Clients only ever send commands, and every command is sanitized by the
// sim before it can touch the world. One process, many rooms, stepped one after another.
import crypto from 'node:crypto';
import { WebSocketServer } from 'ws';
import { PROTOCOL, MAX_MESSAGE, cleanName } from '../src/net/protocol.js';
import * as room from './room.mjs';
import { createHealth } from './health.mjs';
import { present, sideCount, roomMsg, summary, soldiersOf, planned } from './room.mjs';

const CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ'; // no I or O: codes are read aloud
const HOLD_MS = 15_000;      // (a test shortens it: holdMs) a lobby seat whose connection dropped is kept this long for the same token (a battle's seat is kept for a rejoin as long as the room lives)
const EMPTY_ROOM_MS = 60_000, OVER_ROOM_MS = 120_000;
const LOBBY_IDLE_MS = 20 * 60_000; // a lobby nobody has joined or started in this long is closed (a side or a setting does not count: a script could otherwise hold a room for ever with a message a minute)
const CREATE_COOLDOWN_MS = 2000; // per connection
const RATE = { burst: 240, perSec: 120 }; // messages per client: a token bucket
// all a watcher can say. Anything else is dropped before a handler sees it, whatever seat the same connection once had
const WATCHER_MAY = new Set(['hello', 'list', 'create', 'join', 'watch', 'leave', 'ping', 'say']);

// a client that has stopped reading must not grow the server: a snapshot it has not taken yet is out of date anyway, and past a limit it is cut off
const BUFFER = { skip: 1 << 20, drop: 8 << 20 };
const HEARTBEAT_MS = 30_000; // a connection that has not answered a ping by the next one is gone: a half-open socket in a lobby sends nothing and would hold its seat and its room for ever
const RING = 60, RING_MS = 60_000; // what the host's status page draws: the last hour, a minute a bucket

// maxSoldiers, maxSoldiersPerIp: the soldiers (bots and people) of every room not yet over, on the server and in the rooms one address opened; what costs the CPU is soldiers, not rooms.
// maxClientsPerIp, maxRoomsPerIp: what one address may hold. Generous, since friends behind one router or one tunnel share an address
export function createRooms({ maxRooms = 32, maxClients = 256, maxClientsPerIp = 24, maxRoomsPerIp = 6, maxSoldiers = 640, maxSoldiersPerIp = 240, holdMs = HOLD_MS, allowedOrigins = [], version = '0.0.0', log = () => { }, health = false, extras = null } = {}) {
  const rooms = new Map(), clients = new Set(), clientsByIp = new Map(), roomsByIp = new Map();
  const bump = (m, ip, d) => { const n = (m.get(ip) || 0) + d; if (n > 0) m.set(ip, n); else m.delete(ip); };
  const wss = new WebSocketServer({ noServer: true, maxPayload: MAX_MESSAGE, perMessageDeflate: { threshold: 1024 } });
  // what the host's status page reads (GET /api/status), counted since the server started and kept in memory only. On the
  // paths that run every tick or every message these are additions to numbers that exist already: nothing is allocated
  const S = { started: Date.now(), roomsOpened: 0, roomsPeak: 0, battlesStarted: 0, battlesFinished: 0, roomCrashes: 0, clientsTotal: 0, clientsPeak: 0, offPageTotal: 0, watchersPeak: 0,
    msgsIn: 0, bytesIn: 0, msgsOut: 0, bytesOut: 0, snapshots: 0, snapshotsSkipped: 0, rateLimited: 0, refusedOrigin: 0, refusedFull: 0, refusedIp: 0, refusedSoldiers: 0, lobbiesExpired: 0, steps: 0, busyMs: 0, busyMaxMs: 0 };
  // the busiest moment of each minute for clients and rooms, and the bytes sent in it. ring.i is the minute being filled
  const ring = { i: 0, filled: 1, next: S.started + RING_MS, clients: new Float64Array(RING), rooms: new Float64Array(RING), bytesOut: new Float64Array(RING) };
  function turnRing(wall) { for (let k = 0; wall >= ring.next && k < RING; k++) { ring.i = (ring.i + 1) % RING; ring.filled = Math.min(RING, ring.filled + 1); ring.clients[ring.i] = clients.size; ring.rooms[ring.i] = rooms.size; ring.bytesOut[ring.i] = 0; ring.next += RING_MS; } if (wall >= ring.next) ring.next = wall + RING_MS; }
  const inOrder = a => { const out = []; for (let k = ring.filled - 1; k >= 0; k--) out.push(a[(ring.i - k + RING) % RING]); return out; }; // oldest first, the minute being filled last

  // bytes are counted as the message's length before compression: what the server made, not what the wire carried
  const send = (ws, msg) => {
    if (ws.readyState !== 1) return; if (ws.bufferedAmount > BUFFER.drop) { ws.terminate?.(); return; }
    const snap = typeof msg === 'string' ? msg.startsWith('{"t":"snap"') : msg.t === 'snap';
    if (snap && ws.bufferedAmount > BUFFER.skip) { S.snapshotsSkipped++; return; }
    const m = typeof msg === 'string' ? msg : JSON.stringify(msg);
    S.msgsOut++; S.bytesOut += m.length; ring.bytesOut[ring.i] += m.length; if (snap) S.snapshots++;
    ws.send(m);
  };

  // what a room (room.mjs) is given to speak and be counted through
  const H = health ? createHealth(1000 / 120) : null; // only when the status page is on
  const io = { H, X: extras, send: (c, m) => send(c.ws, m), broadcast: (r, m) => room.broadcast(io, r, m), log: (...a) => log(...a), S, refusal: (...a) => soldierRefusal(...a), close: (r, msg) => closeRoom(r, msg), hangup: c => c.ws.close(1011) };

  function newCode() { for (;;) { let c = ''; for (let i = 0; i < 4; i++) c += CODE_CHARS[crypto.randomInt(CODE_CHARS.length)]; if (!rooms.has(c)) return c; } }
  // why a room of n soldiers may not be, in words for a player, or null. `r` is that room (not counted twice) and `ip` the address that opened it
  function soldierRefusal(ip, r, n, skip = null) {
    let all = 0, mine = 0; for (const x of rooms.values()) { if (x === r || x === skip) continue; const k = soldiersOf(x); all += k; if (x.ip === ip) mine += k; }
    if (all + n > maxSoldiers) { S.refusedSoldiers++; return 'The server is holding as many soldiers as it can right now. Make the teams smaller, or try again in a moment.'; }
    if (mine + n > maxSoldiersPerIp) { S.refusedSoldiers++; return 'Your rooms already hold as many soldiers as one connection may. Make the teams smaller, or close a room first.'; }
    return null;
  }

  const leave = (c, why) => room.leave(io, c, why, holdMs);

  // a room goes: it is forgotten here, and anyone still watching it is told
  function closeRoom(r, msg) {
    if (rooms.delete(r.code) && r.ip) bump(roomsByIp, r.ip, -1);
    room.dismiss(io, r, msg);
  }

  const handlers = {
    hello(c, m) { c.name = cleanName(m.name); },
    list(c) { send(c.ws, { t: 'rooms', list: [...rooms.values()].filter(r => r.public && r.state !== 'over').map(summary) }); },
    create(c, m) {
      const t = performance.now(); if (c.lastCreate != null && t - c.lastCreate < CREATE_COOLDOWN_MS) return send(c.ws, { t: 'error', msg: 'Wait a moment before making another room.' });
      if (rooms.size >= maxRooms) return send(c.ws, { t: 'error', msg: 'The server is full: no more rooms right now.' });
      if ((roomsByIp.get(c.ip) || 0) >= maxRoomsPerIp) { S.refusedIp++; return send(c.ws, { t: 'error', msg: 'Too many rooms are open from your connection. Close one first.' }); }
      const r = room.makeRoom(newCode(), m, c);
      const mine = c.room, closes = mine && !c.watching && mine.state === 'lobby' && mine.players.length === 1; // (a lobby of one's own that this leaves closes, and holds nothing)
      const why = soldierRefusal(c.ip, r, planned(r), closes ? mine : null); if (why) return send(c.ws, { t: 'error', msg: why });
      c.lastCreate = t; leave(c, 'switched');
      rooms.set(r.code, r); bump(roomsByIp, c.ip, 1); S.roomsOpened++; if (rooms.size > S.roomsPeak) S.roomsPeak = rooms.size; if (rooms.size > ring.rooms[ring.i]) ring.rooms[ring.i] = rooms.size;
      handlers.join(c, { code: r.code });
    },
    join(c, m) {
      const r = rooms.get(String(m.code || '').toUpperCase()); if (!r) return send(c.ws, { t: 'error', msg: 'No room with that code.' });
      if (r.state === 'over') return send(c.ws, { t: 'error', msg: 'That battle is over.' });
      if (c.room === r && !c.watching) return send(c.ws, roomMsg(r));
      leave(c, 'switched');
      room.join(io, r, c);
    },
    watch(c, m) {
      const r = rooms.get(String(m.code || '').toUpperCase()); if (!r) return send(c.ws, { t: 'error', msg: 'No room with that code.' });
      if (r.state === 'over') return send(c.ws, { t: 'error', msg: 'That battle is over.' });
      if (c.room === r && c.watching) return send(c.ws, roomMsg(r));
      if (room.watchersFull(r)) return send(c.ws, { t: 'error', msg: 'That room has as many watching as it can take.' });
      leave(c, 'switched'); if (!rooms.has(r.code)) return send(c.ws, { t: 'error', msg: 'No room with that code.' }); // it was yours, and it went when you left it
      room.watch(io, r, c); { let n = 0; for (const x of rooms.values()) n += x.watchers.size; if (n > S.watchersPeak) S.watchersPeak = n; }
    },
    side: (c, m) => room.chooseSide(io, c, m),
    config: (c, m) => room.configure(io, c, m),
    start(c) { const r = c.room; if (r && r.state === 'lobby' && r.host === c) room.start(io, r, c); },
    still: (c, m) => room.askStill(c, m),
    cmd: (c, m) => room.command(c, m),
    say: (c, m) => room.say(c, m), // a line from the dead (room.mjs)
    netstat: (c, m) => room.netstat(c, m), // a page's own network numbers, for the status page (room.mjs); a server from before drops it
    x: (c, m) => { if (extras) extras.message(c, m, io); }, // a server operator's extras (server/extras.mjs); nothing without them
    leave(c) { leave(c); send(c.ws, { t: 'left' }); },
    ping(c, m) { send(c.ws, { t: 'pong', t0: m.t0 }); },
  };

  wss.on('connection', (ws, req, ip = '?', forwarded = false) => {
    const c = { ip, forwarded, id: crypto.randomUUID().slice(0, 8), token: null, name: 'Recruit', ws, room: null, watching: false, tokens: RATE.burst, last: performance.now(), page: !!req.headers.origin }; // a browser page always names its origin; an agent or a script has none to name
    // a client may bring back the token it was given before, to reclaim its seat after a dropped connection
    try { const t = new URL(req.url, 'http://x').searchParams.get('token'); if (t && /^[a-f0-9-]{36}$/.test(t)) c.token = t; } catch { }
    c.token ||= crypto.randomUUID();
    clients.add(c); bump(clientsByIp, ip, 1); S.clientsTotal++; if (!c.page) S.offPageTotal++; if (clients.size > S.clientsPeak) S.clientsPeak = clients.size; if (clients.size > ring.clients[ring.i]) ring.clients[ring.i] = clients.size;
    send(ws, { t: 'welcome', id: c.id, token: c.token, v: PROTOCOL, server: version });
    ws.on('message', (data, binary) => {
      const now = performance.now(); c.tokens = Math.min(RATE.burst, c.tokens + (now - c.last) / 1000 * RATE.perSec); c.last = now;
      S.msgsIn++; S.bytesIn += data.length;
      if (c.tokens < 1) { S.rateLimited++; return; } // over the rate: dropped, not answered, and no debt to pay off after
      c.tokens--;
      if (binary) return;
      let m; try { m = JSON.parse(data.toString()); } catch { return; }
      if (!m || typeof m !== 'object' || typeof m.t !== 'string' || !Object.hasOwn(handlers, m.t)) return;
      if (c.watching && !WATCHER_MAY.has(m.t)) return;
      try { handlers[m.t](c, m); } catch (e) { log('error', { where: 'ws ' + m.t, msg: String(e && e.message) }); }
    });
    ws.alive = true; ws.on('pong', () => { ws.alive = true; });
    ws.on('close', () => { clients.delete(c); bump(clientsByIp, ip, -1); c.ws = null; try { leave(c, 'disconnected'); } catch (e) { log('error', { where: 'ws close', msg: String(e && e.message) }); } });
    ws.on('error', () => { });
  });

  const timer = setInterval(() => {
    const now = performance.now(), wall = Date.now(); if (wall >= ring.next) turnRing(wall);
    let soldiers = 0; if (H) H.visit(now);
    for (const r of rooms.values()) {
      if (H) soldiers += soldiersOf(r);
      if (r.state === 'live') { try { room.tick(io, r, now); } catch (e) { room.crash(io, r, e); } }
      try { // one room's bookkeeping that throws closes that room, not the process with every room on it
      const empty = r.emptySince && wall - r.emptySince > EMPTY_ROOM_MS, stale = r.state === 'over' && wall - r.overAt > OVER_ROOM_MS;
      if (r.state === 'lobby' && wall - r.activeAt > LOBBY_IDLE_MS) { S.lobbiesExpired++; log('room', { code: r.code, ev: 'expired', players: r.players.length }); for (const p of r.players) if (present(r, p)) send(p.client.ws, { t: 'gone', msg: 'Nobody did anything in that room for a long while, so it has closed.' }); closeRoom(r, 'That room sat unused and has closed.'); continue; }
      if (r.state === 'lobby' && room.releaseHeld(io, r, wall)) continue; // a held seat nobody came back for is let go
      if (empty || stale) closeRoom(r, empty ? 'Everyone left, so the room has closed.' : 'That battle is over and the room has closed.');
      } catch (e) { log('error', { where: 'room ' + r.code, msg: String(e && e.message) }); try { closeRoom(r, 'Something went wrong in that room, so it has closed.'); } catch { rooms.delete(r.code); } }
    }
    if (H) H.soldiers(soldiers);
    const busy = performance.now() - now; S.busyMs += busy; if (busy > S.busyMaxMs) S.busyMaxMs = busy;
  }, 1000 / 120);
  timer.unref();
  const beat = setInterval(() => { for (const c of clients) { const ws = c.ws; if (!ws) continue; if (!ws.alive) { ws.terminate(); continue; } ws.alive = false; try { ws.ping(); } catch { } } }, HEARTBEAT_MS);
  beat.unref();

  return {
    // hand an HTTP upgrade to the room server, or refuse it
    // ip: the address the request really came from (server/app.mjs decides, behind a proxy or not)
    upgrade(req, socket, head, ip = '?', forwarded = false) {
      const origin = req.headers.origin;
      if (allowedOrigins.length && origin && !allowedOrigins.includes(origin)) { S.refusedOrigin++; socket.write('HTTP/1.1 403 Forbidden\r\n\r\n'); socket.destroy(); return; }
      if (clients.size >= maxClients) { S.refusedFull++; socket.write('HTTP/1.1 503 Service Unavailable\r\n\r\n'); socket.destroy(); return; }
      if ((clientsByIp.get(ip) || 0) >= maxClientsPerIp) { S.refusedIp++; socket.write('HTTP/1.1 429 Too Many Requests\r\n\r\n'); socket.destroy(); return; }
      wss.handleUpgrade(req, socket, head, ws => wss.emit('connection', ws, req, ip, forwarded));
    },
    stats: () => ({ rooms: rooms.size, clients: clients.size }),
    room: code => rooms.get(code), // one room, for the tests over real sockets
    // everything the host's status page shows about the rooms. Built when asked, never in the tick. No address and no token of any player is in it
    status() {
      let watchers = 0, offPage = 0, live = 0, viaProxy = 0; for (const r of rooms.values()) { watchers += r.watchers.size; if (r.state === 'live') live++; } for (const c of clients) { if (!c.page) offPage++; if (c.forwarded) viaProxy++; }
      return {
        limits: { maxRooms, maxClients, maxClientsPerIp, maxRoomsPerIp, maxSoldiers, maxSoldiersPerIp, messagesPerSecond: RATE.perSec, burst: RATE.burst },
        now: { rooms: rooms.size, soldiers: [...rooms.values()].reduce((n, r) => n + soldiersOf(r), 0), battles: live, clients: clients.size, addresses: clientsByIp.size, forwarded: viaProxy, watchers, offPage }, // addresses: how many different ones are connected; forwarded: how many connections came with the proxy's address (numbers only, no address)
        health: H ? H.report() : null,
        counters: { ...S, busyMs: Math.round(S.busyMs), busyMaxMs: +S.busyMaxMs.toFixed(2) },
        ring: { bucketSeconds: RING_MS / 1000, clients: inOrder(ring.clients), rooms: inOrder(ring.rooms), bytesOut: inOrder(ring.bytesOut) },
        rooms: [...rooms.values()].map(r => { const w = r.world, flying = w ? w.pilots.filter(p => p.connected).length : 0;
          return { code: r.code, public: r.public, state: r.state, mode: r.config.battle, map: r.config.map, seats: r.players.length, connected: r.players.filter(p => present(r, p)).length, sides: [sideCount(r, 0), sideCount(r, 1)],
            watchers: r.watchers.size, bots: w ? w.soldiers.length - flying : 0, score: w && w.score ? [...w.score] : null, seconds: w ? Math.round(w.time) : 0, result: w && w.result ? { winner: w.result.winner, how: w.result.how } : null,
            lateSteps: r.lateSteps || 0, players: r.state === 'lobby' ? [] : r.players.map(p => room.netRow(r, p)) }; }), // each seat's network numbers: no address, no token
      };
    },
    world: code => rooms.get(code)?.world || null, // for tests in the same process; never reachable over the network
    close() { clearInterval(timer); clearInterval(beat); for (const c of clients) try { c.ws && c.ws.close(1001, 'server shutting down'); } catch { } wss.close(); },
  };
}
