// The extras hook (server/extras.mjs): off unless a folder loads; a code is checked slowly and only so often; what a module may do is only for connections that unlocked.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createGameServer } from '../server/app.mjs';
import { loadExtras, hashCode, checkCode, limitKey } from '../server/extras.mjs';
import { tick as roomTick } from '../server/room.mjs';
import { moduleOk, cachedToken, startExtras, pageApi } from '../src/client/extras.js';
import { looksBegin, registerLook, placeLook } from '../src/client/looks.js';
import * as THREE from 'three';
import { createWorld, setExtra, step, STEP, freezePart, bind, setCommand, emptyCommand, drainEvents, stateHash, R } from '../src/sim/index.js';
import { castShot, drawnQ, hitR, rayHits } from '../src/sim/combat.js';
import { rayEnv, raySphere } from '../src/sim/physics.js';
import { encodeSnapshot, createMirror, applySnapshot, worldConfig } from '../src/net/protocol.js';
import { wsClient, sleep } from './helpers.mjs';

const CODE = 'a-throwaway-test-code-' + Math.random().toString(36).slice(2);
function folder() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'extras-test-')); fs.mkdirSync(path.join(dir, 'public', 'look'), { recursive: true });
  fs.mkdirSync(path.join(dir, 'public', 'pub')); fs.writeFileSync(path.join(dir, 'public', 'pub', 'icon.json'), '{"d":"M1 1"}'); fs.writeFileSync(path.join(dir, 'public', 'client.mjs'), 'export default 1;\n'); fs.writeFileSync(path.join(dir, 'public', 'look', 'abc.mjs'), 'export const build = () => null;\n');
  fs.writeFileSync(path.join(dir, 'server.mjs'), `export function register(api) {
    globalThis.__x = { ticks: 0, got: [], left: 0 }; api.entry({ section: 'dressing', id: 'xa', icon: '/x/pub/icon.json' }); api.entry({ section: 'elsewhere', id: 'xb', icon: '/x/pub/icon.json' }); api.entry({ section: 'dressing', id: 'bad id', icon: '/x/pub/../x.json' });
    api.tick(room => { globalThis.__x.ticks++; });
    api.message((who, m) => { globalThis.__x.got.push(m); who.send({ op: 'echo', n: m.n, t: 99 }); });
    api.left(() => { globalThis.__x.left++; });
    api.route((req, res, url, ctx) => { if (url.pathname === '/x/ping') { res.writeHead(200); res.end(ctx.authed ? 'yes' : 'no'); return true; } });
  }\n`);
  return dir;
}
const post = (port, code, ip = '') => fetch(`http://127.0.0.1:${port}/x/unlock`, { method: 'POST', headers: { 'content-type': 'application/json', ...(ip ? { 'x-forwarded-for': ip } : {}) }, body: typeof code === 'string' ? JSON.stringify({ code }) : code === undefined ? 'junk' : JSON.stringify(code) });
async function serverWith(dir, hash, opts = {}) { const extras = await loadExtras({ dir, keyHash: hash, ...opts }); const app = createGameServer({ extras, multiplayer: true }); const a = await app.listen(0, '127.0.0.1'); return { app, port: a.port, extras }; }

test('the hash is slow, salted, and only the right code passes', async () => {
  const h = await hashCode(CODE), h2 = await hashCode(CODE); assert.notEqual(h, h2); assert.ok(h.startsWith('scrypt$')); assert.ok(!h.includes(CODE));
  assert.equal(await checkCode(CODE, h), true); assert.equal(await checkCode(CODE + 'x', h), false); assert.equal(await checkCode('', h), false); assert.equal(await checkCode(CODE, 'garbage'), false);
});

