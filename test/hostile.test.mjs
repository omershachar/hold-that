// Fields a hostile client can put in a command or a create, and what a sim bug leaves the players with:
// a real server, real sockets.
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { createGameServer } from '../server/app.mjs';
import { createWorld, sanitizeCommand } from '../src/sim/index.js';

const app = createGameServer({ multiplayer: true, diagnostics: false });
const { port } = await app.listen(0, '127.0.0.1');
after(() => app.close());

function client() {
  const ws = new WebSocket(`ws://127.0.0.1:${port}/ws`), inbox = [], waiters = [];
  ws.onmessage = e => { const m = JSON.parse(e.data); const w = waiters.find(x => x.pred(m)); if (w) { waiters.splice(waiters.indexOf(w), 1); w.res(m); } else inbox.push(m); };
  const next = (pred, ms = 4000) => { const i = inbox.findIndex(pred); if (i >= 0) return Promise.resolve(inbox.splice(i, 1)[0]);
    return new Promise((res, rej) => { waiters.push({ pred, res }); setTimeout(() => rej(new Error('timeout waiting')), ms); }); };
  const closed = new Promise(r => { ws.onclose = e => r(e.code); });
  return { ws, inbox, next, closed, open: new Promise(r => { ws.onopen = r; }), send: m => ws.send(JSON.stringify(m)) };
}
async function room(create, more = 0) {
  const a = client(), rest = Array.from({ length: more }, client); await Promise.all([a, ...rest].map(c => c.open));
  a.send({ t: 'create', ...create }); const r = await a.next(m => m.t === 'room');
  for (const c of rest) { c.send({ t: 'join', code: r.code }); await c.next(m => m.t === 'room'); }
  return { a, rest, r };
}
const started = async (c, ...rest) => { c.send({ t: 'start' }); const s = await c.next(m => m.t === 'start'); for (const x of rest) await x.next(m => m.t === 'start'); return s; };
const HOSTILE = ['constructor', '__proto__', 'toString', 'hasOwnProperty', ['hold'], { toString: null }, 1, null];

test('only the real order names pass sanitizing', () => {
  createWorld({ battle: 'versus', pilots: 1 });
  for (const kind of HOSTILE) assert.equal(sanitizeCommand({ order: { which: 0, kind, star: -1 } }).order, null, JSON.stringify(kind));
  assert.equal(sanitizeCommand({ order: { which: 0, kind: 'hold', star: -1 } }).order.kind, 'hold');
});

test('a hostile order kind leaves a live room running', async () => {
  const { a } = await room({ battle: 'versus' }); const s = await started(a);
  // one at a time, a snapshot apart: within a tick a later order would replace an earlier one before the sim saw it
  for (const kind of HOSTILE) { a.send({ t: 'cmd', c: { order: { which: 0, kind, star: -1 } } }); await a.next(m => m.t === 'snap'); await a.next(m => m.t === 'snap'); }
  assert.ok(!a.inbox.some(m => m.t === 'error' || m.t === 'end'), 'no error and no end');
  a.send({ t: 'cmd', c: { order: { which: 0, kind: 'gate', star: -1 } } });
  let snap; for (let i = 0; i < 40; i++) { snap = await a.next(m => m.t === 'snap'); if (snap.orders[s.side][0] === 'gate') break; }
  assert.equal(snap.orders[s.side][0], 'gate', 'a real order still works');
  a.ws.close();
});

test('a side left on Auto survives the trip to the server', async () => {
  const { a, r } = await room({ battle: 0, team: [null, 8] });
  assert.deepEqual(r.config.team, [null, 8]);
  await started(a);
  const w = app.rooms.world(r.code), count = side => w.soldiers.filter(s => s.army.side === side).length;
  assert.equal(count(1), 8, 'theirs as asked'); assert.equal(count(0), 40, 'yours at the size Auto gives');
  a.ws.close();
  for (const [team, want] of [[[null, null], null], [[0, 99], [1, 40]], [[null, 99], [null, 40]], [[1.5, 8], null], [['8', 8], null], [[8], null], ['8', null]]) {
    const c = await room({ battle: 0, team }); assert.deepEqual(c.r.config.team, want, JSON.stringify(team)); c.a.ws.close();
  }
});

test('a battle sent as an array is refused, by create and by config', async () => {
  const { a, r } = await room({ battle: ['duel'] });
  assert.equal(r.config.battle, 'versus');
  a.send({ t: 'config', battle: ['tdm'] }); a.send({ t: 'config', battle: 'duel' });
  const c = await a.next(m => m.t === 'room' && m.config.battle === 'duel'); assert.equal(c.config.battle, 'duel', 'a real one still works');
  a.ws.close();
  const d = await room({ battle: 'duel' }, 1), third = client(); await third.open;
  third.send({ t: 'join', code: d.r.code }); assert.match((await third.next(m => m.t === 'error')).msg, /full/, 'a real duel stays one a side');
  d.a.ws.close(); d.rest[0].ws.close(); third.ws.close();
});

test('a sim bug ends the battle for everyone as a draw, the way any battle ends', async () => {
  const { a, rest: [b], r } = await room({ battle: 'versus' }, 1); const sa = await started(a, b);
  const w = app.rooms.world(r.code); w.pilots[sa.pilot].cmd.order = { which: 0, kind: 'constructor', star: -1 }; // what used to get past sanitizing: step() throws on it
  for (const c of [a, b]) {
    const err = await c.next(m => m.t === 'error'); assert.match(err.msg, /error/);
    const snap = await c.next(m => m.t === 'snap' && m.result);
    assert.equal(snap.result.winner, -1); assert.equal(snap.ev.filter(e => e.type === 'end').length, 1, 'the event the client ends its battle on');
    assert.equal((await c.next(m => m.t === 'end')).outcome, 'draw');
    assert.equal((await c.next(m => m.t === 'room' && m.state === 'over')).code, r.code);
  }
  a.ws.close(); b.ws.close();
});

test('a world too broken to send still does not strand anyone: the sockets close', async () => {
  const { a, r } = await room({ battle: 'versus' }); await started(a);
  app.rooms.world(r.code).blades = null; // step() and the snapshot both throw on it
  assert.equal(await a.closed, 1011);
});
