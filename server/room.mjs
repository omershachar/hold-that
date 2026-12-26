// One room, with no socket in it: who sits where, the soldiers it will hold, its world and the clock that steps it, and what each person in it is told.
// Everything that goes out goes through `io` (the caller's own, server/rooms.mjs's: a socket for each client; a test's: a list):
//   io.send(client, msg)    a message, an object or the JSON of one, to a client
//   io.log(kind, fields)    a line for the host's log
//   io.S                    the counters the status page reads (battlesStarted, battlesFinished, steps, roomCrashes)
//   io.refusal(ip, r, n, skip)  why a room of n soldiers may not be, in words for a player, or null: the server's budget, which counts every room
//   io.close(r, msg)        a room that is no more: the caller forgets it, then dismiss() lets its people go
//   io.hangup(client)       a connection that cannot be written to is closed
// A client here is { id, name, token, ip, room, watching, ws }; `ws` is only a flag that the person is connected, and the room never reads or writes it.
import crypto from 'node:crypto';
import { isActive, createWorld, GAME_MIND, setCommand, step, drainEvents, setPilotConnected, addPilot, outcome, emptyCommand, MODES, STEP, standStill } from '../src/sim/index.js';
import { SAY, SNAP_EVERY, ROOM_WATCH_LIMIT, encodeSnapshot, encodeOrders, worldConfig } from '../src/net/protocol.js';
import { cleanRoomConfig, worldOptions, validBattle, twoSided, sideLimit } from '../src/net/config.js';

export const IDLE_CMD_MS = 750;     // a seat that sends nothing this long stops moving (its last command is not repeated forever)
export const STILL_COOLDOWN_MS = 400;  // between two stops of a battle, since everybody hears and reads of each
// what a watcher hears: a log line meant for nobody in particular, and no denial or order, which belong to a pilot and a side
const forNoSide = e => e.type === 'log' ? e.side == null && e.pilot == null : e.type !== 'deny' && e.type !== 'order';

// a room as a lobby, from what its host asked for (net/config.js cleans it)
export const makeRoom = (code, m, c) => ({ code, config: cleanRoomConfig(m), public: m.public !== false, state: 'lobby', host: c, players: [], watchers: new Set(), world: null, pending: [], emptySince: null, ip: c.ip, activeAt: Date.now() });

export const summary = r => ({ code: r.code, battle: r.config.battle, diff: r.config.diff, state: r.state, players: r.players.length, watchers: r.watchers.size, host: r.host ? r.host.name : '' });
export function roomMsg(r) {
  return { t: 'room', code: r.code, state: r.state, config: r.config, host: r.host ? r.host.id : null, watchers: r.watchers.size, can: ['still'],
    players: r.players.map(p => ({ id: p.client.id, name: p.name, side: p.side, connected: !!present(r, p), pilot: p.pilot })) };
}
// a started room keeps a seat for a rejoin, but a player who left is not in it any more
export const present = (r, p) => p.client.ws && p.client.room === r && !p.client.watching;
export const broadcast = (io, r, msg) => { const m = JSON.stringify(msg); for (const p of r.players) if (present(r, p)) io.send(p.client, m); for (const c of r.watchers) io.send(c, m); };
export const sideCount = (r, side) => r.players.filter(p => p.side === side).length;

// The soldiers budget. A world is counted by its soldiers; a lobby, which has none yet, by what start() will make of it: the battle's own number
// (made once for each battle, then kept) moved to the sizes asked for and to the people who will sit in it. A battle that is over holds nothing
const baseOf = (b, kept = baseOf.kept ??= new Map()) => { if (!kept.has(b)) kept.set(b, createWorld({ battle: b, pilots: 0, mind: GAME_MIND, seed: 1 }).soldiers.length); return kept.get(b); };
export function planned(r) {
  const b = r.config.battle, def = MODES[b], asked = r.config.team || [], want = (side, d) => Math.max(asked[side] ?? d, sideCount(r, side));
  if (def) return def.arena === 'survival' ? baseOf(b) - def.team + want(0, def.team) : baseOf(b) - 2 * def.team + want(0, def.team) + want(1, def.team);
  return b === 'versus' ? want(0, 40) + want(1, 40) : baseOf(b) - 40 + want(0, 40);
}
export const soldiersOf = r => r.state === 'over' ? 0 : r.world ? r.world.soldiers.length : planned(r);

