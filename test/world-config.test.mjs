// One world-config schema: the config a room sends in `start` (worldConfig) builds, through createMirror, the same world the room has: the same stars, the same soldier ids and the same hash at tick 0, for every battle and every option at a value that is not the default.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createWorld, stateHash, BATTLES, MODES, MAPS, LOADOUTS, DEFAULT_ARMS } from '../src/sim/index.js';
import { createMirror, worldConfig } from '../src/net/protocol.js';

const battles = [...BATTLES.keys(), 'versus', ...Object.keys(MODES)];
const otherArms = Object.keys(LOADOUTS).find(a => a !== DEFAULT_ARMS);
const options = [
  {}, { diff: 2 }, { diff: 0 }, ...Object.keys(MAPS).map(map => ({ map })), { arms: otherArms }, { lines: 'endless' }, { lines: false }, { swing: true },
  { team: [3, 4] }, { botRespawn: 20 }, { grenades: true }, { ammo: 3 }, { mines: true }, { fireRate: 2 }, { crouch: true }, { arms: 'all', handgun: true }, { arms: 'mixed', handgun: true },
  { diff: 2, map: 'sphere', arms: otherArms, lines: 'endless', swing: true, team: [5, 2], botRespawn: 12, grenades: true, ammo: 2, mines: true, fireRate: 0.5 },
];
const flat = w => w.stars.map(s => [s.c.x, s.c.y, s.c.z, s.s || 0, s.h.x, s.h.y, s.h.z, s.part || '', !!s.minor]);

for (const battle of battles) {
  test(`A mirror built from the config of a ${typeof battle === 'number' ? 'battle ' + battle : battle} room matches it, for every option`, () => {
    for (const o of options) {
      let w; try { w = createWorld({ battle, pilots: 0, seed: 7, ...o }); } catch { continue; } // (a combination the sim refuses is not one a room can make)
      const m = createMirror(JSON.parse(JSON.stringify(worldConfig(w)))), why = `${battle} ${JSON.stringify(o)}`;
      assert.deepEqual(flat(m), flat(w), 'stars: ' + why);
      assert.deepEqual(m.soldiers.map(s => s.id), w.soldiers.map(s => s.id), 'soldier ids: ' + why);
      assert.equal(stateHash(m), stateHash(w), 'tick-0 hash: ' + why);
    }
  });
}

test('a room can be the dojo for a duel or a team fight, and for nothing else', async () => {
  const { cleanRoomConfig } = await import('../src/net/config.js');
  assert.equal(cleanRoomConfig({ battle: 'duel', map: 'dojo' }).map, 'dojo'); assert.equal(cleanRoomConfig({ battle: 'tdm', map: 'dojo' }).map, 'dojo');
  assert.notEqual(cleanRoomConfig({ battle: 'versus', map: 'dojo' }).map, 'dojo');
  const c = { ...cleanRoomConfig({ battle: 'duel', map: 'dojo', arms: 'blades', team: [1, 1] }), seed: 7 }, w = createWorld({ ...c, seats: [0, 1] });
  assert.equal(w.map, 'dojo'); assert.equal(stateHash(createMirror(worldConfig(w))), stateHash(w));
});
