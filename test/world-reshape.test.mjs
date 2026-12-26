// A live room's world reshaped from outside its battle (sim/sandbox.js editWorld, a server plug-in's own call): the change rides the snapshot only when there is one, every page in the room and a newcomer
// copies it into its mirror, no player's command can make one, and a world nobody reshaped is sent and stepped exactly as before.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createGameServer } from '../server/app.mjs';
import { loadExtras, hashCode } from '../server/extras.mjs';
import { createWorld, step, drainEvents, stateHash, editWorld, emptyCommand, STEP } from '../src/sim/index.js';
import { encodeSnapshot, createMirror, applySnapshot, worldConfig } from '../src/net/protocol.js';
import { wsClient, sleep } from './helpers.mjs';

const boxes = w => w.stars.filter(s => s.part !== 'giant').map(s => [s.i, s.part || '', ...[s.c.x, s.c.y, s.c.z, s.h.x, s.h.y, s.h.z].map(v => Math.round(v * 100) / 100)]);
const idle = (w, n) => { for (let i = 0; i < n; i++) { step(w); drainEvents(w); } };
// a mirror of w as a page builds it, given w's snapshots from `from` on
const mirrorOf = (w, from = 0) => { const m = createMirror(worldConfig(w)); applySnapshot(m, { ...encodeSnapshot(w, from), ev: [] }, 0); return m; };

test('a world nobody reshaped has no edit log and sends no `ed`; a snapshot is the same JSON as before', () => {
  for (const map of ['steel', 'sphere', 'hull']) { const w = createWorld({ battle: 'tdm', map, seed: 5 }); idle(w, 30); const s = encodeSnapshot(w); assert.equal(s.ed, undefined); assert.equal(w.edLog, undefined); assert.equal(JSON.stringify(s), JSON.stringify(encodeSnapshot(w, 0))); }
});

test('the Steel Cube: a box op from outside takes its boxes out, the mirror copies them, and its stepping is otherwise untouched', () => {
  const w = createWorld({ battle: 'tdm', map: 'steel', seed: 7 }); idle(w, 10); const b = w.stars[3];
  const r = editWorld(w, { op: 'box', at: [b.c.x, b.c.y, b.c.z], r: 2 }); assert.equal(r.ok, true); assert.ok(r.rows >= 1); assert.equal(w.stars[3].part, 'gone');
  assert.ok(!w.events.some(e => e.type === 'sbx'), 'the op\'s own answer is not put to the room');
  assert.equal(editWorld(w, { op: 'box', add: [0, 0, 0, 2, 2, 2] }).ok, true, 'a box room takes one put in'); assert.equal(editWorld(w, { op: 'nope' }), null); assert.equal(editWorld(w, { op: 'set', id: 0, at: [0, 0, 0] }), null, 'only box, dig and fell');
  const m = mirrorOf(w); assert.deepEqual(boxes(m), boxes(w)); assert.equal(m.edIn, w.edLog.length); assert.ok(m.edits.length >= 1, 'the page is told to draw again');
  idle(w, 60); // (it steps on with the change)
});

test('the Sphere and the Hull: a box op takes stars and pieces out and puts none in', () => {
  for (const map of ['sphere', 'hull']) { const w = createWorld({ battle: 'tdm', map, seed: 7 }); const st = w.stars[10];
    assert.equal(editWorld(w, { op: 'box', at: [st.c.x, st.c.y, st.c.z], r: 1 }).ok, true); assert.equal(w.stars[10].part, 'gone');
    assert.equal(editWorld(w, { op: 'box', add: [0, 0, 0, 2, 2, 2] }).ok, false); assert.equal(editWorld(w, { op: 'dig', at: [0, 0, 0], r: 4, depth: 4 }).ok, false); assert.equal(editWorld(w, { op: 'fell', at: [0, 0, 0], dir: [1, 0] }).ok, false);
    const m = mirrorOf(w); assert.deepEqual(boxes(m), boxes(w)); idle(w, 30); }
  // a sandbox op in a glass-ball room still answers as before: no boxes there to take
  const s = createWorld({ battle: 'tdm', map: 'sphere', seed: 7, sandbox: true }); assert.ok(s.stars.every(b => b.part !== 'gone'));
});

