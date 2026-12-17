// The ghost (src/sim/ghost.js): out of a frozen body, into any other, and a hand on a body from afar. All of it commands, so all of it replays
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createWorld, step, setCommand, emptyCommand, drainEvents, stateHash, freezePart, isActive, bind } from '../src/sim/index.js';
const send = (w, sbx, more = {}) => { setCommand(w, 0, { ...emptyCommand(), ...more, sbx: sbx || undefined }); step(w); return drainEvents(w).filter(e => e.type === 'sbx'); };
const start = (cfg = {}) => { const w = createWorld({ own: true, battle: 'tdm', pilots: 1, seed: 6, mind: 'new', map: 'steel', ...cfg }); for (let i = 0; i < 30; i++) send(w); return w; };
const ice = w => { bind(w); freezePart(w.pilots[0].soldier, 'torso', null); send(w); };

test('a player who still stands cannot leave his body, and one who is out can, once', () => {
  const w = start(); assert.equal(send(w, { op: 'ghost', into: null })[0].ok, false); ice(w); const me = w.pilots[0].soldier;
  const e = send(w, { op: 'ghost', into: null })[0]; assert.ok(e.ok); assert.equal(me.pilot, null); assert.ok(w.pilots[0].ghost); assert.equal(w.pilots[0].home, me.id); assert.equal(send(w, { op: 'ghost', into: null })[0].ok, false);
});
test('the body left behind is a bot\'s: it comes back and fights, and takes no key of the ghost\'s', () => {
  const w = start(); ice(w); const me = w.pilots[0].soldier; send(w, { op: 'ghost', into: null }); let n = 0; while (!isActive(me) && n++ < 60 * 30) send(w, null, { fire: true, move: [1, 1] });
  assert.ok(isActive(me), 'thawed'); for (let i = 0; i < 120; i++) send(w); assert.ok(me.ai.why, 'it thinks'); assert.ok(w.pilots[0].ghost, 'and the ghost is still out');
  assert.ok(send(w, { op: 'ghost', into: me.id })[0].ok); assert.equal(me.pilot, 0); assert.equal(w.pilots[0].home, undefined); assert.equal(w.pilots[0].ghost, undefined);
});
test('a ghost goes into an enemy, whose body then does what the keys say, and out of him again; nobody of his side follows that body', () => {
  const w = start(); ice(w); send(w, { op: 'ghost', into: null }); const foe = w.soldiers.find(s => s.army.side === 1 && isActive(s));
  assert.ok(send(w, { op: 'ghost', into: foe.id })[0].ok); assert.equal(foe.pilot, 0); assert.equal(w.pilots[0].soldier, foe); assert.equal(w.pilots[0].side, 0); assert.equal(w.armies[0].lead, null);
  send(w, null, { tuck: true }); assert.ok(foe.tucked); assert.ok(send(w, { op: 'ghost', into: null })[0].ok); assert.equal(foe.pilot, null);
});
test('a frozen body is thawed by the ghost that enters it, and one with a player in it is refused', () => {
  const w = start(); ice(w); send(w, { op: 'ghost', into: null }); const foe = w.soldiers.find(s => s.army.side === 1); bind(w); freezePart(foe, 'torso', null); assert.ok(!isActive(foe)); send(w, { op: 'ghost', into: foe.id }); assert.ok(isActive(foe));
  assert.equal(send(w, { op: 'ghost', into: foe.id })[0].ok, false); assert.equal(send(w, { op: 'ghost', into: 999 })[0].ok, false);
});
test('the hand carries a body where it points and lets it fly on when it lets go, also while everyone stands still', () => {
  for (const still of [false, true]) { const w = start(); ice(w); send(w, { op: 'ghost', into: null }); if (still) send(w, { op: 'still', on: true }); const foe = w.soldiers.find(s => s.army.side === 1 && isActive(s)), to = [0, 0, foe.pos.z * 0.5]; const far = foe.pos.distanceTo({ x: 0, y: 0, z: to[2] });
    for (let i = 0; i < 90; i++) send(w, { op: 'hand', id: foe.id, to }); assert.ok(foe.pos.distanceTo({ x: 0, y: 0, z: to[2] }) < Math.max(2, far * 0.2), `${still} ${foe.pos.toArray()}`);
    send(w, { op: 'set', id: foe.id, vel: [0, 20, 0] }); if (still) { const y = foe.pos.y; send(w); assert.ok(Math.abs(foe.pos.y - y) < 1e-6, 'it hangs'); send(w, { op: 'still', on: false }); } const y = foe.pos.y; for (let i = 0; i < 6; i++) send(w); assert.ok(foe.pos.y > y + 1, `${still} thrown`); }
});
test('a drill goes on round a ghost, and a battle with one replays to the same hash', () => {
  const go = () => { const w = start({ battle: 0, seed: 8 }); ice(w); send(w, { op: 'ghost', into: null }); for (let i = 0; i < 200; i++) send(w, i > 40 && i < 90 ? { op: 'hand', id: 50, to: [0, 5, 0] } : i === 100 ? { op: 'ghost', into: 50 } : i === 150 ? { op: 'ghost', into: null } : null); return stateHash(w); };
  assert.equal(go(), go());
});
test('a room on a server refuses all of it', () => { const w = createWorld({ battle: 'tdm', pilots: 1, seed: 6 }); assert.equal(w.own, undefined); setCommand(w, 0, { ...emptyCommand(), sbx: { op: 'ghost', into: null } }); step(w); assert.ok(drainEvents(w).some(e => e.type === 'deny')); assert.ok(!w.pilots[0].ghost); });
test('the ghost flies where he looks, far faster with the fast key, and not out of sight of the room', async () => {
  const { makeGhost, leave, fly, pick, take, handAt, letGo, turnTime, TIMES, FLY, MIND } = await import('../src/client/ghost.js'), look = { r: [1, 0, 0], u: [0, 1, 0], f: [0, 0, -1] }, go = fast => { const G = leave(makeGhost(), [0, 0, 0], [0, 1, 0], true); for (let i = 0; i < 60; i++) fly(G, look, [0, 0, 1], fast, 1 / 60, [60, 60, 60]); return G; };
  assert.ok(go(false).p[2] < -8 && go(true).p[2] < go(false).p[2] * 3); const far = go(true); for (let i = 0; i < 600; i++) fly(far, look, [0, 0, 1], true, 1 / 60, [60, 60, 60]); assert.ok(far.p[2] >= -60 - FLY.out);
  const G = go(false), bodies = [{ id: 7, at: [0.5, 0, G.p[2] - 40] }, { id: 8, at: [12, 0, G.p[2] - 40] }]; G.p[0] = G.p[1] = 0; const b = pick(G.p, look.f, bodies); assert.equal(b.id, 7); assert.equal(pick(G.p, [0, 0, 1], bodies), null);
  take(G, b); assert.equal(G.hold.dist, MIND.come, 'one far off is drawn in'); handAt(G, look.f, 1 / 60); for (let i = 1; i < 20; i++) handAt(G, [Math.sin(i * 0.03), 0, -Math.cos(i * 0.03)], 1 / 60); const v = letGo(G); assert.ok(v[0] > 10 && Math.hypot(...v) <= MIND.most + 1e-9, `${v}`); assert.equal(G.hold, null);
  assert.equal(turnTime(G, 0), 0); assert.equal(turnTime(G, 0), 1); assert.equal(turnTime(G, -1), TIMES[2]); assert.equal(turnTime(G, 1), 1); for (let i = 0; i < 9; i++) turnTime(G, 1); assert.equal(turnTime(G, 1), TIMES.at(-1));
});
