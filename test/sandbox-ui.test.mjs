// The Sandbox panel's logic (src/client/sandbox.js): what a tile sends goes through the rules' own sanitizer and changes a real sandbox world, the log
// restart and undo replay from, the look-at pick, and the hit board's lines.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createWorld, step, setCommand, sanitizeSbx, playScene, undoScene, recordScene, replayScene, drainEvents, stateHash, emptyCommand, SBX } from '../src/sim/index.js';
import { RANGE_SCENE, SCENE_LIST, sceneById, makeLog, queue, queueEdge, take, logCommand, undoLog, LOG, undoable, placeAt, faceBack, spawnOp, lookOp, rackSend, pickLook, lookCard, hitRow, board, BOARD } from '../src/client/sandbox.js';

// a sandbox world fed by the log as the page feeds it: the fields `take` gives go into the pilot's command for that tick
function run(w, S, n) { for (let i = 0; i < n; i++) { const x = take(S, w.tick); if (x) setCommand(w, 0, { ...w.pilots[0].cmd, ...x }); step(w); } return w; }

test('the range scene builds the range as a sandbox world, and the scene list starts with it', () => {
  const w = playScene(RANGE_SCENE); assert.equal(w.arena, 'range'); assert.equal(w.sandbox, true); assert.equal(SCENE_LIST[0], RANGE_SCENE); assert.equal(sceneById('lab').id, 'lab');
});

test('every spawn and look-at op a tile sends survives the rules\' sanitizer unchanged in kind', () => {
  const at = placeAt([0, 2, 10], [0, 0, -1], 8, 0);
  assert.deepEqual(at, [0, 0, 2]);
  const ops = [spawnOp.giant(at, 2, 1, [0, 0, -1]), spawnOp.bot(at, 1, 2), spawnOp.target(at, true), spawnOp.weapon(at), lookOp.remove({ kind: 'giant', id: 0 }), lookOp.freeze({ kind: 'suit', id: 3 }, true),
    lookOp.fury({ kind: 'giant', id: 1 }, 0), lookOp.fury({ kind: 'giant', id: 1 }, 2), lookOp.level({ kind: 'suit', id: 2 }, 0), lookOp.arm({ kind: 'suit', id: 2 }, 'guns')];
  const clean = ops.map(o => (sanitizeSbx(o) || [])[0]); assert.ok(clean.every(Boolean)); assert.deepEqual(clean.map(o => o.op), ops.map(o => o.op));
  assert.equal(faceBack([0, 0, -1]), 1, 'looking down -z, a giant put ahead faces +z, back at you');
});

test('the log carries at most SBX.most ops a tick, keeps what it carried, and nothing on a tick with nothing', () => {
  const S = makeLog(RANGE_SCENE); assert.equal(take(S, 5), null);
  for (let i = 0; i < SBX.most + 2; i++) queue(S, spawnOp.target([i, 0, 0]));
  assert.equal(take(S, 5).sbx.length, SBX.most); assert.equal(take(S, 6).sbx.length, 2); assert.equal(take(S, 7), null);
  queueEdge(S, 'sword', 4); assert.deepEqual(take(S, 8), { sword: 4 });
  assert.deepEqual(S.log.map(e => e.t), [5, 6, 8]); assert.equal(undoable(S), 2);
});

test('a giant spawned from the panel is in the world; a restart of the scene has none of it; undo takes it back off', () => {
  const S = makeLog(RANGE_SCENE), w = playScene(RANGE_SCENE), g0 = w.giants.length;
  run(w, S, 10); queue(S, spawnOp.giant(placeAt([0, 0, 0], [0, 0, -1], 20, 0), 1, 0, [0, 0, -1])); run(w, S, 5);
  assert.equal(w.giants.filter(g => !g.gone).length, g0 + 1);
  assert.equal(playScene(RANGE_SCENE, [], { old: w }).giants.length, g0, 'restart: the scene as it starts');
  const u = undoScene(RANGE_SCENE, S.log, { old: w }); assert.equal(u.w.giants.length, g0); assert.equal(undoable({ log: u.log }), 0);
});

test('a saved scene replays to the same hashes', () => {
  const S = makeLog(RANGE_SCENE), w = playScene(RANGE_SCENE); queue(S, spawnOp.bot([3, -13, 10], 1, 1)); run(w, S, 30);
  const { rec } = recordScene(RANGE_SCENE, S.log, { tick: w.tick, old: w }), r = replayScene(JSON.parse(JSON.stringify(rec)));
  assert.equal(r.ok, true); assert.equal(rec.scene, null, 'the range is not one of the rules\' scenes, so the file carries it whole');
});

