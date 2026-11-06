// Static files against hostile requests and dropped downloads: a real server over a throwaway dist/.
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { createGameServer } from '../server/app.mjs';

const dist = fs.mkdtempSync(path.join(os.tmpdir(), 'battleroom-static-'));
fs.writeFileSync(path.join(dist, 'index.html'), 'hello');
const big = path.join(dist, 'big.bin'); fs.closeSync(fs.openSync(big, 'w')); fs.truncateSync(big, 64 * 1024 * 1024); // sparse: far bigger than the socket buffers
const app = createGameServer({ dist, multiplayer: false });
const { port } = await app.listen(0, '127.0.0.1');
after(async () => { await app.close(); fs.rmSync(dist, { recursive: true, force: true }); });
const base = `http://127.0.0.1:${port}`;
const sleep = ms => new Promise(r => setTimeout(r, ms));

// the raw bytes of the request line: no client library gets to tidy the path first
const raw = target => new Promise((res, rej) => {
  const s = net.connect(port, '127.0.0.1', () => s.write(`GET ${target} HTTP/1.1\r\nhost: x\r\nconnection: close\r\n\r\n`)); let got = '';
  s.setTimeout(3000, () => { s.destroy(); rej(new Error(`no answer to ${target}`)); });
  s.on('data', d => { got += d; }); s.on('end', () => res(got)); s.on('close', () => res(got)); s.on('error', rej);
});
// starts a download, reads the first bytes, and hangs up
const abort = () => new Promise((res, rej) => {
  const s = net.connect(port, '127.0.0.1', () => s.write('GET /big.bin HTTP/1.1\r\nhost: x\r\n\r\n'));
  s.setTimeout(3000, () => { s.destroy(); rej(new Error('no answer to the download')); });
  s.once('data', () => { s.destroy(); res(); }); s.on('error', rej);
});

test('a NUL in the path is a 400, and the server is still there', async () => {
  for (const target of ['/%00', '/assets/%00.js', '/index.html%00.png']) assert.match(await raw(target), /^HTTP\/1\.1 400 /, target);
  assert.equal(await (await fetch(base + '/index.html')).text(), 'hello');
});

test('a bug inside the handler answers 500 and leaves the server up', async () => {
  const real = fs.stat; fs.stat = () => { throw new Error('boom'); };
  try { assert.match(await raw('/index.html'), /^HTTP\/1\.1 500 /); } finally { fs.stat = real; }
  assert.equal(await (await fetch(base + '/healthz')).text(), 'ok');
});

test('a file that vanishes between stat and open does not crash the server', async () => {
  const gone = path.join(dist, 'gone.txt'); fs.writeFileSync(gone, 'soon gone');
  // an unhandled stream error would take a real server down; here the test runner would swallow it, so it is listened for
  const uncaught = []; const spy = e => uncaught.push(e); process.on('uncaughtException', spy);
  const real = fs.createReadStream; fs.createReadStream = (f, ...a) => { fs.unlinkSync(f); return real(f, ...a); };
  try { await raw('/gone.txt').catch(() => { }); await sleep(50); } finally { fs.createReadStream = real; process.off('uncaughtException', spy); }
  assert.deepEqual(uncaught.map(String), []);
  assert.equal(await (await fetch(base + '/healthz')).text(), 'ok');
});

test('aborted downloads give their file descriptors back', { skip: !fs.existsSync('/proc/self/fd') }, async () => {
  const fds = () => fs.readdirSync('/proc/self/fd').length;
  await sleep(50); const before = fds();
  for (let i = 0; i < 30; i++) await abort();
  await sleep(300);
  assert.ok(fds() - before < 10, `open fds went from ${before} to ${fds()} after 30 aborted downloads`);
});

test('a log stream that stops reading is dropped instead of buffered', async () => {
  const logDir = fs.mkdtempSync(path.join(os.tmpdir(), 'battleroom-logs-'));
  const logs = createGameServer({ dist, multiplayer: false, diagnostics: true, logDir }); const { port: p } = await logs.listen(0, '127.0.0.1');
  try {
    let resume;
    const closed = new Promise(res => {
      const s = net.connect(p, '127.0.0.1', () => s.write('GET /logs/stream HTTP/1.1\r\nhost: x\r\n\r\n'));
      s.once('data', () => s.pause()); s.on('close', () => res(true)); s.on('error', () => res(true));
      resume = () => s.resume();
    });
    await sleep(100);
    const body = JSON.stringify({ sid: 'x', seq: 1, events: Array.from({ length: 450 }, () => ({ t: 1, ev: 'flood', pad: 'x'.repeat(500) })) });
    for (let i = 0; i < 120; i++) assert.equal((await fetch(`http://127.0.0.1:${p}/log`, { method: 'POST', body })).status, 204);
    resume();
    assert.equal(await Promise.race([closed, sleep(5000).then(() => false)]), true, 'the stalled reader was never let go');
  } finally { await logs.close(); fs.rmSync(logDir, { recursive: true, force: true }); }
});