// `holdMs`: a lobby seat whose connection dropped is kept this long for the same token; a leave frees it at once
export function leave(io, c, why = 'left', holdMs = 0) {
  const r = c.room; if (!r) return; if (io.X) io.X.left(c, r, io); c.room = null;
  if (c.watching) { c.watching = false; r.watchers.delete(c); io.log('room', { code: r.code, ev: why, watchers: r.watchers.size }); if (r.state !== 'over') broadcast(io, r, roomMsg(r)); return; }
  const p = r.players.find(x => x.client === c); if (!p) return;
  if (r.state === 'lobby') { if (why === 'disconnected' && holdMs > 0) p.holdUntil = Date.now() + holdMs; else r.players.splice(r.players.indexOf(p), 1); } // a dropped connection keeps its seat for a few seconds; a leave frees it at once
  else if (r.world && p.pilot != null) setPilotConnected(r.world, p.pilot, false); // the soldier fights on as AI; the seat is kept for a rejoin
  if (r.host === c && r.world && r.world.still) still(r, false); // nobody is left standing by a host who has gone: the next one may have no watch to let them go with
  if (r.host === c) r.host = r.players.find(x => x.client !== c && present(r, x))?.client || null;
  if (!r.players.some(x => present(r, x))) r.emptySince = Date.now();
  if (r.state === 'lobby' && !r.players.length) io.close(r, 'Everyone left, so the room has closed.');
  io.log('room', { code: r.code, ev: why, players: r.players.length });
  if (r.state !== 'over') broadcast(io, r, roomMsg(r)); // end() said so already, and a player back on the lobby list has not left as far as we know
}

// a room goes, and anyone still watching it is told. Nobody else is in it by now
export function dismiss(io, r, msg) {
  for (const c of r.watchers) { c.room = null; c.watching = false; io.send(c, { t: 'gone', msg }); }
  r.watchers.clear();
  for (const p of r.players) if (p.client.room === r) p.client.room = null; // an over room's players kept it, and its world, alive for as long as they stayed connected
}

// a lobby seat held for a player whose connection dropped is let go once its time is up; true when that left the room empty and it closed
export function releaseHeld(io, r, wall) {
  const gone = r.players.filter(p => p.holdUntil && wall > p.holdUntil && !present(r, p));
  if (!gone.length) return false;
  for (const p of gone) r.players.splice(r.players.indexOf(p), 1); io.log('room', { code: r.code, ev: 'hold-ended', players: r.players.length });
  if (!r.players.length) { io.close(r, 'Everyone left, so the room has closed.'); return true; }
  broadcast(io, r, roomMsg(r)); return false;
}

function seat(r, p) {
  const pilot = addPilot(r.world, p.side); if (!pilot) return false;
  p.pilot = pilot.id; return true;
}

// a person sits in a room: a rejoin takes the seat back, a newcomer the smaller side. An error goes to the client and the room is as it was
export function join(io, r, c) {
  let p = r.players.find(x => x.client.token === c.token), fresh = false;
  if (p) {
    // a rejoin: same token, same seat. The old connection may still be open (a drop the server has not noticed, a duplicated
    // tab): it loses the seat, and the host with it, or its close later finds no seat and the room is left with a host that is gone
    const old = p.client; p.client = c; p.name = c.name; p.holdUntil = null;
    if (old !== c) { if (r.host === old) r.host = c; if (old.room === r) { old.room = null; io.send(old, { t: 'gone', msg: 'You joined this room from somewhere else.' }); } }
  } else {
    // two-sided rooms fill the smaller side; Dead Orbit puts newcomers with the survivors (switch to join the Drift)
    const b = r.config.battle, side = twoSided(b) && b !== 'survival' && sideCount(r, 1) < sideCount(r, 0) ? 1 : 0;
    const other = twoSided(b) && sideCount(r, side) >= sideLimit(b) ? 1 - side : side;
    if (sideCount(r, other) >= sideLimit(b)) return io.send(c, { t: 'error', msg: 'That room is full.' });
    p = { client: c, name: c.name, side: other, pilot: null, lastCmd: 0, idled: true }; r.players.push(p); fresh = true;
  }
  // a late joiner with no soldier left to take is not let in at all: a player with no seat would still count as in the room and keep it open
  if (r.state === 'live' && p.pilot == null && !seat(r, p)) { if (fresh) r.players.splice(r.players.indexOf(p), 1); return io.send(c, { t: 'error', msg: 'Nobody left on that side to fly.' }); }
  // a player back from a drop whose soldier another player now flies, with no other free, waits outside: the seat stays theirs for later
  if (r.state === 'live') { setPilotConnected(r.world, p.pilot, true); if (!r.world.pilots[p.pilot].connected) return io.send(c, { t: 'error', msg: 'Nobody left on that side to fly.' }); }
  c.room = r; r.emptySince = null; if (fresh) r.activeAt = Date.now(); // (a held seat taken back is no new join: a drop and a return must not keep an idle lobby open)
  if (!r.host || !r.host.ws) r.host = c;
  io.log('room', { code: r.code, ev: 'join', name: c.name, battle: r.config.battle, players: r.players.length });
  if (r.state === 'live') {
    if (r.world.still && r.host !== c) still(r, false); // somebody else is here now, so everyone goes on
    io.send(c, { t: 'start', config: worldConfig(r.world), pilot: p.pilot, side: p.side, late: true, snap: ownOrders(r.world, p, encodeSnapshot(r.world, 0)) });
  }
  broadcast(io, r, roomMsg(r));
}

