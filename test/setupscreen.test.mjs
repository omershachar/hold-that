// Modes, the one screen a single-player battle is set up on: its cards, the battle each one starts, the sizes of the sides, and its words.
import test from 'node:test';
import assert from 'node:assert/strict';
import { MODES, MAPS, GRAVITY_MODES, createWorld, cleanBotRespawn } from '../src/sim/index.js';
import { swordDuel, MODE_IDS, ARMY_BATTLE, TEAM_DEFAULT, TEAM_MIN, TEAM_MAX, cleanPick, modeFacts, startPlan, sizes, modePic, teamPic, teamSize, stepTeam, fightTeams, BODY_STAYS, bodyStays, bodiesNormal, bodiesRow, botRespawnOf, nadesRow, grenadesOpt, COMMAND_ROOMS, commandRoom } from '../src/client/setupscreen.js';
import { roomPlan, planSvg, hullBattle } from '../src/client/chooser.js';
import { WORDS } from '../src/client/words.js';

test('there is a card for the Hull, for every fight in the rules, for the Command Range and for the armies, each with a picture, a name and a line', () => {
  assert.deepEqual(MODE_IDS, ['hull', ...Object.keys(MODES), 'command', 'army']);
  for (const k of MODE_IDS) { const f = modeFacts(k);
    assert.ok(modePic(k).startsWith('<svg'), k); assert.ok(WORDS.modes.names[k] || f.def.name, k);
    assert.equal(typeof WORDS.modes.cards[k]({ ...sizes(k), scoreTo: f.def.scoreTo, waves: f.def.waves }), 'string', k); assert.ok(!/undefined|NaN/.test(WORDS.modes.cards[k]({})), k); }
  assert.equal(modePic('nothing'), '');
});

test('Start asks for the standard army battle, a fight by its key and your side, and the Hull as the team fight on its room with mixed arms', () => {
  assert.equal(ARMY_BATTLE, 0); assert.deepEqual(startPlan({ mode: 'army', side: 1 }), { battle: 0, opts: {} });
  for (const k of Object.keys(MODES)) for (const side of [0, 1]) assert.deepEqual(startPlan({ mode: k, side }), { battle: k, opts: { side } });
  const h = hullBattle(); assert.deepEqual(startPlan({ mode: 'hull', side: 1 }), { battle: h.battle, opts: { side: 0, ...h.opts } });
  const w = createWorld({ battle: startPlan({ mode: 'hull', side: 0 }).battle, seats: [0], map: 'sphere', arms: 'guns', ...startPlan({ mode: 'hull', side: 0 }).opts });
  assert.equal(w.map, 'hull'); assert.equal(w.arms, 'mixed'); assert.equal(w.arena, 'tdm');
});

test('only the Hull fixes its room and its arms, only a fight offers a side, and only the team fights and the Hull are sized', () => {
  for (const k of MODE_IDS) { const f = modeFacts(k); assert.equal(f.room, k === 'hull' ? 'hull' : null, k); assert.equal(f.arms, k === 'hull' ? 'mixed' : null, k); assert.equal(!!f.sides, !['army', 'hull', 'command'].includes(k), k); assert.equal(f.sized, ['hull', 'tdm', 'ctf', 'comet'].includes(k), k); }
  assert.deepEqual(modeFacts('survival').sides, ['Survivors', 'The Drift']);
});

test('with nothing stored the pick is the Hull, which is what Play starts; a pick stored as the drills is the armies', () => {
  assert.deepEqual(cleanPick(null), { mode: 'hull', side: 0 }); assert.deepEqual(cleanPick({ mode: 'hunt', side: 7 }), { mode: 'hull', side: 0 }); assert.deepEqual(cleanPick({ mode: 'ctf', side: 1 }), { mode: 'ctf', side: 1 });
  assert.deepEqual(cleanPick({ mode: 'drill', side: 0 }), { mode: 'army', side: 0 });
  const p = startPlan(cleanPick(null)); assert.equal(p.battle, 'tdm'); assert.equal(p.opts.map, 'hull'); assert.equal(p.opts.arms, 'mixed');
});

