// The sandbox's command field `sbx` (src/sim/sandbox.js): ops that spawn, remove and set things, honoured only in a world made with sandbox: true.
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { createWorld, setCommand, emptyCommand, sanitizeCommand, sanitizeSbx, sandboxReset, drainEvents, stateHash, step, GRAV, GIANT, SBX, RANGE, H, HX, HY, SPHERE_R } from '../src/sim/index.js';
import { createGameServer } from '../server/app.mjs';
import { run, wsClient } from './helpers.mjs';

const box = (o = {}) => createWorld({ battle: 'range', seats: [0], seed: 7, sandbox: true, ...o });
// one tick with these ops from pilot 0; the sbx events it answered with
const ops = (w, list) => { drainEvents(w); setCommand(w, 0, { ...emptyCommand(), sbx: list }); step(w); return drainEvents(w).filter(e => e.type === 'sbx'); };
const idle = (w, seconds) => run(w, seconds, w => setCommand(w, 0, emptyCommand()));
const me = w => w.pilots[0].soldier;

test('the sbx field keeps at most SBX.most known ops, drops unknown ops and bad numbers, and holds every number in its range', () => {
  const many = Array.from({ length: 12 }, () => ({ op: 'gravity', g: 3 }));
  assert.equal(sanitizeSbx(many).length, SBX.most);
  assert.equal(sanitizeSbx([{ op: 'nuke' }, { op: 'giant' }, { op: 'giant', at: [0, NaN, 0] }, { op: 'remove', id: 1, giant: 0 }, { op: 'rule', key: '__proto__.x', value: 1 }, 'x', null]), null);
  assert.deepEqual(sanitizeSbx({ op: 'giant', at: [1e9, 0, 0], size: 7, fury: 9 }), [{ op: 'giant', at: [SBX.far, 0, 0], size: 1, fury: 2, face: 0 }]);
  assert.deepEqual(sanitizeSbx({ op: 'gravity', g: 999 }), [{ op: 'gravity', g: GRAV.most }]);
  assert.deepEqual(sanitizeSbx({ op: 'set', id: 3, weapon: 'cannon', level: 5 }), null, 'a set with nothing left to set is dropped');
  assert.equal(sanitizeCommand({}).sbx, null); assert.equal(sanitizeCommand({ sbx: { op: 'bot', at: [0, 0, 0] } }).sbx[0].side, 1);
});

test('a giant op stands a new giant of that size on the floor under the place it names', () => {
  const w = box(), n = w.giants.length, [e] = ops(w, { op: 'giant', at: [10, 30, -20], size: 2 });
  assert.ok(e.ok); assert.equal(w.giants.length, n + 1); const g = w.giants[e.giant];
  assert.equal(g.size, 2); assert.deepEqual([g.pos.x, g.pos.y, g.pos.z], [10, -HY, -20]); assert.ok(g.boxes.every(b => w.stars.includes(b)));
});

test('a bot op adds a bot of that side and level where it says, and the bot thinks and moves', () => {
  const w = box(), n = w.soldiers.length, [e] = ops(w, { op: 'bot', at: [6, -HY + 2, 0], side: 1, level: 2 });
  const s = w.soldiers[e.id]; assert.equal(w.soldiers.length, n + 1); assert.equal(s.army.side, 1); assert.equal(s.ai.level, 2); assert.ok(s.blade, 'armed as the world arms a suit');
  const at = s.pos.clone(); idle(w, 3); assert.ok(s.pos.distanceTo(at) > 1, `it moved ${s.pos.distanceTo(at).toFixed(2)} m`);
});

test('a target op stands a target in the range, a mover walks its path, and a target is refused outside the range', () => {
  const w = box(), [a, b] = ops(w, [{ op: 'target', at: [3, -HY + 1.07, 0] }, { op: 'target', at: [0, -HY + 1.07, -5], mover: { half: 10, speed: 4 } }]);
  const t = w.soldiers[a.id], m = w.soldiers[b.id], x = m.pos.x; assert.equal(t.army.side, 1); assert.ok(!t.blade && !t.hand);
  idle(w, 1); assert.ok(t.pos.distanceTo(t.home) < 0.05, 'the target stood'); assert.ok(Math.abs(m.pos.x - x) > 3, 'the mover walked');
  const d = box({ battle: 'duel' }), [no] = ops(d, { op: 'target', at: [0, 0, 0] }); assert.equal(no.ok, false);
});