// no seat and no pilot: the room's updates and snapshots, and nothing they do reaches the world. They count for nothing: not for a room being lived in, not as host
export function watch(io, r, c) {
  c.room = r; c.watching = true; r.watchers.add(c);
  if (r.state === 'live') io.send(c, { t: 'start', config: worldConfig(r.world), pilot: null, side: null, watch: true, late: true, snap: encodeSnapshot(r.world, 0) });
  io.log('room', { code: r.code, ev: 'watch', watchers: r.watchers.size });
  broadcast(io, r, roomMsg(r));
}
export const watchersFull = r => r.watchers.size >= ROOM_WATCH_LIMIT;

// a person in a lobby changes side
export function chooseSide(io, c, m) {
  const r = c.room; if (!r || r.state !== 'lobby' || !twoSided(r.config.battle)) return;
  const p = r.players.find(x => x.client === c), side = m.side === 1 ? 1 : 0;
  if (p.side !== side && sideCount(r, side) < sideLimit(r.config.battle)) { p.side = side; broadcast(io, r, roomMsg(r)); }
}

// the host changes the battle or its difficulty
export function configure(io, c, m) {
  const r = c.room; if (!r || r.state !== 'lobby' || r.host !== c) return;
  // a battle the players in the room do not fit is refused: a drill puts everyone on one side, a duel takes two
  const fits = b => twoSided(b) ? (b !== 'duel' || r.players.length <= 2) : r.players.length <= sideLimit(b);
  if (validBattle(m.battle) && fits(m.battle)) { const was = r.config.battle; r.config.battle = m.battle; const why = io.refusal(r.ip, r, planned(r)); if (why) { r.config.battle = was; io.send(c, { t: 'error', msg: why }); } } if ([0, 1, 2].includes(m.diff)) r.config.diff = m.diff;
  if (!twoSided(r.config.battle)) for (const p of r.players) p.side = 0;
  else if (r.config.battle === 'duel') r.players.forEach((p, i) => { p.side = i % 2; });
  broadcast(io, r, roomMsg(r));
}

