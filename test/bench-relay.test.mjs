// The workbench's relay: an order reaches the page only when it is one the relay understands, and files stay in its folder.
import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRelay, checkCommand } from '../tools/bench-relay.mjs';

const items = { situations: ['duel-swing', 'clash'], screens: ['title'] };

// a relay on a port of its own, and a page connected to it: next() is the next order the page is sent
async function bench(t) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'bench-')), relay = createRelay({ items, dir, wait: 1500 });
  const server = http.createServer((req, res) => { relay.handle(req, res).then(done => { if (!done) { res.writeHead(404); res.end(); } }); });
  await new Promise(r => server.listen(0, '127.0.0.1', r)); const base = `http://127.0.0.1:${server.address().port}`, stop = new AbortController();
  t.after(() => { stop.abort(); relay.close(); server.closeAllConnections(); server.close(); fs.rmSync(dir, { recursive: true, force: true }); });
  const stream = (await fetch(base + '/bench/events?id=page', { signal: stop.signal })).body.pipeThrough(new TextDecoderStream()).getReader(); let buf = '';
  const next = async () => { for (;;) { const i = buf.indexOf('\n\n'); if (i >= 0) { const line = buf.slice(0, i); buf = buf.slice(i + 2); if (line.startsWith('data: ')) return JSON.parse(line.slice(6)); continue; } const { value, done } = await stream.read(); if (done) throw new Error('closed'); buf += value; } };
  const post = async (p, body, headers = {}) => { const r = await fetch(base + '/bench/' + p, { method: 'POST', headers: { 'content-type': 'application/json', ...headers }, body: JSON.stringify(body) }); return { code: r.status, ...(await r.json()) }; };
  const id = (await next()).id;
  return { dir, base, next, post, id };
}

test('a load is passed on for a situation that exists, with its parameters as the link has them, and refused for one that does not', async t => {
  const b = await bench(t);
  const ok = await b.post('cmd', { cmd: 'load', id: 'duel-swing', params: { style: 'fast', level: '2' } });
  assert.equal(ok.code, 200); assert.equal(ok.pages, 1); assert.deepEqual(await b.next(), { t: 'load', hash: 'situation=duel-swing&style=fast&level=2' });
  assert.equal((await b.post('cmd', { cmd: 'load', id: 'title' })).order.hash, 'screen=title'); await b.next();
  const no = await b.post('cmd', { cmd: 'load', id: '../../etc' }); assert.equal(no.code, 400); assert.match(no.error, /no situation or screen/);
  assert.equal((await b.post('cmd', { cmd: 'load', id: 'clash', params: { onload: 'x' } })).code, 400);
  assert.equal((await b.post('cmd', { cmd: 'load', id: 'clash', params: { style: 'a b<script>' } })).code, 400);
  assert.equal((await b.post('cmd', { cmd: 'say', text: 'x' }, { origin: 'http://elsewhere.example' })).code, 403, 'another site cannot drive the page');
});

test('a note, a view and a speed reach the page; status says what the page last told of itself', async t => {
  const b = await bench(t);
  await b.post('cmd', { cmd: 'say', text: '  Try a strong swing off a rope.  ' }); assert.deepEqual(await b.next(), { t: 'say', text: 'Try a strong swing off a rope.' });
  await b.post('cmd', { cmd: 'view', mode: 'follow', who: '1' }); assert.deepEqual(await b.next(), { t: 'view', mode: 'follow', who: 1 });
  await b.post('cmd', { cmd: 'speed', speed: '0.25' }); assert.deepEqual(await b.next(), { t: 'speed', speed: 0.25 });
  assert.equal((await b.post('cmd', { cmd: 'speed', speed: 3 })).code, 400); assert.equal((await b.post('cmd', { cmd: 'say', text: '' })).code, 400); assert.equal((await b.post('cmd', { cmd: 'rm' })).code, 400);
  await b.post('tele', { id: b.id, info: { situation: 'duel-swing', size: '1920x1080', device: 'keyboard', fps: 144, recording: 0 }, tele: { tick: 7 } });
  const s = await (await fetch(b.base + '/bench/status')).json();
  assert.equal(s.pages.length, 1); assert.equal(s.pages[0].situation, 'duel-swing'); assert.equal(s.pages[0].fps, 144); assert.equal(s.pages[0].id, b.id);
});

test('a recording and a picture are written inside the relay\'s folder under names it makes itself, and "record stop" is told the file', async t => {
  const b = await bench(t), rec = { kind: 'battleroom-bench', v: 1, situation: '../../oops', steps: [], hashes: [] };
  const asked = b.post('cmd', { cmd: 'record', what: 'stop' }); assert.deepEqual(await b.next(), { t: 'record', what: 'stop' });
  const saved = await b.post('recording', { id: b.id, rec }), stopped = await asked;
  assert.equal(saved.code, 200); assert.equal(path.dirname(saved.file), b.dir); assert.match(path.basename(saved.file), /^\d{8}-\d{6}-oops\.json$/); assert.deepEqual(stopped.files, [saved.file]);
  assert.equal((await b.post('recording', { id: b.id, rec: { kind: 'other' } })).code, 400); assert.equal((await b.post('recording', { id: 'stranger', rec })).code, 410);
  const pic = await b.post('shot', { id: b.id, situation: 'clash', jpeg: 'data:image/jpeg;base64,' + Buffer.from('not really a picture').toString('base64') });
  assert.equal(path.dirname(pic.file), b.dir); assert.match(pic.file, /-clash\.jpg$/); assert.equal((await b.post('shot', { id: b.id, jpeg: 'data:text/html;base64,AAAA' })).code, 400);
  assert.deepEqual(fs.readdirSync(b.dir).length, 2);
});

test('an order is checked by itself, with no relay running: a record start passes, a view that is not one is named', () => {
  assert.deepEqual(checkCommand({ cmd: 'record', what: 'start' }, items), { order: { t: 'record', what: 'start' } });
  assert.match(checkCommand({ cmd: 'view', mode: 'up' }, items).error, /view is one of/);
});
