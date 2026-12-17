import test from 'node:test';
import assert from 'node:assert/strict';
import { MAPS, isArenaRoom, LOADOUTS, MIXED, FIRE_CD, M24, GRENADE, HULL, createWorld } from '../src/sim/index.js';
import { hullBattle, roomPlan, roomFacts, planSvg, armsCard, weaponIcon, ROOM_IDS, ARMS_IDS, SETUP_BATTLE } from '../src/client/chooser.js';

test('The Hull button asks for a team fight on the Hull with mixed arms, and the world it gets is that', () => {
  const b = hullBattle(); assert.deepEqual(b, { battle: 'tdm', opts: { map: 'hull', arms: 'mixed' } });
  const w = createWorld({ battle: b.battle, seats: [0], ...b.opts });
  assert.equal(w.map, 'hull'); assert.equal(w.arms, 'mixed');
});
test('every room has a card whose plan is the world\'s own stars, and the Hull\'s has the ship and its gun', () => {
  assert.deepEqual(ROOM_IDS, Object.keys(MAPS));
  for (const m of ROOM_IDS) { const p = roomPlan(m), w = createWorld({ battle: SETUP_BATTLE, seats: [0], map: m }), f = roomFacts(p);
    assert.equal(p.stars.length + p.pieces.length, w.stars.length, m); assert.ok(planSvg(p).startsWith('<svg'), m); assert.equal(f.stars > 0, !isArenaRoom(m), `${m}: an arena is blocks or rocks, and its card counts no stars`); }
  assert.equal(roomPlan('sphere').gates, 120); assert.equal(roomPlan('deep').gates, 220);
  const h = roomPlan('hull'); assert.equal(h.gates, 180); assert.equal(h.guns.length, HULL.guns.length); assert.ok(h.pieces.some(p => p[4] === 'bridge')); assert.equal(roomPlan('steel').round, false);
});
test('a room\'s size is read without leaving the sim on another room', () => {
  const w = createWorld({ battle: SETUP_BATTLE, seats: [0], map: 'sphere' }); roomPlan('deep', w.map); assert.equal(roomPlan('sphere').gates, 120);
});
test('an arms card reads its facts off the rules\' tables', () => {
  assert.deepEqual(ARMS_IDS, Object.keys(LOADOUTS));
  for (const id of ARMS_IDS) { const c = armsCard(id); assert.equal(c.name, LOADOUTS[id].name); assert.ok(c.facts.length >= 1 && c.facts.length <= 3, id); for (const k of c.carries) assert.ok(weaponIcon(k), k); }
  assert.deepEqual(armsCard('guns').facts, [['gun', FIRE_CD]]);
  assert.deepEqual(armsCard('sniper').facts[0], ['m24', M24.cd]);
  assert.deepEqual(armsCard('grenadier').facts[2], ['grenade', LOADOUTS.grenadier.grenades, GRENADE.fuse]);
  const mx = armsCard('mixed'); assert.equal(mx.mixed, true); assert.deepEqual(mx.facts[2], ['swap', MIXED.swapFor]); assert.ok(mx.carries.includes('m24') && mx.carries.includes('grenade'));
  assert.equal(armsCard('nothing'), null);
});