export function start(io, r, host) {
  // seed from the OS: two rooms playing the same drill must not play out identically. An arena grows its teams to
  // fit everyone in the room (bots fill the rest); the Drift's pool is fixed, so only the survivors count there
  const def = MODES[r.config.battle];
  const asked = r.config.team || [], want = (side, d) => Math.max(asked[side] ?? d, sideCount(r, side));
  const team = def ? (def.arena === 'survival' ? [want(0, def.team), def.team] : [want(0, def.team), want(1, def.team)]) : r.config.team ? [want(0, 40), want(1, 40)] : undefined;
  const world = createWorld({ ...worldOptions(r.config), pilots: 0, mind: GAME_MIND, crouch: true, freeHands: true, handgun: true, roll: true, seed: crypto.randomBytes(4).readUInt32LE(0), team });
  const why = io.refusal(r.ip, r, world.soldiers.length); if (why) { if (host) io.send(host, { t: 'error', msg: why }); return; } // (the lobby stays as it was)
  r.world = world;
  for (const p of r.players) { seat(r, p); p.holdUntil = null; if (p.pilot != null && !present(r, p)) setPilotConnected(r.world, p.pilot, false); } // a seat still held fights on as AI until its player is back
  drainEvents(r.world);
  r.state = 'live'; r.t0 = performance.now(); r.ticks = 0; io.S.battlesStarted++;
  const snap = encodeSnapshot(r.world); // so a client's mirror has every seat before the first tick arrives
  for (const p of r.players) if (p.client.ws) io.send(p.client, { t: 'start', config: worldConfig(r.world), pilot: p.pilot, side: p.side, snap: ownOrders(r.world, p, snap) });
  for (const c of r.watchers) io.send(c, { t: 'start', config: worldConfig(r.world), pilot: null, side: null, watch: true, snap });
  broadcast(io, r, roomMsg(r));
  io.log('room', { code: r.code, ev: 'start', battle: r.config.battle, players: r.players.length });
}

// everyone but the players stops, or goes on (stop.js), and everybody in the room hears it and reads who did it
function still(r, on, who = '') {
  standStill(r.world, on); r.stillAt = performance.now();
  r.pending.push({ type: 'sbx', t: r.world.time, pilot: -1, op: 'still', ok: true, on }, { type: 'log', t: r.world.time, text: who ? `${who} ${on ? 'stopped everyone' : 'let everyone go'}` : 'Everyone goes on', cls: 'gold', side: null, pilot: null });
}
// the host's stop or go-on message
export function askStill(c, m) {
  // (never with another person in the battle: nobody stops a friend's fight. The client offers it by the same rule, main.js hosting)
  const r = c.room; if (!r || r.state !== 'live' || r.host !== c || (m.on && r.players.some(p => p.client !== c && present(r, p))) || typeof m.on !== 'boolean' || m.on === !!r.world.still) return;
  if (performance.now() - (r.stillAt ?? -1e9) < STILL_COOLDOWN_MS) return; still(r, m.on, c.name);
}

// a player's command for its soldier
export function command(c, m) {
  const r = c.room; if (!r || r.state !== 'live') return;
  const p = r.players.find(x => x.client === c); if (!p || p.pilot == null) return;
  const now = performance.now(); setCommand(r.world, p.pilot, m.c); p.lastCmd = now; p.idled = false; if (Number.isInteger(m.n) && m.n > 0) p.ackN = m.n; // the page's number for it, said back in the snapshots once stepped
  const n = netOf(p, now); n.cmds++; if (n.lastAt != null) { const g = now - n.lastAt; n.gapSum += g; n.gapN++; if (g > n.gapMax) n.gapMax = g; } n.lastAt = now;
}

