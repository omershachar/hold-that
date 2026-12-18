// A room with no socket at all: the room logic of server/room.mjs driven by hand, its io a list of what was said to whom.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as room from '../server/room.mjs';
import { SNAP_EVERY } from '../src/net/protocol.js';

function harness() {
  const said = [], io = { send: (c, m) => said.push([c.id, typeof m === 'string' ? JSON.parse(m) : m]), log: () => { }, S: { battlesStarted: 0, battlesFinished: 0, steps: 0, roomCrashes: 0 }, refusal: () => null, close: () => { }, hangup: () => { } };
  const client = (id, name) => ({ id, name, token: 'tok-' + id, ip: '1.2.3.4', room: null, watching: false, ws: true });
  const to = (id, t) => said.filter(([c, m]) => c === id && m.t === t).map(([, m]) => m);
  return { io, said, client, to };
}

test('a room made, filled, started and stepped with no socket: each side, and a watcher, get their own snapshot', () => {
  const { io, client, to } = harness(), a = client('a', 'Ann'), b = client('b', 'Bo'), w = client('w', 'Watcher');
  const r = room.makeRoom('TEST', { battle: 'versus', team: [1, 1], map: 'steel' }, a);
  room.join(io, r, a); room.join(io, r, b);
  assert.deepEqual(r.players.map(p => p.side), [0, 1], 'two players fill the two sides');
  assert.equal(room.soldiersOf(r), 2, 'a lobby is counted by what start() will make of it');
  room.watch(io, r, w); assert.equal(r.watchers.size, 1);

  room.start(io, r, a);
  assert.equal(r.state, 'live'); assert.equal(io.S.battlesStarted, 1); assert.equal(room.soldiersOf(r), r.world.soldiers.length);
  const sa = to('a', 'start').at(-1), sb = to('b', 'start').at(-1), sw = to('w', 'start').at(-1);
  assert.equal(sa.side, 0); assert.equal(sb.side, 1); assert.equal(sw.watch, true); assert.equal(sw.pilot, null);
  assert.ok(Array.isArray(sa.snap.orders) && Array.isArray(sb.snap.orders), 'a player gets the orders of their own side'); assert.ok(!('orders' in sw.snap), 'a watcher gets none');

  // a command, a few ticks of real time, and a snapshot to everybody every SNAP_EVERY ticks
  room.command(a, { c: { fwd: 1 } });
  const t0 = r.t0; room.tick(io, r, t0 + (SNAP_EVERY * 2 + 1) * 1000 / 60 + 1);
  assert.ok(r.ticks >= SNAP_EVERY, 'the room stepped on its own clock: ' + r.ticks);
  for (const id of ['a', 'b', 'w']) assert.ok(to(id, 'snap').length >= 1, id + ' was sent a snapshot');
  assert.ok(!('orders' in to('w', 'snap')[0]), 'the watcher\'s snapshot has no orders'); assert.ok('orders' in to('a', 'snap')[0]);
});

test('an event of one side reaches that side and not the other or a watcher; a seat is held and freed', () => {
  const { io, client, to } = harness(), a = client('a', 'Ann'), b = client('b', 'Bo'), w = client('w', 'Watcher');
  const r = room.makeRoom('TEST', { battle: 'versus', team: [1, 1], map: 'steel' }, a);
  room.join(io, r, a); room.join(io, r, b); room.watch(io, r, w); room.start(io, r, a);
  r.pending.push({ type: 'order', t: 0, side: 0, text: 'x' }, { type: 'log', t: 0, text: 'for side 1', side: 1, pilot: null });
  room.snapshot(io, r);
  const evs = id => to(id, 'snap').at(-1).ev.map(e => e.type + ':' + (e.side ?? ''));
  assert.deepEqual(evs('a'), ['order:0']); assert.deepEqual(evs('b'), ['log:1']); assert.deepEqual(evs('w'), []);

  // b drops mid-battle: the soldier fights on as AI and the seat is kept for the same token
  b.ws = null; room.leave(io, b, 'disconnected', 15_000);
  assert.equal(r.players.length, 2); assert.equal(r.world.pilots[r.players[1].pilot].connected, false);
  const b2 = client('b2', 'Bo'); b2.token = b.token; room.join(io, r, b2);
  assert.equal(r.players[1].client, b2, 'the same token takes the seat back'); assert.equal(r.world.pilots[r.players[1].pilot].connected, true);
});

test('a lobby seat is held after a drop and freed when its time is up or the player leaves', () => {
  const { io, client } = harness(), a = client('a', 'Ann'), b = client('b', 'Bo'), closed = [];
  io.close = (r, msg) => closed.push(msg);
  const r = room.makeRoom('TEST', { battle: 'versus' }, a); room.join(io, r, a); room.join(io, r, b);
  b.ws = null; room.leave(io, b, 'disconnected', 15_000); assert.equal(r.players.length, 2, 'held');
  assert.equal(room.releaseHeld(io, r, Date.now() + 1000), false); assert.equal(r.players.length, 2, 'not yet');
  assert.equal(room.releaseHeld(io, r, Date.now() + 20_000), false); assert.equal(r.players.length, 1, 'let go');
  room.leave(io, a); assert.equal(r.players.length, 0); assert.equal(closed.length, 1, 'an empty lobby closes');
});
