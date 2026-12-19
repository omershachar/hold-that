// The extras hook (server/extras.mjs): off unless a folder loads; a code is checked slowly and only so often; what a module may do is only for connections that unlocked.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createGameServer } from '../server/app.mjs';
import { loadExtras, hashCode, checkCode } from '../server/extras.mjs';
import { createWorld, setExtra, step, STEP, freezePart } from '../src/sim/index.js';
import { encodeSnapshot, createMirror, applySnapshot } from '../src/net/protocol.js';
import { wsClient, sleep } from './helpers.mjs';

const CODE = 'a-throwaway-test-code-' + Math.random().toString(36).slice(2);
function folder() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'extras-test-')); fs.mkdirSync(path.join(dir, 'public', 'look'), { recursive: true });
  fs.mkdirSync(path.join(dir, 'public', 'pub')); fs.writeFileSync(path.join(dir, 'public', 'pub', 'icon.json'), '{"d":"M1 1"}'); fs.writeFileSync(path.join(dir, 'public', 'client.mjs'), 'export default 1;\n'); fs.writeFileSync(path.join(dir, 'public', 'look', 'abc.mjs'), 'export const build = () => null;\n');
  fs.writeFileSync(path.join(dir, 'server.mjs'), `export function register(api) {
    globalThis.__x = { ticks: 0, got: [], left: 0 }; api.entry({ section: 'dressing', id: 'xa', icon: '/x/pub/icon.json' }); api.entry({ section: 'elsewhere', id: 'xb', icon: '/x/pub/icon.json' }); api.entry({ section: 'dressing', id: 'bad id', icon: '/x/pub/../x.json' });
    api.tick(room => { globalThis.__x.ticks++; });
    api.message((who, m) => { globalThis.__x.got.push(m); who.send({ op: 'echo', n: m.n }); });
    api.left(() => { globalThis.__x.left++; });
    api.route((req, res, url, ctx) => { if (url.pathname === '/x/ping') { res.writeHead(200); res.end(ctx.authed ? 'yes' : 'no'); return true; } });
  }\n`);
  return dir;
}
const post = (port, code) => fetch(`http://127.0.0.1:${port}/x/unlock`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ code }) });
async function serverWith(dir, hash) { const extras = await loadExtras({ dir, keyHash: hash }); const app = createGameServer({ extras, multiplayer: true }); const a = await app.listen(0, '127.0.0.1'); return { app, port: a.port, extras }; }

test('the hash is slow, salted, and only the right code passes', async () => {
  const h = await hashCode(CODE), h2 = await hashCode(CODE); assert.notEqual(h, h2); assert.ok(h.startsWith('scrypt$')); assert.ok(!h.includes(CODE));
  assert.equal(await checkCode(CODE, h), true); assert.equal(await checkCode(CODE + 'x', h), false); assert.equal(await checkCode('', h), false); assert.equal(await checkCode(CODE, 'garbage'), false);
});

test('without a folder, or a hash, or a module that loads, extras are off and /x/ is a plain 404', async () => {
  assert.equal(await loadExtras({}), null); assert.equal(await loadExtras({ dir: folder() }), null); assert.equal(await loadExtras({ dir: os.tmpdir() + '/nope-' + Date.now(), keyHash: 'x' }), null);
  const app = createGameServer({ multiplayer: true }), a = await app.listen(0, '127.0.0.1');
  try { assert.equal((await (await fetch(`http://127.0.0.1:${a.port}/api/info`)).json()).extras, false); assert.equal((await fetch(`http://127.0.0.1:${a.port}/x/unlock`)).status, 404); assert.equal((await fetch(`http://127.0.0.1:${a.port}/x/client.mjs`)).status, 404); } finally { await app.close(); }
});