test('a side is four until a size is chosen, and minus and plus each change it by one from the first press', () => {
  assert.equal(TEAM_DEFAULT, 4); assert.equal(teamSize(null), 4); assert.equal(teamSize(undefined), 4); assert.equal(teamSize(7), 7); assert.equal(teamSize(40), TEAM_MAX); assert.equal(teamSize(0), TEAM_MIN);
  assert.equal(stepTeam(null, -1), 3); assert.equal(stepTeam(null, 1), 5); assert.equal(stepTeam(8, -1), 7); assert.equal(stepTeam(8, 1), 9);
  assert.equal(stepTeam(TEAM_MIN, -1), TEAM_MIN); assert.equal(stepTeam(TEAM_MAX, 1), TEAM_MAX);
  assert.deepEqual(sizes('tdm'), { ours: 4, theirs: 4 }); assert.deepEqual(sizes('ctf', [null, null]), { ours: 4, theirs: 4 }); assert.deepEqual(sizes('hull', [null, 6]), { ours: 4, theirs: 6 });
  assert.deepEqual(sizes('tdm', [6, 6]), { ours: 6, theirs: 6 }, 'a size already chosen is kept');
});

test('the sizes shown are the sides the world will have: stored sizes in a team fight, the rules\' own in every other battle', () => {
  assert.deepEqual(sizes('duel', [3, 9]), { ours: 1, theirs: 1 }); assert.deepEqual(sizes('army', [3, 9]), { ours: 40, theirs: 40 }); assert.deepEqual(sizes('survival', [3, 9]).ours, MODES.survival.team);
  assert.deepEqual(fightTeams('tdm', 0, [3, 9]), [3, 9]); assert.deepEqual(fightTeams('tdm', 1, [3, 9]), [9, 3], 'yours is the side you are on'); assert.deepEqual(fightTeams('ctf', 0), [4, 4]);
  for (const b of ['duel', 'survival', 'hunt', 0, 'train']) assert.equal(fightTeams(b, 0, [3, 9]), undefined, String(b));
  for (const [k, side, teams] of [['duel', 0, [3, 9]], ['tdm', 0, [null, null]], ['tdm', 1, [3, 9]], ['ctf', 0, [2, null]], ['hull', 0, [8, 8]], ['army', 0, [8, 12]]]) { const p = startPlan({ mode: k, side }), n = sizes(k, teams), mine = p.opts.side ?? 0;
    const w = createWorld({ battle: p.battle, ...(k === 'army' ? { pilots: 1 } : { seats: [mine] }), team: fightTeams(p.battle, mine, teams), ...(p.opts.map ? { map: p.opts.map, arms: p.opts.arms } : {}) });
    assert.equal(w.soldiers.filter(s => s.army.side === mine).length, n.ours, `${k} ours`); assert.equal(w.soldiers.filter(s => s.army.side !== mine).length, n.theirs, `${k} theirs`); }
});

test('a side is drawn as one figure a soldier, and an army as a block of dots', () => {
  for (const n of [1, 2, 4, 8, 16]) for (const cls of ['ours', 'foe']) { const s = teamPic(n, cls); assert.equal(s.split('<g ').length - 1, n, `${n} figures`); assert.ok(s.includes(`class="${cls}"`)); }
  const a = teamPic(40, 'ours'); assert.equal(a.split('<circle').length - 1, 40); assert.ok(!a.includes('<g ')); assert.ok(a.includes('tpic block'));
  assert.equal(teamPic(0, 'ours'), '');
});

