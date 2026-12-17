// The MCP server as a service: what a failed join leaves on the game server, a push from a seat on a server,
// and the Streamable HTTP transport's limits (idle sessions, the session cap, the Host check, a request that throws).
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js';
import { buildServer, startHttp } from '../mcp/server.mjs';
import { createGameServer } from '../server/app.mjs';
import { CHARGE_TIME } from '../src/sim/index.js';
import { sleep } from './helpers.mjs';

async function mcpClient() {
  const [a, b] = InMemoryTransport.createLinkedPair();
  const server = buildServer(); await server.connect(a);
  const client = new Client({ name: 'test', version: '1' }); await client.connect(b);
  const call = async (name, args = {}) => { const r = await client.callTool({ name, arguments: args }); const v = JSON.parse(r.content[0].text); return r.isError ? { ...v, isError: true } : v; };
  return { client, call };
}
async function gameServer() {
  const app = createGameServer({ multiplayer: true, diagnostics: false }); const { port } = await app.listen(0, '127.0.0.1'); after(() => app.close());
  const clients = async () => (await (await fetch(`http://127.0.0.1:${port}/api/info`)).json()).clients;
  // a socket's close reaches the server a moment after the client closes it
  const settle = async want => { let n; for (let i = 0; i < 40; i++) { n = await clients(); if (n === want) break; await sleep(25); } return n; };
  return { url: `http://127.0.0.1:${port}`, clients, settle };
}
// one HTTP request with any Host header (fetch will not send a made-up one); the body comes back parsed when it is JSON
function req(port, { method = 'POST', path = '/mcp', host = `127.0.0.1:${port}`, sid, body } = {}) {
  return new Promise((res, rej) => {
    const r = http.request({ host: '127.0.0.1', port, method, path, headers: { host, 'content-type': 'application/json', accept: 'application/json, text/event-stream', ...(sid ? { 'mcp-session-id': sid } : {}) } }, m => {
      let text = ''; m.on('data', d => text += d); m.on('end', () => { let json = null; try { json = JSON.parse(text); } catch { } res({ status: m.statusCode, sid: m.headers['mcp-session-id'], json, text }); });
    });
    r.on('error', rej); if (body) r.write(JSON.stringify(body)); r.end();
  });
}
const INIT = { jsonrpc: '2.0', id: 1, method: 'initialize', params: { protocolVersion: '2025-06-18', capabilities: {}, clientInfo: { name: 'test', version: '1' } } };
async function open(port) { const r = await req(port, { body: INIT }); assert.equal(r.status, 200, r.text); await req(port, { sid: r.sid, body: { jsonrpc: '2.0', method: 'notifications/initialized' } }); return r.sid; }
const callTool = (port, sid, name, args = {}) => req(port, { sid, body: { jsonrpc: '2.0', id: 2, method: 'tools/call', params: { name, arguments: args } } });

test('a server_join that fails closes its socket, so failed joins hold none of the game server\'s client slots', async () => {
  const g = await gameServer(); const { client, call } = await mcpClient();
  assert.equal(await g.clients(), 0);
  for (const room of ['ZZZZ', 'QQQQ', 'XXXX']) { const r = await call('server_join', { url: g.url, room }); assert.match(r.error, /No room with that code/); }
  assert.equal(await g.settle(0), 0, 'every failed join closed its socket');
  await client.close();
});

test('a server_join that fails leaves the agent in the seat it had', async () => {
  const g = await gameServer(); const { client, call } = await mcpClient();
  await call('battle_start', { battle: '1', seed: 7, map: 'steel' });
  assert.match((await call('server_join', { url: g.url, room: 'ZZZZ' })).error, /No room with that code/);
  const o = await call('observe'); assert.ok(!o.isError, o.error); assert.equal(o.now.you.state, 'active');
  await client.close();
});

test('a full push from a seat on a server coils for its charge time in real time before it goes', async () => {
  const g = await gameServer(); const { client, call } = await mcpClient();
  await call('server_join', { url: g.url, create_battle: 'versus' }); await call('server_start'); await sleep(100);
  const t0 = performance.now(); const p = await call('push', { power: 1 }); const took = (performance.now() - t0) / 1000;
  assert.ok(!p.isError, p.error); assert.ok(took >= CHARGE_TIME * 0.9, `the push took ${took.toFixed(2)} s`);
  // the server's snapshot brings the push back a moment later
  const heard = [...p.heard, ...(await call('wait', { seconds: 0.3 })).heard]; assert.ok(heard.some(h => /pushed off at 1[45]/.test(h)), heard.join('|'));
  await call('leave'); await client.close();
});

