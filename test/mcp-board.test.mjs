// The Board for a player's own Claude: read, add a draft, answer, each marked as an agent's and through the server's own /api/board, with nothing to move or put away anybody's note.
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js';
import { buildServer } from '../mcp/server.mjs';
import { createGameServer } from '../server/app.mjs';

async function setup(opts = {}) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'board-')), app = createGameServer({ multiplayer: false, board: dir, ...opts }), { port } = await app.listen(0, '127.0.0.1');
  const [a, b] = InMemoryTransport.createLinkedPair(); await buildServer().connect(a); const client = new Client({ name: 'test', version: '1' }); await client.connect(b);
  after(() => { app.close(); client.close(); fs.rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 50 }); });
  const call = async (name, args = {}) => { const r = await client.callTool({ name, arguments: args }); const t = r.content[0].text; let v; try { v = JSON.parse(t); } catch { v = { error: t }; } return { ...v, isError: !!r.isError }; };
  return { url: `http://127.0.0.1:${port}/`, call, client, port };
}

test('a player\'s Claude reads the Board, adds a draft and answers a note, each in its own name', async () => {
  const { url, call, port } = await setup();
  await fetch(`http://127.0.0.1:${port}/api/board`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ op: 'add', text: 'a person wrote this', area: 'todo', by: 'Dana' }) });
  const added = await call('board_add', { url, text: 'Let ropes bend round corners', from: 'Noa' }); assert.equal(added.isError, false); assert.equal(added.as, "Noa's Claude"); assert.match(added.id, /^[a-z0-9]{4,12}$/);
  const read = await call('board_read', { url }); assert.deepEqual(read.columns.map(c => c.id).slice(0, 4), ['draft', 'todo', 'doing', 'done']);
  const mine = read.notes.find(n => n.id === added.id); assert.equal(mine.area, 'draft'); assert.equal(mine.by, "Noa's Claude"); assert.equal(mine.from, 'Noa');
  const theirs = read.notes.find(n => n.by === 'Dana'); assert.ok(theirs);
  assert.equal((await call('board_say', { url, id: theirs.id, text: 'Does it work with ropes? Sounds nice.', from: 'Noa' })).as, "Noa's Claude");
  const after_ = (await call('board_read', { url })).notes.find(n => n.id === theirs.id); assert.deepEqual(after_.answers, [{ by: "Noa's Claude", text: 'Does it work with ropes? Sounds nice.' }]); assert.equal(after_.area, 'todo', 'the note was not moved'); assert.equal(after_.text, 'a person wrote this');
});

test('the Board tools cannot move, edit or put away a note, a long name still leaves room for the mark, and the server\'s own limits and refusals come through', async () => {
  const { url, call, client } = await setup({ changesMax: 2 });
  const names = (await client.listTools()).tools.map(t => t.name); assert.deepEqual(names.filter(n => n.startsWith('board_')).sort(), ['board_add', 'board_read', 'board_say']);
  const long = await call('board_add', { url, text: 'one', from: 'Alexandria-Marie-Louise' }); assert.equal(long.isError, true, 'the name is longer than the Board holds (20)');
  const ok = await call('board_add', { url, text: 'two', from: 'Alexandria-Mar' }); assert.ok(ok.as.endsWith("'s Claude") && ok.as.length <= 20, 'the mark is whole and fits the Board');
  assert.equal((await call('board_say', { url, id: 'zzzzzzzz', text: 'hi', from: 'Noa' })).isError, true, 'no such note');
  assert.match((await call('board_add', { url, text: 'three', from: 'Noa' })).error, /too many changes/);
  assert.equal((await call('board_read', { url: 'not a url' })).isError, true);
});

test('a server with no Board says so', async () => {
  const app = createGameServer({ multiplayer: false }), { port } = await app.listen(0, '127.0.0.1'); after(() => app.close());
  const [a, b] = InMemoryTransport.createLinkedPair(); await buildServer().connect(a); const client = new Client({ name: 't', version: '1' }); await client.connect(b); after(() => client.close());
  const r = await client.callTool({ name: 'board_read', arguments: { url: `http://127.0.0.1:${port}/` } }); assert.equal(r.isError, true);
});