test('the words of the screen: the line under the cards, the line under Play, and nothing that names a drill', () => {
  const L = WORDS.modes.line;
  assert.equal(L.duel({ ours: 1, theirs: 1, scoreTo: 5, bots: 'Even' }), 'You against one bot. First to 5. Even bots.');
  assert.match(L.tdm({ ours: 2, theirs: 6, scoreTo: 30, bots: 'Hard' }), /^You and 1 bot against 6\. First to 30 freezes\. Hard bots\.$/);
  assert.match(L.survival({ ours: 4, waves: 10, side: 0 }), /^You and 3 bots against 10 waves/); assert.match(L.survival({ side: 1 }), /^You are the Drift/);
  for (const k of MODE_IDS) assert.ok(!/undefined|NaN/.test(L[k]({})), k);
  assert.equal(WORDS.modes.cards.tdm({ ours: 4, theirs: 4, scoreTo: 30 }), '4 a side. First to 30 freezes.'); assert.equal(WORDS.modes.cards.hull({ ours: 3, theirs: 5 }), '3 against 5 on a ship, with a machine gun.');
  assert.equal(WORDS.modes.play({ name: 'The Hull', ours: 4, theirs: 4 }), 'The Hull · 4 against 4'); assert.equal(WORDS.modes.play({ name: 'Duel' }), 'Duel');
  assert.equal(WORDS.modes.names.army, 'Armies');
  const said = JSON.stringify([WORDS.title, WORDS.modes, WORDS.end, WORDS.first], (k, v) => typeof v === 'function' ? v({}) : v);
  assert.ok(!/\bdrills?\b(?! hall)|standings|unlock/i.test(said), said.match(/.{0,30}(\bdrills?\b(?! hall)|standings|unlock).{0,30}/i)?.[0]);
});

test('a room\'s card draws the stars of the fight that is picked, not the team fight\'s', () => {
  const duel = roomPlan('sphere', null, 'duel'), tdm = roomPlan('sphere'), w = createWorld({ battle: 'duel', seats: [0], map: 'sphere' });
  assert.equal(duel.stars.length, w.stars.length); assert.notEqual(duel.stars.length, tdm.stars.length);
  for (const m of Object.keys(MAPS)) for (const b of [0, 1, 2, ...Object.keys(MODES)]) assert.ok(planSvg(roomPlan(m, null, b)).startsWith('<svg'), `${m} ${b}`);
  for (const m of Object.keys(MAPS)) assert.equal(typeof WORDS.modes.rooms[m], 'string', m);
});

test('the giants have no card: Modes is the floating room\'s fights only', () => {
  for (const k of Object.keys(GRAVITY_MODES)) { assert.ok(!MODE_IDS.includes(k), k); assert.equal(cleanPick({ mode: k }).mode, 'hull', k); }
});

test('Bodies stay is a row of the duel and the team fights only (Comet among them), and its choice reaches the world as botRespawn', () => {
  assert.deepEqual(MODE_IDS.filter(bodiesRow), ['duel', 'tdm', 'ctf', 'comet']);
  for (const k of ['duel', 'tdm', 'ctf', 'comet']) {
    assert.equal(botRespawnOf(k, null), undefined, k); assert.equal(startPlan({ mode: k, side: 0 }, null).opts.botRespawn, undefined, k);
    for (const v of bodyStays(k).filter(v => v != null)) { assert.equal(botRespawnOf(k, v), v); const p = startPlan({ mode: k, side: 0 }, v); assert.equal(p.opts.botRespawn, v);
      assert.equal(createWorld({ battle: p.battle, seats: [0], map: 'sphere', ...p.opts }).botRespawn, v, `${k} ${v}`); }
  }
  // anything stored that is no choice of the row's is Normal, and a card without the row ignores it
  for (const v of [7, '20', -1, undefined, 120]) assert.equal(botRespawnOf('duel', v), undefined, String(v));
  for (const k of ['hull', 'survival', 'army']) { assert.equal(botRespawnOf(k, 20), undefined, k); assert.equal(startPlan({ mode: k, side: 0 }, 20).opts.botRespawn, undefined, k); }
});