// What the status page shows of each seat's network: what the server measures itself (commands arriving, the gaps between them),
// counted over a window of NET_WINDOW_MS and published when it closes, and the page's own last report (netstat), clamped. Numbers only
export const NET_WINDOW_MS = 2000, NET_LOG_MS = 10_000, NETSTAT_MIN_MS = 500;
const NETSTAT = { rtt: 10_000, jit: 10_000, gap: 10_000, gapMax: 60_000, corr: 1000, corrMax: 1000, fps: 1000, hz: 1000 }; // each field's ceiling; the floor is 0
const netOf = (p, now) => p.net ??= { t0: now, cmds: 0, gapSum: 0, gapN: 0, gapMax: 0, lastAt: null, rate: 0, gapMean: 0, gapWorst: 0, stat: null, statAt: null, loggedAt: now };
const r1 = v => Math.round(v * 10) / 10;
function rollNet(n, now) {
  const dt = now - n.t0; if (dt < NET_WINDOW_MS) return;
  n.rate = r1(n.cmds * 1000 / dt); n.gapMean = n.gapN ? r1(n.gapSum / n.gapN) : 0; n.gapWorst = r1(n.gapMax);
  n.t0 = now; n.cmds = 0; n.gapSum = 0; n.gapN = 0; n.gapMax = 0;
}
// the page's report of what it sees: rtt, jitter, snapshot gaps, how far its picture jumped, its fps and command rate. A field that is not
// a finite number is left out, the rest are clamped; a message with none, or sooner than NETSTAT_MIN_MS after the last, is dropped
export function netstat(c, m) {
  const r = c.room; if (!r || r.state !== 'live') return;
  const p = r.players.find(x => x.client === c); if (!p || p.pilot == null) return;
  const now = performance.now(), n = netOf(p, now); if (n.statAt != null && now - n.statAt < NETSTAT_MIN_MS) return;
  const s = {}; let any = false;
  for (const k in NETSTAT) { const v = m[k]; if (typeof v === 'number' && Number.isFinite(v)) { s[k] = r1(Math.min(NETSTAT[k], Math.max(0, v))); any = true; } }
  if (any) { n.stat = s; n.statAt = now; }
}
// a line from the dead: a player out of the fight (his suit frozen whole) or a watcher may say one, at most SAY.max characters and one every SAY.everyMs;
// everyone in the room and its watchers get it in their messages. The living say nothing: the fight is not a chat
export function say(c, m) {
  const r = c.room; if (!r || r.state !== 'live' || !m || typeof m.text !== 'string') return false;
  const now = performance.now(); if (c.saidAt != null && now - c.saidAt < SAY.everyMs) return false;
  if (!c.watching) { const p = r.players.find(x => x.client === c), pl = p && p.pilot != null ? r.world.pilots[p.pilot] : null, s = pl && pl.soldier; if (!s || isActive(s)) return false; }
  const text = m.text.replace(/[\x00-\x1f\x7f]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, SAY.max); if (!text) return false; // (\s takes the line and paragraph separators too)
  c.saidAt = now; r.pending.push({ type: 'log', t: r.world.time, text: `${c.name}${c.watching ? ' (watching)' : ' (out)'}: ${text}`, cls: 'dead', say: true }); return true;
}
// a seat's row for the status page and the log
export function netRow(r, p, now = performance.now()) {
  const n = p.net; return { name: p.name, side: p.side, connected: !!present(r, p), lateSteps: r.lateSteps || 0,
    cmdsPerSec: n ? n.rate : 0, cmdGapMs: n ? n.gapMean : 0, cmdGapMaxMs: n ? n.gapWorst : 0,
    stat: n && n.stat ? { ...n.stat } : null, statAge: n && n.statAt != null ? Math.round((now - n.statAt) / 1000) : null };
}

export function tick(io, r, now) {
  if (r.scale && !(io.X && r.players.some(p => io.X.live(p.client)))) r.scale = null; // a slowed clock is for as long as somebody who slowed it is here
  const last = r.lastNow; r.lastNow = now; // (before the early return: a room that sat empty must not read the whole wait as time to make up)
  if (r.emptySince) { r.t0 = now - r.ticks * STEP * 1000; return; } // nobody here: no steps, and the clock waits with them, so a rejoin brings no catch-up
  if (last != null && r.scale) r.t0 += (now - last) * (1 - r.scale); // a room an extra has slowed (server/extras.mjs timeScale): its clock runs at that share of real time
  const w = r.world; const due = Math.floor((now - r.t0) / 1000 / STEP);
  let n = 0;
  if (due - r.ticks > 1) r.lateSteps = (r.lateSteps || 0) + Math.min(6, due - r.ticks) - 1; // steps this visit had to catch up: the loop was late
  for (const p of r.players) p.ackStep = p.ackN; // what the steps below take in, for the snapshot after them to say
  while (r.ticks < due && n < 6) {
    for (const p of r.players) if (p.pilot != null && p.client.ws && now - p.lastCmd > IDLE_CMD_MS && !p.idled) { const q = w.pilots[p.pilot].cmd.q; const c = emptyCommand(); c.q = q; setCommand(w, p.pilot, c); p.idled = true; }
    if (io.H) { const t = performance.now(); step(w); io.H.step(performance.now() - t); } else step(w);
    r.ticks++; n++; io.S.steps++;
    r.pending.push(...drainEvents(w));
    if (r.ticks % SNAP_EVERY === 0) snapshot(io, r);
    if (w.result && r.state === 'live') { snapshot(io, r); end(io, r); return; }
  }
  if (io.X) io.X.tick(r, io);
  for (const p of r.players) { if (!p.net) continue; rollNet(p.net, now);
    if (now - p.net.loggedAt >= NET_LOG_MS && present(r, p)) { p.net.loggedAt = now; const x = netRow(r, p, now), s = x.stat || {};
      io.log('net', { code: r.code, name: x.name, ping: s.rtt ?? null, jit: s.jit ?? null, gap: s.gap ?? null, gapMax: s.gapMax ?? null, jump: s.corr ?? null, jumpMax: s.corrMax ?? null, fps: s.fps ?? null, sent: s.hz ?? null, got: x.cmdsPerSec, cmdGapMax: x.cmdGapMaxMs, late: x.lateSteps, age: x.statAge }); } }
  if (r.ticks < due - 30) r.t0 = now - r.ticks * STEP * 1000; // fell far behind (a stalled process): skip ahead rather than fast-forward
}