test('without a folder, or a hash, or a module that loads, extras are off and /x/ is a plain 404', async () => {
  assert.equal(await loadExtras({}), null); assert.equal(await loadExtras({ dir: folder() }), null); assert.equal(await loadExtras({ dir: os.tmpdir() + '/nope-' + Date.now(), keyHash: 'x' }), null);
  const app = createGameServer({ multiplayer: true }), a = await app.listen(0, '127.0.0.1');
  try { assert.equal((await (await fetch(`http://127.0.0.1:${a.port}/api/info`)).json()).extras, false); assert.equal((await fetch(`http://127.0.0.1:${a.port}/x/unlock`)).status, 404); assert.equal((await fetch(`http://127.0.0.1:${a.port}/x/client.mjs`)).status, 404); } finally { await app.close(); }
});

test('a wrong code is refused, the right code gets a token that opens the files, and a right code is never counted', async () => {
  const dir = folder(), { app, port } = await serverWith(dir, await hashCode(CODE));
  try {
    assert.equal((await (await fetch(`http://127.0.0.1:${port}/api/info`)).json()).extras, true);
    for (let i = 0; i < 3; i++) assert.equal((await post(port, 'wrong' + i)).status, 401);
    for (let i = 0; i < 6; i++) assert.equal((await post(port, CODE)).status, 200); // six right ones, and the limiter has not noticed
    for (let i = 0; i < 3; i++) assert.equal((await post(port, undefined)).status, 400); // junk bodies are not counted either
    const ok = await post(port, CODE); assert.equal(ok.status, 200); const { token, module } = await ok.json(); assert.match(token, /^[0-9a-f]{48}$/); assert.equal(module, `/x/client.mjs?t=${token}`);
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
    // (a field of the module's own called `t` does not replace the message's type)
    a.send({ t: 'x', n: 4 }); assert.deepEqual(await a.next(m => m.t === 'x'), { op: 'echo', n: 4, t: 'x' }); assert.deepEqual(globalThis.__x.got.map(m => m.n), [4]);
    a.send({ t: 'hello', name: 'A' }); a.send({ t: 'create', battle: 'duel', public: false }); await a.next(m => m.t === 'room'); a.send({ t: 'start' }); await a.next(m => m.t === 'start'); await sleep(200);
    assert.ok(globalThis.__x.ticks > 3, 'ticked for a room with an extras connection in it'); a.send({ t: 'leave' }); await a.next(m => m.t === 'left'); assert.equal(globalThis.__x.left, 1); const before = globalThis.__x.ticks; // read after the leave: a tick may land while the leave is on its way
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

test('five wrong codes lock an address to one try every so often, and the right code still gets in then; another address is not touched', async () => {
  const { app, port } = await serverWith(folder(), await hashCode(CODE), { slowMs: 1500 }); // wide enough that a loaded machine (CI's Docker build beside other tests) still makes the next try "at once"
  try {
    for (let i = 0; i < 5; i++) assert.equal((await post(port, 'wrong' + i, '10.0.0.1')).status, 401);
    assert.equal((await post(port, 'wrong', '10.0.0.1')).status, 401); // the first locked try is let through
    assert.equal((await post(port, CODE, '10.0.0.1')).status, 429); // the next, at once, waits
    assert.equal((await post(port, CODE, '10.0.0.2')).status, 200); // somebody else is not locked out by it
    await sleep(1600); assert.equal((await post(port, CODE, '10.0.0.1')).status, 200); // and after the wait the right code is in
  } finally { await app.close(); }
});

test('an IPv6 address is limited by its /64, and at most two hashes run at once', async () => {
  assert.equal(limitKey('2001:db8:1:2:aaaa:bbbb:cccc:dddd'), limitKey('2001:db8:1:2::9')); assert.notEqual(limitKey('2001:db8:1:3::1'), limitKey('2001:db8:1:2::1')); assert.equal(limitKey('10.1.2.3'), '10.1.2.3'); assert.equal(limitKey('::1'), '0:0:0:0::/64');
  const { app, port } = await serverWith(folder(), await hashCode(CODE, { N: 65536 }));
  try { const rs = await Promise.all(Array.from({ length: 10 }, (_, i) => post(port, 'wrong' + i, `10.9.0.${i}`))); const c = rs.map(r => r.status);
    assert.ok(c.includes(429), 'a flood past two hashes at once is answered 429 at once: ' + c); assert.ok(c.includes(401), 'and those that ran were wrong codes: ' + c); assert.ok(c.every(x => x === 429 || x === 401)); } finally { await app.close(); }
});

test('a token runs out, and is for the address that got it', async () => {
  let t = 1_000_000; const { app, port } = await serverWith(folder(), await hashCode(CODE), { now: () => t, tokenMs: 60_000 });
  try {
    const { token } = await (await post(port, CODE, '10.0.0.5')).json(), at = ip => fetch(`http://127.0.0.1:${port}/x/client.mjs?t=${token}`, { headers: { 'x-forwarded-for': ip } }).then(r => r.status);
    assert.equal(await at('10.0.0.5'), 200); assert.equal(await at('10.0.0.6'), 404); // another address with the same token: nothing
    t += 61_000; assert.equal(await at('10.0.0.5'), 404);
  } finally { await app.close(); }
});

test('a connection that unlocked stops being one when its token runs out', async () => {
  let t = 1_000_000; const dir = folder(), { app, port } = await serverWith(dir, await hashCode(CODE), { now: () => t, tokenMs: 60_000 });
  try {
    const { token } = await (await post(port, CODE)).json(), a = wsClient(port); await a.open; await a.next(m => m.t === 'welcome');
    a.send({ t: 'x', op: 'auth', token }); await a.next(m => m.t === 'x' && m.op === 'ok'); const n = globalThis.__x.got.length; a.send({ t: 'x', n: 1 }); await a.next(m => m.t === 'x' && m.op === 'echo'); assert.equal(globalThis.__x.got.length, n + 1);
    t += 61_000; a.send({ t: 'x', n: 2 }); await sleep(100); assert.equal(globalThis.__x.got.length, n + 1, 'the message of an expired connection never reaches the module'); a.close();
  } finally { await app.close(); }
});

test('a module that never finishes register, or throws in it, is left out and the server boots', async () => {
  const hang = fs.mkdtempSync(path.join(os.tmpdir(), 'extras-hang-')); fs.writeFileSync(path.join(hang, 'server.mjs'), 'export function register() { return new Promise(() => { }); }\n');
  const boom = fs.mkdtempSync(path.join(os.tmpdir(), 'extras-boom-')); fs.writeFileSync(path.join(boom, 'server.mjs'), 'export function register() { throw new Error("no"); }\n');
  const t0 = Date.now(), lines = []; assert.equal(await loadExtras({ dir: hang, keyHash: 'x', registerMs: 200, log: l => lines.push(l) }), null); assert.ok(Date.now() - t0 < 2000); assert.match(lines.join(), /register took more than 200 ms/);
  assert.equal(await loadExtras({ dir: boom, keyHash: 'x' }), null);
});

test('a hook that throws never reaches the game, and a tick hook that keeps throwing or dragging is switched off', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'extras-hooks-')); fs.writeFileSync(path.join(dir, 'server.mjs'), `export function register(api) {
    globalThis.__h = { bad: 0, slow: 0, good: 0, msg: 0 };
    api.tick(() => { globalThis.__h.bad++; throw new Error('x'); }); api.tick(() => { globalThis.__h.slow++; const t = performance.now(); while (performance.now() - t < 8); }); api.tick(() => { globalThis.__h.good++; });
    api.message(() => { globalThis.__h.msg++; throw new Error('y'); }); api.left(() => { throw new Error('z'); }); api.route(() => { throw new Error('w'); });
  }\n`);
  const lines = [], ex = await loadExtras({ dir, keyHash: 'x', log: l => lines.push(l) }), client = { id: 'a', xok: true, xexp: Date.now() + 1e6, room: null }, room = { players: [{ client }], world: {}, code: 'AAAA', state: 'live' }, io = { send() { }, broadcast() { } };
  for (let i = 0; i < 12; i++) ex.tick(room, io);
  assert.equal(globalThis.__h.bad, 3); assert.equal(globalThis.__h.slow, 5); assert.equal(globalThis.__h.good, 12); assert.match(lines.join('\n'), /failed repeatedly: off/); assert.match(lines.join('\n'), /took too long/);
  ex.message(client, { op: 'z' }, io); ex.left(client, room, io); assert.equal(globalThis.__h.msg, 1);
  assert.equal(ex.http({ method: 'GET', headers: {} }, { writeHead() { }, end() { } }, new URL('http://x/x/zzz'), '1.1.1.1'), true); // a throwing route is a 404, not a crash
});

