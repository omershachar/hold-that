// The host's status page: who may read it, what it counts, and that it tells no secret. Real servers on port 0.
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { createGameServer } from '../server/app.mjs';
import { sleep, wsClient } from './helpers.mjs';

const TOKEN = 'a-status-token-for-this-test-only', LOGS = 'a-logs-token-for-this-test-only';
const app = createGameServer({ statusToken: TOKEN, logsToken: LOGS }), closed = createGameServer({});
const { port } = await app.listen(0, '127.0.0.1'), { port: closedPort } = await closed.listen(0, '127.0.0.1');
after(() => Promise.all([app.close(), closed.close()]));
const serve = async opts => { const s = createGameServer(opts), { port: p } = await s.listen(0, '127.0.0.1'); return [s, p]; };
const get = (path, headers = {}, p = port) => fetch(`http://127.0.0.1:${p}${path}`, { headers, redirect: 'manual' });
const status = async () => (await get('/api/status', { authorization: `Bearer ${TOKEN}` })).json();
// what an unknown path answers: a refusal must be this and nothing else
const unknown = async p => { const r = await get('/no-such-page', {}, p); return [r.status, await r.text(), r.headers.get('set-cookie'), r.headers.get('content-type')]; };

test('with no status token set, the status routes are unknown paths', async () => {
  for (const path of ['/status', '/api/status', `/status?token=${TOKEN}`, '/api/status?token=']) {
    const r = await get(path, { authorization: `Bearer ${TOKEN}` }, closedPort);
    assert.deepEqual([r.status, await r.text(), r.headers.get('set-cookie'), r.headers.get('content-type')], await unknown(closedPort), path);
  }
});

test('a token shorter than 16 characters leaves the page off, for who has it too', async () => {
  const short = 'fifteen-chars-0';
  const [s, p] = await serve({ statusToken: short });
  try {
    for (const path of ['/status', '/api/status', `/status?token=${short}`, `/api/status?token=${short}`]) {
      const r = await get(path, { authorization: `Bearer ${short}` }, p);
      assert.deepEqual([r.status, await r.text(), r.headers.get('set-cookie'), r.headers.get('content-type')], await unknown(p), path);
    }
  } finally { await s.close(); }
});

test('a cookie from one server is refused by another started with the same token', async () => {
  const [s, p] = await serve({ statusToken: TOKEN });
  try {
    const cookie = (await get(`/status?token=${TOKEN}`)).headers.get('set-cookie').split(';')[0], other = (await get(`/status?token=${TOKEN}`, {}, p)).headers.get('set-cookie').split(';')[0];
    assert.equal((await get('/api/status', { cookie })).status, 200, 'its own server takes it');
    assert.equal((await get('/api/status', { cookie }, p)).status, 404, 'a restarted server does not');
    assert.equal((await get('/api/status', { cookie: other }, p)).status, 200, 'until the token link is opened there again');
  } finally { await s.close(); }
});

test('a wrong or missing token gets the same answer as an unknown path', async () => {
  const tries = [['/status', {}], ['/api/status', {}], ['/status?token=wrong', {}], [`/api/status?token=${TOKEN}x`, {}], ['/api/status', { authorization: 'Bearer wrong' }], ['/api/status', { authorization: TOKEN }],
    ['/api/status', { cookie: `br_status=${TOKEN}` }], ['/status', { cookie: 'br_status=' }]]; // the cookie is not the token itself
  for (const [path, headers] of tries) { const r = await get(path, headers); assert.deepEqual([r.status, await r.text(), r.headers.get('set-cookie'), r.headers.get('content-type')], await unknown(port), `${path} ${JSON.stringify(headers)}`); }
});

