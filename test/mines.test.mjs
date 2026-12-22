// Mines (mine.js): laid on the surface a suit touches, set off by its layer's signal from afar once armed, or by anyone's shot, cut or burst; a battle's `mines` setting, off unless chosen.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createWorld, step, setCommand, emptyCommand, drainEvents, stateHash, sanitizeCommand, bind, MINE, R, EYE, STEP, V3 } from '../src/sim/index.js';
import { createMirror, applySnapshot, encodeSnapshot, worldConfig } from '../src/net/protocol.js';

// a steel room with mines: pilot 0 (`a`) standing on his gate wall at +z, pilot 1 (`b`, the other side) floating in the middle, everyone else asleep far away
function room(o = {}) {
  const w = createWorld({ battle: 'tdm', seats: [0, 1], map: 'steel', seed: 3, mines: true, ...o }); bind(w); for (const army of w.armies) army.inert = true;
  const a = w.pilots[0].soldier, b = w.pilots[1].soldier;
  for (const s of w.soldiers) { s.vel.set(0, 0, 0); s.shieldT = -9; if (s !== a && s !== b) { s.dormant = true; s.pos.set(500, 500, 500); } }
  b.pos.set(0, 0, 0); b.grab = false; b.contact = null;
  return { w, a, b };
}
const cmd = (w, pilot, extra = {}) => setCommand(w, pilot, { ...emptyCommand(), trim: false, ...extra });
const tick = (w, a = {}, b = {}) => { cmd(w, 0, a); cmd(w, 1, b); step(w); return drainEvents(w); };
const aimAt = (s, p) => { const e = s.pos.clone().addScaledVector(s.up, EYE); return p.clone().sub(e).normalize().toArray(); };
const lay = w => { const ev = tick(w, { lay: true, grab: true }); assert.ok(ev.find(e => e.type === 'mineLaid'), 'laid'); return w.mines[w.mines.length - 1]; };
const wait = (w, sec) => { for (let i = 0; i < Math.round(sec / STEP); i++) tick(w, { grab: true }); };

test('a battle with mines issues every soldier two, and a battle without them issues none and its command fields do nothing', () => {
  assert.equal(room().a.mines, MINE.carry);
  const plain = () => { const w = createWorld({ battle: 'tdm', seats: [0], map: 'steel', seed: 3 }); return w; };
  const x = plain(), y = plain(); assert.equal(x.pilots[0].soldier.mines, 0);
  for (let i = 0; i < 90; i++) { setCommand(x, 0, { lay: true, detonate: true }); setCommand(y, 0, {}); step(x); step(y); }
  assert.equal(x.mines.length, 0); assert.equal(stateHash(x), stateHash(y));
  assert.ok(!drainEvents(x).some(e => e.type === 'deny'));
});

test('the command carries lay and detonate as booleans, whatever was sent', () => {
  const c = sanitizeCommand({ lay: 'yes', detonate: 1 }); assert.equal(c.lay, true); assert.equal(c.detonate, true);
  assert.equal(sanitizeCommand({}).lay, false); assert.equal(sanitizeCommand(null).detonate, false);
});

test('a mine laid on the gate wall sticks to the wall, at the point nearest the suit, and he carries one fewer', () => {
  const { w, a } = room(); assert.ok(a.contact);
  const m = lay(w);
  assert.equal(a.mines, MINE.carry - 1); assert.equal(m.owner, a.id); assert.equal(m.star, -1);
  assert.ok(Math.abs(m.pos.z - (60 - MINE.size)) < 1e-6, `on the wall: ${m.pos.z}`); assert.deepEqual(m.n.toArray(), [0, 0, -1]);
});

test('a mine laid against a star sticks to that star', () => {
  const { w, a } = room(), st = w.stars.find(s => s.h.x > 1);
  a.pos.set(st.max.x + R - 0.02, st.c.y, st.c.z); a.vel.set(0, 0, 0); a.contact = null; tick(w, { grab: true });
  assert.equal(a.contact && a.contact.star, st, 'touching the star');
  const m = lay(w); assert.equal(m.star, st.i); assert.ok(Math.abs(m.pos.x - (st.max.x + MINE.size)) < 1e-6);
});

test('a mine is not laid in open space: there is nothing to press it onto', () => {
  const { w, b } = room(); w.stars = []; w.cover = [];
  const ev = tick(w, {}, { lay: true });
  assert.equal(w.mines.length, 0); assert.equal(b.mines, MINE.carry);
  assert.ok(ev.find(e => e.type === 'deny' && e.pilot === 1 && /touch a surface/.test(e.why)));
});

test('the signal does nothing until the mine is armed, and sets it off once it is', () => {
  const { w } = room(); const m = lay(w);
  let ev = tick(w, { detonate: true, grab: true }); assert.equal(w.mines.length, 1); assert.ok(ev.find(e => e.type === 'deny' && e.why === 'Not armed yet'));
  wait(w, MINE.arm);
  ev = tick(w, { detonate: true, grab: true }); assert.equal(w.mines.length, 0);
  assert.ok(ev.find(e => e.type === 'mineGone' && e.m === m.id && e.how === 'signal'));
});

test('the signal from across the room locks whole an enemy beside the mine, and the mine is gone', () => {
  const { w, a, b } = room(); const m = lay(w);
  a.pos.set(0, 0, -40); a.contact = null; a.grab = false; wait(w, MINE.arm);
  b.pos.copy(m.pos).addScaledVector(m.n, 1.2); b.vel.set(0, 0, 0);
  const ev = tick(w, { detonate: true });
  assert.ok(b.full, 'locked whole'); assert.ok(!a.full && !a.fr.torso, 'the layer, far off, is not touched');
  const burst = ev.find(e => e.type === 'burst'); assert.equal(burst.mine, m.id); assert.equal(burst.by, a.id); assert.deepEqual(burst.hit, [b.id]);
  assert.equal(w.mines.length, 0);
});

