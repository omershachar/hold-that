// What one connection can do to the room slots and the CPU: a real server, real sockets.
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { createGameServer } from '../server/app.mjs';

const app = createGameServer({ multiplayer: true, diagnostics: false });
const { port } = await app.listen(0, '127.0.0.1');
after(() => app.close());
const sleep = ms => new Promise(r => setTimeout(r, ms));

function client(token) {
  const ws = new WebSocket(`ws://127.0.0.1:${port}/ws${token ? '?token=' + token : ''}`), inbox = [], waiters = [];
  ws.onmessage = e => { const m = JSON.parse(e.data); const w = waiters.find(x => x.pred(m)); if (w) { waiters.splice(waiters.indexOf(w), 1); w.res(m); } else inbox.push(m); };
  const next = (pred, ms = 4000) => { const i = inbox.findIndex(pred); if (i >= 0) return Promise.resolve(inbox.splice(i, 1)[0]);
    return new Promise((res, rej) => { waiters.push({ pred, res }); setTimeout(() => rej(new Error('timeout waiting')), ms); }); };
  return { ws, inbox, next, open: new Promise(r => { ws.onopen = r; }), send: m => ws.send(JSON.stringify(m)) };
}
async function battleWithNobodyLeft() {
  const a = client(); await a.open; const { token } = await a.next(m => m.t === 'welcome');
  a.send({ t: 'create', battle: 0 }); const { code } = await a.next(m => m.t === 'room');
  a.send({ t: 'start' }); await a.next(m => m.t === 'start');
  await sleep(100); a.ws.close(); await sleep(100);
  return { token, code, w: app.rooms.world(code) };
}

test('a started room with nobody in it stops stepping', async () => {
  const { w } = await battleWithNobodyLeft();
  const tick = w.tick; await sleep(300);
  assert.equal(w.tick, tick);
});

test('coming back to it picks up where it was, with no burst of catch-up', async () => {
  const { w, token, code } = await battleWithNobodyLeft();
  const tick = w.tick; await sleep(1500); assert.equal(w.tick, tick, 'waited');
  const b = client(token); await b.open;
  b.send({ t: 'join', code }); const s = await b.next(m => m.t === 'start');
  assert.equal(s.snap.tick, tick, 'the same moment it stopped');
  const t0 = performance.now(); await sleep(300); const ran = w.tick - tick, ms = performance.now() - t0, real = ms / 1000 * 60;
  assert.ok(ran > 0, 'running again'); assert.ok(ran <= real + 12, `${ran} ticks in ${ms.toFixed(0)} ms is real time, not catching up on the 1.5 s away`);
  b.ws.close();
});

test('someone still in the room keeps it stepping when another leaves', async () => {
  const a = client(), b = client(); await Promise.all([a.open, b.open]);
  a.send({ t: 'create', battle: 'versus' }); const { code } = await a.next(m => m.t === 'room');
  b.send({ t: 'join', code }); await b.next(m => m.t === 'room' && m.players.length === 2);
  a.send({ t: 'start' }); await a.next(m => m.t === 'start');
  const w = app.rooms.world(code); a.ws.close(); await sleep(100);
  const tick = w.tick; await sleep(200); assert.ok(w.tick > tick);
  b.ws.close();
});

test('a connection creates one room every two seconds, and is told when it may not', async () => {
  const a = client(); await a.open;
  a.send({ t: 'create', battle: 'versus' }); const first = await a.next(m => m.t === 'room');
  a.send({ t: 'create', battle: 'tdm' }); assert.match((await a.next(m => m.t === 'error')).msg, /moment/);
  a.send({ t: 'config', diff: 2 }); const still = await a.next(m => m.t === 'room');
  assert.equal(still.code, first.code, 'still in the first room');
  await sleep(2100);
  a.send({ t: 'create', battle: 'versus' }); const second = await a.next(m => m.t === 'room');
  assert.notEqual(second.code, first.code);
  a.ws.close();
});

test('a cooldown is per connection', async () => {
  const a = client(), b = client(); await Promise.all([a.open, b.open]);
  a.send({ t: 'create' }); await a.next(m => m.t === 'room');
  b.send({ t: 'create' }); await b.next(m => m.t === 'room');
  a.ws.close(); b.ws.close();
});

test('one socket looping create, start, leave cannot fill the server', async () => {
  const a = client(), other = client(); await Promise.all([a.open, other.open]); await sleep(50);
  const before = app.rooms.stats().rooms;
  for (let i = 0; i < 40; i++) { a.send({ t: 'create', battle: 2, team: [40, 40] }); a.send({ t: 'start' }); a.send({ t: 'leave' }); await sleep(5); }
  await sleep(100);
  const made = app.rooms.stats().rooms - before;
  assert.ok(made <= 2, `${made} rooms from one socket`);
  other.send({ t: 'create' }); await other.next(m => m.t === 'room');
  a.ws.close(); other.ws.close();
});