test('the right token opens both routes: once in the address, then by the cookie it left', async () => {
  const first = await get(`/status?token=${TOKEN}`), cookie = first.headers.get('set-cookie');
  assert.equal(first.status, 302); assert.equal(first.headers.get('location'), '/status', 'the token is taken out of the address');
  assert.match(cookie, /HttpOnly/); assert.match(cookie, /SameSite=Strict/); assert.ok(!cookie.includes(TOKEN), 'the cookie does not hold the token');
  const page = await get('/status', { cookie: cookie.split(';')[0] }), html = await page.text();
  assert.equal(page.status, 200); assert.match(html, /<title>Hold That: server status/);
  assert.ok(!/(src|href)=/.test(html.replace('<a href="/#settings">', '')), 'the page asks for no other file (its one link, to the game, loads nothing)');
  assert.match(page.headers.get('content-security-policy'), /default-src 'none'; script-src 'sha256-/);
  assert.equal((await get('/api/status', { cookie: cookie.split(';')[0] })).status, 200);
  assert.equal((await get('/api/status', { authorization: `Bearer ${TOKEN}` })).status, 200);
  assert.equal((await get(`/api/status?token=${TOKEN}`)).status, 200);
});

test('the counters move when a client makes a room and a battle runs', async () => {
  const before = await status(); assert.equal(before.counters.clientsTotal, 0); assert.equal(before.counters.steps, 0);
  const a = wsClient(port); await a.open; a.send({ t: 'hello', name: 'Petra' }); a.send({ t: 'create', battle: 0, public: false });
  const room = await a.next(m => m.t === 'room'); a.send({ t: 'start' }); await a.next(m => m.t === 'snap');
  await sleep(150);
  const s = await status(), c = s.counters;
  assert.deepEqual([c.roomsOpened, c.roomsPeak, c.battlesStarted, c.battlesFinished, c.clientsTotal, c.clientsPeak], [1, 1, 1, 0, 1, 1]);
  const { soldiers, addresses, forwarded, ...now } = s.now; assert.deepEqual([addresses, forwarded], [1, 0], 'one address, none through a proxy'); assert.ok(soldiers > 0, 'the soldiers in the rooms are counted');
  assert.deepEqual(now, { rooms: 1, battles: 1, clients: 1, watchers: 0, offPage: 1 }, 'a socket with no page behind it is counted as one');
  assert.ok(c.msgsIn >= 3 && c.bytesIn > 30 && c.msgsOut > c.snapshots && c.snapshots >= 1 && c.bytesOut > 1000 && c.steps >= 3, JSON.stringify(c));
  assert.deepEqual([s.ring.clients, s.ring.rooms, s.ring.bytesOut.length, s.ring.bytesOut[0] > 1000], [[1], [1], 1, true], 'the first minute of the ring holds them too');
  const r = s.rooms[0]; assert.deepEqual([r.code, r.public, r.state, r.seats, r.connected, r.watchers], [room.code, false, 'live', 1, 1, 0]); assert.ok(r.bots > 0, 'the rest of the room is bots');
  assert.ok(s.recent.some(l => l.includes('ev=start')), 'the recent log has the battle starting');
  for (let i = 0; i < 400; i++) a.send({ t: 'ping', t0: i });
  await sleep(150); assert.ok((await status()).counters.rateLimited > 100, 'messages over the rate are counted');
  a.close(); await a.closed; await sleep(50);
  assert.equal((await status()).now.clients, 0);
});

test('the status says a secret is set and never what it is', async () => {
  const r = await get('/api/status', { authorization: `Bearer ${TOKEN}` }), text = await r.text(), s = JSON.parse(text);
  assert.ok(!text.includes(TOKEN) && !text.includes(LOGS), 'neither token is in the answer');
  assert.deepEqual([s.settings.statusToken, s.settings.logsToken], ['set', 'set']);
  assert.ok(!/"(ip|address|token)"/.test(text) && !text.includes('127.0.0.1:'), 'and no player address or seat token');
  assert.equal(typeof s.version, 'string'); assert.equal(typeof s.protocol, 'number'); assert.match(s.node, /^v\d+/); assert.ok('commit' in s);
});

test('it counts the different addresses connected and the connections that came with a forwarded address, as numbers only', async () => {
  const { WebSocket } = await import('ws');
  const [s, p] = await serve({ statusToken: TOKEN });
  const open = headers => new Promise((res, rej) => { const w = new WebSocket(`ws://127.0.0.1:${p}/ws`, { headers }); w.once('open', () => res(w)); w.once('error', rej); });
  const read = async () => (await (await get('/api/status', { authorization: `Bearer ${TOKEN}` }, p)).json());
  const socks = [await open({}), await open({ 'x-forwarded-for': '203.0.113.7' }), await open({ 'x-forwarded-for': '203.0.113.7' }), await open({ 'x-forwarded-for': '198.51.100.9' }), await open({ 'x-forwarded-for': 'not an address' })];
  try {
    await sleep(100); const text = JSON.stringify(await read()), now = JSON.parse(text).now;
    assert.deepEqual([now.clients, now.addresses, now.forwarded], [5, 3, 3], 'two forwarded addresses and this machine (the one with no header and the one with a header that is none)');
    assert.ok(!text.includes('203.0.113') && !text.includes('198.51.100'), 'and none of the addresses is in the answer');
  } finally { for (const w of socks) w.close(); await sleep(100); await s.close(); }
});

test('the status says how the server is doing: step time, snapshot size, late visits, and the peaks', async () => {
  const [s, p] = await serve({ statusToken: TOKEN });
  try {
    const none = await (await get('/api/status', { authorization: `Bearer ${TOKEN}` }, p)).json();
    assert.deepEqual(none.health.stepMs, { samples: 0, avg: 0, p95: 0, max: 0 }, 'nothing measured before a battle');
    const a = wsClient(p); await a.open; a.send({ t: 'hello', name: 'Petra' }); a.send({ t: 'create', battle: 0, public: false });
    await a.next(m => m.t === 'room'); a.send({ t: 'start' }); await a.next(m => m.t === 'snap'); await sleep(400);
    const h = (await (await get('/api/status', { authorization: `Bearer ${TOKEN}` }, p)).json()).health;
    assert.ok(h.stepMs.samples > 5 && h.stepMs.avg > 0 && h.stepMs.p95 >= h.stepMs.avg && h.stepMs.max >= h.stepMs.p95, JSON.stringify(h.stepMs));
    assert.ok(h.snapshotBytes.samples > 0 && h.snapshotBytes.avg > 100 && h.snapshotBytes.p95 >= h.snapshotBytes.avg, JSON.stringify(h.snapshotBytes));
    assert.ok(h.lateVisits.of > 10 && h.lateVisits.late <= h.lateVisits.of);
    assert.ok(h.peakSoldiers > 0);
    a.close();
  } finally { await s.close(); }
});

test('the health rings: percentiles, wrap-around, and a visit is late only when it began over an interval after it was due', async () => {
  const { createHealth, STEPS } = await import('../server/health.mjs'), h = createHealth(10);
  for (let i = 1; i <= 100; i++) h.step(i);
  assert.deepEqual(h.report().stepMs, { samples: 100, avg: 50.5, p95: 95, max: 100 });
  for (let i = 0; i < STEPS; i++) h.step(1);
  assert.deepEqual(h.report().stepMs, { samples: STEPS, avg: 1, p95: 1, max: 1 }, 'the oldest numbers are overwritten');
  h.visit(1000); h.visit(1010); h.visit(1025); h.visit(1031); h.visit(1060); // gaps 10, 15, 6, 29: only the last began more than one interval after it was due
  assert.deepEqual(h.report().lateVisits, { late: 1, of: 5, intervalMs: 10 });
  h.soldiers(8); h.soldiers(3); assert.equal(h.report().peakSoldiers, 8);
});

test('with the status page off no health is kept', async () => {
  const { createRooms } = await import('../server/rooms.mjs'), r = createRooms({}); try { assert.equal(r.status().health, null); } finally { r.close(); }
});