test('a room that sat empty with its clock slowed does not read the wait as time to make up, and the slow ends with the one who set it', () => {
  const w = createWorld({ battle: 'duel', pilots: 0, seed: 5 }), io = { S: { steps: 0 }, send() { }, log() { }, X: { live: () => true, tick() { } } };
  const r = { world: w, players: [{ client: {}, pilot: null }], pending: [], watchers: new Set(), ticks: 0, t0: 0, state: 'live', scale: 0.5, lastNow: 0, emptySince: 1 };
  roomTick(io, r, 100_000); assert.equal(r.lastNow, 100_000); // (nobody here: no steps)
  r.emptySince = null; roomTick(io, r, 100_016); assert.ok(r.t0 > 99_000, 'its clock was not pushed ahead by the empty wait: ' + r.t0); assert.ok(r.ticks >= 0);
  assert.ok((100_016 - r.t0) / 1000 / STEP < 600, 'no minute of catch-up is waiting to run');
  io.X.live = () => false; roomTick(io, r, 100_040); assert.equal(r.scale, null);
});

test('files under /x/pub are only its icons, and nothing leaves the folder by a link', async () => {
  const dir = folder(); fs.writeFileSync(path.join(dir, 'public', 'pub', 'run.mjs'), 'x'); fs.writeFileSync(path.join(dir, 'secret.json'), '{"secret":1}'); fs.symlinkSync(path.join(dir, 'secret.json'), path.join(dir, 'public', 'pub', 'link.json')); fs.symlinkSync(path.join(dir, 'server.mjs'), path.join(dir, 'public', 'look', 'out.mjs'));
  const { app, port } = await serverWith(dir, await hashCode(CODE));
  try { const g = p => fetch(`http://127.0.0.1:${port}${p}`).then(r => r.status);
    assert.equal(await g('/x/pub/icon.json'), 200); assert.equal(await g('/x/pub/run.mjs'), 404); assert.equal(await g('/x/pub/link.json'), 404); assert.equal(await g('/x/look/out.mjs'), 404); assert.equal(await g('/x/look/abc.mjs'), 200);
  } finally { await app.close(); }
});

