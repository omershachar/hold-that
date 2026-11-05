// A seat stays in a started room for a rejoin, but a player who left is not in it: nothing of that room
// reaches them, and it does not count as someone being there. A real server, real sockets.
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { createGameServer } from '../server/app.mjs';

const app = createGameServer({ multiplayer: true, diagnostics: false });
const { port } = await app.listen(0, '127.0.0.1');
after(() => app.close());
const sleep = ms => new Promise(r => setTimeout(r, ms));

function client() {
  const ws = new WebSocket(`ws://127.0.0.1:${port}/ws`), inbox = [], waiters = [];
  ws.onmessage = e => { const m = JSON.parse(e.data); const w = waiters.find(x => x.pred(m)); if (w) { waiters.splice(waiters.indexOf(w), 1); w.res(m); } else inbox.push(m); };
  const next = (pred, ms = 4000) => { const i = inbox.findIndex(pred); if (i >= 0) return Promise.resolve(inbox.splice(i, 1)[0]);
    return new Promise((res, rej) => { waiters.push({ pred, res }); setTimeout(() => rej(new Error('timeout waiting')), ms); }); };
  return { ws, inbox, next, open: new Promise(r => { ws.onopen = r; }), send: m => ws.send(JSON.stringify(m)) };
}
async function battle() {
  const a = client(), b = client(); await Promise.all([a.open, b.open]);
  a.send({ t: 'create', battle: 'versus' }); const room = await a.next(m => m.t === 'room');
  b.send({ t: 'join', code: room.code }); await b.next(m => m.t === 'room' && m.players.length === 2);
  a.send({ t: 'start' }); const sa = await a.next(m => m.t === 'start'); await b.next(m => m.t === 'start');
  return { a, b, code: room.code, sa, w: app.rooms.world(room.code) };
}
const freeze = (w, side) => { for (const s of w.soldiers) if (s.army.side === side) { s.full = s.disabled = true; s.outT = 0; } };
const finished = async () => { const g = await battle(); freeze(g.w, 1 - g.sa.side); for (const c of [g.a, g.b]) { await c.next(m => m.t === 'end'); await c.next(m => m.t === 'room' && m.state === 'over'); } return g; };
const fromRoom = (c, code) => c.inbox.filter(m => m.t === 'room' && m.code === code);

test('back in a new room after a battle, the old room no longer reaches you', async () => {
  const { a: b, b: a, code } = await finished(); // a joined the first room, so this is a's first create
  a.inbox.length = 0;
  a.send({ t: 'create', battle: 'versus' }); const fresh = await a.next(m => m.t === 'room'); assert.notEqual(fresh.code, code);
  b.send({ t: 'leave' }); await b.next(m => m.t === 'left'); await sleep(100);
  assert.deepEqual(fromRoom(a, code), [], 'the old room stays quiet');
  a.send({ t: 'config', diff: 2 }); const now = await a.next(m => m.t === 'room');
  assert.equal(now.code, fresh.code); assert.equal(now.state, 'lobby');
  a.ws.close(); b.ws.close();
});

test('back on the lobby list after a battle, someone leaving the old room does not pull you into it', async () => {
  const { a, b, code } = await finished(); // the game's Back to the room: no message, the socket stays open
  a.inbox.length = 0;
  b.ws.close(); await sleep(150);
  assert.deepEqual(fromRoom(a, code), []);
  a.ws.close();
});

test('leaving a live room with the socket open stops its messages, and the battle ending does not reach you', async () => {
  const { a, b, sa, w } = await battle();
  a.send({ t: 'leave' }); await a.next(m => m.t === 'left'); a.inbox.length = 0;
  await sleep(300); assert.equal(a.inbox.length, 0, `nothing after leaving, got ${a.inbox.map(m => m.t).slice(0, 5)}`);
  await b.next(m => m.t === 'snap'); // the one still in it plays on
  freeze(w, 1 - sa.side); await b.next(m => m.t === 'end'); await sleep(100);
  assert.deepEqual(a.inbox.map(m => m.t), []);
  a.ws.close(); b.ws.close();
});

test('a seat that left comes back on the same socket, and the messages with it', async () => {
  const { a, b, code, sa } = await battle();
  a.send({ t: 'leave' }); await a.next(m => m.t === 'left'); a.inbox.length = 0;
  a.send({ t: 'join', code }); const back = await a.next(m => m.t === 'start');
  assert.equal(back.pilot, sa.pilot); assert.ok(back.late);
  await a.next(m => m.t === 'snap');
  a.ws.close(); b.ws.close();
});

test('a room whose players all left with their sockets open counts as empty, and goes', async () => {
  const { a, b, code } = await battle();
  for (const c of [a, b]) { c.send({ t: 'leave' }); await c.next(m => m.t === 'left'); }
  await sleep(30);
  const real = Date.now; Date.now = () => real() + 61_000;
  try { await sleep(100); } finally { Date.now = real; }
  const gone = !app.rooms.world(code); a.ws.close(); b.ws.close();
  assert.ok(gone, 'the room is gone');
});
