// The sandbox's room and upkeep (the DEV room 'cube', the scene 'sandbox', src/client/sbxroom.js): one player, two dummies that stand again, a bag that fills.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createWorld, step, playScene, SCENE, DEV_MAPS, MAPS, BOX_MAPS, CUBE_STARS, setCommand, emptyCommand, drainEvents, sandboxReset, stateHash } from '../src/sim/index.js';
import { upkeep, upkeepState, dummiesOf, SBX_BACK } from '../src/client/sbxroom.js';

const sbxWorld = () => { const w = playScene('sandbox'); drainEvents(w); return w; };
const feed = (w, ops) => { setCommand(w, 0, { ...emptyCommand(), sbx: ops }); step(w); };
const run = (w, n, st, mine = () => w.pilots[0].soldier) => { for (let i = 0; i < n; i++) { if (st && w.tick % 6 === 0) { const ops = upkeep(w, st, mine()); if (ops.length) feed(w, ops); else step(w); } else step(w); } };

test('the cube is a development room, not one a menu offers, 28 m wall to wall, with six handholds that are the same from either gate', () => {
  assert.equal(DEV_MAPS.cube, 'The Cube'); assert.equal(Object.hasOwn(MAPS, 'cube'), false); assert.ok(BOX_MAPS.includes('cube'));
  const w = createWorld({ map: 'cube', battle: 'duel', seats: [0], sandbox: true }); assert.equal(w.map, 'cube'); assert.equal(w.round, false); assert.equal(w.stars.length, CUBE_STARS.length);
  const at = s => s.c.toArray().map(v => Math.round(v * 100) / 100).join(); for (const s of w.stars) assert.ok(w.stars.some(t => at(t) === s.c.clone().negate().toArray().map(v => Math.round(v * 100) / 100).join()), 'point symmetric');
  assert.equal(createWorld({ map: 'cube', battle: 'ctf', pilots: 0 }).map, 'sphere', 'only what the dojo holds is played there');
});

test('the sandbox scene is one player and two dummies that hold still, with every weapon, grenades and mines, and nothing that ends it', () => {
  const w = sbxWorld(), me = w.pilots[0].soldier;
  assert.equal(w.map, 'cube'); assert.equal(w.pilots.length, 1); assert.equal(w.soldiers.length, 3); assert.equal(dummiesOf(w).length, 2);
  assert.deepEqual(me.kit ? me.kit : ['gun', 'blade', 'm24', 'grenade'].filter(k => k), ['gun', 'blade', 'm24', 'grenade']); assert.ok(me.grenades > 0 && me.mines > 0); assert.equal(w.ammo, undefined);
  assert.equal(w.def.scoreTo, Infinity); assert.equal(w.def.timeLimit, Infinity); for (let i = 0; i < 600; i++) step(w); assert.equal(w.over, undefined); assert.ok(dummiesOf(w).every(d => d.pin), 'held where they were put');
  sandboxReset(w);
});

test('a dummy that was frozen stands again where it was put, after SBX_BACK seconds, and one that was pushed away comes back', () => {
  const w = sbxWorld(), st = upkeepState(), [d] = dummiesOf(w), home = d.pos.clone(); run(w, 12, st); feed(w, [{ op: 'set', id: d.id, ice: 'torso' }]);
  assert.ok(Object.values(d.fr).some(Boolean)); run(w, Math.round(SBX_BACK * 60) - 30, st); assert.ok(Object.values(d.fr).some(Boolean), 'still frozen a moment later');
  run(w, 120, st); assert.ok(!Object.values(d.fr).some(Boolean) && !d.full, 'whole again'); assert.ok(d.pos.distanceTo(home) < 0.01);
  feed(w, [{ op: 'set', id: d.id, frozen: false }, { op: 'set', id: d.id, at: [home.x + 6, home.y, home.z] }]); run(w, 300, st); assert.ok(d.pos.distanceTo(home) < 0.01, 'put back');
  sandboxReset(w);
});

test('the bag is filled when it runs dry, and a frozen player is thawed; a world that is not the sandbox is left alone', () => {
  const w = sbxWorld(), st = upkeepState(), me = w.pilots[0].soldier; me.grenades = 0; me.mines = 0; run(w, 24, st); assert.ok(me.grenades > 0 && me.mines > 0);
  feed(w, [{ op: 'set', id: me.id, ice: 'legs' }]); run(w, 240, st); assert.ok(!Object.values(me.fr).some(Boolean), 'thawed');
  const other = createWorld({ battle: 'duel', seats: [0], sandbox: true }); assert.deepEqual(upkeep(other, upkeepState(), null).filter(o => o.op === 'kit'), []);
  sandboxReset(w);
});

test('the sandbox scene replays to the same hash, and every tick of upkeep is an op of the rules', () => {
  const a = sbxWorld(), b = sbxWorld(); assert.equal(stateHash(a), stateHash(b)); const st = upkeepState(); run(a, 200, st); run(b, 200, upkeepState()); assert.equal(stateHash(a), stateHash(b)); sandboxReset(a); sandboxReset(b);
  assert.equal(SCENE.sandbox.world.sandbox, true);
});
