// Static files against hostile requests and dropped downloads: a real server over a throwaway dist/.
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { createGameServer } from '../server/app.mjs';
import { sleep } from './helpers.mjs';

const dist = fs.mkdtempSync(path.join(os.tmpdir(), 'hold-that-static-'));
fs.writeFileSync(path.join(dist, 'index.html'), 'hello');
fs.mkdirSync(path.join(dist, 'teaser')); fs.writeFileSync(path.join(dist, 'teaser', 'film.mp4'), Buffer.from('0123456789'));
const big = path.join(dist, 'big.bin'); fs.closeSync(fs.openSync(big, 'w')); fs.truncateSync(big, 64 * 1024 * 1024); // sparse: far bigger than the socket buffers
const app = createGameServer({ dist, multiplayer: false });
const { port } = await app.listen(0, '127.0.0.1');
after(async () => { await app.close(); fs.rmSync(dist, { recursive: true, force: true, maxRetries: 5, retryDelay: 50 }); });
const base = `http://127.0.0.1:${port}`;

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
  const logDir = fs.mkdtempSync(path.join(os.tmpdir(), 'hold-that-logs-'));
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
  } finally { await logs.close(); fs.rmSync(logDir, { recursive: true, force: true, maxRetries: 5, retryDelay: 50 }); }
});

// Voice orders' worker runs WebAssembly and code its glue builds from strings: the loose policy goes with that one script, and the page and
// every other file keep the strict one (a worker runs under its own script's policy)
test('only the voice worker\'s script may compile WebAssembly and evaluate strings', async () => {
  fs.mkdirSync(path.join(dist, 'assets'), { recursive: true });
  for (const f of ['voiceworker-Ab12_c.js', 'main-Xy9.js', 'vosk-Q1.wasm']) fs.writeFileSync(path.join(dist, 'assets', f), 'x');
  const csp = async p => (await fetch(base + p, { method: 'HEAD' })).headers.get('content-security-policy');
  const loose = await csp('/assets/voiceworker-Ab12_c.js');
  assert.match(loose, /script-src 'self' 'wasm-unsafe-eval' 'unsafe-eval';/);
  for (const p of ['/', '/index.html', '/assets/main-Xy9.js', '/assets/vosk-Q1.wasm']) { const c = await csp(p); assert.match(c, /script-src 'self';/, p); assert.ok(!c.includes('eval'), p); }
  assert.equal((await fetch(base + '/assets/vosk-Q1.wasm', { method: 'HEAD' })).headers.get('content-type'), 'application/wasm');
});

test('a film is served as video/mp4 and in parts when a part is asked for (Safari plays no video otherwise); other files are whole', async () => {
  const whole = await fetch(base + '/teaser/film.mp4'); assert.equal(whole.status, 200); assert.equal(whole.headers.get('content-type'), 'video/mp4'); assert.equal(whole.headers.get('accept-ranges'), 'bytes'); assert.equal(await whole.text(), '0123456789');
  const part = await fetch(base + '/teaser/film.mp4', { headers: { range: 'bytes=2-5' } }); assert.equal(part.status, 206); assert.equal(part.headers.get('content-range'), 'bytes 2-5/10'); assert.equal(await part.text(), '2345');
  const tail = await fetch(base + '/teaser/film.mp4', { headers: { range: 'bytes=-3' } }); assert.equal(tail.status, 206); assert.equal(await tail.text(), '789');
  assert.equal((await fetch(base + '/teaser/film.mp4', { headers: { range: 'bytes=20-' } })).status, 416);
  const page = await fetch(base + '/index.html', { headers: { range: 'bytes=0-1' } }); assert.equal(page.status, 200); assert.equal(await page.text(), 'hello');
});
