import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path';
import { headersOf, MOST, pack } from '../tools/web-pack.mjs';
import worker from '../web/worker.js';

const APP = fs.readFileSync(new URL('../server/app.mjs', import.meta.url), 'utf8');

test("the game on the owner's domain is sent with the same security headers as from the game's own server", () => {
  const h = headersOf(APP), csp = APP.match(/'content-security-policy': "([^"]+)"/)[1];
  assert.ok(h.startsWith('/hold-that/*\n')); assert.ok(h.includes(`content-security-policy: ${csp}\n`)); assert.ok(h.includes('x-content-type-options: nosniff'));
});

test('the page is laid out under hold-that/, and a file too big for Cloudflare is left out and named', t => {
  const d = fs.mkdtempSync(path.join(os.tmpdir(), 'web-pack-')); t.after(() => fs.rmSync(d, { recursive: true, force: true })); const dist = path.join(d, 'dist'), out = path.join(d, 'dist-web');
  fs.mkdirSync(path.join(dist, 'voice'), { recursive: true }); fs.writeFileSync(path.join(dist, 'index.html'), 'page'); fs.writeFileSync(path.join(dist, 'voice', 'model.zip'), ''); fs.truncateSync(path.join(dist, 'voice', 'model.zip'), MOST + 1);
  assert.deepEqual(pack(dist, out, APP), [path.join('voice', 'model.zip')]); assert.equal(fs.readFileSync(path.join(out, 'hold-that', 'index.html'), 'utf8'), 'page'); assert.ok(fs.existsSync(path.join(out, '_headers')));
});

test('what has no file there is a plain no, never a question for a password', async () => {
  const r = worker.fetch(new Request('https://example.com/api/info')); assert.equal(r.status, 404); assert.equal(r.headers.get('www-authenticate'), null);
  const s = worker.fetch(new Request('https://example.com/hold-that')); assert.equal(s.status, 301); assert.equal(s.headers.get('location'), 'https://example.com/hold-that/');
});