test('over HTTP an idle session is closed, and the seat it held on a game server with it', async () => {
  const g = await gameServer(); const h = await startHttp({ port: 0, idleMs: 300, sweepMs: 50, log: () => { } }); after(() => h.close());
  const sid = await open(h.port);
  const j = await callTool(h.port, sid, 'server_join', { url: g.url, create_battle: 'versus' }); assert.equal(j.status, 200, j.text); assert.match(j.json.result.content[0].text, /in room/);
  assert.equal(await g.clients(), 1); assert.equal(h.sessions.size, 1);
  for (let i = 0; i < 40 && h.sessions.size; i++) await sleep(50);
  assert.equal(h.sessions.size, 0, 'the idle session is gone');
  assert.equal(await g.settle(0), 0, 'its seat left the game server');
  assert.equal((await callTool(h.port, sid, 'observe')).status, 404, 'its id is no longer known');
});

test('over HTTP a session in use is not closed for being idle', async () => {
  const h = await startHttp({ port: 0, idleMs: 400, sweepMs: 50, log: () => { } }); after(() => h.close());
  const sid = await open(h.port);
  for (let i = 0; i < 8; i++) { await sleep(150); assert.equal((await callTool(h.port, sid, 'observe')).status, 200, `call ${i}`); }
  assert.equal(h.sessions.size, 1);
});

test('over HTTP the server refuses a session past its cap with a 503 JSON-RPC error, and takes one again once a session ends', async () => {
  const h = await startHttp({ port: 0, maxSessions: 2, log: () => { } }); after(() => h.close());
  const a = await open(h.port); await open(h.port);
  const r = await req(h.port, { body: INIT }); assert.equal(r.status, 503); assert.equal(r.json.jsonrpc, '2.0'); assert.match(r.json.error.message, /busy/);
  assert.equal((await req(h.port, { method: 'DELETE', sid: a })).status, 200);
  assert.ok(await open(h.port), 'a new session after one ended');
});

test('over HTTP a request whose Host is not this server is refused, which stops DNS rebinding', async () => {
  const h = await startHttp({ port: 0, log: () => { } }); after(() => h.close());
  const r = await req(h.port, { host: `evil.example:${h.port}`, body: INIT }); assert.equal(r.status, 403); assert.match(r.json.error.message, /Invalid Host/);
  assert.equal(h.sessions.size, 0);
  assert.equal((await req(h.port, { host: `localhost:${h.port}`, body: INIT })).status, 200, 'localhost is this server');
});

test('over HTTP a request that throws is answered 500 and logged, and the server keeps serving', async () => {
  const logged = []; const h = await startHttp({ port: 0, log: m => logged.push(m) }); after(() => h.close());
  const r = await req(h.port, { path: '//' }); assert.equal(r.status, 500); assert.equal(r.json.error.code, -32603);
  assert.ok(logged.some(l => /request failed/.test(l)), logged.join('|'));
  assert.ok(await open(h.port));
});

test('bound to an address that is not loopback, the HTTP server warns that it has no authentication', async () => {
  const logged = []; const h = await startHttp({ port: 0, host: '0.0.0.0', log: m => logged.push(m) }); after(() => h.close());
  assert.ok(logged.some(l => /warning: bound to 0\.0\.0\.0, not loopback/.test(l)), logged.join('|'));
  assert.equal((await req(h.port, { body: INIT })).status, 200, 'loopback still reaches it');
});

test('the order tool says what lock does', async () => {
  const { client } = await mcpClient();
  const order = (await client.listTools()).tools.find(t => t.name === 'order');
  assert.match(order.description, /lock \(/); assert.ok(order.inputSchema.properties.kind.enum.includes('lock'));
  await client.close();
});

test('server_join makes a room for an arena battle and a chosen map, not only versus and 1 to 3', async () => {
  const g = await gameServer(); const { client, call } = await mcpClient();
  const j = await call('server_join', { url: g.url, create_battle: 'duel', map: 'steel' });
  assert.ok(!j.isError, j.error); assert.equal(j.room.config.battle, 'duel'); assert.equal(j.room.config.map, 'steel');
  await call('leave');
  for (const b of ['tdm', 'ctf', 'survival']) { const r = await call('server_join', { url: g.url, create_battle: b }); assert.ok(!r.isError, r.error); assert.equal(r.room.config.battle, b); await call('leave'); await sleep(1100); }
  await client.close();
});
