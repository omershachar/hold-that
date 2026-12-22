// slash through the real MCP protocol: the sword, in a battle of its own and in a room on a server.
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js';
import { buildServer } from '../mcp/server.mjs';
import { AgentView } from '../src/agent/agent.js';
import { createGameServer } from '../server/app.mjs';
import { sleep, wsClient } from './helpers.mjs';

async function connect() {
  const [a, b] = InMemoryTransport.createLinkedPair();
  const server = buildServer(); await server.connect(a);
  const client = new Client({ name: 'test', version: '1' }); await client.connect(b);
  return { client, call: async (name, args = {}) => { const r = await client.callTool({ name, arguments: args }), text = r.content[0].text; return r.isError ? { error: text } : JSON.parse(text); } };
}

test('the slash tool says the cut is the sword\'s sweep, offers the stab and both hands, and takes no style', async () => {
  const { client } = await connect(), slash = (await client.listTools()).tools.find(t => t.name === 'slash');
  assert.match(slash.description, /the sword sweeps/); assert.deepEqual(Object.keys(slash.inputSchema.properties).sort(), ['both', 'kind']); assert.match(slash.description, /sweeps/);
  assert.ok(!(slash.inputSchema.properties || {}).style);
  await client.close();
});

test('a slash given to a pilot\'s hands goes out on the next command only, with no style', () => {
  const v = new AgentView(); v.edges.slash = true;
  const c = v.command(); assert.equal(c.slash, true); assert.equal('style' in c, false); assert.equal(v.command().slash, false);
});

test('the slash tool\'s stab raises the guard and thrusts out of it, and both hands make the heavy strike', async () => {
  const { client, call } = await connect(); await call('battle_start', { battle: 'duel' }); await call('weapon_slot', { slot: 2 });
  const a = await call('slash', { kind: 'stab' }); assert.equal(a.did, 'stab', JSON.stringify(a).slice(0, 300));
  await call('wait', { seconds: 2 }); const b = await call('slash', { both: true }); assert.equal(b.did, 'cut'); await client.close();
});

test('in a room on a server the pilot is told a slash sweeps the sword, and slash sweeps', async () => {
  const app = createGameServer({ multiplayer: true, diagnostics: false }); const { port } = await app.listen(0, '127.0.0.1'); after(() => app.close());
  const host = wsClient(port); await host.open; await host.next(m => m.t === 'welcome');
  host.send({ t: 'create', battle: 'duel' }); const made = await host.next(m => m.t === 'room');
  const { client, call } = await connect();
  const joined = await call('server_join', { url: `http://127.0.0.1:${port}`, room: made.code }); assert.match(joined.did || '', /in room/, JSON.stringify(joined));
  host.send({ t: 'start' }); await host.next(m => m.t === 'start'); 
  let o; for (let i = 0; i < 40 && !o; i++) { await sleep(50); o = (await call('observe')).now; } // the agent's own start message comes when it comes
  assert.ok(o, 'the agent is in the battle'); assert.match(o.you.blade, /slash sweeps the sword/);
  let heard = (await call('slash')).heard; for (let i = 0; i < 10 && !heard.some(h => /sweeping/.test(h)); i++) heard = heard.concat((await call('wait', { seconds: 0.2 })).heard);
  assert.ok(heard.some(h => /Your blade is sweeping:/.test(h)), heard.join('|'));
  await call('leave'); await client.close(); host.close();
});