test('the page imports a module only from the one same-origin address shape, and reuses a token that still has time', () => {
  const ok = '/x/client.mjs?t=' + 'a1'.repeat(24); assert.equal(moduleOk(ok), true);
  for (const bad of ['https://evil.example/x/client.mjs?t=' + 'a1'.repeat(24), '//evil.example/x/client.mjs?t=' + 'a1'.repeat(24), '/x/client.mjs?t=short', '/x/other.mjs?t=' + 'a1'.repeat(24), '/x/client.mjs?t=' + 'A1'.repeat(24), undefined, 5]) assert.equal(moduleOk(bad), false, String(bad));
  const store = v => ({ getItem: () => v }); assert.ok(cachedToken(store(JSON.stringify({ token: 'x', module: ok, exp: 10_000_000 })), 1_000)); assert.equal(cachedToken(store(JSON.stringify({ token: 'x', module: ok, exp: 1_030_000 })), 1_000_000), null); // under a minute left: a new one
  assert.equal(cachedToken(store(JSON.stringify({ token: 'x', module: 'https://evil/x', exp: 1e12 })), 0), null); assert.equal(cachedToken(store('nonsense'), 0), null);
});

test('a snapshot\'s extras rows are checked by the page before they touch a soldier', () => {
  const w = createWorld({ battle: 'tdm', pilots: 1, seed: 3 }), m = createMirror(worldConfig(w));
  const snap = encodeSnapshot(w); snap.xs = [[0, 'abc', 99, 5], [1, 'BAD ID', -3, 1.5], ['x', 'abc', 1, 1], [9999, 'abc', 1, 1], 'junk', [2, 'ok2', 0.01, 1e9]];
  applySnapshot(m, snap, 0);
  assert.deepEqual([m.soldiers[0].look, m.soldiers[0].scale, m.soldiers[0].hp], ['abc', 12, 5]); assert.deepEqual([m.soldiers[1].look, m.soldiers[1].scale, m.soldiers[1].hp], [undefined, undefined, undefined]);
  assert.deepEqual([m.soldiers[2].look, m.soldiers[2].scale, m.soldiers[2].hp], ['ok2', 0.1, undefined]); applySnapshot(m, { ...snap, xs: 'nonsense' }, 0); assert.equal(m.soldiers[0].look, undefined);
});

