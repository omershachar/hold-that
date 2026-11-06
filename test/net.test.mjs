// The room server end to end: a real HTTP server on a free port, real WebSocket clients, the lobby,
// a started battle, commands in, snapshots out, applied into a mirror world the way the browser does.
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { createGameServer } from '../server/app.mjs';
import { createMirror, applySnapshot, PROTOCOL, STRIDE } from '../src/net/protocol.js';
import { emptyCommand } from '../src/sim/index.js';

const app = createGameServer({ multiplayer: true, diagnostics: false });
const { port } = await app.listen(0, '127.0.0.1');
after(() => app.close());
const base = `http://127.0.0.1:${port}`;
const sleep = ms => new Promise(r => setTimeout(r, ms));

function client(token) {
  const ws = new WebSocket(`ws://127.0.0.1:${port}/ws${token ? '?token=' + token : ''}`); const inbox = []; const waiters = [];
  ws.onmessage = e => { const m = JSON.parse(e.data); inbox.push(m); for (const w of waiters.slice()) if (w.pred(m)) { waiters.splice(waiters.indexOf(w), 1); w.res(m); } };
  const next = (pred, ms = 4000) => { const hit = inbox.find(pred); if (hit) { inbox.splice(inbox.indexOf(hit), 1); return Promise.resolve(hit); }
    return new Promise((res, rej) => { const w = { pred: m => { if (pred(m)) { inbox.splice(inbox.indexOf(m), 1); return true; } return false; }, res }; waiters.push(w); setTimeout(() => rej(new Error('timeout waiting')), ms); }); };
  const open = new Promise(r => { ws.onopen = r; });
  return { ws, inbox, next, open, send: m => ws.send(JSON.stringify(m)) };
}

test('/api/info says what the server offers; diagnostics are off by default', async () => {
  const info = await (await fetch(base + '/api/info')).json();
  assert.equal(info.protocol, PROTOCOL); assert.equal(info.multiplayer, true); assert.equal(info.diagnostics, false);
  assert.equal((await fetch(base + '/logs')).status, 404, 'no log viewer unless diagnostics are on');
  assert.equal((await fetch(base + '/log', { method: 'POST', body: '{}' })).status, 405);
  assert.equal((await fetch(base + '/%2e%2e/package.json')).status, 404, 'no path traversal');
});

test('two players: lobby, sides, start, commands and snapshots into a mirror world', async () => {
  const a = client(), b = client(); await Promise.all([a.open, b.open]);
  const wa = await a.next(m => m.t === 'welcome'); await b.next(m => m.t === 'welcome');
  a.send({ t: 'hello', name: 'Alpha\n<script>' }); b.send({ t: 'hello', name: 'Bravo' });
  a.send({ t: 'create', battle: 'versus', diff: 1 });
  const room = await a.next(m => m.t === 'room');
  assert.match(room.code, /^[A-HJ-NP-Z]{4}$/); assert.equal(room.host, wa.id); assert.equal(room.players[0].name, 'Alphascript', 'names are sanitized');
  b.send({ t: 'list' }); const list = await b.next(m => m.t === 'rooms'); assert.ok(list.list.some(r => r.code === room.code));
  b.send({ t: 'join', code: room.code.toLowerCase() });
  const joined = await b.next(m => m.t === 'room' && m.players.length === 2);
  assert.deepEqual(joined.players.map(p => p.side).sort(), [0, 1], 'versus balances sides');
  b.send({ t: 'start' }); // not the host: ignored
  a.send({ t: 'start' });
  const sa = await a.next(m => m.t === 'start'), sb = await b.next(m => m.t === 'start');
  assert.equal(sa.config.battle, 'versus'); assert.notEqual(sa.pilot, sb.pilot);
  const mirror = createMirror(sa.config);
  let snap = await a.next(m => m.t === 'snap'); applySnapshot(mirror, snap, 0);
  assert.equal(mirror.pilots.length, 2); const me = mirror.pilots[sa.pilot].soldier;
  assert.equal(me.army.side, sa.side); assert.ok(me.contact, 'starts on the wall');
  const c = emptyCommand(); c.push = { dir: [0, 0, sa.side === 0 ? -1 : 1], power: 1 }; a.send({ t: 'cmd', c });
  for (let i = 0; i < 6; i++) { snap = await a.next(m => m.t === 'snap'); applySnapshot(mirror, snap, 0); }
  assert.ok(me.vel.length() > 14, `the push reached the server and came back: ${me.vel.length().toFixed(2)} m/s`);
  assert.ok(snap.tick > 0 && snap.s.length === mirror.soldiers.length * STRIDE);
  a.ws.close(); b.ws.close();
});

