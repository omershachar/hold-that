// A watcher: in a room with no seat and no pilot. The rules on the server, by real sockets, and what a hostile one can send.
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { createGameServer } from '../server/app.mjs';
import { ROOM_WATCH_LIMIT } from '../src/net/protocol.js';

const app = createGameServer({ multiplayer: true, diagnostics: false, maxRooms: 1000 });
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
const clients = async n => { const l = Array.from({ length: n }, client); await Promise.all(l.map(c => c.open)); return l; };
async function lobby(battle = 'versus') { const [a] = await clients(1); a.send({ t: 'create', battle }); const r = await a.next(m => m.t === 'room'); return { a, code: r.code }; }
async function watcher(code) { const [w] = await clients(1); w.send({ t: 'watch', code }); await w.next(m => m.t === 'room'); return w; }
async function live(battle = 'versus') { const { a, code } = await lobby(battle); a.send({ t: 'start' }); const s = await a.next(m => m.t === 'start'); return { a, code, s, world: app.rooms.world(code) }; }
const closeAll = (...l) => { for (const c of l) c.ws.close(); };

test('a watcher joins a lobby without taking a seat, and starts with everyone when it starts', async () => {
  const { a, code } = await lobby(), w = await watcher(code);
  const seen = await a.next(m => m.t === 'room' && m.watchers === 1); assert.equal(seen.players.length, 1, 'no seat for a watcher');
  a.send({ t: 'start' }); const s = await w.next(m => m.t === 'start');
  assert.equal(s.pilot, null); assert.equal(s.side, null); assert.equal(s.watch, true); assert.ok(s.snap.s.length > 0);
  assert.equal(app.rooms.world(code).pilots.length, 1, 'one pilot, the player');
  assert.equal((await w.next(m => m.t === 'snap')).pilots.length, 1, 'and it gets the same snapshots');
  closeAll(a, w);
});

test('a watcher can come into a battle already running', async () => {
  const { a, code, world } = await live(), w = await client(); await w.open;
  w.send({ t: 'watch', code });
  const s = await w.next(m => m.t === 'start'); assert.equal(s.late, true); assert.equal(s.pilot, null);
  await w.next(m => m.t === 'snap'); assert.equal(world.pilots.length, 1); closeAll(a, w);
});

test('the list and the room say how many are watching, and a watcher leaving takes the count down', async () => {
  const { a, code } = await lobby(), w = await watcher(code); await a.next(m => m.t === 'room' && m.watchers === 1);
  a.send({ t: 'list' }); const row = (await a.next(m => m.t === 'rooms')).list.find(r => r.code === code);
  assert.equal(row.watchers, 1); assert.equal(row.players, 1);
  w.send({ t: 'leave' }); await w.next(m => m.t === 'left');
  assert.equal((await a.next(m => m.t === 'room' && m.watchers === 0)).players.length, 1);
  await sleep(50); const w2 = await watcher(code); await a.next(m => m.t === 'room' && m.watchers === 1);
  w2.ws.close(); await a.next(m => m.t === 'room' && m.watchers === 0); closeAll(a);
});

test('a watcher\'s cmd, start, side and config are ignored', async () => {
  const { a, code } = await lobby(), w = await watcher(code);
  w.send({ t: 'start' }); w.send({ t: 'side', side: 1 }); w.send({ t: 'config', battle: 'duel', diff: 2 }); await sleep(100);
  assert.equal(app.rooms.world(code), null, 'start ignored');
  a.send({ t: 'list' }); const row = (await a.next(m => m.t === 'rooms')).list.find(r => r.code === code); assert.equal(row.battle, 'versus'); assert.equal(row.diff, 1);
  assert.ok(!w.inbox.some(m => m.t === 'error'));
  a.send({ t: 'start' }); await a.next(m => m.t === 'start'); await w.next(m => m.t === 'start');
  const world = app.rooms.world(code), me = world.pilots[0], cmd = me.cmd;
  w.send({ t: 'cmd', c: { fire: true, push: { dir: [0, 0, -1], power: 1 }, order: { which: 0, kind: 'gate', star: -1 }, takeover: true, line: 2 } }); await w.next(m => m.t === 'snap'); await w.next(m => m.t === 'snap');
  assert.equal(me.stats.pushes, 0); assert.equal(me.stats.orders, 0); assert.equal(me.stats.shots, 0); assert.ok(!me.cmd.fire); assert.ok(cmd !== undefined);
  assert.ok(!me.soldier.line && !me.soldier.line2); closeAll(a, w);
});

