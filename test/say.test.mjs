// The dead talk: in a room on a server a player out of the fight, or a watcher, may say a line, and everyone there sees it in the messages; the living may not.
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { createGameServer } from '../server/app.mjs';
import { SAY } from '../src/net/protocol.js';

const sleep = ms => new Promise(r => setTimeout(r, ms));

test('over real sockets: a frozen player\'s line reaches both players and a watcher, cut to its length; the living, a line too soon and an empty one reach nobody', async () => {
  const app = createGameServer({ multiplayer: true, diagnostics: false }); const { port } = await app.listen(0, '127.0.0.1'); after(() => app.close());
  const connect = () => new Promise(res => {
    const ws = new WebSocket(`ws://127.0.0.1:${port}/ws`), box = [], said = [], wait = [];
    const next = pred => { const i = box.findIndex(pred); if (i >= 0) return Promise.resolve(box.splice(i, 1)[0]); return new Promise(r => wait.push({ pred, r })); };
    ws.onmessage = e => { const m = JSON.parse(e.data); if (m.t === 'snap') { for (const ev of m.ev || []) if (ev.say) said.push(ev.text); return; } const w = wait.find(x => x.pred(m)); if (w) { wait.splice(wait.indexOf(w), 1); w.r(m); } else box.push(m); };
    ws.onopen = () => res({ ws, next, said, send: m => ws.send(JSON.stringify(m)) });
  });
  const a = await connect(), b = await connect(), v = await connect();
  a.send({ t: 'hello', name: 'Ann' }); b.send({ t: 'hello', name: 'Bob' }); v.send({ t: 'hello', name: 'Vic' });
  a.send({ t: 'create', battle: 'duel' }); const { code } = await a.next(m => m.t === 'room');
  b.send({ t: 'join', code }); await a.next(m => m.t === 'room' && m.players.length === 2);
  a.send({ t: 'start' }); await Promise.all([a.next(m => m.t === 'start'), b.next(m => m.t === 'start')]);
  v.send({ t: 'watch', code }); await v.next(m => m.t === 'start');
  const r = app.rooms.room(code), ann = r.players.find(p => p.name === 'Ann');
  b.send({ t: 'say', text: 'I am alive' }); await sleep(300);
  r.world.pilots[ann.pilot].soldier.full = true; // Ann is out of the fight
  a.send({ t: 'say', text: 'boo ' + 'x'.repeat(300) }); a.send({ t: 'say', text: 'too soon' }); await sleep(300);
  v.send({ t: 'say', text: '   ' }); await sleep(100); v.send({ t: 'say', text: 'nice one' }); await sleep(300);
  for (const c of [a, b, v]) c.ws.close();
  for (const c of [a, b, v]) {
    assert.equal(c.said.length, 2, c.said.join(' | '));
    assert.equal(c.said[0], 'Ann (out): boo ' + 'x'.repeat(SAY.max - 4));
    assert.equal(c.said[1], 'Vic (watching): nice one');
  }
});