test('a dropped player can rejoin a live battle with its token and gets its seat back', async () => {
  const a = client(); await a.open; const w = await a.next(m => m.t === 'welcome');
  a.send({ t: 'create', battle: 0, diff: 0 }); const room = await a.next(m => m.t === 'room');
  a.send({ t: 'start' }); const s1 = await a.next(m => m.t === 'start');
  a.ws.close(); await new Promise(r => setTimeout(r, 150));
  const a2 = client(w.token); await a2.open; await a2.next(m => m.t === 'welcome');
  a2.send({ t: 'join', code: room.code }); const s2 = await a2.next(m => m.t === 'start');
  assert.equal(s2.pilot, s1.pilot); assert.ok(s2.late);
  a2.ws.close();
});

test('garbage on the socket is ignored, and the connection survives it', async () => {
  const a = client(); await a.open; await a.next(m => m.t === 'welcome');
  for (const junk of ['not json', '[]', '{"t":"__proto__"}', '{"t":"constructor"}', '{"t":"cmd","c":{"q":"x"}}', JSON.stringify({ t: 'join', code: { $gt: '' } })]) a.ws.send(junk);
  a.send({ t: 'ping', t0: 7 }); const pong = await a.next(m => m.t === 'pong'); assert.equal(pong.t0, 7);
  a.ws.close();
});

test('the end of an online battle reaches every player with its outcome and their own stats', async () => {
  const a = client(), b = client(); await Promise.all([a.open, b.open]); await a.next(m => m.t === 'welcome'); await b.next(m => m.t === 'welcome');
  a.send({ t: 'create', battle: 'versus' }); const room = await a.next(m => m.t === 'room');
  b.send({ t: 'join', code: room.code }); await b.next(m => m.t === 'room' && m.players.length === 2);
  a.send({ t: 'start' }); const sa = await a.next(m => m.t === 'start'); await b.next(m => m.t === 'start');
  const w = app.rooms.world(room.code);
  for (const s of w.soldiers) if (s.army.side !== sa.side) { s.full = s.disabled = true; s.outT = 0; }
  const ea = await a.next(m => m.t === 'end'), eb = await b.next(m => m.t === 'end');
  assert.equal(ea.outcome, 'win'); assert.equal(eb.outcome, 'loss'); assert.equal(ea.result.how, 'freeze');
  assert.ok(ea.stats && typeof ea.stats.shots === 'number');
  const over = await a.next(m => m.t === 'room' && m.state === 'over'); assert.ok(over);
  a.ws.close(); b.ws.close();
});

test('a seat whose player went to another room reads as gone, can\'t inherit the host, and a broken room closes no socket elsewhere', async () => {
  const a = client(), b = client(), c = client(); await Promise.all([a.open, b.open, c.open]);
  for (const [x, name] of [[a, 'Alpha'], [b, 'Bravo'], [c, 'Charlie']]) { await x.next(m => m.t === 'welcome'); x.send({ t: 'hello', name }); }
  a.send({ t: 'create', battle: 'versus', diff: 1 }); const room = await a.next(m => m.t === 'room');
  b.send({ t: 'join', code: room.code }); await a.next(m => m.t === 'room' && m.players.length === 2);
  c.send({ t: 'join', code: room.code }); await a.next(m => m.t === 'room' && m.players.length === 3);
  a.send({ t: 'start' }); await a.next(m => m.t === 'start'); await b.next(m => m.t === 'start'); await c.next(m => m.t === 'start');
  // Bravo moves on, into a room of their own, with their seat in the first kept
  await sleep(2100); b.send({ t: 'create', battle: 'versus', diff: 1 });
  const left = await a.next(m => m.t === 'room' && m.code === room.code && m.players.some(p => p.name === 'Bravo' && !p.connected));
  assert.equal(left.players.find(p => p.name === 'Charlie').connected, true);
  a.send({ t: 'leave' }); const passed = await c.next(m => m.t === 'room' && m.code === room.code && m.host !== left.host);
  assert.equal(passed.players.find(p => p.id === passed.host).name, 'Charlie', 'the host goes to someone still in the room');
  // a world too broken to send: the sockets close, but only those still in it
  const closed = new Promise(r => { c.ws.addEventListener('close', e => r(e.code)); });
  app.rooms.world(room.code).soldiers = null;
  assert.equal(await Promise.race([closed, sleep(4000).then(() => 'still open')]), 1011);
  await sleep(100); assert.equal(b.ws.readyState, WebSocket.OPEN, 'Bravo, in another room, keeps their connection');
  b.ws.close(); a.ws.close();
});