test('a weapon op lays a sword loose, and a pilot with a free hand standing on it picks it up', () => {
  const w = box(); setCommand(w, 0, { ...emptyCommand(), arm: 'guns' }); step(w); assert.ok(!me(w).blade);
  const [e] = ops(w, { op: 'weapon', kind: 'blade', at: me(w).pos.toArray() }); assert.ok(e.ok);
  idle(w, 0.5); assert.ok(me(w).blade, 'picked up'); assert.ok(!w.blades.some(b => b.id === e.b));
});

test('a remove op takes a suit or a giant out of the room for good, and a pilot\'s own suit is not removed', () => {
  const w = box(), t = w.soldiers.find(s => s.army.side === 1 && !s.path), g = w.giants[0];
  const [a, b, c] = ops(w, [{ op: 'remove', id: t.id }, { op: 'remove', giant: 0 }, { op: 'remove', id: me(w).id }]);
  assert.ok(a.ok && b.ok); assert.equal(c.ok, false); assert.ok(t.dormant && t.gone); assert.ok(!me(w).dormant);
  idle(w, RANGE.giantBack + 1); assert.ok(g.gone && g.down, 'the range does not stand a removed giant again'); assert.ok(g.boxes.every(x => x.max.y < -HY));
});

test('a set op holds a bot still where it is and lets it go, sets its level, its weapon and its place', () => {
  const w = box(), [e] = ops(w, { op: 'bot', at: [6, -HY + 2, 0], side: 1 }), s = w.soldiers[e.id];
  ops(w, { op: 'set', id: s.id, frozen: true, level: 0, weapon: 'guns', at: [4, -HY + 1.07, 2] });
  assert.equal(s.ai.level, 0); assert.equal(s.hand, 'gun');
  idle(w, 2); assert.deepEqual(s.pos.toArray(), [4, -HY + 1.07, 2]);
  ops(w, { op: 'set', id: s.id, frozen: false }); idle(w, 3); assert.ok(s.pos.distanceTo({ x: 4, y: -HY + 1.07, z: 2 }) > 1, 'let go, it moves');
});

test('a set op on a giant holds it still, calms it, and puts it somewhere else', () => {
  const w = box(), [e] = ops(w, { op: 'giant', at: [0, 0, -30] }), g = w.giants[e.giant]; assert.ok(!g.still);
  const [s] = ops(w, { op: 'set', giant: g.i, frozen: true, calm: true, at: [8, 0, -40] });
  assert.ok(g.still); assert.equal(g.kind.temper, 0); assert.equal(s.fury, 0); assert.deepEqual([g.pos.x, g.pos.z], [8, -40]);
  idle(w, 1); assert.deepEqual([g.pos.x, g.pos.z], [8, -40]);
});

test('a gravity op sets the world\'s gravity, and a rule op writes a tuning table that sandboxReset puts back', () => {
  const w = box(), was = GRAV.pull, fury = GIANT.fury;
  try {
    const [g, r, f, bad, lv] = ops(w, [{ op: 'gravity', g: 5 }, { op: 'rule', key: 'GRAV.pull', value: was + 7 }, { op: 'rule', key: 'GIANT.fury', value: 2 }, { op: 'rule', key: 'GRAV.nothing', value: 1 }, { op: 'rule', key: 'bots.1', value: 2 }]);
    assert.ok(g.ok && r.ok && f.ok && lv.ok); assert.equal(bad.ok, false); assert.equal(w.gravity, 5); assert.equal(GRAV.pull, was + 7); assert.equal(GIANT.fury, 2);
    assert.ok(w.soldiers.filter(s => s.army.side === 1).every(s => s.ai.level === 2));
    assert.equal(sandboxReset(w), 2); assert.equal(GRAV.pull, was); assert.equal(GIANT.fury, fury);
  } finally { GRAV.pull = was; GIANT.fury = fury; }
});

