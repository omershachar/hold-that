// Multiplayer rooms: each room owns one authoritative world and steps it at 60 Hz; every client gets a
// snapshot 20 times a second. Clients only ever send commands, and every command is sanitized by the
// sim before it can touch the world. One process, many rooms, stepped one after another.
import crypto from 'node:crypto';
import { WebSocketServer } from 'ws';
import { createWorld, GAME_MIND, setCommand, step, drainEvents, setPilotConnected, addPilot, outcome, emptyCommand, BATTLES, MODES, MAPS, DEFAULT_MAP, LOADOUTS, DEFAULT_ARMS, STEP, cleanBotRespawn, AMMO, standStill } from '../src/sim/index.js';
import { PROTOCOL, SNAP_EVERY, MAX_MESSAGE, ROOM_SIDE_LIMIT, ROOM_WATCH_LIMIT, cleanName, encodeSnapshot, encodeOrders, worldConfig } from '../src/net/protocol.js';

const CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ'; // no I or O: codes are read aloud
const IDLE_CMD_MS = 750;     // a seat that sends nothing this long stops moving (its last command is not repeated forever)
const HOLD_MS = 15_000;      // (a test shortens it: holdMs) a lobby seat whose connection dropped is kept this long for the same token (a battle's seat is kept for a rejoin as long as the room lives)
const EMPTY_ROOM_MS = 60_000, OVER_ROOM_MS = 120_000;
const LOBBY_IDLE_MS = 20 * 60_000; // a lobby nobody has joined or started in this long is closed (a side or a setting does not count: a script could otherwise hold a room for ever with a message a minute)
const CREATE_COOLDOWN_MS = 2000; // per connection
const STILL_COOLDOWN_MS = 400;  // between two stops of a battle, since everybody hears and reads of each
const RATE = { burst: 240, perSec: 120 }; // messages per client: a token bucket
// all a watcher can say. Anything else is dropped before a handler sees it, whatever seat the same connection once had
const WATCHER_MAY = new Set(['hello', 'list', 'create', 'join', 'watch', 'leave', 'ping']);
// what a watcher hears: a log line meant for nobody in particular, and no denial or order, which belong to a pilot and a side
const forNoSide = e => e.type === 'log' ? e.side == null && e.pilot == null : e.type !== 'deny' && e.type !== 'order';

// a client that has stopped reading must not grow the server: a snapshot it has not taken yet is out of date anyway, and past a limit it is cut off
const BUFFER = { skip: 1 << 20, drop: 8 << 20 };
const HEARTBEAT_MS = 30_000; // a connection that has not answered a ping by the next one is gone: a half-open socket in a lobby sends nothing and would hold its seat and its room for ever
const RING = 60, RING_MS = 60_000; // what the host's status page draws: the last hour, a minute a bucket
const validBattle = b => b === 'versus' || (typeof b === 'string' && Object.hasOwn(MODES, b)) || (Number.isInteger(b) && b >= 0 && b < BATTLES.length);
// battles with two sides of people: versus and every arena mode (Dead Orbit: survivors and the Drift)
const twoSided = b => b === 'versus' || (typeof b === 'string' && Object.hasOwn(MODES, b));
const sideLimit = b => b === 'duel' ? 1 : ROOM_SIDE_LIMIT;

// sizes asked for by a client: two whole numbers, clamped, or none at all. A null is a side left on Auto
const cleanTeam = t => Array.isArray(t) && t.length === 2 && t.every(n => n === null || Number.isInteger(n)) && t.some(n => n !== null) ? t.map(n => n === null ? null : Math.max(1, Math.min(40, n))) : null;

