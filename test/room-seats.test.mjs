// Who is in a room after a refused late join, who hosts after a rejoin while the old connection is still open, and
// which battles a room's players fit. A real server, real sockets.
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { createGameServer } from '../server/app.mjs';
import { addPilot } from '../src/sim/index.js';
import { sleep, wsClient } from './helpers.mjs';

const app = createGameServer({ multiplayer: true, diagnostics: false });
const { port } = await app.listen(0, '127.0.0.1');
after(() => app.close());

const opened = async token => { const c = wsClient(port, token); await c.open; return c; };
const roomOf = (c, pred = () => true) => c.next(m => m.t === 'room' && pred(m));

test('a late joiner refused a seat is not left in the room', async () => {
  const a = await opened(); a.send({ t: 'create', battle: 'versus', team: [1, 1] }); const r = await roomOf(a);
  a.send({ t: 'start' }); await a.next(m => m.t === 'start');
  const b = await opened(); b.send({ t: 'join', code: r.code }); await b.next(m => m.t === 'start');
  const g = await opened(); g.send({ t: 'join', code: r.code });
  assert.match((await g.next(m => m.t === 'error')).msg, /Nobody left/);
  const list = await (async () => { a.send({ t: 'list' }); return (await a.next(m => m.t === 'rooms')).list; })();
  assert.equal(list.find(x => x.code === r.code).players, 2, 'the refused player holds no seat');
  // and asking again is refused again, not answered with a room it is not in
  g.send({ t: 'join', code: r.code }); assert.match((await g.next(m => m.t === 'error')).msg, /Nobody left/);
  for (const c of [a, b, g]) c.close();
});

test('a host who rejoins while the old connection is still open is still the host', async () => {
  const a = await opened(); const tok = (await a.next(m => m.t === 'welcome')).token;
  a.send({ t: 'create', battle: 'versus' }); const r = await roomOf(a);
  const b = await opened(); b.send({ t: 'join', code: r.code }); await roomOf(b, m => m.players.length === 2);
  const a2 = await opened(tok); const id2 = (await a2.next(m => m.t === 'welcome')).id;
  a2.send({ t: 'join', code: r.code }); const room = await roomOf(a2);
  assert.equal(room.host, id2, 'the new connection hosts');
  assert.match((await a.next(m => m.t === 'gone')).msg, /somewhere else/, 'the old connection is told');
  a.close(); await a.closed;
  a2.send({ t: 'start' }); await a2.next(m => m.t === 'start'); await b.next(m => m.t === 'start');
  for (const c of [a2, b]) c.close();
});

test('a battle the room\'s players do not fit is refused', async () => {
  const a = await opened(); a.send({ t: 'create', battle: 'versus' }); const r = await roomOf(a);
  const more = []; for (let i = 0; i < 2; i++) { const c = await opened(); c.send({ t: 'join', code: r.code }); await roomOf(c); more.push(c); }
  await roomOf(a, m => m.players.length === 3);
  a.send({ t: 'config', battle: 'duel' }); a.send({ t: 'config', diff: 2 });
  const after2 = await roomOf(a, m => m.config.diff === 2);
  assert.equal(after2.config.battle, 'versus', 'three players are not a duel');
  for (const c of [a, ...more]) c.close();
});

test('a player back from a drop whose soldier another player took, with none free, is told so and not seated', async () => {
  const a = await opened(); const tok = (await a.next(m => m.t === 'welcome')).token;
  a.send({ t: 'create', battle: 'versus', team: [1, 1] }); const r = await roomOf(a);
  const b = await opened(); b.send({ t: 'join', code: r.code }); await roomOf(b, m => m.players.length === 2);
  a.send({ t: 'start' }); const sa = await a.next(m => m.t === 'start'); await b.next(m => m.t === 'start');
  a.close(); await a.closed; await sleep(50);
  const w = app.rooms.world(r.code), other = addPilot(w, sa.side); assert.ok(other, 'the freed soldier is taken by another pilot');
  const back = await opened(tok); back.send({ t: 'join', code: r.code });
  assert.match((await back.next(m => m.t === 'error')).msg, /Nobody left/);
  assert.ok(!back.inbox.some(m => m.t === 'start'), 'no battle to fly in');
  assert.equal(w.soldiers.filter(s => s.pilot != null).length, 2, 'one pilot a soldier');
  for (const c of [back, b]) c.close();
});
