// The host survives what clients and servers do wrong: a download dropped half way, a server that sends rubbish.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import http from 'node:http';
import { WebSocketServer } from 'ws';
import { createGameServer } from '../server/app.mjs';
import { RemoteSession } from '../src/agent/session.js';
import { PROTOCOL } from '../src/net/protocol.js';
import { sleep } from './helpers.mjs';

const fds = () => fs.readdirSync('/proc/self/fd').length;

test('downloads of a kept film dropped after the first part leave no file open on the host', { skip: !fs.existsSync('/proc/self/fd') }, async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'board-')); fs.mkdirSync(path.join(dir, 'pics'), { recursive: true });
  const app = createGameServer({ multiplayer: false, board: dir }), { port } = await app.listen(0, '127.0.0.1');
  fs.writeFileSync(path.join(dir, 'pics', 'big.mp4'), Buffer.alloc(8 << 20));
  const get = () => new Promise(r => { const q = http.get(`http://127.0.0.1:${port}/api/board/pic/big.mp4`, res => { if (res.statusCode !== 200) { res.resume(); r(res.statusCode); return; } res.once('data', () => { q.destroy(); setTimeout(() => r(200), 10); }); }); q.on('error', () => r(0)); });
  assert.equal(await get(), 200, 'the film is served');
  await sleep(200); const before = fds();
  for (let i = 0; i < 30; i++) await get();
  await sleep(300);
  assert.ok(fds() - before < 5, `files open after 30 dropped downloads: ${fds() - before} more than before`);
  await app.close();
});

test('an agent joined to a server that sends something that is not JSON reads past it and stays up', async () => {
  const wss = new WebSocketServer({ port: 0, host: '127.0.0.1' }); await new Promise(r => wss.on('listening', r));
  wss.on('connection', ws => { ws.send('not json'); ws.send(JSON.stringify({ t: 'welcome', v: PROTOCOL, id: 1 })); });
  const s = new RemoteSession(); await s.open(`http://127.0.0.1:${wss.address().port}/`, 'Agent');
  assert.equal(s.id, 1, 'the welcome after the rubbish was read');
  s.close(); wss.close();
});
