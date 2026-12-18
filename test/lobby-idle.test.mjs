// A lobby's idle clock runs from the last join (or start), not from a side or a setting: a script that only changes sides cannot hold a room.
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { createGameServer } from '../server/app.mjs';
import { wsClient } from './helpers.mjs';

const app = createGameServer({ multiplayer: true, diagnostics: false, maxSoldiers: 1e6, maxSoldiersPerIp: 1e6 });
const { port } = await app.listen(0, '127.0.0.1');
const realNow = Date.now; let skew = 0; Date.now = () => realNow() + skew; // (the clock the rooms read, moved by the test)
after(() => { Date.now = realNow; return app.close(); });
const MIN = 60_000;
const sleep = ms => new Promise(r => setTimeout(r, ms));

test('side and config messages do not keep a lobby open; a join does', async () => {
  const a = wsClient(port), b = wsClient(port); await a.open; await b.open;
  a.send({ t: 'create', battle: 'tdm' }); const kept = await a.next(m => m.t === 'room');
  a.send({ t: 'create', battle: 'tdm' }); // (inside the create cooldown: refused, and no help to the room)
  const c = wsClient(port); await c.open; c.send({ t: 'create', battle: 'tdm' }); const joined = await c.next(m => m.t === 'room');
  skew = 15 * MIN;
  for (let i = 0; i < 3; i++) { a.send({ t: 'side', side: i % 2 }); a.send({ t: 'config', diff: 2 }); c.send({ t: 'side', side: 1 }); }
  b.send({ t: 'join', code: joined.code }); await b.next(m => m.t === 'room'); // a join, 15 minutes in
  skew = 25 * MIN; await sleep(300);
  assert.ok(a.inbox.some(m => m.t === 'gone'), 'the lobby that only heard sides and settings closed, after 20 minutes from its start');
  assert.equal(app.rooms.world(kept.code), null);
  assert.ok(!b.inbox.some(m => m.t === 'gone'), 'the lobby that had a join 10 minutes ago is open');
  skew = 40 * MIN; await sleep(300);
  assert.ok(b.inbox.some(m => m.t === 'gone'), 'and it closes 20 minutes after that join');
  a.ws.close(); b.ws.close(); c.ws.close();
});
