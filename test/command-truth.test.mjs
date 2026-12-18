// Command Mode online tells the truth: each player is sent what his own side's squads were really told (the fire mode, the split, the star each was sent to, whether anybody gave it),
// so a second player on a side sees what the first one ordered and Ctrl+Z puts back the real last order. The enemy is sent none of it. A real server, real sockets.
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { createGameServer } from '../server/app.mjs';
import { emptyCommand } from '../src/sim/index.js';
import { createMirror, applySnapshot, PROTOCOL } from '../src/net/protocol.js';
import { makeCommand, orderFor, given, takeBack, before, fireOf, splitOf } from '../src/client/command.js';
import { sleep, wsClient } from './helpers.mjs';

const app = createGameServer({ multiplayer: true, diagnostics: false });
const { port } = await app.listen(0, '127.0.0.1');
after(() => app.close());
const opened = async () => { const c = wsClient(port); await c.open; return c; };

test('a second player on a side sees the fire mode and the split the first one ordered, and Ctrl+Z puts back the real last order; the other side is sent no orders', async () => {
  assert.ok(PROTOCOL >= 36, 'orders on the wire bumped the protocol');
  const a1 = await opened(), b = await opened(), a2 = await opened();
  a1.send({ t: 'create', battle: 'versus' }); const r = await a1.next(m => m.t === 'room');
  b.send({ t: 'join', code: r.code }); await b.next(m => m.t === 'room'); a2.send({ t: 'join', code: r.code }); await a2.next(m => m.t === 'room');
  const w = await opened(); w.send({ t: 'watch', code: r.code }); await w.next(m => m.t === 'room');
  a1.send({ t: 'start' }); const s1 = await a1.next(m => m.t === 'start'), s2 = await a2.next(m => m.t === 'start'), sb = await b.next(m => m.t === 'start');
  assert.equal(s1.side, s2.side, 'two players on one side'); assert.notEqual(s1.side, sb.side, 'the third on the other');
  const mine = s1.side, theirs = sb.side, mirror = s => { const m = createMirror(s.config); applySnapshot(m, s.snap, 0); return m; }, m1 = mirror(s1), mb = mirror(sb);
  assert.equal(s1.snap.orders[theirs], null, 'the start snapshot holds no orders of the other side'); assert.ok(s1.snap.orders[mine]);
  const star = m1.cover[3].i, cmd = (c, order) => { const e = emptyCommand(); e.order = order; c.send({ t: 'cmd', c: e }); };
  const seen = async (c, m, pred) => { for (let i = 0; i < 80; i++) { const snap = await c.next(x => x.t === 'snap', 6000); applySnapshot(m, snap, snap.time); if (pred(m.armies[mine].orders)) return snap; } assert.fail('never seen'); };
  // A2 splits squad 4 (index 3), holds its fire and sends half B to a star
  cmd(a2, { which: 3, kind: 'split', star: -1 }); cmd(a1, { which: 0, kind: 'hold', star: star });
  await seen(a1, m1, o => splitOf(o, 3));
  cmd(a2, { which: 3, kind: 'holdfire', star: -1 }); await seen(a1, m1, o => fireOf(o, 3) === 'holdfire');
  cmd(a2, { which: 3, kind: 'storm', star, half: 1 }); await seen(a1, m1, o => o[3].halves[1].kind === 'storm');
  const o = m1.armies[mine].orders;
  assert.ok(splitOf(o, 3), 'A1 sees the split A2 made'); assert.equal(fireOf(o, 3), 'holdfire', 'and the fire mode'); assert.equal(fireOf(o, 3, 1), 'holdfire', 'on the half too');
  assert.ok(o[3].halves[1].given && o[3].halves[1].star.i === star, 'the half has its star and it was given (the line to it can be drawn)');
  assert.equal(o[0].kind, 'hold'); assert.ok(o[0].given && o[0].star.i === star, 'his own order too');
  // A1 sends half B to cover and takes it back: the half goes back to the storm A2 gave, not to its opening place
  const C = makeCommand(), cover = orderFor(C, 3, 'cover', null, m1.cover, o, { half: 1 }); assert.deepEqual(cover, { which: 3, kind: 'cover', star: -1, half: 1 });
  given(C, cover, { was: before(cover, o) }); assert.deepEqual(takeBack(C).restore, [{ which: 3, half: 1, kind: 'storm', star }]);
  await sleep(500); // the other side was sent nothing of it, in any snapshot
  const snapsB = b.inbox.filter(m => m.t === 'snap'); assert.ok(snapsB.length > 3);
  for (const s of snapsB) { assert.equal(s.orders[mine], null, 'no order rows of the other side'); assert.ok(s.orders[theirs]); }
  assert.ok(mb.armies[theirs].orders && !splitOf(mb.armies[mine].orders, 3), 'the enemy mirror still has only its opening orders for the other army');
  // a watcher is sent none
  const ws = w.inbox.filter(m => m.t === 'snap'); assert.ok(ws.length > 3); assert.ok(ws.every(s => !('orders' in s)), 'no order rows to a watcher');
  for (const c of [a1, a2, b, w]) c.close();
});