test('the deepwood: a pit, a felled trunk and boxes taken out, copied into a mirror (the ground height too), and the trunk lands as a log there when its clock says', () => {
  const w = createWorld({ battle: 'tdm', map: 'deepwood', seed: 12345 }); const t = w.stars.find(b => b.part === 'trunk' && Math.abs(b.c.x) < 300 && Math.abs(b.c.z) < 300);
  const x = t.c.x + 30, z = t.c.z, before = w.groundAt(x, z);
  assert.equal(editWorld(w, { op: 'dig', at: [x, before, z], r: 10, depth: 8, steps: 3 }).ok, true); assert.ok(w.groundAt(x, z) < before);
  assert.equal(editWorld(w, { op: 'fell', at: [t.c.x, t.c.y, t.c.z], dir: [1, 0] }).ok, true);
  const m = mirrorOf(w); assert.deepEqual(boxes(m), boxes(w)); assert.equal(m.groundAt(x, z), w.groundAt(x, z)); assert.equal(m.felled.length, 1);
  idle(w, Math.ceil((w.felled[0].T + 0.5) / STEP)); assert.equal(w.stars[t.i].part, 'log');
  applySnapshot(m, { ...encodeSnapshot(w), ev: [] }, 0); assert.equal(m.stars[t.i].part, 'log'); assert.deepEqual(boxes(m), boxes(w));
  // a newcomer's mirror, built from nothing, has it all
  assert.deepEqual(boxes(mirrorOf(w)), boxes(w));
});

test('rows already copied are skipped, and a gap is not filled with guesses', () => {
  const w = createWorld({ battle: 'tdm', map: 'steel', seed: 7 }), m = mirrorOf(w);
  editWorld(w, { op: 'box', at: [w.stars[1].c.x, w.stars[1].c.y, w.stars[1].c.z], r: 1 }); const s1 = encodeSnapshot(w); w.edSent = w.edLog.length;
  editWorld(w, { op: 'box', at: [w.stars[2].c.x, w.stars[2].c.y, w.stars[2].c.z], r: 1 }); const s2 = encodeSnapshot(w); w.edSent = w.edLog.length;
  const late = createMirror(worldConfig(w)); applySnapshot(late, { ...s2, ev: [] }, 0); assert.equal(late.edIn || 0, 0, 'a gap: nothing copied'); assert.equal(late.stars[2].part, undefined);
  applySnapshot(m, { ...s1, ev: [] }, 0); applySnapshot(m, { ...s1, ev: [] }, 0); applySnapshot(m, { ...s2, ev: [] }, 0); assert.equal(m.edIn, w.edLog.length); assert.deepEqual(boxes(m), boxes(w));
});

test('with no edit, the deepwood, the Steel Cube and the Sphere step as they did: the same hash every tick as a twin world, over 960 ticks', () => {
  for (const [map, seed] of [['deepwood', 12345], ['steel', 7], ['sphere', 7]]) { const a = createWorld({ battle: 'tdm', map, seed }), b = createWorld({ battle: 'tdm', map, seed });
    for (let i = 0; i < 960; i++) { step(a); step(b); drainEvents(a); drainEvents(b); if (i % 60 === 0) { assert.equal(stateHash(a), stateHash(b)); assert.equal(encodeSnapshot(a).ed, undefined); } } assert.equal(stateHash(a), stateHash(b)); }
});

// a plug-in that reshapes the room of whoever unlocked when he asks (a message), as a module would from its own rules
const CODE = 'a-throwaway-test-code-' + Math.random().toString(36).slice(2);
function folder() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'reshape-test-')); fs.mkdirSync(path.join(dir, 'public'), { recursive: true }); fs.writeFileSync(path.join(dir, 'public', 'client.mjs'), 'export default 1;\n');
  fs.writeFileSync(path.join(dir, 'server.mjs'), `export function register(api) { api.message((who, m) => { if (m.edit && who.room) who.send({ op: 'done', r: api.sim.editWorld(who.room.world, m.edit) }); }); }\n`);
  return dir;
}

