// Everyone's default on a real server (server/setup.mjs, /api/setup): anybody reads it, only the host sets it, and it is there after a restart.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path';
import { createGameServer } from '../server/app.mjs';
const TOKEN = 'a-status-token-for-this-test-only', card = { holdThat: 'settings', name: 'Omer', game: '0.82.0', settings: { fov: 95 } };

test('anybody reads everyone\'s default, only the host sets it or takes it back, and it outlives the server', async () => {
  const board = fs.mkdtempSync(path.join(os.tmpdir(), 'everyone-')); const start = async o => { const s = createGameServer({ board, ...o }), { port } = await s.listen(0, '127.0.0.1'); return [s, `http://127.0.0.1:${port}`]; };
  const put = (at, setup, headers = {}) => fetch(at + '/api/setup', { method: 'PUT', headers: { 'content-type': 'application/json', ...headers }, body: JSON.stringify({ setup }) }), me = { authorization: `Bearer ${TOKEN}` };
  let [s, at] = await start({ statusToken: TOKEN });
  try {
    assert.deepEqual(await (await fetch(at + '/api/setup')).json(), { setup: null, host: false }); assert.equal((await put(at, card)).status, 403); assert.equal((await put(at, card, { authorization: 'Bearer wrong-wrong-wrong-wrong' })).status, 403);
    assert.equal((await fetch(`${at}/api/setup?token=${TOKEN}`, { method: 'PUT', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ setup: card }) })).status, 403, 'a token in the address is not enough to change anything');
    const cookie = (await fetch(`${at}/status?token=${TOKEN}`, { redirect: 'manual' })).headers.get('set-cookie').split(';')[0]; assert.equal((await (await fetch(at + '/api/setup', { headers: { cookie } })).json()).host, true);
    assert.equal((await put(at, { settings: 1 }, { cookie })).status, 400); assert.equal((await put(at, { ...card, settings: { fov: 95, evil: 1 } }, { cookie })).status, 200); assert.deepEqual((await (await fetch(at + '/api/setup')).json()).setup, card);
  } finally { await s.close(); }
  [s, at] = await start({}); try { assert.deepEqual(await (await fetch(at + '/api/setup')).json(), { setup: card, host: false }); assert.equal((await put(at, null, me)).status, 403, 'with no token there is no host'); } finally { await s.close(); }
  [s, at] = await start({ statusToken: TOKEN }); try { assert.equal((await put(at, null, me)).status, 200); assert.equal((await (await fetch(at + '/api/setup')).json()).setup, null); assert.ok(!fs.existsSync(path.join(board, 'everyone.json'))); } finally { await s.close(); }
});
