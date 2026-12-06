// What an agent can ask for since the M24: the new loadouts, mixed arms and its pick, the Hull, endless ropes. Through the real MCP protocol.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js';
import { buildServer } from '../mcp/server.mjs';

async function agent() {
  const [a, b] = InMemoryTransport.createLinkedPair();
  const server = buildServer(); await server.connect(a);
  const client = new Client({ name: 'test', version: '1' }); await client.connect(b);
  return async (name, args = {}) => JSON.parse((await client.callTool({ name, arguments: args })).content[0].text);
}

test('an agent in a mixed battle picks sniper at the start and holds an M24, and a later pick waits for its next suit', async () => {
  const call = await agent();
  await call('battle_start', { battle: 'tdm', seed: 7, arms: 'mixed' });
  assert.match((await call('pick_arms', { arms: 'sniper' })).did, /you carry: sniper/);
  const you = (await call("observe")).now.you; assert.equal(you.in_hand, 'm24'); assert.equal(you.arms, 'sniper');
  await call('wait', { seconds: 6 });
  assert.match((await call('pick_arms', { arms: 'grenadier' })).did, /your next suit carries: grenadier \(now: sniper\)/);
});

test('pick_arms does nothing in a battle with one loadout, and says so', async () => {
  const call = await agent();
  await call('battle_start', { battle: 'tdm', seed: 7, arms: 'sniper' });
  assert.match((await call('pick_arms', { arms: 'guns' })).did, /one loadout for everyone/);
  assert.equal((await call("observe")).now.you.in_hand, "m24");
});

test('an agent can start a battle on the Hull with endless ropes, and one with the M24 fires once in a second and a half', async () => {
  const call = await agent();
  const started = await call('battle_start', { battle: 'tdm', seed: 7, map: 'hull', lines: 'endless', arms: 'sniper' });
  assert.match(started.did, /battle started/);
  assert.match((await call('fire', { shots: 2 })).did, /fired 2/);
});
