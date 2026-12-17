// The way in for an agent that arrives cold: find a room, take a seat, know whom it waits for, and fly when the host starts.
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js';
import { buildServer } from '../mcp/server.mjs';
import { createGameServer } from '../server/app.mjs';
import { sleep } from './helpers.mjs';

async function agent() {
  const [a, b] = InMemoryTransport.createLinkedPair(); await buildServer().connect(a);
  const client = new Client({ name: 'test', version: '1' }); await client.connect(b); after(() => client.close());
  return async (name, args = {}) => { const r = await client.callTool({ name, arguments: args }); return JSON.parse(r.content[0].text); };
}
async function gameServer() {
  const app = createGameServer({ multiplayer: true, diagnostics: false }); const { port } = await app.listen(0, '127.0.0.1'); after(() => app.close());
  return { url: `http://127.0.0.1:${port}`, clients: async () => (await (await fetch(`http://127.0.0.1:${port}/api/info`)).json()).clients };
}

test('an agent finds a room, joins it, is told whom it waits for, and flies when the host starts', async () => {
  const g = await gameServer(), host = await agent(), guest = await agent();
  assert.deepEqual((await guest('server_rooms', { url: g.url })).rooms, []);
  await host('server_join', { url: g.url, name: 'Ada' });
  const [room] = (await guest('server_rooms', { url: g.url })).rooms;
  assert.equal(room.host, 'Ada'); assert.equal(room.state, 'lobby'); assert.equal(room.players, 1);
  await sleep(100); assert.equal(await g.clients(), 1, 'asking for the rooms holds no seat and no socket');
  assert.match((await guest('server_join', { url: g.url, room: room.code, name: 'Bea' })).did, /in room/);
  assert.match((await guest('server_start')).error, /Only the host starts the battle, and that is Ada/);
  assert.match((await guest('observe')).error, /has not started: Ada is the host/);
  assert.match((await host('observe')).error, /you are the host, so server_start/);
  assert.match((await guest('wait', { seconds: 0.1 })).did, /still in the lobby: Ada starts the battle/);
  const waiting = guest('wait', { seconds: 20 }), t0 = performance.now(); await host('server_start');
  const w = await waiting; assert.equal(w.did, 'the battle has started'); assert.ok(performance.now() - t0 < 5000); assert.equal(w.now.you.state, 'active');
  assert.match((await host('server_start')).error, /already on/);
  await guest('leave'); await host('leave');
});

test('the guest is told it is the host once the host has gone', async () => {
  const g = await gameServer(), host = await agent(), guest = await agent();
  await host('server_join', { url: g.url, name: 'Ada' }); const [room] = (await guest('server_rooms', { url: g.url })).rooms;
  await guest('server_join', { url: g.url, room: room.code, name: 'Bea' }); await host('leave'); await sleep(150);
  assert.match((await guest('observe')).error, /you are the host/);
  assert.equal((await guest('server_start')).did, 'battle started'); await guest('leave');
});

test('a Claude that opens this folder is offered the game\'s own tools', () => {
  const s = JSON.parse(fs.readFileSync(new URL('../.mcp.json', import.meta.url), 'utf8')).mcpServers['hold-that'];
  assert.equal(s.command, 'node'); const file = s.args[0].replace('${CLAUDE_PROJECT_DIR:-.}', '..'); assert.ok(fs.existsSync(new URL(file, import.meta.url)), file);
});
