// Modes, the one screen a single-player battle is set up on: its cards, the battle each one starts, and its words.
import test from 'node:test';
import assert from 'node:assert/strict';
import { MODES, BATTLES, MAPS, createWorld } from '../src/sim/index.js';
import { MODE_IDS, cleanPick, modeFacts, startPlan, sizes, modePic } from '../src/client/setupscreen.js';
import { roomPlan, planSvg, hullBattle } from '../src/client/chooser.js';
import { WORDS } from '../src/client/words.js';

test('there is a card for the drills, for every fight in the rules and for the Hull, each with a picture, a name and a line', () => {
  assert.deepEqual(MODE_IDS, ['drill', ...Object.keys(MODES), 'hull']);
  for (const k of MODE_IDS) { const f = modeFacts(k, 0);
    assert.ok(modePic(k).startsWith('<svg'), k); assert.ok(WORDS.modes.names[k] || f.def.name, k);
    assert.equal(typeof WORDS.modes.cards[k]({ team: f.team, scoreTo: f.def.scoreTo, waves: f.def.waves }), 'string', k); assert.ok(!/undefined|NaN/.test(WORDS.modes.cards[k]({})), k); }
  assert.equal(modePic('nothing'), '');
});

test('Start asks for the battle the old screens asked for: a drill by its number, a fight by its key and your side, the Hull as its button did', () => {
  for (let i = 0; i < BATTLES.length; i++) assert.deepEqual(startPlan({ mode: 'drill', side: 1 }, i), { battle: i, opts: {} });
  for (const k of Object.keys(MODES)) for (const side of [0, 1]) assert.deepEqual(startPlan({ mode: k, side }, 2), { battle: k, opts: { side } });
  const h = hullBattle(); assert.deepEqual(startPlan({ mode: 'hull', side: 1 }, 0), { battle: h.battle, opts: { side: 0, ...h.opts } });
  const w = createWorld({ battle: startPlan({ mode: 'hull', side: 0 }).battle, seats: [0], map: 'sphere', arms: 'guns', ...startPlan({ mode: 'hull', side: 0 }).opts });
  assert.equal(w.map, 'hull'); assert.equal(w.arms, 'mixed'); assert.equal(w.arena, 'tdm');
});

test('only the Hull fixes its room and its arms, and only a fight offers a side', () => {
  for (const k of MODE_IDS) { const f = modeFacts(k, 0); assert.equal(f.room, k === 'hull' ? 'hull' : null, k); assert.equal(f.arms, k === 'hull' ? 'mixed' : null, k); assert.equal(!!f.sides, k !== 'drill' && k !== 'hull', k); }
  assert.deepEqual(modeFacts('survival').sides, ['Survivors', 'The Drift']);
});

test('a stored pick that names no card of today\'s becomes the drills on Kestrel\'s side', () => {
  assert.deepEqual(cleanPick(null), { mode: 'drill', side: 0 }); assert.deepEqual(cleanPick({ mode: 'hunt', side: 7 }), { mode: 'drill', side: 0 }); assert.deepEqual(cleanPick({ mode: 'ctf', side: 1 }), { mode: 'ctf', side: 1 });
});

test('the line under the cards counts the sides the world will have', () => {
  assert.deepEqual(sizes('duel', 0), { ours: 1, theirs: 1 }); assert.deepEqual(sizes('drill', 2), { ours: 40, theirs: 80 }); assert.deepEqual(sizes('tdm', 0, [3, null]), { ours: 3, theirs: 4 }); assert.deepEqual(sizes('ctf', 0), { ours: 4, theirs: 4 }); assert.deepEqual(sizes('hull', 0), { ours: 4, theirs: 4 });
  for (const [k, drill, teams] of [['duel', 0, [null, null]], ['tdm', 0, [3, 9]], ['drill', 2, [null, null]], ['drill', 0, [8, 12]]]) { const p = startPlan({ mode: k, side: 0 }, drill), n = sizes(k, drill, teams);
    const w = createWorld({ battle: p.battle, ...(k === 'drill' ? { pilots: 1 } : { seats: [0] }), ...(teams[0] == null && teams[1] == null ? {} : { team: teams }) });
    assert.equal(w.soldiers.filter(s => s.army.side === 0).length, n.ours, `${k} ours`); assert.equal(w.soldiers.filter(s => s.army.side !== 0).length, n.theirs, `${k} theirs`); }
  const L = WORDS.modes.line;
  assert.equal(L.duel({ ours: 1, theirs: 1, scoreTo: 5, bots: 'Even' }), 'You against one bot. First to 5 freezes. Bots: Even.');
  assert.match(L.tdm({ ours: 2, theirs: 6, scoreTo: 30, bots: 'Hard' }), /^You and 1 bot against 6\. First to 30 freezes/);
  assert.match(L.survival({ ours: 4, waves: 10, side: 0 }), /^You and 3 bots hold the fort against 10 waves/); assert.match(L.survival({ side: 1 }), /^You are one of the Drift/);
  for (const k of MODE_IDS) assert.ok(!/undefined|NaN/.test(L[k]({})), k);
});

test('a room\'s card draws the stars of the fight that is picked, not the team fight\'s', () => {
  const duel = roomPlan('sphere', null, 'duel'), tdm = roomPlan('sphere'), w = createWorld({ battle: 'duel', seats: [0], map: 'sphere' });
  assert.equal(duel.stars.length, w.stars.length); assert.notEqual(duel.stars.length, tdm.stars.length);
  for (const m of Object.keys(MAPS)) for (const b of [0, 1, 2, ...Object.keys(MODES)]) assert.ok(planSvg(roomPlan(m, null, b)).startsWith('<svg'), `${m} ${b}`);
  for (const m of Object.keys(MAPS)) assert.equal(typeof WORDS.modes.rooms[m], 'string', m);
});