test('a wrong code is refused, five tries an address are all there are, the right code gets a token that opens the files', async () => {
  const dir = folder(), { app, port } = await serverWith(dir, await hashCode(CODE));
  try {
    assert.equal((await (await fetch(`http://127.0.0.1:${port}/api/info`)).json()).extras, true);
    for (let i = 0; i < 3; i++) assert.equal((await post(port, 'wrong' + i)).status, 401);
    const ok = await post(port, CODE); assert.equal(ok.status, 200); const { token, module } = await ok.json(); assert.match(token, /^[0-9a-f]{48}$/); assert.equal(module, `/x/client.mjs?t=${token}`);
    assert.equal((await post(port, 'wrong')).status, 401); // the fifth
    assert.equal((await post(port, CODE)).status, 429); // the sixth, even with the right code
    assert.equal((await fetch(`http://127.0.0.1:${port}/x/client.mjs`)).status, 404); assert.equal((await fetch(`http://127.0.0.1:${port}/x/client.mjs?t=nope`)).status, 404);
    assert.equal(await (await fetch(`http://127.0.0.1:${port}${module}`)).text(), 'export default 1;\n');
    assert.equal(await (await fetch(`http://127.0.0.1:${port}/x/../server.mjs?t=${token}`)).status, 404); assert.equal((await fetch(`http://127.0.0.1:${port}/x/%2e%2e/server.mjs?t=${token}`)).status, 404);
    const info = await (await fetch(`http://127.0.0.1:${port}/api/info`)).json(); assert.deepEqual(info.entries, [{ section: 'dressing', id: 'xa', icon: '/x/pub/icon.json' }]); // only a well formed entry of a known section
    assert.equal(await (await fetch(`http://127.0.0.1:${port}/x/pub/icon.json`)).text(), '{"d":"M1 1"}'); assert.equal((await fetch(`http://127.0.0.1:${port}/x/pub/nope.json`)).status, 404); assert.equal((await fetch(`http://127.0.0.1:${port}/x/pub/..%2Fclient.mjs`)).status, 404);
    assert.equal((await fetch(`http://127.0.0.1:${port}/x/look/abc.mjs`)).status, 200); assert.equal((await fetch(`http://127.0.0.1:${port}/x/look/zzz.mjs`)).status, 404); // a look is for anybody in the room
    assert.equal(await (await fetch(`http://127.0.0.1:${port}/x/ping?t=${token}`)).text(), 'yes'); assert.equal(await (await fetch(`http://127.0.0.1:${port}/x/ping`)).text(), 'no');
  } finally { await app.close(); }
});

test('only a connection that sent a good token reaches the module, and its tick and leave are called', async () => {
  const dir = folder(), { app, port } = await serverWith(dir, await hashCode(CODE));
  try {
    const { token } = await (await post(port, CODE)).json();
    const a = wsClient(port), b = wsClient(port); await Promise.all([a.open, b.open]); await a.next(m => m.t === 'welcome'); await b.next(m => m.t === 'welcome');
    b.send({ t: 'x', n: 1 }); b.send({ t: 'x', op: 'auth', token: 'f'.repeat(48) }); assert.equal((await b.next(m => m.t === 'x')).op, 'no'); b.send({ t: 'x', n: 2 });
    a.send({ t: 'x', n: 3 }); assert.equal(globalThis.__x.got.length, 0); a.send({ t: 'x', op: 'auth', token }); assert.equal((await a.next(m => m.t === 'x')).op, 'ok');
    a.send({ t: 'x', n: 4 }); assert.deepEqual(await a.next(m => m.t === 'x'), { t: 'x', op: 'echo', n: 4 }); assert.deepEqual(globalThis.__x.got.map(m => m.n), [4]);
    a.send({ t: 'hello', name: 'A' }); a.send({ t: 'create', battle: 'duel', public: false }); await a.next(m => m.t === 'room'); a.send({ t: 'start' }); await a.next(m => m.t === 'start'); await sleep(200);
    assert.ok(globalThis.__x.ticks > 3, 'ticked for a room with an extras connection in it'); const before = globalThis.__x.ticks; a.send({ t: 'leave' }); await a.next(m => m.t === 'left'); assert.equal(globalThis.__x.left, 1);
    await sleep(100); assert.equal(globalThis.__x.ticks, before); a.close(); b.close();
  } finally { await app.close(); }
});

test('extras on a soldier are off unless set, ride the snapshot only when set, and a hit takes from its pool first', () => {
  const w = createWorld({ battle: 'tdm', pilots: 1, seed: 3 }); assert.equal(encodeSnapshot(w).xs, undefined);
  assert.equal(setExtra(w, 0, { look: 'abc', scale: 2, hp: 3 }), true); const s = encodeSnapshot(w); assert.deepEqual(s.xs, [[0, 'abc', 2, 3]]);
  const m = createMirror({ battle: 'tdm', pilots: 1, seed: 3, ...{} }); assert.ok(m);
  assert.equal(setExtra(w, 0, { look: 'Bad Id!', scale: -1, hp: -4 }), true); assert.equal(w.soldiers[0].look, undefined); assert.equal(w.soldiers[0].scale, undefined); assert.equal(w.soldiers[0].hp, undefined);
  setExtra(w, 0, { hp: 2 }); const t = w.soldiers[0]; step(w); assert.equal(freezePart(t, 'torso', null), false); assert.equal(t.hp, 1); assert.equal(t.full, false); assert.equal(freezePart(t, 'torso', null), true); assert.equal(t.full, true); assert.equal(t.hp, undefined);
});