test('a look whose model fails to build, or whose update throws, is dropped and the soldier is drawn as he was', () => {
  const sc = { added: 0, add() { this.added++; }, remove() { this.added--; } }, s = { id: 7, look: 'bad1', scale: 1 }, pos = new THREE.Vector3(), q = new THREE.Quaternion();
  registerLook('bad1', () => { throw new Error('build'); }); looksBegin(sc); assert.equal(placeLook(s, pos, q), false); assert.equal(placeLook(s, pos, q), false, 'and it is not tried again');
  registerLook('bad2', T => { const o = new T.Group(); o.userData.update = () => { throw new Error('update'); }; return o; }); s.look = 'bad2'; looksBegin(sc); assert.equal(placeLook(s, pos, q), false); assert.equal(sc.added, 0, 'what was added is taken away'); assert.equal(placeLook(s, pos, q), false);
  registerLook('fine', T => new T.Group()); s.look = 'fine'; looksBegin(sc); assert.equal(placeLook(s, pos, q), true);
});

// a target alone in the middle of the steel cube, turned square to the room; shot(x, y) is a shot along +z from 10 m in front of the point (x, y) of the room round him
function lone(o = {}) {
  const w = createWorld({ battle: 'duel', seats: [0], map: 'steel', ...o }); bind(w); const s = w.soldiers.find(m => m.army.side === 1);
  for (const m of w.soldiers) if (m !== s) m.pos.set(40 + m.id * 3, 50, 0);
  s.pos.set(0, 30, 0); s.vel.set(0, 0, 0); s.q.identity(); if (s.tq) s.tq.identity(); s.smallT = -1; s.crouched = false;
  const shot = (x, y) => castShot(null, new THREE.Vector3(x, 30 + y, -10), new THREE.Vector3(0, 0, 1)); return { w, s, shot };
}
const TALL = { a: [0, -0.6, 0], b: [0, 1.7, 0], r: 0.45 };

test('an optional capsule hit shape takes the place of the ball for a shot: a hit above the ball, a miss beside the capsule, a graze on its edge, sized and turned with the soldier', () => {
  const { w, s, shot } = lone(); const near = (a, b) => Math.abs(a - b) < 1e-6;
  assert.equal(shot(0, 1.5).hit, null, 'with no shape a shot over the ball misses'); assert.equal(shot(0.9, 0).hit, s, 'and one through its side hits');
  assert.equal(setExtra(w, s.id, { shape: TALL }), true);
  const top = shot(0, 1.5); assert.equal(top.hit, s, 'the capsule reaches above the ball'); assert.ok(near(top.t, 10 - 0.45), `it lands on the capsule's face: ${top.t}`);
  assert.equal(shot(0.9, 0).hit, null, 'beside the capsule but inside the ball is a miss');
  assert.equal(shot(0.449, 0).hit, s, 'just inside its edge grazes it'); assert.equal(shot(0.451, 0).hit, null, 'just outside misses');
  assert.equal(shot(0, 1.7 + 0.449).hit, s, 'the round top end counts'); assert.equal(shot(0, 1.7 + 0.451).hit, null);
  setExtra(w, s.id, { scale: 2 }); assert.equal(shot(0.89, 0).hit, s, 'twice the size, twice as wide'); assert.equal(shot(0.91, 0).hit, null); assert.ok(near(shot(0, 0).t, 10 - 0.9), 'and its face is twice as far out');
  setExtra(w, s.id, { scale: 1 }); s.q.setFromAxisAngle(new THREE.Vector3(0, 0, 1), Math.PI / 2);
  const head = new THREE.Vector3(0, 1.5, 0).applyQuaternion(drawnQ(s, new THREE.Quaternion()));
  assert.equal(shot(head.x, head.y).hit, s, 'turned on his side, his head is where it went'); assert.equal(shot(0, 1.5).hit, null, 'and not above him any more');
  const inside = castShot(null, new THREE.Vector3(head.x, 30 + head.y, 0), new THREE.Vector3(0, 0, 1)); assert.equal(inside.hit, s, 'a muzzle inside the capsule hits'); assert.ok(inside.t > 0);
  assert.equal(setExtra(w, s.id, { shape: null }), true); assert.equal(s.shape, undefined); assert.equal(shot(0.9, 0).hit, s, 'taken off, the ball is back');
});