test('a player who leaves a battle and watches it has no way back to the seat but join', async () => {
  const { a, code, world } = await live(); const [b] = await clients(1); b.send({ t: 'join', code }); await b.next(m => m.t === 'start');
  a.send({ t: 'leave' }); await a.next(m => m.t === 'left'); a.send({ t: 'watch', code }); await a.next(m => m.t === 'start' && m.watch);
  a.inbox.length = 0; b.inbox.length = 0;
  a.send({ t: 'cmd', c: { push: { dir: [0, 0, -1], power: 1 }, order: { which: 0, kind: 'gate', star: -1 } } }); await sleep(120);
  assert.equal(world.pilots[0].stats.pushes, 0); assert.equal(world.pilots[0].stats.orders, 0); assert.equal(world.pilots[0].connected, false, 'still dropped');
  const room = await (async () => { b.send({ t: 'join', code }); return b.next(m => m.t === 'room'); })(); assert.equal(room.players.find(p => p.pilot === 0).connected, false, 'and not counted as back');
  assert.equal(a.inbox.filter(m => m.t === 'snap' && m.tick === a.inbox.find(x => x.t === 'snap').tick).length, 1, 'one copy of each snapshot');
  a.send({ t: 'join', code }); const s = await a.next(m => m.t === 'start' && !m.watch); assert.equal(s.pilot, 0, 'join takes the seat back');
  closeAll(a, b);
});

test('a host who turns watcher gives up the room; a watcher never becomes host', async () => {
  const { a, code } = await lobby(); const [b] = await clients(1); b.send({ t: 'join', code }); await b.next(m => m.t === 'room');
  const w = await watcher(code), before = await b.next(m => m.t === 'room' && m.watchers === 1);
  assert.equal(before.host, (await a.next(m => m.t === 'room' && m.watchers === 1)).host);
  a.send({ t: 'watch', code }); const after = await b.next(m => m.t === 'room' && m.watchers === 2); assert.equal(after.players.length, 1); assert.equal(after.host, after.players[0].id, 'the other player is host now');
  a.send({ t: 'start' }); await sleep(80); assert.equal(app.rooms.world(code), null, 'and the old host cannot start it');
  closeAll(a, b, w);
});

test('watchers are capped per room, with a clean error, and the room stays as it was', async () => {
  const { a, code } = await lobby(), wl = await clients(ROOM_WATCH_LIMIT + 1), last = wl.pop();
  for (const w of wl) { w.send({ t: 'watch', code }); await w.next(m => m.t === 'room'); }
  last.send({ t: 'watch', code }); assert.match((await last.next(m => m.t === 'error')).msg, /watching/);
  a.send({ t: 'list' }); assert.equal((await a.next(m => m.t === 'rooms')).list.find(r => r.code === code).watchers, ROOM_WATCH_LIMIT);
  a.inbox.length = 0; wl[0].ws.close(); await a.next(m => m.t === 'room' && m.watchers === ROOM_WATCH_LIMIT - 1);
  last.send({ t: 'watch', code }); await last.next(m => m.t === 'room'); closeAll(a, last, ...wl);
});

test('a lobby whose players are gone closes at once, whoever is watching, and the watcher is told', async () => {
  const { a, code } = await lobby(), w = await watcher(code);
  a.send({ t: 'leave' }); assert.match((await w.next(m => m.t === 'gone')).msg, /closed/);
  w.send({ t: 'join', code }); assert.match((await w.next(m => m.t === 'error')).msg, /No room/);
  w.send({ t: 'watch', code }); assert.match((await w.next(m => m.t === 'error')).msg, /No room/);
  w.send({ t: 'cmd', c: {} }); w.send({ t: 'list' }); const list = await w.next(m => m.t === 'rooms'); assert.ok(!list.list.some(r => r.code === code)); closeAll(w);
});

test('a watcher who was the room\'s only player gets a clean refusal: the room went when they left it', async () => {
  const { a, code } = await lobby(); a.send({ t: 'watch', code }); assert.match((await a.next(m => m.t === 'error')).msg, /No room/);
  a.send({ t: 'list' }); assert.ok(!(await a.next(m => m.t === 'rooms')).list.some(r => r.code === code)); closeAll(a);
});

test('a watcher does not keep a battle going: with the players gone the clock stops as in an empty room, and the room says nobody is connected', async () => {
  const { a, code, world } = await live(), w = await watcher(code);
  await w.next(m => m.t === 'snap'); a.ws.close();
  const told = await w.next(m => m.t === 'room' && m.players.every(p => !p.connected)); assert.equal(told.state, 'live'); await sleep(50);
  const t0 = world.tick; w.inbox.length = 0; await sleep(200);
  assert.equal(world.tick, t0, 'no steps with only a watcher'); assert.ok(!w.inbox.some(m => m.t === 'snap'), 'and no snapshots');
  const [b] = await clients(1); b.send({ t: 'join', code }); await b.next(m => m.t === 'start');
  await w.next(m => m.t === 'snap'); assert.ok(world.tick > t0, 'a player back starts it again'); closeAll(b, w);
});

test('a watcher leaving or dropping does not touch the battle', async () => {
  const { a, code, world } = await live(), w = await watcher(code); await a.next(m => m.t === 'room' && m.watchers === 1);
  w.ws.close(); await a.next(m => m.t === 'room' && m.watchers === 0);
  const t = world.tick; await a.next(m => m.t === 'snap'); await a.next(m => m.t === 'snap'); assert.ok(world.tick > t, 'still stepping'); assert.equal(world.pilots[0].connected, true); closeAll(a);
});

