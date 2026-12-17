// The message rate limit and what the client sends with fire held: a real server for the one, and the
// browser's NetClient on a stubbed socket and clock for the other.
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { createGameServer } from '../server/app.mjs';
import { NetClient } from '../src/client/net.js';
import { createMirror, worldConfig } from '../src/net/protocol.js';
import { createWorld, emptyCommand } from '../src/sim/index.js';
import { sleep } from './helpers.mjs';

const app = createGameServer({ multiplayer: true, diagnostics: false });
const { port } = await app.listen(0, '127.0.0.1');
after(() => app.close());

function client() {
  const ws = new WebSocket(`ws://127.0.0.1:${port}/ws`), got = [];
  ws.onmessage = e => got.push(JSON.parse(e.data));
  return { ws, got, open: new Promise(r => { ws.onopen = r; }), ping: t0 => ws.send(JSON.stringify({ t: 'ping', t0 })), pongs: () => got.filter(m => m.t === 'pong') };
}

// the answers are in: some came, and no more did for a while
async function settled(a) { let n = -1, quiet = 0; for (let i = 0; i < 200 && quiet < 5; i++) { await sleep(60); const k = a.pongs().length; quiet = k > 0 && k === n ? quiet + 1 : 0; n = k; } }

test('going over the rate drops the excess and leaves no debt behind', async () => {
  const a = client(); await a.open;
  const t0 = performance.now(); for (let i = 0; i < 1500; i++) a.ping(i);
  await settled(a); const answered = a.pongs().length, most = 240 + 120 * (performance.now() - t0) / 1000; // (the burst, and what the rate gives back in the time it really took: a busy machine takes longer)
  assert.ok(answered >= 240 && answered <= most && answered < 1500, `the burst is answered and the excess is not: ${answered} of 1500, at most ${most.toFixed(0)}`);
  await sleep(100); a.ping(-7); for (let i = 0; i < 100 && !a.pongs().some(m => m.t0 === -7); i++) await sleep(50);
  assert.ok(a.pongs().some(m => m.t0 === -7), 'the next message after the flood gets through');
  a.ws.close();
});

test('a steady rate above the limit keeps getting through at the limit', async () => {
  const a = client(); await a.open;
  for (let i = 0; i < 500; i++) a.ping(i); // the burst is spent
  await settled(a); const start = a.pongs().length; // every answer to the burst is in
  for (let i = 0; i < 40; i++) { for (let k = 0; k < 6; k++) a.ping(i); await sleep(25); } // about 240 a second, twice the limit
  await sleep(100);
  const during = a.pongs().length - start;
  assert.ok(during > 40, `about half should pass, not none: ${during} of 240`);
  a.ws.close();
});

// frames at a given rate for some seconds, on a stubbed clock: what actually goes down the socket
function run(hz, seconds, makeCmd) {
  const realNow = performance.now, sent = []; let t = 1000;
  performance.now = () => t;
  try {
    const net = new NetClient({}); net.ws = { readyState: 1, send: s => sent.push(JSON.parse(s)) };
    net.world = createMirror(worldConfig(createWorld({ battle: 'versus', pilots: 1, map: 'steel' })));
    for (let i = 0; i < hz * seconds; i++) { t += 1000 / hz; const before = sent.length; net.frame(makeCmd(i)); makeCmd.onFrame?.(i, sent.length > before); }
  } finally { performance.now = realNow; }
  return sent.filter(m => m.t === 'cmd');
}
const cmd = over => Object.assign(emptyCommand(), over);

test('fire held on a 240 Hz display goes at 30 Hz', () => {
  const n = run(240, 3, () => cmd({ fire: true })).length;
  assert.ok(n <= 95, `${n} commands in 3 s`); assert.ok(n >= 80, `and it does keep sending: ${n}`);
});

test('the press of fire still goes at once, and so does the next press', () => {
  const at = new Set(), make = i => cmd({ fire: i === 3 || i === 7 || i === 8 }); // 240 Hz: a press, a release, a press, held a frame
  make.onFrame = (i, went) => { if (went) at.add(i); };
  run(240, 0.2, make);
  assert.ok(at.has(3), 'the first press'); assert.ok(at.has(7), 'the second press'); assert.ok(!at.has(8), 'not the frame it stays held');
});

test('a fire press after a paused stretch counts as a new press', () => {
  const at = new Set(), make = i => i >= 10 && i < 20 ? null : cmd({ fire: i < 5 || i === 21 });
  make.onFrame = (i, went) => { if (went) at.add(i); };
  run(240, 0.2, make);
  assert.ok(at.has(21));
});

test('every other edge action still goes at once', () => {
  for (const edge of [{ push: { dir: [0, 0, 1], power: 1 } }, { order: { which: 0, kind: 'hold', star: -1 } }, { takeover: true }, { slash: true }, { throw: true }, { swap: true }]) {
    const at = new Set(), make = i => cmd(i === 3 ? edge : {});
    make.onFrame = (i, went) => { if (went) at.add(i); };
    run(240, 0.1, make);
    assert.ok(at.has(3), Object.keys(edge)[0]);
  }
});

test('a cut, throw or swap still goes at once while fire is held', () => {
  for (const edge of [{ slash: true }, { throw: true }, { swap: true }]) {
    const at = new Set(), make = i => cmd({ fire: true, ...(i === 21 ? edge : {}) });
    make.onFrame = (i, went) => { if (went) at.add(i); };
    run(240, 0.2, make);
    assert.ok(at.has(21), Object.keys(edge)[0]);
  }
});