test('a hit shape is checked, kept on the server only, and rides no snapshot', () => {
  const w = createWorld({ battle: 'tdm', pilots: 1, seed: 3 });
  for (const bad of [{ a: [0, 0], b: [0, 1, 0], r: 1 }, { a: [0, 0, 0], b: [0, 1, 0], r: 0 }, { a: [0, 0, 0], b: [0, 9, 0], r: 1 }, { a: [0, NaN, 0], b: [0, 1, 0], r: 1 }, 'tall', 7]) { setExtra(w, 0, { shape: bad }); assert.equal(w.soldiers[0].shape, undefined, JSON.stringify(bad)); }
  const shape = { a: [0, -0.6, 0], b: [0, 1.7, 0], r: 0.45 }; setExtra(w, 0, { shape }); shape.a[0] = 3; assert.deepEqual(w.soldiers[0].shape, TALL, 'a copy, not the caller\'s object');
  assert.equal(encodeSnapshot(w).xs, undefined, 'no snapshot field for it');
});

test('with no shape a shot, a beam and a thrown blade meet a soldier exactly where the ball says, and a shape set and taken off changes nothing', () => {
  const w = createWorld({ battle: 'tdm', pilots: 0, seed: 7 }); for (let i = 0; i < 120; i++) step(w); bind(w);
  let seed = 1; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (let i = 0; i < 400; i++) {
    const s0 = w.soldiers[i % w.soldiers.length], o = s0.pos.clone().add(new THREE.Vector3(rnd() * 16 - 8, rnd() * 16 - 8, rnd() * 16 - 8)), d = s0.pos.clone().add(new THREE.Vector3(rnd() * 3 - 1.5, rnd() * 3 - 1.5, rnd() * 3 - 1.5)).sub(o).normalize();
    let t = rayEnv(o, d), hit = null; // the rule as it was: the ball, and from inside it where the shot passes his middle nearest
    for (const s of w.soldiers) { if (s.dormant) continue; const r = hitR(w, s), c = s.pos.clone().sub(o), ts = c.lengthSq() < r * r ? Math.max(1e-3, c.dot(d)) : raySphere(o, d, s.pos, r); if (ts > 0 && ts < t) { t = ts; hit = s; } }
    const c = castShot(null, o, d); assert.equal(c.hit, hit); assert.equal(c.t, t);
    for (const s of w.soldiers) assert.equal(rayHits(o, d, s), raySphere(o, d, s.pos, hitR(w, s)));
  }
  const a = createWorld({ battle: 'tdm', pilots: 0, seed: 7 }), b = createWorld({ battle: 'tdm', pilots: 0, seed: 7 }); setExtra(b, 2, { shape: TALL }); setExtra(b, 2, { shape: null });
  for (let i = 0; i < 600; i++) { step(a); step(b); } assert.equal(stateHash(b), stateHash(a));
});