// maxSoldiers, maxSoldiersPerIp: the soldiers (bots and people) of every room not yet over, on the server and in the rooms one address opened; what costs the CPU is soldiers, not rooms.
// maxClientsPerIp, maxRoomsPerIp: what one address may hold. Generous, since friends behind one router or one tunnel share an address
export function createRooms({ maxRooms = 32, maxClients = 256, maxClientsPerIp = 24, maxRoomsPerIp = 6, maxSoldiers = 640, maxSoldiersPerIp = 240, holdMs = HOLD_MS, allowedOrigins = [], version = '0.0.0', log = () => { } } = {}) {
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

  function newCode() { for (;;) { let c = ''; for (const b of crypto.randomBytes(4)) c += CODE_CHARS[b % CODE_CHARS.length]; if (!rooms.has(c)) return c; } }
  const summary = r => ({ code: r.code, battle: r.config.battle, diff: r.config.diff, state: r.state, players: r.players.length, watchers: r.watchers.size, host: r.host ? r.host.name : '' });
  function roomMsg(r) {
    return { t: 'room', code: r.code, state: r.state, config: r.config, host: r.host ? r.host.id : null, watchers: r.watchers.size, can: ['still'],
      players: r.players.map(p => ({ id: p.client.id, name: p.name, side: p.side, connected: !!present(r, p), pilot: p.pilot })) };
  }
  // a started room keeps a seat for a rejoin, but a player who left is not in it any more
  const present = (r, p) => p.client.ws && p.client.room === r && !p.client.watching;
  const broadcast = (r, msg) => { const m = JSON.stringify(msg); for (const p of r.players) if (present(r, p)) send(p.client.ws, m); for (const c of r.watchers) send(c.ws, m); };
  const sideCount = (r, side) => r.players.filter(p => p.side === side).length;

  // The soldiers budget. A world is counted by its soldiers; a lobby, which has none yet, by what start() will make of it: the battle's own number
  // (made once for each battle, then kept) moved to the sizes asked for and to the people who will sit in it. A battle that is over holds nothing
  const baseOf = (b, kept = baseOf.kept ??= new Map()) => { if (!kept.has(b)) kept.set(b, createWorld({ battle: b, pilots: 0, mind: GAME_MIND, seed: 1 }).soldiers.length); return kept.get(b); };
  function planned(r) {
    const b = r.config.battle, def = MODES[b], asked = r.config.team || [], want = (side, d) => Math.max(asked[side] ?? d, sideCount(r, side));
    if (def) return def.arena === 'survival' ? baseOf(b) - def.team + want(0, def.team) : baseOf(b) - 2 * def.team + want(0, def.team) + want(1, def.team);
    return b === 'versus' ? want(0, 40) + want(1, 40) : baseOf(b) - 40 + want(0, 40);
  }
  const soldiersOf = r => r.state === 'over' ? 0 : r.world ? r.world.soldiers.length : planned(r);
  // why a room of n soldiers may not be, in words for a player, or null. `r` is that room (not counted twice) and `ip` the address that opened it
  function soldierRefusal(ip, r, n, skip = null) {
    let all = 0, mine = 0; for (const x of rooms.values()) { if (x === r || x === skip) continue; const k = soldiersOf(x); all += k; if (x.ip === ip) mine += k; }
    if (all + n > maxSoldiers) { S.refusedSoldiers++; return 'The server is holding as many soldiers as it can right now. Make the teams smaller, or try again in a moment.'; }
    if (mine + n > maxSoldiersPerIp) { S.refusedSoldiers++; return 'Your rooms already hold as many soldiers as one connection may. Make the teams smaller, or close a room first.'; }
    return null;
  }

  function leave(c, why = 'left') {
    const r = c.room; if (!r) return; c.room = null;
    if (c.watching) { c.watching = false; r.watchers.delete(c); log('room', { code: r.code, ev: why, watchers: r.watchers.size }); if (r.state !== 'over') broadcast(r, roomMsg(r)); return; }
    const p = r.players.find(x => x.client === c); if (!p) return;
    if (r.state === 'lobby') { if (why === 'disconnected' && holdMs > 0) p.holdUntil = Date.now() + holdMs; else r.players.splice(r.players.indexOf(p), 1); } // a dropped connection keeps its seat for a few seconds; a leave frees it at once
    else if (r.world && p.pilot != null) setPilotConnected(r.world, p.pilot, false); // the soldier fights on as AI; the seat is kept for a rejoin
    if (r.host === c && r.world && r.world.still) still(r, false); // nobody is left standing by a host who has gone: the next one may have no watch to let them go with
    if (r.host === c) r.host = r.players.find(x => x.client !== c && present(r, x))?.client || null;
    if (!r.players.some(x => present(r, x))) r.emptySince = Date.now();
    if (r.state === 'lobby' && !r.players.length) closeRoom(r, 'Everyone left, so the room has closed.');
    log('room', { code: r.code, ev: why, players: r.players.length });
    if (r.state !== 'over') broadcast(r, roomMsg(r)); // end() said so already, and a player back on the lobby list has not left as far as we know
  }

  // a room goes, and anyone still watching it is told. Nobody else is in it by now
  function closeRoom(r, msg) {
    if (rooms.delete(r.code) && r.ip) bump(roomsByIp, r.ip, -1);
    for (const c of r.watchers) { c.room = null; c.watching = false; send(c.ws, { t: 'gone', msg }); }
    r.watchers.clear();
    for (const p of r.players) if (p.client.room === r) p.client.room = null; // an over room's players kept it, and its world, alive for as long as they stayed connected
  }

  function seat(r, p) {
    const pilot = addPilot(r.world, p.side); if (!pilot) return false;
    p.pilot = pilot.id; return true;
  }

  function start(r, host) {
    // seed from the OS: two rooms playing the same drill must not play out identically. An arena grows its teams to
    // fit everyone in the room (bots fill the rest); the Drift's pool is fixed, so only the survivors count there
    const def = MODES[r.config.battle];
    const asked = r.config.team || [], want = (side, d) => Math.max(asked[side] ?? d, sideCount(r, side));
    const team = def ? (def.arena === 'survival' ? [want(0, def.team), def.team] : [want(0, def.team), want(1, def.team)]) : r.config.team ? [want(0, 40), want(1, 40)] : undefined;
    const world = createWorld({ battle: r.config.battle, diff: r.config.diff, pilots: 0, mind: GAME_MIND, seed: crypto.randomBytes(4).readUInt32LE(0), team, map: r.config.map, arms: r.config.arms, lines: r.config.lines, swing: r.config.swing === true, botRespawn: r.config.botRespawn, grenades: r.config.grenades === true, ammo: r.config.ammo, mines: r.config.mines === true });
    const why = soldierRefusal(r.ip, r, world.soldiers.length); if (why) { if (host) send(host.ws, { t: 'error', msg: why }); return; } // (the lobby stays as it was)
    r.world = world;
    for (const p of r.players) { seat(r, p); p.holdUntil = null; if (p.pilot != null && !present(r, p)) setPilotConnected(r.world, p.pilot, false); } // a seat still held fights on as AI until its player is back
    drainEvents(r.world);
    r.state = 'live'; r.t0 = performance.now(); r.ticks = 0; S.battlesStarted++;
    const snap = encodeSnapshot(r.world); // so a client's mirror has every seat before the first tick arrives
    for (const p of r.players) if (p.client.ws) send(p.client.ws, { t: 'start', config: worldConfig(r.world), pilot: p.pilot, side: p.side, snap: ownOrders(r.world, p, snap) });
    for (const c of r.watchers) send(c.ws, { t: 'start', config: worldConfig(r.world), pilot: null, side: null, watch: true, snap });
    broadcast(r, roomMsg(r));
    log('room', { code: r.code, ev: 'start', battle: r.config.battle, players: r.players.length });
  }

  // everyone but the players stops, or goes on (stop.js), and everybody in the room hears it and reads who did it
  function still(r, on, who = '') {
    standStill(r.world, on); r.stillAt = performance.now();
    r.pending.push({ type: 'sbx', t: r.world.time, pilot: -1, op: 'still', ok: true, on }, { type: 'log', t: r.world.time, text: who ? `${who} ${on ? 'stopped everyone' : 'let everyone go'}` : 'Everyone goes on', cls: 'gold', side: null, pilot: null });
  }

  function tickRoom(r, now) {
    if (r.emptySince) { r.t0 = now - r.ticks * STEP * 1000; return; } // nobody here: no steps, and the clock waits with them, so a rejoin brings no catch-up
    const w = r.world; const due = Math.floor((now - r.t0) / 1000 / STEP);
    let n = 0;
    while (r.ticks < due && n < 6) {
      for (const p of r.players) if (p.pilot != null && p.client.ws && now - p.lastCmd > IDLE_CMD_MS && !p.idled) { const q = w.pilots[p.pilot].cmd.q; const c = emptyCommand(); c.q = q; setCommand(w, p.pilot, c); p.idled = true; }
      step(w); r.ticks++; n++; S.steps++;
      r.pending.push(...drainEvents(w));
      if (r.ticks % SNAP_EVERY === 0) snapshot(r);
      if (w.result && r.state === 'live') { snapshot(r); end(r); return; }
    }
    if (r.ticks < due - 30) r.t0 = now - r.ticks * STEP * 1000; // fell far behind (a stalled process): skip ahead rather than fast-forward
  }

  // the orders of a player's own side go with his snapshot and nobody else's: what the enemy was told is not his to see (the watcher's has none)
  const ownOrders = (w, p, snap) => ({ ...snap, orders: encodeOrders(w, p.side) });
  function snapshot(r) {
    const base = encodeSnapshot(r.world), ev = r.pending; r.pending = [];
    // the world is written out once for the room, not once a player: only the events differ, and they go on the end of it
    const head = JSON.stringify({ t: 'snap', ...base }).slice(0, -1), withEv = list => head + ',"ev":' + JSON.stringify(list) + '}';
    const anyLog = ev.some(e => e.type === 'log' || e.type === 'order' || e.type === 'deny'); let all = null; const ord = [], own = (p, m) => m.slice(0, -1) + (ord[p.side] ??= ',"orders":' + JSON.stringify(encodeOrders(r.world, p.side))) + '}';
    for (const p of r.players) {
      if (!present(r, p)) continue;
      // log lines are private to a side, sometimes to one pilot; an order is its side's, a refusal its pilot's; everything else everyone sees
      if (!anyLog) { send(p.client.ws, own(p, all ??= withEv(ev))); continue; }
      send(p.client.ws, own(p, withEv(ev.filter(e => e.type === 'order' ? e.side === p.side : e.type === 'deny' ? e.pilot === p.pilot : e.type !== 'log' || ((e.side == null || e.side === p.side) && (e.pilot == null || e.pilot === p.pilot))))));
    }
    if (r.watchers.size) { const m = withEv(ev.filter(forNoSide)); for (const c of r.watchers) send(c.ws, m); }
  }

  function end(r, crashed = false) {
    r.state = 'over'; r.overAt = Date.now(); if (!crashed) S.battlesFinished++; // a battle that crashed is counted once, as an error
    for (const p of r.players) if (present(r, p)) send(p.client.ws, { t: 'end', result: r.world.result, outcome: outcome(r.world, p.side), stats: p.pilot != null ? r.world.pilots[p.pilot].stats : null });
    for (const c of r.watchers) send(c.ws, { t: 'end', result: r.world.result, outcome: null, stats: null });
    broadcast(r, roomMsg(r));
    log('room', { code: r.code, ev: 'end', how: r.world.result.how, winner: r.world.result.winner });
  }

  // a sim bug: the battle ends as a draw the way any battle ends, since a client leaves its battle on the end event in a
  // snapshot. A world too broken to send gets the sockets closed, which a client treats as a lost connection
  function crash(r, e) {
    S.roomCrashes++; log('error', { where: 'room ' + r.code, msg: String(e && e.stack || e) });
    broadcast(r, { t: 'error', msg: 'The room hit an error and closed.' });
    r.state = 'over'; r.overAt = Date.now();
    try {
      r.world.result = { winner: -1, how: 'error', by: -1, time: r.world.time };
      r.pending = [{ type: 'end', t: r.world.time, ...r.world.result }];
      snapshot(r); end(r, true);
    } catch { for (const p of r.players) if (present(r, p)) p.client.ws.close(1011); for (const c of r.watchers) c.ws.close(1011); }
  }

  const handlers = {
    hello(c, m) { c.name = cleanName(m.name); },
    list(c) { send(c.ws, { t: 'rooms', list: [...rooms.values()].filter(r => r.public && r.state !== 'over').map(summary) }); },
    create(c, m) {
      const t = performance.now(); if (c.lastCreate != null && t - c.lastCreate < CREATE_COOLDOWN_MS) return send(c.ws, { t: 'error', msg: 'Wait a moment before making another room.' });
      if (rooms.size >= maxRooms) return send(c.ws, { t: 'error', msg: 'The server is full: no more rooms right now.' });
      if ((roomsByIp.get(c.ip) || 0) >= maxRoomsPerIp) { S.refusedIp++; return send(c.ws, { t: 'error', msg: 'Too many rooms are open from your connection. Close one first.' }); }
      const battle = validBattle(m.battle) ? m.battle : 'versus', diff = [0, 1, 2].includes(m.diff) ? m.diff : 1;
      const r = { code: newCode(), config: { battle, diff, map: typeof m.map === 'string' && Object.hasOwn(MAPS, m.map) ? m.map : DEFAULT_MAP, arms: typeof m.arms === 'string' && Object.hasOwn(LOADOUTS, m.arms) ? m.arms : DEFAULT_ARMS, lines: m.lines === 'endless' ? 'endless' : m.lines !== false, swing: m.swing === true, team: cleanTeam(m.team), botRespawn: cleanBotRespawn(m.botRespawn), grenades: m.grenades === true, mines: m.mines === true, ...(Number.isInteger(m.ammo) && m.ammo >= 0 && m.ammo <= AMMO.most ? { ammo: m.ammo } : {}) }, public: m.public !== false, state: 'lobby', host: c, players: [], watchers: new Set(), world: null, pending: [], emptySince: null, ip: c.ip, activeAt: Date.now() };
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
      let p = r.players.find(x => x.client.token === c.token), fresh = false;
      if (p) {
        // a rejoin: same token, same seat. The old connection may still be open (a drop the server has not noticed, a duplicated
        // tab): it loses the seat, and the host with it, or its close later finds no seat and the room is left with a host that is gone
        const old = p.client; p.client = c; p.name = c.name; p.holdUntil = null;
        if (old !== c) { if (r.host === old) r.host = c; if (old.room === r) { old.room = null; send(old.ws, { t: 'gone', msg: 'You joined this room from somewhere else.' }); } }
      } else {
        // two-sided rooms fill the smaller side; Dead Orbit puts newcomers with the survivors (switch to join the Drift)
        const b = r.config.battle, side = twoSided(b) && b !== 'survival' && sideCount(r, 1) < sideCount(r, 0) ? 1 : 0;
        const other = twoSided(b) && sideCount(r, side) >= sideLimit(b) ? 1 - side : side;
        if (sideCount(r, other) >= sideLimit(b)) return send(c.ws, { t: 'error', msg: 'That room is full.' });
        p = { client: c, name: c.name, side: other, pilot: null, lastCmd: 0, idled: true }; r.players.push(p); fresh = true;
      }
      // a late joiner with no soldier left to take is not let in at all: a player with no seat would still count as in the room and keep it open
      if (r.state === 'live' && p.pilot == null && !seat(r, p)) { if (fresh) r.players.splice(r.players.indexOf(p), 1); return send(c.ws, { t: 'error', msg: 'Nobody left on that side to fly.' }); }
      // a player back from a drop whose soldier another player now flies, with no other free, waits outside: the seat stays theirs for later
      if (r.state === 'live') { setPilotConnected(r.world, p.pilot, true); if (!r.world.pilots[p.pilot].connected) return send(c.ws, { t: 'error', msg: 'Nobody left on that side to fly.' }); }
      c.room = r; r.emptySince = null; if (fresh) r.activeAt = Date.now(); // (a held seat taken back is no new join: a drop and a return must not keep an idle lobby open)
      if (!r.host || !r.host.ws) r.host = c;
      log('room', { code: r.code, ev: 'join', name: c.name, battle: r.config.battle, players: r.players.length });
      if (r.state === 'live') {
        if (r.world.still && r.host !== c) still(r, false); // somebody else is here now, so everyone goes on
        send(c.ws, { t: 'start', config: worldConfig(r.world), pilot: p.pilot, side: p.side, late: true, snap: ownOrders(r.world, p, encodeSnapshot(r.world)) });
      }
      broadcast(r, roomMsg(r));
    },
    // no seat and no pilot: the room's updates and snapshots, and nothing they do reaches the world. They count for nothing: not for a room being lived in, not as host
    watch(c, m) {
      const r = rooms.get(String(m.code || '').toUpperCase()); if (!r) return send(c.ws, { t: 'error', msg: 'No room with that code.' });
      if (r.state === 'over') return send(c.ws, { t: 'error', msg: 'That battle is over.' });
      if (c.room === r && c.watching) return send(c.ws, roomMsg(r));
      if (r.watchers.size >= ROOM_WATCH_LIMIT) return send(c.ws, { t: 'error', msg: 'That room has as many watching as it can take.' });
      leave(c, 'switched'); if (!rooms.has(r.code)) return send(c.ws, { t: 'error', msg: 'No room with that code.' }); // it was yours, and it went when you left it
      c.room = r; c.watching = true; r.watchers.add(c); { let n = 0; for (const x of rooms.values()) n += x.watchers.size; if (n > S.watchersPeak) S.watchersPeak = n; }
      if (r.state === 'live') send(c.ws, { t: 'start', config: worldConfig(r.world), pilot: null, side: null, watch: true, late: true, snap: encodeSnapshot(r.world) });
      log('room', { code: r.code, ev: 'watch', watchers: r.watchers.size });
      broadcast(r, roomMsg(r));
    },
    side(c, m) {
      const r = c.room; if (!r || r.state !== 'lobby' || !twoSided(r.config.battle)) return;
      const p = r.players.find(x => x.client === c), side = m.side === 1 ? 1 : 0;
      if (p.side !== side && sideCount(r, side) < sideLimit(r.config.battle)) { p.side = side; broadcast(r, roomMsg(r)); }
    },
    config(c, m) {
      const r = c.room; if (!r || r.state !== 'lobby' || r.host !== c) return;
      // a battle the players in the room do not fit is refused: a drill puts everyone on one side, a duel takes two
      const fits = b => twoSided(b) ? (b !== 'duel' || r.players.length <= 2) : r.players.length <= sideLimit(b);
      if (validBattle(m.battle) && fits(m.battle)) { const was = r.config.battle; r.config.battle = m.battle; const why = soldierRefusal(r.ip, r, planned(r)); if (why) { r.config.battle = was; send(c.ws, { t: 'error', msg: why }); } } if ([0, 1, 2].includes(m.diff)) r.config.diff = m.diff;
      if (!twoSided(r.config.battle)) for (const p of r.players) p.side = 0;
      else if (r.config.battle === 'duel') r.players.forEach((p, i) => { p.side = i % 2; });
      broadcast(r, roomMsg(r));
    },
    start(c) { const r = c.room; if (r && r.state === 'lobby' && r.host === c) start(r, c); },
    still(c, m) {
      // (never with another person in the battle: nobody stops a friend's fight. The client offers it by the same rule, main.js hosting)
      const r = c.room; if (!r || r.state !== 'live' || r.host !== c || (m.on && r.players.some(p => p.client !== c && present(r, p))) || typeof m.on !== 'boolean' || m.on === !!r.world.still) return;
      if (performance.now() - (r.stillAt ?? -1e9) < STILL_COOLDOWN_MS) return; still(r, m.on, c.name);
    },
    cmd(c, m) {
      const r = c.room; if (!r || r.state !== 'live') return;
      const p = r.players.find(x => x.client === c); if (!p || p.pilot == null) return;
      setCommand(r.world, p.pilot, m.c); p.lastCmd = performance.now(); p.idled = false;
    },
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
    ws.on('close', () => { clients.delete(c); bump(clientsByIp, ip, -1); c.ws = null; leave(c, 'disconnected'); });
    ws.on('error', () => { });
  });

  const timer = setInterval(() => {
    const now = performance.now(), wall = Date.now(); if (wall >= ring.next) turnRing(wall);
    for (const r of rooms.values()) {
      if (r.state === 'live') { try { tickRoom(r, now); } catch (e) { crash(r, e); } }
      const empty = r.emptySince && wall - r.emptySince > EMPTY_ROOM_MS, stale = r.state === 'over' && wall - r.overAt > OVER_ROOM_MS;
      if (r.state === 'lobby' && wall - r.activeAt > LOBBY_IDLE_MS) { S.lobbiesExpired++; log('room', { code: r.code, ev: 'expired', players: r.players.length }); for (const p of r.players) if (present(r, p)) send(p.client.ws, { t: 'gone', msg: 'Nobody did anything in that room for a long while, so it has closed.' }); closeRoom(r, 'That room sat unused and has closed.'); continue; }
      if (r.state === 'lobby') { // a held seat nobody came back for is let go
        const gone = r.players.filter(p => p.holdUntil && wall > p.holdUntil && !present(r, p));
        if (gone.length) { for (const p of gone) r.players.splice(r.players.indexOf(p), 1); log('room', { code: r.code, ev: 'hold-ended', players: r.players.length }); if (!r.players.length) { closeRoom(r, 'Everyone left, so the room has closed.'); continue; } broadcast(r, roomMsg(r)); }
      }
      if (empty || stale) closeRoom(r, empty ? 'Everyone left, so the room has closed.' : 'That battle is over and the room has closed.');
    }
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
    // everything the host's status page shows about the rooms. Built when asked, never in the tick. No address and no token of any player is in it
    status() {
      let watchers = 0, offPage = 0, live = 0, viaProxy = 0; for (const r of rooms.values()) { watchers += r.watchers.size; if (r.state === 'live') live++; } for (const c of clients) { if (!c.page) offPage++; if (c.forwarded) viaProxy++; }
      return {
        limits: { maxRooms, maxClients, maxClientsPerIp, maxRoomsPerIp, maxSoldiers, maxSoldiersPerIp, messagesPerSecond: RATE.perSec, burst: RATE.burst },
        now: { rooms: rooms.size, soldiers: [...rooms.values()].reduce((n, r) => n + soldiersOf(r), 0), battles: live, clients: clients.size, addresses: clientsByIp.size, forwarded: viaProxy, watchers, offPage }, // addresses: how many different ones are connected; forwarded: how many connections came with the proxy's address (numbers only, no address)
        counters: { ...S, busyMs: Math.round(S.busyMs), busyMaxMs: +S.busyMaxMs.toFixed(2) },
        ring: { bucketSeconds: RING_MS / 1000, clients: inOrder(ring.clients), rooms: inOrder(ring.rooms), bytesOut: inOrder(ring.bytesOut) },
        rooms: [...rooms.values()].map(r => { const w = r.world, flying = w ? w.pilots.filter(p => p.connected).length : 0;
          return { code: r.code, public: r.public, state: r.state, mode: r.config.battle, map: r.config.map, seats: r.players.length, connected: r.players.filter(p => present(r, p)).length, sides: [sideCount(r, 0), sideCount(r, 1)],
            watchers: r.watchers.size, bots: w ? w.soldiers.length - flying : 0, score: w && w.score ? [...w.score] : null, seconds: w ? Math.round(w.time) : 0, result: w && w.result ? { winner: w.result.winner, how: w.result.how } : null }; }),
      };
    },
    world: code => rooms.get(code)?.world || null, // for tests in the same process; never reachable over the network
    close() { clearInterval(timer); clearInterval(beat); for (const c of clients) try { c.ws && c.ws.close(1001, 'server shutting down'); } catch { } wss.close(); },
  };
}
