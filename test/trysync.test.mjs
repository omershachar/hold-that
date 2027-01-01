// Two test rooms over real sockets, each with a folder of its own, kept the same (tools/try-sync.mjs)
import { test, after } from 'node:test'; import assert from 'node:assert/strict'; import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path';
import { serve } from '../tools/try.mjs'; import { peerSays } from '../tools/try-sync.mjs'; import { sleep } from './helpers.mjs';

const tmp = () => { const d = fs.mkdtempSync(path.join(os.tmpdir(), 'sync-')); after(() => fs.rmSync(d, { recursive: true, force: true, maxRetries: 5, retryDelay: 50 })); return d; };
const until = async (f, what) => { for (let i = 0; i < 150; i++) { if (await f()) return; await sleep(40); } assert.fail('never: ' + what); };
// (as Tailscale's own front does it: the login comes in a header, from this machine)
const real = fetch, login = { 'tailscale-user-login': 'omer@x' }; globalThis.fetch = (u, o = {}) => real(u, { ...o, headers: { ...login, ...(o.headers || {}) } }); after(() => { globalThis.fetch = real; });
const post = async (port, at, body, who) => { const r = await fetch(`http://127.0.0.1:${port}${at}`, { method: 'POST', headers: { 'content-type': 'application/json', ...(who ? { 'tailscale-user-login': who } : {}) }, body: JSON.stringify(body) }); assert.equal(r.status, 200, at); return r.json(); };
const board = async port => (await (await fetch(`http://127.0.0.1:${port}/api/board?a=5`)).json()).notes.map(n => n.text).sort(), files = dir => fs.readdirSync(dir).filter(f => /^\d+\.json$/.test(f)).map(f => JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8')));

test('what is written in either test room is in both; one that was off catches up when it is back, and nothing comes twice', async () => {
  const A = tmp(), B = tmp(), dist = tmp(); fs.writeFileSync(path.join(dist, 'index.html'), 'x'); fs.writeFileSync(path.join(dist, 'build.json'), '{"id":"b1"}');
  const up = (dir, port, peer) => serve({ port, host: '127.0.0.1', dir, dist, peer, every: 40 });
  // the ports are fixed once each has had one, as two machines' are
  let a = await up(A, 0, ''); const pa = a.port; await a.app.close(); let b = await up(B, 0, `http://127.0.0.1:${pa}`); const pb = b.port, own = `http://127.0.0.1:${pa}`;
  await post(pb, '/api/board', { op: 'add', text: 'while A was off', area: 'todo', by: 'Hillel' }); const pic = 'data:image/jpeg;base64,' + Buffer.from('a picture').toString('base64');
  await post(pb, '/try/report', { verdict: 'bad', case: 'mg', build: 'b1', words: 'from B', picture: pic }, 'hillel@x');
  a = await up(A, pa, `http://127.0.0.1:${pb}`); await until(async () => (await board(pa)).length === 1 && files(A).length === 1, 'A caught up');
  assert.equal(files(A)[0].by, 'hillel'); assert.equal(fs.readFileSync(path.join(A, '1.jpg'), 'latin1'), 'a picture');
  await until(async () => (await peerSays(own)).ok, 'both hold the same'); assert.match((await peerSays(own)).text, /1 notes and 1 verdicts, there 1 and 1/);
  // B off; both sides written to; B back
  await b.app.close(); await post(pa, '/api/board', { op: 'add', text: 'while B was off', area: 'todo', by: 'Omer' }); await post(pa, '/try/report', { verdict: 'good', case: 'mg', build: 'b1' }); await post(pa, '/try/why', { n: 1, wrong: ['slow'], words: 'more' }); assert.equal((await peerSays(own)).ok, false);
  b = await up(B, pb, `http://127.0.0.1:${pa}`); await until(async () => (await board(pb)).length === 2 && files(B).length === 2, 'B caught up'); await until(async () => (await peerSays(own)).ok, 'both the same again');
  assert.deepEqual(files(B).map(r => [r.by, r.verdict, r.words]).sort(), [['hillel', 'bad', 'from B more'], ['omer', 'good', '']]); assert.deepEqual((await (await fetch(`http://127.0.0.1:${pb}/try/state`)).json()).verdicts, { mg: 'good' }, 'his own mark is on the tile there too');
  await sleep(300); assert.equal(files(A).length, 2); assert.equal(files(B).length, 2); await a.app.close(); await b.app.close();
});

test('nobody whom Tailscale does not know reads what a test room holds', async () => {
  const dist = tmp(); fs.writeFileSync(path.join(dist, 'index.html'), 'x'); const s = await serve({ port: 0, host: '127.0.0.1', dir: tmp(), dist }); assert.equal((await real(`http://127.0.0.1:${s.port}/try/sync`)).status, 403); assert.equal((await fetch(`http://127.0.0.1:${s.port}/try/sync`)).status, 200); await s.app.close();
});
