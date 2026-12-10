// The agent interface through the real MCP protocol: an SDK client talks to the server in memory, the way
// Claude Code or any other MCP client would over stdio, and plays.
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js';
import { buildServer } from '../mcp/server.mjs';
import { createGameServer } from '../server/app.mjs';

async function connect() {
  const [a, b] = InMemoryTransport.createLinkedPair();
  const server = buildServer(); await server.connect(a);
  const client = new Client({ name: 'test', version: '1' }); await client.connect(b);
  const call = async (name, args = {}) => { const r = await client.callTool({ name, arguments: args }); const text = r.content[0].text; if (r.isError) return { error: text }; return JSON.parse(text); };
  return { client, call, close: () => client.close() };
}

test('the server explains the game and lists a pilot\'s controls', async () => {
  const { client, close } = await connect();
  assert.match(client.getInstructions(), /gate rule/);
  const names = (await client.listTools()).tools.map(t => t.name);
  for (const n of ['battle_start', 'server_join', 'observe', 'look', 'look_at', 'push', 'fire', 'crawl', 'hold', 'tuck', 'set_down', 'takeover', 'order', 'wait', 'tactical_map']) assert.ok(names.includes(n), n);
  assert.ok(!names.includes('freeze_legs'), 'nobody freezes their own legs');
  await close();
});

test('an agent sees only what a pilot sees, and acts only through a pilot\'s inputs', async () => {
  const { call, close } = await connect();
  assert.match((await call('observe')).error, /No battle yet/);
  const start = await call('battle_start', { battle: '1', seed: 7, map: 'steel' });
  const o = start.now;
  assert.equal(o.you.state, 'active'); assert.equal(o.you.surface.kind, 'wall'); assert.equal(o.you.can_push, 'off the wall');
  assert.ok(o.visible.every(v => Math.abs(v.yaw) <= 56 && Math.abs(v.pitch) <= 40), 'nothing outside the field of view');
  assert.ok(o.markers.enemy_gate && o.hud.ours_active === 40);
  // turning around shows the own gate wall, and the enemy gate marker moves behind
  const turned = (await call('look', { yaw: 180 })).now; assert.ok(Math.abs(turned.markers.enemy_gate.yaw) > 170);
  await call('look', { yaw: 180 });
  const pushed = await call('push', { power: 1 });
  assert.ok(pushed.heard.some(h => /pushed off at 15/.test(h)), pushed.heard.join('|')); assert.ok(pushed.now.you.speed > 14);
  const landed = await call('wait', { seconds: 15, until: 'landing' });
  assert.match(landed.did, /stopped: landed/); assert.equal(landed.now.you.speed, 0);
  const map = await call('tactical_map'); assert.match(map.map, /@/);
  assert.match((await call('look_at', { target: 'Nobody 9-9' })).error, /Nothing called/);
  await close();
});

test('flying past a star is not a landing: wait keeps going until the flight really ends', async () => {
  const { call, close } = await connect();
  await call('battle_start', { battle: '1', seed: 7, map: 'sphere' }); // this flight brushes a star near the middle of the room at full speed
  await call('push', { power: 1 });
  const r = await call('wait', { seconds: 15, until: 'landing' });
  // the star is brushed about half way; the bots' shots kick him on the way (constants.SHOT), so where he lands at the far end is a wall or a star beside it, after 7 s or more
  assert.match(r.did, /stopped: landed/); assert.ok(r.now.you.speed < 14, `still flying at ${r.now.you.speed} m/s`); assert.ok(parseFloat(r.did.match(/waited ([\d.]+)/)[1]) > 7, r.did);
  await close();
});

test('an agent can finish the training course through tool calls alone', async () => {
  const { call, close } = await connect();
  await call('battle_start', { battle: 'training', reaction_time: 0.1 });
  let o, guard = 0;
  // face the gate; if a full push would fly at it, push and catch whatever stops you. If the star you hold is in
  // the way (the push would deflect), crawl round it first: over the edge and onto its far side
  do {
    o = (await call('look_at', { target: 'enemy gate' })).now;
    const f = o.push_now && o.push_now.full_charge;
    if (o.result) break;
    if (f && Math.abs(f.direction.yaw) < 15 && Math.abs(f.direction.pitch) < 15) { await call('push', { power: 1 }); o = (await call('wait', { seconds: 20, until: 'landing' })).now; }
    else o = (await call('crawl', { forward: 1, seconds: 1.5 })).now;
  } while (!o.result && ++guard < 40);
  assert.ok(o.result, `reached the far gate in ${guard} moves`); assert.equal(o.result.outcome, 'win'); assert.equal(o.result.how, 'training');
  await close();
});

test('an agent can take a seat on a multiplayer server', async () => {
  const app = createGameServer({ multiplayer: true }); const { port } = await app.listen(0, '127.0.0.1');
  after(() => app.close());
  const { call, close } = await connect();
  const joined = await call('server_join', { url: `http://127.0.0.1:${port}`, create_battle: 'versus', name: 'Bot' });
  assert.match(joined.did, /in room [A-Z]{4}/);
  const started = await call('server_start'); assert.equal(started.did, 'battle started');
  const o = (await call('observe')).now; assert.equal(o.you.side, 0); assert.equal(o.hud.enemies_active, 40);
  const p = await call('push', { power: 0 }); await call('wait', { seconds: 0.4 });
  const o2 = (await call('observe')).now; assert.ok(o2.you.speed > 5 || o2.you.surface, `moving on the server: ${o2.you.speed}`);
  await call('leave'); await close();
});

test('battle_start takes recruit for the easiest level, and the old word launchie still starts the same battle', async () => {
  const { call, close } = await connect();
  const a = await call('battle_start', { battle: '1', difficulty: 'recruit', seed: 7 }); assert.ok(!a.error, a.error);
  const b = await call('battle_start', { battle: '1', difficulty: 'launchie', seed: 7 }); assert.ok(!b.error, b.error);
  assert.deepEqual(b, a);
  assert.ok((await call('battle_start', { battle: '1', difficulty: 'cadet', seed: 7 })).error, 'a word that is no level is refused');
  await close();
});
