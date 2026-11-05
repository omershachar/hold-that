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