test('every op is refused with a deny in a world made without sandbox, and that world hashes as one never sent them', () => {
  const all = [{ op: 'giant', at: [0, 0, -20] }, { op: 'bot', at: [0, 0, 0] }, { op: 'target', at: [0, 0, 0] }, { op: 'weapon', kind: 'blade', at: [0, 0, 0] },
    { op: 'remove', id: 1 }, { op: 'set', id: 1, frozen: true }, { op: 'gravity', g: 1 }, { op: 'rule', key: 'GRAV.pull', value: 1 }];
  const was = GRAV.pull;
  for (const o of all) {
    const go = send => { const w = createWorld({ battle: 'range', seats: [0], seed: 7 }), n = [w.soldiers.length, w.giants.length, w.blades.length, w.gravity]; let deny = 0;
      run(w, 1, (w, i) => { setCommand(w, 0, { ...emptyCommand(), sbx: send && i === 0 ? o : null }); }); deny = w.events.filter(e => e.type === 'deny').length;
      assert.deepEqual([w.soldiers.length, w.giants.length, w.blades.length, w.gravity], n, o.op); assert.ok(!w.events.some(e => e.type === 'sbx')); return [stateHash(w), deny]; };
    const [h1, d1] = go(true), [h0, d0] = go(false); assert.equal(h1, h0, o.op); assert.equal(d1, 1, o.op); assert.equal(d0, 0);
  }
  assert.equal(GRAV.pull, was);
});

test('the same seed and the same sbx commands give the same world, to the hash', () => {
  const go = () => { const w = box({ battle: 'duel', map: 'forest' });
    run(w, 6, (w, i) => setCommand(w, 0, { ...emptyCommand(), sbx: i === 0 ? [{ op: 'giant', at: [0, 0, -30], size: 0, fury: 2 }, { op: 'bot', at: [5, 0, 5], side: 1, level: 0 }, { op: 'weapon', kind: 'blade', at: [2, 0, 2] }]
      : i === 120 ? [{ op: 'set', giant: 0, frozen: true }, { op: 'remove', giant: 1 }, { op: 'gravity', g: 9 }] : null }));
    return stateHash(w); };
  const plain = () => { const w = box({ battle: 'duel', map: 'forest' }); idle(w, 6); return stateHash(w); };
  assert.equal(go(), go()); assert.notEqual(go(), plain());
});

const app = createGameServer({ multiplayer: true, diagnostics: false });
const { port } = await app.listen(0, '127.0.0.1');
after(() => app.close());

test('a room on the server cannot be made a sandbox, and its world refuses every sbx op', async () => {
  const a = wsClient(port); await a.open; await a.next(m => m.t === 'welcome');
  a.send({ t: 'create', battle: 'duel', sandbox: true }); const room = await a.next(m => m.t === 'room');
  a.send({ t: 'config', battle: 'duel', sandbox: true }); a.send({ t: 'start' }); const st = await a.next(m => m.t === 'start');
  assert.ok(!('sandbox' in st.config)); const w = app.rooms.world(room.code); assert.equal(w.sandbox, false);
  const n = [w.soldiers.length, w.giants, w.blades.length, w.gravity], other = w.soldiers.find(s => s.pilot == null);
  a.send({ t: 'cmd', c: { ...emptyCommand(), sbx: [{ op: 'bot', at: [0, 0, 0] }, { op: 'giant', at: [0, 0, -20] }, { op: 'weapon', kind: 'blade', at: [0, 0, 0] }, { op: 'gravity', g: 1 }, { op: 'remove', id: other.id }] } });
  const snap = await a.next(m => m.t === 'snap' && m.ev.some(e => e.type === 'deny')); assert.ok(!snap.ev.some(e => e.type === 'sbx'));
  assert.deepEqual([w.soldiers.length, w.giants, w.blades.length, w.gravity], n); assert.ok(!other.gone && !other.dormant);
  a.close();
});