test('online: a plug-in\'s edit reaches every page in the room and a late joiner; a player cannot make one, by a command or by asking the plug-in without unlocking', async () => {
  const extras = await loadExtras({ dir: folder(), keyHash: await hashCode(CODE) }), app = createGameServer({ extras, multiplayer: true }), { port } = await app.listen(0, '127.0.0.1');
  const cs = [];
  try {
    const { token } = await (await fetch(`http://127.0.0.1:${port}/x/unlock`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ code: CODE }) })).json();
    const a = wsClient(port), b = wsClient(port); cs.push(a, b); await Promise.all([a.open, b.open]); await a.next(m => m.t === 'welcome'); await b.next(m => m.t === 'welcome');
    a.send({ t: 'hello', name: 'A' }); b.send({ t: 'hello', name: 'B' }); a.send({ t: 'x', op: 'auth', token }); assert.equal((await a.next(m => m.t === 'x' && m.op)).op, 'ok');
    a.send({ t: 'create', battle: 'versus', map: 'steel' }); const room = await a.next(m => m.t === 'room'); b.send({ t: 'join', code: room.code }); await b.next(m => m.t === 'room' && m.players.length === 2);
    a.send({ t: 'start' }); const sa = await a.next(m => m.t === 'start'), sb = await b.next(m => m.t === 'start');
    const ma = createMirror(sa.config), mb = createMirror(sb.config); applySnapshot(ma, { ...sa.snap, ev: [] }, 0); applySnapshot(mb, { ...sb.snap, ev: [] }, 0);
    const keep = (c, m) => { c.ws.addEventListener('message', e => { const s = JSON.parse(e.data); if (s.t === 'snap') { if (s.ed) c.eds = (c.eds || 0) + 1; applySnapshot(m, s, 0); } }); }; keep(a, ma); keep(b, mb);
    await sleep(300); assert.equal(a.eds || 0, 0, 'no edit: no `ed`'); assert.equal(b.eds || 0, 0);
    // B tries: a sandbox op in his command, and the plug-in's message without a token
    const target = ma.stars[5], c = emptyCommand(); c.sbx = [{ op: 'box', at: [target.c.x, target.c.y, target.c.z], r: 3 }]; b.send({ t: 'cmd', c }); b.send({ t: 'x', edit: { op: 'box', at: [target.c.x, target.c.y, target.c.z], r: 3 } });
    await sleep(300); assert.equal(b.eds || 0, 0); assert.equal(mb.stars[5].part, undefined, 'nothing taken out');
    // A's plug-in reshapes the room
    a.send({ t: 'x', edit: { op: 'box', at: [target.c.x, target.c.y, target.c.z], r: 3 } }); const done = await a.next(m => m.t === 'x' && m.op === 'done'); assert.equal(done.r.ok, true); assert.ok(done.r.rows >= 1);
    await sleep(300); assert.equal(ma.stars[5].part, 'gone'); assert.equal(mb.stars[5].part, 'gone'); assert.deepEqual(boxes(mb), boxes(ma)); assert.equal(a.eds, 1, 'sent once'); assert.equal(b.eds, 1);
    // a late joiner: watching the room, its start snapshot has every row
    const l = wsClient(port); cs.push(l); await l.open; await l.next(m => m.t === 'welcome'); l.send({ t: 'hello', name: 'L' }); l.send({ t: 'watch', code: room.code });
    const sl = await l.next(m => m.t === 'start'); assert.ok(sl.snap.ed && sl.snap.ed[0] === 0); const ml = createMirror(sl.config); applySnapshot(ml, { ...sl.snap, ev: [] }, 0); assert.equal(ml.stars[5].part, 'gone'); assert.deepEqual(boxes(ml), boxes(ma));
  } finally { for (const c of cs) c.close(); await app.close(); }
});
