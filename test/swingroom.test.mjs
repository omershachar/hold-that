// A room with the experimental swing: the host asks for it when the room is made, and nothing else turns it on. A real server, real sockets.
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { createGameServer } from '../server/app.mjs';
import { wsClient } from './helpers.mjs';

const app = createGameServer({ multiplayer: true, diagnostics: false, maxRoomsPerIp: 1000 });
const { port } = await app.listen(0, '127.0.0.1');
after(() => app.close());

async function room(extra) {
  const a = wsClient(port); await a.open; await a.next(m => m.t === 'welcome');
  a.send({ t: 'create', battle: 'duel', ...extra }); const made = await a.next(m => m.t === 'room');
  a.send({ t: 'start' }); const started = await a.next(m => m.t === 'start'); a.ws.close();
  return { made, started };
}

test('a room made with the swing asked for starts a battle that has it', async () => {
  const { made, started } = await room({ swing: true });
  assert.equal(made.config.swing, true); assert.equal(started.config.swing, true);
});

test('a room made without it, or with anything but true, starts a battle that cuts at once', async () => {
  for (const extra of [{}, { swing: 1 }, { swing: 'yes' }]) { const { made, started } = await room(extra); assert.equal(made.config.swing, false); assert.ok(!started.config.swing); }
});

test('a room made with endless ropes starts a battle that has them, and anything else is plain on or off', async () => {
  const endless = await room({ lines: 'endless' }); assert.equal(endless.made.config.lines, 'endless'); assert.equal(endless.started.config.lines, 'endless');
  for (const [extra, want] of [[{}, true], [{ lines: false }, false], [{ lines: 'forever' }, true]]) { const { made, started } = await room(extra); assert.equal(made.config.lines, want); assert.equal(started.config.lines, want); }
});

test('a room made with botRespawn starts a battle whose frozen bots stay out that long, and a bad value is dropped', async () => {
  const good = await room({ battle: 'tdm', botRespawn: 15 }); assert.equal(good.made.config.botRespawn, 15); assert.equal(good.started.config.botRespawn, 15);
  for (const bad of [0, 121, '15', null]) { const { made, started } = await room({ battle: 'tdm', botRespawn: bad }); assert.equal(made.config.botRespawn, null); assert.ok(!('botRespawn' in started.config)); }
});

test('a room made with grenades for everyone starts a battle that has them, and anything but true is no', async () => {
  const on = await room({ battle: 'tdm', grenades: true }); assert.equal(on.made.config.grenades, true); assert.equal(on.started.config.grenades, true);
  for (const bad of [1, 'yes', null]) { const { made, started } = await room({ battle: 'tdm', grenades: bad }); assert.equal(made.config.grenades, false); assert.ok(!('grenades' in started.config)); }
});
