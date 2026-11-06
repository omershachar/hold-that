// swap_weapon, through the real MCP protocol and on the sessions under it.
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js';
import { buildServer } from '../mcp/server.mjs';
import { LocalSession, RemoteSession } from '../src/agent/session.js';
import { createGameServer } from '../server/app.mjs';

const sleep = ms => new Promise(r => setTimeout(r, ms));

test('swap_weapon changes what fire does, both ways', async () => {
  const [a, b] = InMemoryTransport.createLinkedPair();
  const server = buildServer(); await server.connect(a);
  const client = new Client({ name: 'test', version: '1' }); await client.connect(b);
  const call = async (name, args = {}) => JSON.parse((await client.callTool({ name, arguments: args })).content[0].text);
  await call('battle_start', { battle: '1', seed: 7, map: 'steel' });
  const fire = async () => { await call('wait', { seconds: 1 }); return (await call('fire')).heard.join('|'); };
  assert.match(await fire(), /Your shot/, 'the gun to start with');
  await call('swap_weapon'); const cut = await fire();
  assert.match(cut, /Your cut met nothing/, cut); assert.doesNotMatch(cut, /Your shot/);
  await call('swap_weapon'); assert.match(await fire(), /Your shot/, 'and back');
  await client.close();
});

test('one swap is one swap, however long the reaction time', async () => {
  for (const reaction of [0.25, 0.3, 0.5]) { // an odd or an even number of steps: a swap repeated for each of them can land on the gun or the blade
    const s = new LocalSession({ battle: 1, seed: 7, map: 'steel', reaction }), body = s.world.pilots[0].soldier;
    assert.equal(body.hand, 'gun');
    await s.act(); s.view.edges.swap = true; await s.act(); assert.equal(body.hand, 'blade', `first swap at ${reaction}`);
    await s.act(); assert.equal(body.hand, 'blade', `an act with no swap at ${reaction}`);
    s.view.edges.swap = true; await s.act(); assert.equal(body.hand, 'gun', `second swap at ${reaction}`);
    await s.advance(0.5); assert.equal(body.hand, 'gun', `time passing at ${reaction}`);
  }
});

test('a swap reaches a room on a server', async () => {
  const app = createGameServer({ multiplayer: true, diagnostics: false }); const { port } = await app.listen(0, '127.0.0.1'); after(() => app.close());
  const s = await RemoteSession.connect({ url: `http://127.0.0.1:${port}`, create: { battle: 'versus' } });
  await s.start(); const w = app.rooms.world(s.room.code), body = w.pilots[s.pilotId].soldier; await sleep(100);
  assert.equal(body.hand, 'gun');
  s.view.edges.swap = true; await s.act(); await sleep(100);
  const hand = body.hand; s.close();
  assert.equal(hand, 'blade');
});

const mcpClient = async () => {
  const [a, b] = InMemoryTransport.createLinkedPair(); const server = buildServer(); await server.connect(a);
  const client = new Client({ name: 'test', version: '1' }); await client.connect(b);
  const call = async (name, args = {}) => { const r = await client.callTool({ name, arguments: args }); return { ...JSON.parse(r.content[0].text), isError: r.isError }; };
  return { client, call };
};

test('swap_weapon says what is in hand, and says so when nothing changed; observe names the hand', async () => {
  const { client, call } = await mcpClient();
  await call('battle_start', { battle: 'duel', seed: 7, arms: 'guns' });
  assert.equal((await call('observe')).now.you.in_hand, 'gun');
  assert.match((await call('swap_weapon')).did, /nothing to swap to: still gun/);
  await call('battle_start', { battle: '1', seed: 7, map: 'steel' });
  assert.match((await call('observe')).now.you.blade, /on your back/);
  assert.match((await call('swap_weapon')).did, /now in hand: blade/);
  const o = (await call('observe')).now; assert.equal(o.you.in_hand, 'blade'); assert.match(o.you.blade, /in hand/);
  await client.close();
});

test('swap_weapon reports the hand from a seat on a server, and a lost server is an error, not a quiet nothing', async () => {
  const app = createGameServer({ multiplayer: true, diagnostics: false }); const { port } = await app.listen(0, '127.0.0.1');
  const { client, call } = await mcpClient();
  await call('server_join', { url: `http://127.0.0.1:${port}`, create_battle: 'versus' }); await call('server_start'); await sleep(100);
  assert.match((await call('swap_weapon')).did, /now in hand: blade/);
  await app.close(); await sleep(200);
  for (const name of ['observe', 'server_start', 'swap_weapon']) { const r = await call(name); assert.equal(r.isError, true, name); assert.match(r.error, /connection to the server is gone/, name); }
  await client.close();
});