test('Bodies stay offers the duel its 3 s, 10 and 20, and a team fight its 20 s, 60 and 120, each a stay the rules take, and no second button for Normal\'s own seconds', () => {
  assert.deepEqual(BODY_STAYS.duel, [null, 10, 20]); assert.deepEqual(BODY_STAYS.team, [null, 60, 120]);
  for (const k of ['duel', 'tdm', 'ctf', 'comet']) { const row = bodyStays(k), shown = row.map(v => WORDS.modes.bodiesOpts({ s: v, normal: bodiesNormal(k) }));
    assert.equal(new Set(shown).size, row.length, `${k}: ${shown}`);
    for (const v of row) if (v != null) assert.equal(cleanBotRespawn(v), v, `${k} ${v}`); }
  assert.deepEqual(bodyStays('duel').map(v => WORDS.modes.bodiesOpts({ s: v, normal: bodiesNormal('duel') })), ['3 s', '10 s', '20 s']);
  assert.deepEqual(bodyStays('tdm').map(v => WORDS.modes.bodiesOpts({ s: v, normal: bodiesNormal('tdm') })), ['20 s', '60 s', '120 s']);
  assert.deepEqual(bodyStays('hull'), []);
});

test('Grenades is a row of the same cards as Bodies stay, and On asks the world for grenades: true', () => {
  assert.deepEqual(MODE_IDS.filter(nadesRow), ['duel', 'tdm', 'ctf', 'comet']);
  for (const k of ['duel', 'tdm', 'ctf', 'comet']) { assert.equal(startPlan({ mode: k, side: 0 }, null, true).opts.grenades, true, k); assert.equal(startPlan({ mode: k, side: 0 }, null, false).opts.grenades, undefined, k); }
  for (const k of ['hull', 'survival', 'army']) assert.equal(startPlan({ mode: k, side: 0 }, null, true).opts.grenades, undefined, k);
  for (const v of [1, 'true', null, undefined]) assert.equal(grenadesOpt('duel', v), undefined, String(v));
  assert.equal(WORDS.modes.nadesOpts({ on: true }), 'On'); assert.equal(WORDS.modes.nadesOpts({ on: false }), 'Off');
});

test('Bodies stay\'s Normal says what the rules do: the duel\'s own respawn in a duel, 20 s in a team fight', async () => {
  const { bodiesNormal } = await import('../src/client/setupscreen.js'), { WORDS } = await import('../src/client/words.js'), { MODES } = await import('../src/sim/index.js');
  assert.equal(WORDS.modes.bodiesOpts({ s: null, normal: bodiesNormal('duel') }), `${MODES.duel.respawn} s`);
  assert.equal(WORDS.modes.bodiesOpts({ s: null, normal: bodiesNormal('tdm') }), '20 s'); assert.equal(WORDS.modes.bodiesOpts({ s: 40, normal: 3 }), '40 s');
});

test('the Command Range card starts the endless battle of our army and still targets, in the Steel Cube or the Sphere only, with no bots to set', () => {
  assert.deepEqual(startPlan({ mode: 'command', side: 1 }), { battle: 'command', opts: {} });
  const f = modeFacts('command'); assert.deepEqual(f.rooms, ['steel', 'sphere']); assert.equal(f.bots, false); assert.equal(f.def.endless, true);
  assert.deepEqual(sizes('command'), { ours: 40, theirs: 6 });
  assert.deepEqual(['steel', 'sphere', 'deep', 'hull', undefined].map(commandRoom), ['steel', 'sphere', 'sphere', 'sphere', 'sphere']);
  for (const map of COMMAND_ROOMS) { const w = createWorld({ battle: 'command', pilots: 1, map }); assert.equal(w.map, map); assert.equal(w.arena, null); assert.equal(w.armies[1].soldiers.length, sizes('command').theirs); }
});

test("the title's Sword duel is a duel in the dojo, blades only, one against one, with the player's own bot level", async () => {
  const p = swordDuel(); assert.equal(p.battle, 'duel');
  assert.deepEqual(p.opts, { side: 0, map: 'dojo', team: 1, arms: 'blades' }); assert.ok(!('diff' in p.opts));
  assert.ok(WORDS.title.sword && WORDS.title.swordLine);
  const html = (await import('node:fs')).readFileSync(new URL('../index.html', import.meta.url), 'utf8');
  assert.match(html, /id="swordBtn"[^>]*class="menu-item sub"|class="menu-item sub" id="swordBtn"/);
  const w = createWorld({ battle: p.battle, mind: 1, pilots: 1, seats: [0], ...p.opts }); assert.equal(w.map, 'dojo');
});