test('a watcher hears only what is meant for no side and no pilot', async () => {
  const { a, code, world } = await live(), w = await watcher(code); await w.next(m => m.t === 'snap'); await a.next(m => m.t === 'snap');
  a.inbox.length = 0; w.inbox.length = 0;
  world.events.push({ type: 'log', t: 0, text: 'to all', side: null, pilot: null }, { type: 'log', t: 0, text: 'to a side', side: 0, pilot: null }, { type: 'log', t: 0, text: 'to the other side', side: 1, pilot: null }, { type: 'log', t: 0, text: 'to a pilot', side: null, pilot: 0 },
    { type: 'deny', t: 0, pilot: 0, why: 'no' }, { type: 'order', t: 0, side: 0, pilot: 0 }, { type: 'bump', t: 0, id: 0, speed: 1 });
  const heard = async c => { const out = []; for (let i = 0; i < 4; i++) out.push(...(await c.next(m => m.t === 'snap')).ev); return out; };
  const hw = await heard(w), ha = await heard(a), texts = l => l.filter(e => e.type === 'log').map(e => e.text);
  assert.deepEqual(texts(hw).filter(t => t.startsWith('to ')), ['to all']);
  assert.ok(!hw.some(e => (e.type === 'deny' && e.why === 'no') || (e.type === 'order' && e.t === 0)), 'no denial and no order'); assert.ok(hw.some(e => e.type === 'bump' && e.t === 0), 'the room\'s own events do reach them');
  assert.deepEqual(texts(ha).filter(t => t.startsWith('to ')).sort(), ['to a pilot', 'to a side', 'to all'], 'the player\'s are as they were'); closeAll(a, w);
});

test('the end reaches a watcher with no outcome and no stats', async () => {
  const { a, code, world, s } = await live(), w = await watcher(code); await w.next(m => m.t === 'snap');
  for (const m of world.soldiers) if (m.army.side !== s.side) { m.full = m.disabled = true; m.outT = 0; }
  const e = await w.next(m => m.t === 'end'); assert.equal(e.outcome, null); assert.equal(e.stats, null); assert.equal(e.result.winner, s.side); assert.equal(e.result.how, 'freeze');
  w.send({ t: 'watch', code }); await sleep(50); const [c] = await clients(1); c.send({ t: 'watch', code }); assert.match((await c.next(m => m.t === 'error')).msg, /over/); closeAll(a, w, c);
});

test('hostile watch messages leave the server standing', async () => {
  const { a, code } = await lobby(), [h] = await clients(1);
  for (const v of ['constructor', '__proto__', ['AAAA'], { toString: null }, 1, null, true, '', 'x'.repeat(5000)]) h.send({ t: 'watch', code: v });
  h.send({ t: 'watch' }); h.ws.send('{"t":"watch","code":{"toString":1}}'); h.ws.send('not json'); h.ws.send(new Uint8Array(4));
  h.send({ t: 'list' }); assert.ok((await h.next(m => m.t === 'rooms')).list.some(r => r.code === code));
  assert.equal(h.inbox.filter(m => m.t === 'room').length, 0, 'in no room');
  h.send({ t: 'watch', code }); await h.next(m => m.t === 'room');
  for (const t of ['start', 'side', 'config', 'cmd']) for (const v of [null, 1, 'x', ['a'], { c: null }, { c: '__proto__' }, { side: {} }, { battle: ['duel'] }]) h.send({ t, ...(v && typeof v === 'object' && !Array.isArray(v) ? v : { c: v, side: v, battle: v }) });
  h.send({ t: '__proto__' }); h.send({ t: 'constructor' }); h.send({ t: 'watch', code });
  await h.next(m => m.t === 'room'); assert.equal(app.rooms.world(code), null, 'nothing started');
  a.send({ t: 'start' }); await a.next(m => m.t === 'start'); await h.next(m => m.t === 'start');
  for (let i = 0; i < 100; i++) h.send({ t: 'cmd', c: { fire: true, order: { which: 'all', kind: 'constructor', star: 1e9 } } });
  await a.next(m => m.t === 'snap'); const st = app.rooms.world(code).pilots[0].stats; assert.equal(st.shots, 0); assert.equal(st.orders, 0);
  assert.ok(!a.inbox.some(m => m.t === 'error')); closeAll(a, h);
});

test('a watcher goes over the same message limit as anyone: over it the rest are dropped, and the room stays open to it', async () => {
  const { a, code } = await lobby(), w = await watcher(code);
  for (let i = 0; i < 2000; i++) w.send({ t: 'ping', t0: i });
  await sleep(150); const pongs = w.inbox.filter(m => m.t === 'pong').length; assert.ok(pongs > 0 && pongs < 2000, `${pongs} answered of 2000`); assert.equal(w.ws.readyState, 1); closeAll(a, w);
});