test('an enemy\'s shot sets off a mine at once, armed or not, and its burst freezes the one who laid it', () => {
  const { w, a, b } = room(); const m = lay(w); a.pos.x += 2.5;
  b.pos.copy(m.pos).addScaledVector(m.n, 8); b.vel.set(0, 0, 0);
  const ev = tick(w, { grab: true }, { fire: true, aim: aimAt(b, m.pos) });
  const gone = ev.find(e => e.type === 'mineGone'); assert.ok(gone, 'gone'); assert.equal(gone.how, 'shot'); assert.equal(gone.by, b.id); assert.equal(gone.owner, a.id);
  assert.equal(ev.find(e => e.type === 'shot').mine, m.id);
  assert.ok(a.full || Object.values(a.fr).some(Boolean), 'the layer, beside it, is frozen'); assert.equal(w.mines.length, 0);
});

test('a cut that reaches a mine sets it off', () => {
  const { w, a, b } = room(); const m = lay(w);
  // the layer leaves: standing on the mine, his suit would bump the cutter out of the knife's reach during its wind-up
  a.pos.set(0, 0, -40); a.contact = null; a.grab = false;
  b.pos.copy(m.pos).addScaledVector(m.n, 1); b.vel.set(0, 0, 0); b.hand = 'blade'; // (the knife already drawn: a swing needs it in the hand)
  // the knife: the press, then its wind-up, and the blade leaves along the look
  let ev = tick(w, { grab: true }, { slash: true, aim: aimAt(b, m.pos) }); for (let i = 0; i < 8; i++) ev = ev.concat(tick(w, { grab: true }, { aim: aimAt(b, m.pos) }));
  assert.ok(ev.find(e => e.type === 'mineGone' && e.how === 'cut' && e.by === b.id)); assert.equal(w.mines.length, 0);
});

test('a mine\'s burst sets off another mine within its reach, the enemy\'s too', () => {
  const { w, a, b } = room(); const m = lay(w);
  b.pos.set(m.pos.x + 2, m.pos.y, m.pos.z - R + MINE.size); b.vel.set(0, 0, 0); b.contact = null; tick(w, { grab: true }, { grab: true }); assert.ok(b.contact, 'b on the wall');
  const ev0 = tick(w, { grab: true }, { lay: true, grab: true }); assert.ok(ev0.find(e => e.type === 'mineLaid' && e.id === b.id)); assert.equal(w.mines.length, 2);
  b.pos.set(0, 0, 0); b.contact = null; b.grab = false; a.pos.set(0, 0, -40); a.contact = null; a.grab = false; wait(w, MINE.arm);
  const ev = tick(w, { detonate: true });
  assert.deepEqual(ev.filter(e => e.type === 'mineGone').map(e => e.how), ['signal', 'burst']); assert.equal(w.mines.length, 0);
});

test('a world with mines laid and set off replays to the same hash from its seed and commands', () => {
  const play = () => { const { w } = room(); const hs = []; const a = w.pilots[0].soldier;
    for (let i = 0; i < 150; i++) { cmd(w, 0, { grab: true, lay: i === 2 || i === 40, detonate: i === 120 }); cmd(w, 1, { fire: i === 60, aim: [0, 0, 1] }); step(w); hs.push(stateHash(w)); }
    return { hs, laid: a.mines }; };
  const x = play(), y = play(); assert.deepEqual(x.hs, y.hs); assert.ok(x.laid < MINE.carry, "it laid some");
});

test('a mirror gets the mines laid and how many each soldier has left from the snapshot', () => {
  const { w } = room(); const m = lay(w);
  const mir = createMirror(worldConfig(w)); assert.equal(worldConfig(w).mines, true);
  applySnapshot(mir, JSON.parse(JSON.stringify(encodeSnapshot(w))), 0);
  assert.equal(mir.mines.length, 1); assert.equal(mir.mines[0].id, m.id); assert.equal(mir.mines[0].owner, m.owner);
  assert.ok(mir.mines[0].pos.distanceTo(m.pos) < 0.01); assert.equal(mir.soldiers[0].mines, MINE.carry - 1);
});

test('an agent in a battle with mines lays one with lay_mine, sees it in observe, and sets it off with detonate once it is armed', async () => {
  const { Client } = await import('@modelcontextprotocol/sdk/client/index.js'), { InMemoryTransport } = await import('@modelcontextprotocol/sdk/inMemory.js'), { buildServer } = await import('../mcp/server.mjs');
  const [x, y] = InMemoryTransport.createLinkedPair(); const server = buildServer(); await server.connect(x); const client = new Client({ name: 'test', version: '1' }); await client.connect(y);
  const call = async (name, args = {}) => JSON.parse((await client.callTool({ name, arguments: args })).content[0].text);
  await call('battle_start', { battle: 'tdm', seed: 7, mines: true });
  const laid = await call('lay_mine'); assert.match(laid.did, /^laid: 1 left/); assert.equal(laid.now.you.mines.laid.length, 1);
  await call('wait', { seconds: MINE.arm });
  await call('detonate'); assert.equal((await call('observe')).now.you.mines.laid.length, 0);
});

test('mines cross the wire from protocol 27, and a battle without them sends neither field', async () => {
  const { PROTOCOL } = await import('../src/net/protocol.js'); assert.ok(PROTOCOL >= 29);
  const plain = encodeSnapshot(createWorld({ battle: 'tdm', seats: [0] })); assert.ok(!('mines' in plain) && !('mineN' in plain));
  assert.ok(!('mines' in worldConfig(createWorld({ battle: 'tdm', seats: [0] }))));
});