test('a set op holds a velocity to SBX.speed, keeps a face as a unit, and keeps only the keys a puppet has', () => {
  const [o] = sanitizeSbx({ op: 'set', id: 2, vel: [1000, 0, 0], face: [0, 0, 2], hand: 'axe', puppet: true, cmd: { guard: true, line: 5, slash: 'yes', fire: true, at: [1, 2, 3] } });
  assert.deepEqual(o, { op: 'set', id: 2, vel: [SBX.speed, 0, 0], face: [0, 0, 1], puppet: true, cmd: { guard: true, fire: true, at: [1, 2, 3] } });
});

test('a clear op takes every suit out of the room but the pilots\' and the ones it keeps, and an endless op lifts the score and the clock', () => {
  const w = box({ battle: 'tdm' }), [c, e] = ops(w, [{ op: 'clear', keep: [3] }, { op: 'endless' }]);
  assert.ok(c.ok && e.ok); assert.deepEqual(w.soldiers.filter(s => !s.gone).map(s => s.id), [me(w).id, 3].sort((a, b) => a - b));
  assert.equal(w.timeLimit, Infinity); assert.equal(w.def.scoreTo, Infinity);
});

test('a puppet turns to the place its keys name, takes its blade out and holds its guard up while the keys say so', () => {
  const w = box({ battle: 'tdm' }); ops(w, [{ op: 'set', id: 3, at: [0, 0, 0], puppet: true, hand: 'blade', cmd: { at: [5, 0, 0], guard: true } }]);
  idle(w, 0.5); const s = w.soldiers[3]; assert.ok(s.aim.x > 0.99, 'it looks at the place'); assert.equal(s.hand, 'blade'); assert.ok(s.guard, 'its guard is up');
  ops(w, [{ op: 'set', id: 3, cmd: { guard: false } }]); idle(w, 0.5); assert.ok(!s.guard, 'and down again');
});

test('a thing spawned beyond a wall is put inside the room and over its ground in every kind of room, and one spawned inside is where it was asked', () => {
  const rooms = [...['sphere', 'hull', 'steel', 'forest', 'lab', 'wilds', 'deepwood'].map(map => ({ battle: 'duel', map })), {}]; // (two balls, a cube, the rooms with a ground, and the range)
  for (const cfg of rooms) for (const far of [[1000, 1000, 1000], [-1000, -1000, -1000], [0, 0, 1000], [1000, 0, 0]]) {
    const w = box(cfg), name = `${w.map} ${far}`, g0 = (w.giants || []).length, list = [{ op: 'bot', at: far }];
    if (w.gravity > 0) list.push({ op: 'giant', at: far, size: 2 }); if (w.arena === 'range') list.push({ op: 'target', at: far }, { op: 'target', at: far, mover: { half: 40, speed: 3 } });
    const lain = ops(w, [{ op: 'weapon', at: far, kind: 'blade' }]), sword = w.blades[w.blades.length - 1].pos.clone(), ev = lain.concat(ops(w, list)); assert.ok(ev.length === list.length + 1 && ev.every(e => e.ok), name);
    const inside = ([x, y, z]) => Math.abs(z) <= H && (w.round ? Math.hypot(x, y, z) <= SPHERE_R : Math.abs(x) <= HX && Math.abs(y) <= HY && (!w.groundAt || y >= w.groundAt(x, z)));
    const made = [...ev.filter(e => e.id != null).map(e => w.soldiers[e.id].pos), sword, ...(w.giants || []).slice(g0).map(g => g.pos)];
    for (const e of ev) assert.ok(inside(e.at), `${name}: the ${e.op} event says ${e.at}`);
    for (const p of made) assert.ok(inside(p.toArray()), `${name}: ${p.toArray()}`);
    if (w.arena === 'range') { idle(w, 4); for (const p of made) assert.ok(inside(p.toArray()), `${name}, four seconds on: ${p.toArray()}`); } // (a mover has walked to the end of its path)
  }
  const w = box({ battle: 'duel', map: 'sphere' }), ev = ops(w, [{ op: 'bot', at: [3, 4, -5] }, { op: 'weapon', at: [-20, 30, 40], kind: 'blade' }]);
  assert.deepEqual(ev.map(e => e.at), [[3, 4, -5], [-20, 30, 40]]);
});
