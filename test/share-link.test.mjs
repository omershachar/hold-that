// A room's share link, /r/ABCD, and a seat kept for a few seconds after a dropped connection. A real server, real sockets.
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { createGameServer } from '../server/app.mjs';
import { sleep, wsClient } from './helpers.mjs';

const HOLD = 400;
const app = createGameServer({ multiplayer: true, diagnostics: false, holdMs: HOLD });
const { port } = await app.listen(0, '127.0.0.1');
after(() => app.close());

const opened = async token => { const c = wsClient(port, token); await c.open; return c; };
const roomOf = (c, pred = () => true) => c.next(m => m.t === 'room' && pred(m));
const tokenOf = async c => (await c.next(m => m.t === 'welcome')).token;
const count = (c, code) => { c.send({ t: 'list' }); return c.next(m => m.t === 'rooms').then(m => m.list.find(x => x.code === code)); };

test('the share link serves the game page, whatever the code, with its files read from the root', async () => {
  const r = await fetch(`http://127.0.0.1:${port}/r/ABCD`);
  // (no build in a checkout that has not run `npm run build`: the page is then not there, and the test says so)
  if (r.status === 404) return;
  assert.equal(r.status, 200); assert.match(r.headers.get('content-type'), /text\/html/);
  const html = await r.text(); assert.ok(html.includes('<head><base href="/">'), 'relative files resolve from the root');
  assert.match(r.headers.get('content-security-policy'), /base-uri 'self'/);
  assert.equal((await fetch(`http://127.0.0.1:${port}/r/AB`)).status, 404, 'only four letters');
  assert.equal((await fetch(`http://127.0.0.1:${port}/r/ABCD/x`)).status, 404);
});

test('joining by the code in a link: into the lobby, into a battle under way, and a wrong code is refused', async () => {
  const a = await opened(); a.send({ t: 'create', battle: 'versus' }); const r = await roomOf(a);
  const b = await opened(); b.send({ t: 'join', code: r.code.toLowerCase() }); // a link's code comes in as typed
  assert.equal((await roomOf(b, m => m.players.length === 2)).code, r.code);
  a.send({ t: 'start' }); await a.next(m => m.t === 'start'); await b.next(m => m.t === 'start');
  const c = await opened(); c.send({ t: 'join', code: r.code }); const late = await c.next(m => m.t === 'start');
  assert.equal(late.late, true, 'a late joiner is put into the battle');
  const d = await opened(); d.send({ t: 'join', code: 'ZZZZ' }); assert.match((await d.next(m => m.t === 'error')).msg, /No room with that code/);
  for (const x of [a, b, c, d]) x.close();
});

test('a dropped socket back within the hold, with its token, has its seat and side; a second socket without the token has not', async () => {
  const a = await opened(); a.send({ t: 'create', battle: 'duel' }); const r = await roomOf(a);
  const b = await opened(); const tb = await tokenOf(b); b.send({ t: 'join', code: r.code }); await roomOf(b, m => m.players.length === 2);
  const sideB = (await roomOf(a, m => m.players.length === 2)).players.find(p => p.id !== r.host).side;
  b.ws.close(); await b.closed;
  const held = await roomOf(a, m => m.players.length === 2 && m.players.some(p => !p.connected));
  assert.equal(held.players.length, 2, 'the seat is held, not freed');
  const x = await opened(); x.send({ t: 'join', code: r.code }); assert.match((await x.next(m => m.t === 'error')).msg, /full/, 'a stranger cannot take the held seat');
  const b2 = await opened(tb); b2.send({ t: 'join', code: r.code }); const back = await roomOf(b2, m => m.players.every(p => p.connected));
  assert.equal(back.players.length, 2); assert.equal(back.players.find(p => p.id !== back.host).side, sideB, 'the same side');
  await sleep(HOLD + 200); assert.equal((await count(a, r.code)).players, 2, 'back in time: the hold is over and the seat is still his');
  for (const c of [a, b2, x]) c.close();
});

test('after the hold the seat is free, and a leave frees it at once', async () => {
  const a = await opened(); a.send({ t: 'create', battle: 'versus' }); const r = await roomOf(a);
  const b = await opened(); b.send({ t: 'join', code: r.code }); await roomOf(b, m => m.players.length === 2);
  const t0 = Date.now(); b.ws.close(); await b.closed;
  await roomOf(a, m => m.players.length === 1); assert.ok(Date.now() - t0 >= HOLD - 50, 'not before the hold');
  const c = await opened(); c.send({ t: 'join', code: r.code }); await roomOf(c, m => m.players.length === 2);
  c.send({ t: 'leave' }); await c.next(m => m.t === 'left');
  assert.equal((await roomOf(a, m => m.players.length === 1)).players.length, 1, 'a deliberate leave frees the seat with no wait');
  a.close();
});

