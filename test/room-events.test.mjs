// What a room sends each client of the events in a snapshot: an order is its own side's to read, a refusal its own pilot's, and a watcher
// hears neither. A real server, real sockets.
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { createGameServer } from '../server/app.mjs';
import { emptyCommand, ORDER_NAMES } from '../src/sim/index.js';
import { wsClient } from './helpers.mjs';

const app = createGameServer({ multiplayer: true, diagnostics: false });
const { port } = await app.listen(0, '127.0.0.1');
after(() => app.close());

const opened = async () => { const c = wsClient(port); await c.open; return c; };
// every event of one type that reaches a client from now on, until `ms` pass
// (a long window: on a loaded machine a refusal took longer than 700 ms to come back, and a release was held on it)
const heard = async (c, type, ms = 2500) => { const got = []; const end = Date.now() + ms; while (Date.now() < end) { try { const m = await c.next(x => x.t === 'snap', end - Date.now() + 50); for (const e of m.ev || []) if (e.type === type) got.push(e); } catch { break; } } return got; };

test('an order reaches its own side only, a refusal its own pilot only, and a watcher hears neither', async () => {
  const a = await opened(); a.send({ t: 'create', battle: 'versus', team: [1, 1] }); const r = await a.next(m => m.t === 'room');
  const b = await opened(); b.send({ t: 'join', code: r.code }); await b.next(m => m.t === 'room' && m.players.length === 2);
  const w = await opened(); w.send({ t: 'watch', code: r.code });
  a.send({ t: 'start' }); const sa = await a.next(m => m.t === 'start'), sb = await b.next(m => m.t === 'start'); await w.next(m => m.t === 'start');
  assert.notEqual(sa.side, sb.side);
  const kind = Object.keys(ORDER_NAMES)[0];
  const c = emptyCommand(); c.order = { which: 'all', kind, star: -1 }; a.send({ t: 'cmd', c });
  const [ea, eb, ew] = await Promise.all([heard(a, 'order'), heard(b, 'order'), heard(w, 'order')]);
  assert.ok(ea.length >= 1 && ea.every(e => e.side === sa.side), 'the side that gave the order reads it');
  assert.equal(eb.length, 0, 'the other side never sees it'); assert.equal(ew.length, 0, 'a watcher never sees it');
  // a refusal: a loadout change outside the range is denied to the pilot who asked, and to nobody else
  const d = emptyCommand(); d.arm = 'guns'; b.send({ t: 'cmd', c: d });
  const [da, db, dw] = await Promise.all([heard(a, 'deny'), heard(b, 'deny'), heard(w, 'deny')]);
  assert.ok(db.length >= 1 && db.every(e => e.pilot === sb.pilot), 'the pilot who was refused hears it');
  assert.equal(da.length, 0, 'nobody else hears it'); assert.equal(dw.length, 0, 'a watcher does not');
  for (const x of [a, b, w]) x.close();
});