test('undo takes back only the last change from the panel: you are where your own moves put you, in the same world as one that never had it', () => {
  // the page's tick (main.js simStep): your keys and what the panel asked for go in one command, and the log keeps the command your seat was given
  const play = (n, asks) => { const S = makeLog(RANGE_SCENE), w = playScene(RANGE_SCENE);
    for (let i = 0; i < n; i++) { if (asks[i]) queue(S, asks[i]); const c = { ...emptyCommand(), move: [0.5, 1], push: i === 90 ? { dir: [0, 0.6, -0.8], power: 1 } : null };
      const p = w.pilots[0], held = p.consumed ? p.cmd : null; Object.assign(c, take(S, w.tick)); setCommand(w, 0, c); logCommand(S, w.tick, 0, p.cmd, held); step(w); }
    return { S, w }; };
  const first = spawnOp.target([4, -13, -6]), last = spawnOp.bot([6, -13, -10], 1, 1), a = play(150, { 20: first, 60: last }), never = play(150, { 20: first }), start = playScene(RANGE_SCENE);
  const me = w => w.pilots[0].soldier.pos; assert.ok(me(a.w).distanceTo(me(start)) > 2, 'the moves moved you'); assert.equal(undoable(a.S), 2);
  const u = undoScene(RANGE_SCENE, a.S.log, { tick: a.w.tick, old: a.w });
  assert.equal(u.w.tick, a.w.tick); assert.deepEqual(me(u.w).toArray(), me(never.w).toArray()); assert.equal(stateHash(u.w), stateHash(never.w)); assert.equal(undoable({ log: u.log }), 1);
  assert.notEqual(stateHash(a.w), stateHash(never.w), 'the change that was taken back had changed the world');
  // the keys were held for 150 ticks and the log has a line only where the command changed: the first (the world starts at tick 1), the two changes and the push (once each is spent, the seat holds what you still hold)
  assert.deepEqual(a.S.log.map(e => e.t), [1, 21, 61, 91]); assert.deepEqual(Object.keys(a.S.log[3].c), ['move', 'push'], 'a line holds only what an empty command has not');
  assert.equal(stateHash(playScene(RANGE_SCENE, a.S.log, { tick: a.w.tick })), stateHash(a.w), 'and it replays to the world that was played, the push given once');
});

test('past LOG.ticks the log keeps the panel\'s changes alone, undo is the scene from its start and says so, and your moves are kept again from there', () => {
  const S = makeLog(RANGE_SCENE), w = playScene(RANGE_SCENE), was = LOG.ticks; LOG.ticks = 40;
  try {
    for (let i = 0; i < 60; i++) { if (i === 10 || i === 20) queue(S, spawnOp.target([i, -13, -6])); const p = w.pilots[0], held = p.consumed ? p.cmd : null;
      setCommand(w, 0, { ...emptyCommand(), move: [0, i % 2], ...take(S, w.tick) }); logCommand(S, w.tick, 0, p.cmd, held); step(w); }
    assert.equal(S.own, false); assert.deepEqual(S.log.map(e => [e.t, Object.keys(e.c).join()]), [[11, 'sbx'], [21, 'sbx']]);
    const u = undoLog(S, w); assert.equal(u.own, false); assert.equal(u.w.tick, 22, 'just after the last change, as undo was'); assert.equal(stateHash(u.w), stateHash(playScene(RANGE_SCENE, [S.log[0]], { tick: 22 })));
    assert.equal(S.own, true); assert.equal(undoLog(S, u.w).own, true);
  } finally { LOG.ticks = was; }
});

test('the rack sends the range\'s arm and sword, and an sbx op anywhere else', () => {
  assert.deepEqual(rackSend({ arena: 'range' }, 0, 'arms', 'guns'), { edge: ['arm', 'guns'] });
  assert.deepEqual(rackSend({ arena: 'range' }, 0, 'sword', 10), { edge: ['sword', 10] });
  assert.equal(sanitizeSbx(rackSend({ arena: 'duel' }, 0, 'arms', 'twin').op)[0].weapon, 'twin');
  assert.equal(sanitizeSbx(rackSend({ arena: 'duel' }, 0, 'sword', 10).op)[0].key, 'GRAV.sword');
});

test('the look-at pick finds the target straight ahead, not one off to the side, and never your own suit', () => {
  const w = playScene(RANGE_SCENE), me = w.pilots[0].soldier, t = w.soldiers.find(s => s !== me && !s.path);
  const eye = [t.pos.x, t.pos.y, t.pos.z + 6], p = pickLook(w, eye, [0, 0, -1], 150, me.id);
  assert.equal(p.kind, 'suit'); assert.equal(w.soldiers[p.id].pos.distanceTo(t.pos) < 1e-6 || p.d <= 6, true);
  assert.equal(lookCard(w, p).kind, 'target');
  assert.equal(pickLook(w, [me.pos.x, me.pos.y, me.pos.z], [0, 1, 0], 150, me.id), null, 'straight up from your own suit: nothing');
  const g = w.giants[0]; const pg = pickLook(w, [g.pos.x + 30, g.pos.y + g.h / 2, g.pos.z], [-1, 0, 0], 150, me.id);
  assert.equal(pg.kind, 'giant'); assert.equal(lookCard(w, pg).verbs.includes('fury'), true);
});

test('a cut of yours makes a line on the hit board; someone else\'s does not; the board keeps the newest few', () => {
  const w = createWorld({ battle: 'range', seats: [0], sandbox: true }), me = w.pilots[0].soldier.id, t = w.soldiers.find(s => s.id !== me).id;
  const row = hitRow({ type: 'cut', id: t, by: me, part: 'arms', froze: true, speed: 23.4 }, w, me);
  assert.deepEqual([row.what, row.where, row.speed, row.bite, row.result], ['Target', 'Arm', '23', 'Cut', 'Frozen']);
  assert.equal(hitRow({ type: 'cut', id: t, by: t, part: 'arms', froze: true }, w, me), null);
  const list = []; for (let i = 0; i < BOARD + 3; i++) board(list, { ...row, speed: String(i) }); assert.equal(list.length, BOARD); assert.equal(list[0].speed, String(BOARD + 2));
  drainEvents(w);
});