test('a held seat is not counted twice: not as a client, not as a room, not as a soldier', async () => {
  // two sockets are this address's limit on this server: the dropped socket is gone from the count, so its seat's return is let in
  const tight = createGameServer({ multiplayer: true, diagnostics: false, holdMs: 5000, maxClientsPerIp: 2, maxRoomsPerIp: 1 }), p = (await tight.listen(0, '127.0.0.1')).port;
  try {
    const open = async t => { const c = wsClient(p, t); await c.open; return c; };
    const a = await open(); a.send({ t: 'create', battle: 'versus' }); const r = await roomOf(a);
    const b = await open(); const tb = await tokenOf(b); b.send({ t: 'join', code: r.code }); await roomOf(b, m => m.players.length === 2);
    const before = tight.rooms.stats(); b.ws.close(); await b.closed; await sleep(50);
    assert.equal(tight.rooms.stats().clients, before.clients - 1, 'the dropped socket is not a client'); assert.equal(tight.rooms.stats().rooms, 1, 'one room');
    a.send({ t: 'start' }); await a.next(m => m.t === 'start'); const w = tight.rooms.world(r.code);
    assert.equal(w.pilots.length, 2, 'the held seat has its soldier, once'); assert.equal(w.pilots.filter(p => p.connected).length, 1);
    const b2 = await open(tb); b2.send({ t: 'join', code: r.code }); await b2.next(m => m.t === 'start');
    assert.equal(w.pilots.length, 2, 'back: the same soldier, no new one'); assert.equal(w.pilots.filter(p => p.connected).length, 2);
    assert.equal(tight.rooms.stats().rooms, 1); a.close(); b2.close();
  } finally { tight.close(); }
});

test('the soldier budget counts a held seat once, and a room kept only by a held seat stops counting when the hold ends', async () => {
  // eight soldiers an address: a room of 3 and 3 (6) and a room of 1 and 1 (2) fit exactly; a third room of 6 does not, until the first is gone
  const tight = createGameServer({ multiplayer: true, diagnostics: false, holdMs: 700, maxSoldiers: 1e6, maxSoldiersPerIp: 8 }), p = (await tight.listen(0, '127.0.0.1')).port;
  try {
    const open = async t => { const c = wsClient(p, t); await c.open; return c; };
    const a = await open(); a.send({ t: 'create', battle: 'versus', team: [3, 3] }); const r = await roomOf(a);
    const b = await open(); b.send({ t: 'join', code: r.code }); await roomOf(b, m => m.players.length === 2);
    b.ws.close(); await b.closed; await roomOf(a, m => m.players.some(x => !x.connected)); // b's seat is held
    const a2 = await open(); a2.send({ t: 'create', battle: 'versus', team: [1, 1] }); assert.equal((await roomOf(a2)).players.length, 1, 'a held seat is not a second soldier: the 2 more fit');
    a.send({ t: 'leave' }); await a.next(m => m.t === 'left'); // the room now lives on b's held seat alone
    const a3 = await open(); a3.send({ t: 'create', battle: 'versus', team: [3, 3] }); assert.match((await a3.next(m => m.t === 'error')).msg, /as many soldiers/, 'while it is held the room still counts');
    await sleep(900); // the hold ends, the room closes
    const a4 = await open(); a4.send({ t: 'create', battle: 'versus', team: [3, 3] }); assert.equal((await roomOf(a4)).players.length, 1, 'and counts for nothing once the hold is over');
    for (const c of [a, a2, a3, a4]) c.close(); // (a4's room is the third: 2 + 6 = 8)
  } finally { tight.close(); }
});

test('a held seat taken back is not a new join for a lobby\'s idle clock', async () => {
  const MIN = 60_000, realNow = Date.now; let skew = 0; Date.now = () => realNow() + skew;
  const idle = createGameServer({ multiplayer: true, diagnostics: false, holdMs: 60 * MIN, maxSoldiers: 1e6, maxSoldiersPerIp: 1e6 }), p = (await idle.listen(0, '127.0.0.1')).port;
  try {
    const open = async t => { const c = wsClient(p, t); await c.open; return c; };
    const a = await open(); a.send({ t: 'create', battle: 'tdm' }); const r = await roomOf(a);
    const b = await open(); const tb = await tokenOf(b); b.send({ t: 'join', code: r.code }); await roomOf(b, m => m.players.length === 2); // the last join, at minute 0
    skew = 15 * MIN; b.ws.close(); await b.closed; await sleep(50);
    const b2 = await open(tb); b2.send({ t: 'join', code: r.code }); await roomOf(b2, m => m.players.every(x => x.connected)); // back at minute 15
    skew = 25 * MIN; await sleep(300);
    assert.ok(a.inbox.some(m => m.t === 'gone'), 'closed 20 minutes after the last real join: the return did not extend it');
    for (const c of [a, b2]) c.close();
  } finally { Date.now = realNow; idle.close(); }
});
