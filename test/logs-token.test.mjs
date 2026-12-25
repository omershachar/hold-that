// The diagnostics log with a token: only the token opens it, by query or by bearer, and a wrong one of any length does not.
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createGameServer } from '../server/app.mjs';

const LOGS = 'a-logs-token-for-this-test-only', dir = fs.mkdtempSync(path.join(os.tmpdir(), 'holdthat-logs-'));
const app = createGameServer({ multiplayer: false, diagnostics: true, logDir: dir, logsToken: LOGS });
const { port } = await app.listen(0, '127.0.0.1');
after(() => { app.close(); fs.rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 50 }); });
const get = (q = '', headers = {}) => fetch(`http://127.0.0.1:${port}/logs${q}`, { headers }).then(r => r.status);

test('the log opens with its token by query or bearer, and with nothing else', async () => {
  assert.equal(await get('?token=' + LOGS), 200);
  assert.equal(await get('', { authorization: 'Bearer ' + LOGS }), 200);
  for (const bad of ['', 'x', LOGS.slice(0, -1), LOGS + 'x']) assert.notEqual(await get('?token=' + encodeURIComponent(bad)), 200, JSON.stringify(bad));
  assert.notEqual(await get('', { authorization: LOGS }), 200, 'a bare token in the header is not a bearer');
  assert.notEqual(await get(), 200);
});
