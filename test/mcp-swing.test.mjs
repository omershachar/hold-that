// slash through the real MCP protocol, in a battle that cuts at once and in a room with the real swing on.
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

test('the slash tool says what a cut is with and without the real swing, and takes an optional style of 1 to 3', async () => {
  const { client } = await connect(), slash = (await client.listTools()).tools.find(t => t.name === 'slash');
  assert.match(slash.description, /instant/); assert.match(slash.description, /real swing on.*sweeps.*takes time.*1 fast, 2 medium, 3 strong/);
  assert.ok(slash.inputSchema.properties.style); assert.ok(!(slash.inputSchema.required || []).includes('style'));
  await client.close();
});

test('a style given to a pilot\'s hands goes out on the next command only', () => {
  const v = new AgentView(); v.edges.slash = true; v.edges.style = 3;
  const c = v.command(); assert.equal(c.slash, true); assert.equal(c.style, 3); assert.equal(v.command().style, 0);
});

test('in a battle that cuts at once the pilot is told a slash cuts within 2.5 m, and a style changes nothing heard', async () => {
  const { client, call } = await connect();
  assert.match((await call('battle_start', { battle: '1', seed: 7, map: 'steel' })).now.you.blade, /slash cuts within 2\.5 m/);
  assert.match((await call('slash', { style: 3 })).heard.join('|'), /Your cut met nothing/);
  assert.ok((await call('slash', { style: 4 })).error, 'a style out of range is refused by the tool');
  await client.close();
});

test('in a room with the real swing on the pilot is told a slash is a sweep, and slash with style 1 sweeps fast', async () => {
  const app = createGameServer({ multiplayer: true, diagnostics: false }); const { port } = await app.listen(0, '127.0.0.1'); after(() => app.close());
  const host = wsClient(port); await host.open; await host.next(m => m.t === 'welcome');
  host.send({ t: 'create', battle: 'duel', swing: true }); const made = await host.next(m => m.t === 'room');
  const { client, call } = await connect();
  const joined = await call('server_join', { url: `http://127.0.0.1:${port}`, room: made.code }); assert.match(joined.did || '', /in room/, JSON.stringify(joined));
  host.send({ t: 'start' }); await host.next(m => m.t === 'start'); 
  let o; for (let i = 0; i < 40 && !o; i++) { await sleep(50); o = (await call('observe')).now; } // the agent's own start message comes when it comes
  assert.ok(o, 'the agent is in the battle'); assert.match(o.you.blade, /slash sweeps it through an arc that takes time \(your style: medium\)/);
  let heard = (await call('slash', { style: 1 })).heard; for (let i = 0; i < 10 && !heard.some(h => /sweeping/.test(h)); i++) heard = heard.concat((await call('wait', { seconds: 0.2 })).heard);
  assert.ok(heard.some(h => /Your blade is sweeping \(fast\)/.test(h)), heard.join('|'));
  assert.match((await call('observe')).now.you.blade, /your style: fast/);
  await call('leave'); await client.close(); host.close();
});
