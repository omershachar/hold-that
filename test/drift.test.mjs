// Dead Orbit: a player on the Drift who drops and comes back gets a body that plays.
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { createWorld, step, setPilotConnected, freezePart, drainEvents, bind, isActive, STEP } from '../src/sim/index.js';
import { createGameServer } from '../server/app.mjs';

const run = (w, seconds) => { const n = Math.round(seconds / STEP); for (let i = 0; i < n; i++) step(w); };
const drift = () => { const w = createWorld({ battle: 'survival', seats: [1], map: 'steel', seed: 5 }); bind(w); run(w, 1); return { w, p: w.pilots[0] }; };
// out of the pool and a pilot's body: fighting, or shot again by now and on the five seconds any pilot gets
const inPlay = s => !s.dormant && s.pilot != null && s.pos.length() > 1 && (isActive(s) || s.respawnAt != null);

test('rejoining after your body shattered brings you back out of a vent', () => {
  const { w, p } = drift(); const s = p.soldier;
  setPilotConnected(w, 0, false); freezePart(s, 'head', null); run(w, 2);
  assert.ok(s.dormant, 'shattered and back in the pool');
  setPilotConnected(w, 0, true); assert.equal(p.soldier.pilot, 0); run(w, 2);
  assert.ok(inPlay(p.soldier), `playing again at [${p.soldier.pos.toArray().map(v => v.toFixed(1))}]`);
  assert.ok(drainEvents(w).some(e => e.type === 'respawn' && e.pilot === 0), 'and the player hears it');
});

test('rejoining while your frozen body waits to shatter brings you back too', () => {
  const { w, p } = drift(); const s = p.soldier;
  setPilotConnected(w, 0, false); freezePart(s, 'head', null); run(w, 0.5); assert.ok(s.full && !s.dormant, 'frozen, not yet shattered');
  setPilotConnected(w, 0, true); run(w, 3);
  assert.ok(inPlay(p.soldier));
});

test('rejoining with only the arms frozen, also on its way to shatter, brings you back too', () => {
  const { w, p } = drift(); const s = p.soldier;
  setPilotConnected(w, 0, false); freezePart(s, 'arms', null); assert.ok(s.disabled && !s.full && s.shatterAt != null);
  setPilotConnected(w, 0, true); run(w, 3);
  assert.ok(inPlay(p.soldier));
});

test('rejoining after a dragging wave was called brings you back', () => {
  const { w, p } = drift();
  setPilotConnected(w, 0, false); w.sv.phase = 'wave'; w.sv.queue = 0; w.sv.waveStart = w.time - 151; run(w, 0.2); assert.ok(p.soldier.dormant, 'the call sleeps the bodies with no pilot');
  setPilotConnected(w, 0, true); run(w, 2);
  assert.ok(inPlay(p.soldier));
});

test('rejoining a body still in the fight changes nothing about it', () => {
  const { w, p } = drift(); const s = p.soldier;
  setPilotConnected(w, 0, false); const at = s.pos.clone(); assert.ok(isActive(s));
  setPilotConnected(w, 0, true); drainEvents(w);
  assert.equal(s.respawnAt, null); assert.ok(s.pos.distanceTo(at) < 1e-9); run(w, 2);
  assert.ok(!drainEvents(w).some(e => e.type === 'respawn'), 'no trip back to a vent');
});

test('a survivor who rejoins frozen stays frozen until a teammate or the wave thaws them', () => {
  const w = createWorld({ battle: 'survival', seats: [0], map: 'steel', seed: 5 }); bind(w); run(w, 1); const s = w.pilots[0].soldier;
  setPilotConnected(w, 0, false); freezePart(s, 'torso', null); run(w, 0.2);
  setPilotConnected(w, 0, true); assert.equal(s.respawnAt, null); run(w, 2);
  assert.ok(s.full, 'the rule for survivors is unchanged');
});

test('over real sockets: a Drift pilot drops, shatters, reconnects with the token and is back in', async () => {
  const app = createGameServer({ multiplayer: true, diagnostics: false }); const { port } = await app.listen(0, '127.0.0.1'); after(() => app.close());
  const connect = token => new Promise(res => {
    const ws = new WebSocket(`ws://127.0.0.1:${port}/ws${token ? '?token=' + token : ''}`), box = [], wait = [];
    const next = pred => { const i = box.findIndex(pred); if (i >= 0) return Promise.resolve(box.splice(i, 1)[0]); return new Promise(r => wait.push({ pred, r })); };
    ws.onmessage = e => { const m = JSON.parse(e.data), w = wait.find(x => x.pred(m)); if (w) { wait.splice(wait.indexOf(w), 1); w.r(m); } else box.push(m); };
    ws.onopen = () => res({ ws, next, send: m => ws.send(JSON.stringify(m)) });
  });
  const a = await connect(); const { token } = await a.next(m => m.t === 'welcome');
  a.send({ t: 'create', battle: 'survival' }); const { code } = await a.next(m => m.t === 'room');
  a.send({ t: 'side', side: 1 }); await a.next(m => m.t === 'room' && m.players[0].side === 1);
  const other = await connect(); other.send({ t: 'join', code }); await a.next(m => m.t === 'room' && m.players.length === 2); // someone stays, so the battle goes on without the Drift pilot
  a.send({ t: 'start' }); const { pilot } = await a.next(m => m.t === 'start');
  a.ws.close(); await new Promise(r => setTimeout(r, 100));
  const w = app.rooms.world(code), s = w.pilots[pilot].soldier; bind(w); freezePart(s, 'head', null);
  await new Promise(r => setTimeout(r, 1500)); assert.ok(s.dormant, 'shattered while away');
  const b = await connect(token); await b.next(m => m.t === 'welcome');
  b.send({ t: 'join', code }); assert.equal((await b.next(m => m.t === 'start')).pilot, pilot);
  await new Promise(r => setTimeout(r, 1500));
  const back = w.pilots[pilot].soldier, ok = inPlay(back); b.ws.close(); other.ws.close();
  assert.ok(ok, 'in play on the server');
});