// the orders of a player's own side go with his snapshot and nobody else's: what the enemy was told is not his to see (the watcher's has none)
const ownOrders = (w, p, snap) => ({ ...snap, orders: encodeOrders(w, p.side) });
// what the room says to each of its people now: the world once for everyone, and each one's own events and orders on the end of it
export function snapshot(io, r) {
  const base = encodeSnapshot(r.world), ev = r.pending; r.pending = []; if (r.world.edLog) r.world.edSent = r.world.edLog.length; // (a reshaped world's rows go out once; a newcomer is sent them all, above)
  // the world is written out once for the room, not once a player: only the events differ, and they go on the end of it
  const head = JSON.stringify({ t: 'snap', ...base }).slice(0, -1); if (io.H) io.H.snapshot(head.length); // the world's part, raw: what the status page calls the snapshot's size
  const withEv = list => head + ',"ev":' + JSON.stringify(list) + '}';
  const anyLog = ev.some(e => e.type === 'log' || e.type === 'order' || e.type === 'deny'); let all = null; const ord = [], own = (p, m) => m.slice(0, -1) + (ord[p.side] ??= ',"orders":' + JSON.stringify(encodeOrders(r.world, p.side))) + (p.ackStep != null ? ',"ack":' + p.ackStep : '') + '}'; // ack: the last of this player's commands the world has stepped
  for (const p of r.players) {
    if (!present(r, p)) continue;
    // log lines are private to a side, sometimes to one pilot; an order is its side's, a refusal its pilot's; everything else everyone sees
    if (!anyLog) { io.send(p.client, own(p, all ??= withEv(ev))); continue; }
    io.send(p.client, own(p, withEv(ev.filter(e => e.type === 'order' ? e.side === p.side : e.type === 'deny' ? e.pilot === p.pilot : e.type !== 'log' || ((e.side == null || e.side === p.side) && (e.pilot == null || e.pilot === p.pilot))))));
  }
  if (r.watchers.size) { const m = withEv(ev.filter(forNoSide)); for (const c of r.watchers) io.send(c, m); }
}

export function end(io, r, crashed = false) {
  r.state = 'over'; r.overAt = Date.now(); if (!crashed) io.S.battlesFinished++; // a battle that crashed is counted once, as an error
  for (const p of r.players) if (present(r, p)) io.send(p.client, { t: 'end', result: r.world.result, outcome: outcome(r.world, p.side), stats: p.pilot != null ? r.world.pilots[p.pilot].stats : null });
  for (const c of r.watchers) io.send(c, { t: 'end', result: r.world.result, outcome: null, stats: null });
  broadcast(io, r, roomMsg(r));
  io.log('room', { code: r.code, ev: 'end', how: r.world.result.how, winner: r.world.result.winner });
}

// a sim bug: the battle ends as a draw the way any battle ends, since a client leaves its battle on the end event in a
// snapshot. A world too broken to send gets the sockets closed, which a client treats as a lost connection
export function crash(io, r, e) {
  io.S.roomCrashes++; io.log('error', { where: 'room ' + r.code, msg: String(e && e.stack || e) });
  broadcast(io, r, { t: 'error', msg: 'The room hit an error and closed.' });
  r.state = 'over'; r.overAt = Date.now();
  try {
    r.world.result = { winner: -1, how: 'error', by: -1, time: r.world.time };
    r.pending = [{ type: 'end', t: r.world.time, ...r.world.result }];
    snapshot(io, r); end(io, r, true);
  } catch { for (const p of r.players) if (present(r, p)) io.hangup(p.client); for (const c of r.watchers) io.hangup(c); }
}
