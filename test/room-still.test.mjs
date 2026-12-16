// Everyone but the players stopped in a room with friends: only its host may, everybody sees it and reads who did it, and nobody is left standing by a host who has gone. A real server, real sockets.
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { createGameServer } from '../server/app.mjs';
import { createWorld, setCommand, emptyCommand, step, standStill, STEP, V3 } from '../src/sim/index.js';
import { createMirror, applySnapshot, advanceMirror, encodeSnapshot, worldConfig } from '../src/net/protocol.js';
import { sleep, wsClient } from './helpers.mjs';

const app = createGameServer({ multiplayer: true, diagnostics: false });
const { port } = await app.listen(0, '127.0.0.1');
after(() => app.close());
const opened = async () => { const c = wsClient(port); await c.open; return c; };
const bots = w => w.soldiers.filter(s => s.pilot == null && !s.dormant).map(s => s.pos.toArray());

test('the host stops everyone, a friend cannot, both are told, and they go on when the host has gone', async () => {
  const a = await opened(); a.send({ t: 'hello', name: 'Ann' }); a.send({ t: 'create', battle: 'tdm' }); const r = await a.next(m => m.t === 'room'); assert.ok(r.can.includes('still'));
  const b = await opened(); b.send({ t: 'join', code: r.code }); await a.next(m => m.t === 'room' && m.players.length === 2);
  a.send({ t: 'still', on: true }); a.send({ t: 'start' }); await a.next(m => m.t === 'start'); await b.next(m => m.t === 'start'); const w = app.rooms.world(r.code);
  assert.ok(!w.still, 'not from the lobby'); await sleep(300);
  b.send({ t: 'still', on: true }); await sleep(100); assert.ok(!w.still, 'a friend is not the host'); a.send({ t: 'still', on: 'yes' }); await sleep(60); assert.ok(!w.still);
  a.send({ t: 'still', on: true });
  for (const c of [a, b]) { const s = await c.next(m => m.t === 'snap' && m.ev.some(e => e.type === 'log' && e.text === 'Ann stopped everyone')); assert.ok(s.still && s.ev.some(e => e.type === 'sbx' && e.op === 'still' && e.on)); }
  const at = bots(w); await sleep(300); assert.deepEqual(bots(w), at); assert.ok(w.stopT > 0.2);
  a.close(); await a.closed; await b.next(m => m.t === 'snap' && m.ev.some(e => e.type === 'log' && e.text === 'Everyone goes on')); assert.ok(!w.still); await sleep(500); assert.notDeepEqual(bots(w), at);
  b.send({ t: 'still', on: true }); await sleep(150); assert.ok(w.still, 'the next host may'); b.close();
});
test('a mirror of a stopped battle hangs still between snapshots, thrown things too, and its clock stands', () => {
  const w = createWorld({ battle: 'tdm', seats: [0], seed: 5, arms: 'mixed', grenades: true }), m = createMirror(worldConfig(w)), go = n => { for (let i = 0; i < n; i++) { setCommand(w, 0, emptyCommand()); step(w, STEP); } };
  let sec = 0; const sync = () => { sec += 0.05; applySnapshot(m, JSON.parse(JSON.stringify(encodeSnapshot(w))), sec); };
  go(300); const bot = w.soldiers.find(s => s.pilot == null && !s.dormant);
  w.blades.push({ id: w.bladeSeq++, owner: bot.id, army: bot.army.id, state: 'fly', t: w.time, pos: V3(0, 5, 0), vel: V3(9, 0, 0), dir: V3(1, 0, 0) }); w.grenades.push({ id: 900, owner: bot.id, t: w.time, pos: V3(0, -5, 0), vel: V3(0, 0, 6), fuse: 2 });
  sync(); assert.ok(!m.still); const left = () => m.timeLimit - m.time; standStill(w, true); go(1); sync(); for (let i = 0; i < 40; i++) advanceMirror(m, sec); const was = left();
  const look = () => JSON.stringify([m.soldiers.filter(s => s.pilot == null).map(s => s.pos.toArray()), m.blades.filter(b => b.hung).map(b => b.pos.toArray()), m.grenades.map(g => [...g.pos.toArray(), g.fuse])].flat(2).map(v => Math.round(v * 100))), seen = look(); assert.ok(m.blades.some(b => b.hung));
  for (let k = 0; k < 30; k++) { go(3); sync(); for (const d of [0.016, 0.033, 0.049]) advanceMirror(m, sec + d); assert.equal(look(), seen); } assert.ok(m.still); assert.ok(Math.abs(left() - was) < 0.01);
  standStill(w, false); go(3); sync(); assert.ok(!m.still && !m.blades.some(b => b.hung)); go(60); sync(); advanceMirror(m, sec); assert.notEqual(look(), seen); assert.ok(left() < was - 0.9);
});
