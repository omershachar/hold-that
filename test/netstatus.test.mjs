// The host's status page shows each player's network: what his page reports (netstat) and what the server measures of his commands.
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { createGameServer } from '../server/app.mjs';

const TOKEN = 'net-status-test-token-0123456789';
const sleep = ms => new Promise(r => setTimeout(r, ms));

test('over real sockets: a page\'s netstat and the commands the server saw arrive show on /api/status for both players of a duel', async () => {
  const app = createGameServer({ multiplayer: true, diagnostics: false, statusToken: TOKEN }); const { port } = await app.listen(0, '127.0.0.1'); after(() => app.close());
  const connect = () => new Promise(res => {
    const ws = new WebSocket(`ws://127.0.0.1:${port}/ws`), box = [], wait = [];
    const next = pred => { const i = box.findIndex(pred); if (i >= 0) return Promise.resolve(box.splice(i, 1)[0]); return new Promise(r => wait.push({ pred, r })); };
    ws.onmessage = e => { const m = JSON.parse(e.data); if (m.t === 'snap') return; const w = wait.find(x => x.pred(m)); if (w) { wait.splice(wait.indexOf(w), 1); w.r(m); } else box.push(m); };
    ws.onopen = () => res({ ws, next, send: m => ws.send(JSON.stringify(m)) });
  });
  const a = await connect(), b = await connect();
  a.send({ t: 'hello', name: 'Ann' }); b.send({ t: 'hello', name: 'Bob' });
  a.send({ t: 'create', battle: 'duel' }); const { code } = await a.next(m => m.t === 'room');
  b.send({ t: 'join', code }); await a.next(m => m.t === 'room' && m.players.length === 2);
  a.send({ t: 'start' }); await Promise.all([a.next(m => m.t === 'start'), b.next(m => m.t === 'start')]);
  // a at about 30 commands a second, b at about 10, for a little over two windows
  const ta = setInterval(() => a.send({ t: 'cmd', c: {} }), 33), tb = setInterval(() => b.send({ t: 'cmd', c: {} }), 100);
  a.send({ t: 'netstat', rtt: 42.4, jit: 3, gap: 51, gapMax: 9e9, corr: 0.2, corrMax: -5, fps: 'fast', hz: 30 });
  await sleep(4500); clearInterval(ta); clearInterval(tb);
  const s = await (await fetch(`http://127.0.0.1:${port}/api/status`, { headers: { authorization: 'Bearer ' + TOKEN } })).json();
  a.ws.close(); b.ws.close();
  const r = s.rooms.find(x => x.code === code), ann = r.players.find(p => p.name === 'Ann'), bob = r.players.find(p => p.name === 'Bob');
  assert.deepEqual(ann.stat, { rtt: 42.4, jit: 3, gap: 51, gapMax: 60000, corr: 0.2, corrMax: 0, hz: 30 }, 'the report, clamped, with the field that was no number left out');
  assert.equal(bob.stat, null, 'Bob sent no report');
  assert.ok(ann.cmdsPerSec > 20 && ann.cmdsPerSec < 40, `Ann's commands arriving: ${ann.cmdsPerSec}/s`);
  assert.ok(bob.cmdsPerSec > 6 && bob.cmdsPerSec < 14, `Bob's: ${bob.cmdsPerSec}/s`);
  assert.ok(bob.cmdGapMaxMs >= 90 && ann.cmdGapMaxMs > 0, 'and the worst gap between two of them');
  assert.ok(ann.statAge >= 0 && typeof ann.lateSteps === 'number');
});