test('a thrown blade is tested against the capsule too: one that flies over the ball and through the capsule bites', () => {
  const throwAt = shape => {
    const { w, s } = lone(); const a = w.pilots[0].soldier; a.pos.set(14, 30, 0); a.vel.set(0, 0, 0); s.ai.think = 99; if (shape) setExtra(w, s.id, { shape });
    const c = emptyCommand(); Object.assign(c, { aim: [-1, 0, 0], q: [0, Math.SQRT1_2, 0, Math.SQRT1_2], throw: true }); setCommand(w, a.id, c); step(w); drainEvents(w);
    const bl = w.blades[0]; assert.ok(bl, 'a blade is in the air'); const d = bl.vel.clone().normalize(), up = new THREE.Vector3(0, 1, 0).applyQuaternion(drawnQ(s, new THREE.Quaternion()));
    assert.ok(Math.abs(up.dot(d)) < 1e-6, 'he stands square to its flight');
    // put him 8 m down its flight with its line 1.5 m above his middle, along his own up, and still
    s.pos.copy(bl.pos).addScaledVector(d, 8).addScaledVector(up, -1.5); s.vel.set(0, 0, 0);
    let hit = null; for (let i = 0; i < 90 && !hit; i++) { setCommand(w, a.id, emptyCommand()); step(w); hit = drainEvents(w).find(e => e.type === 'bladehit') || null; } return { hit, s };
  };
  assert.equal(throwAt(null).hit, null, 'with no shape it passes over the ball');
  const { hit, s } = throwAt(TALL); assert.ok(hit && hit.id === s.id, 'with the capsule it bites'); assert.equal(hit.part, 'head');
});

test('a page module may queue sandbox ops into its own battle and open a staged scene, and online both do nothing', async () => {
  const got = [], played = [], had = 'location' in globalThis; let online = false;
  globalThis.location ??= { protocol: 'file:' }; // (not http: startExtras keeps what main.js hands it and asks no server)
  try { await startExtras({ net: () => online ? { send() { } } : null, ops: (...l) => got.push(...l), play: id => { played.push(id); return id === 'deepwood-hunt'; } }); } finally { if (!had) delete globalThis.location; }
  const api = pageApi(); assert.equal(typeof api.ops, 'function'); assert.equal(typeof api.play, 'function');
  assert.equal(api.ops({ op: 'still', on: true }, null, 'x', { op: 'set', giant: 0, stop: true }), true); assert.deepEqual(got, [{ op: 'still', on: true }, { op: 'set', giant: 0, stop: true }], 'only objects, as they came: the sim sanitizes them');
  api.ops(...Array.from({ length: 100 }, () => ({ op: 'still', on: false }))); assert.equal(got.length, 2 + 64, 'at most 64 a call');
  assert.equal(api.play('deepwood-hunt'), true); assert.equal(api.play('nowhere'), false); assert.equal(api.play(7), false); assert.deepEqual(played, ['deepwood-hunt', 'nowhere']);
  online = true; got.length = 0; played.length = 0;
  assert.equal(api.ops({ op: 'still', on: true }), false); assert.equal(api.play('deepwood-hunt'), false); assert.deepEqual(got, []); assert.deepEqual(played, [], 'online: dropped');
});

test('play(id, { seat: true }) asks the page for the player\'s seat in the staged scene; left out, or anything but true, it asks as before', async () => {
  const asked = [], had = 'location' in globalThis; globalThis.location ??= { protocol: 'file:' };
  try { await startExtras({ net: () => null, ops: () => { }, play: (id, o) => { asked.push([id, o]); return true; } }); } finally { if (!had) delete globalThis.location; }
  const api = pageApi(); assert.equal(api.play('deepwood-hunt', { seat: true }), true); api.play('deepwood-hunt'); api.play('deepwood-hunt', { seat: 1 });
  assert.deepEqual(asked, [['deepwood-hunt', { seat: true }], ['deepwood-hunt', undefined], ['deepwood-hunt', undefined]]);
});
