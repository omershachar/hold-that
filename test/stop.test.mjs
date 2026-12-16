// Everyone else stopped (src/sim/stop.js), in a battle of your own: they hang where they are, you go on, what you do to them is kept for when they go on, and nothing of it is there in any other world.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createWorld, step, setCommand, emptyCommand, stateHash, drainEvents, STEP } from '../src/sim/index.js';

const go = (w, n, cmd = {}) => { for (let i = 0; i < n; i++) { setCommand(w, 0, { ...emptyCommand(), ...(i === 0 ? cmd : {}) }); step(w, STEP); } return w; };
const still = on => ({ sbx: [{ op: 'still', on }] }), spots = w => w.soldiers.filter(s => s.pilot == null).map(s => s.pos.toArray());
const own = o => createWorld({ battle: 'tdm', seats: [0], seed: 5, own: true, ...o });

for (const [name, o] of [['a team fight', {}], ['the army', { battle: 0, seats: undefined }], ['the horde', { battle: 'survival' }], ['a wood with giants', { map: 'forest' }], ['flags', { battle: 'ctf' }]])
  test(`${name}: everyone stops where he is, and goes on with the speed he had`, () => {
    const w = go(own(o), 420), other = go(own(o), 420);
    go(w, 1, still(true)); const at = spots(w), left = w.timeLimit - w.time, giants = (w.giants || []).map(g => g.pos.toArray());
    go(w, 600); assert.deepEqual(spots(w), at); assert.ok(Math.abs(w.timeLimit - w.time - left) < 1e-6, 'the clock stood'); assert.deepEqual((w.giants || []).map(g => g.pos.toArray()), giants);
    go(w, 1, still(false)); go(other, 1); let same = 0, all = 0; for (const s of w.soldiers) if (s.pilot == null && !s.dormant) { all++; if (s.vel.distanceTo(other.soldiers[s.id].vel) < 1.5) same++; } assert.ok(same >= all * 0.8, `${same} of ${all} go on as if nothing had been`);
    go(w, 120); assert.notDeepEqual(spots(w), at); assert.ok(w.soldiers.every(s => !s.held && s.pos.toArray().every(Number.isFinite)));
  });
test('a suit that is out stays out as long as it would have, however long everybody stood', () => {
  const w = go(own(), 300), s = w.soldiers.find(m => m.army.side === 1 && m.pilot == null); go(w, 1, { sbx: [{ op: 'set', id: s.id, ice: 'torso' }] }); go(w, 30); assert.ok(s.full && s.respawnAt != null);
  const wait = s.respawnAt - w.time; go(w, 1, still(true)); go(w, 1200); assert.ok(s.full); go(w, 1, still(false)); assert.ok(Math.abs(s.respawnAt - w.time - wait) < 0.1);
});
test('the same commands give the same battle, stopped or not', () => {
  const play = () => stateHash(go(go(go(own(), 200, {}), 200, still(true)), 200, still(false))); assert.equal(play(), play());
});
test('a world that is not yours refuses it, and a world that may be stopped but never was is the same as one that may not', () => {
  const w = createWorld({ battle: 'tdm', seats: [0], seed: 5 }); go(w, 10, still(true)); assert.ok(!w.still); assert.ok(drainEvents(w).some(e => e.type === 'deny'));
  assert.equal(stateHash(go(own(), 600)), stateHash(go(createWorld({ battle: 'tdm', seats: [0], seed: 5 }), 600)));
});
test('a bot put in while everyone stands stands too, and fights when they go on', () => {
  const w = go(own(), 60); go(w, 1, still(true)); go(w, 2, { sbx: [{ op: 'bot', at: [0, 0, 0], side: 1 }] }); const b = w.soldiers.at(-1), at = b.pos.toArray(); go(w, 120); assert.ok(b.held); assert.deepEqual(b.pos.toArray(), at);
  go(w, 1, still(false)); go(w, 240); assert.ok(b.pos.distanceTo({ x: at[0], y: at[1], z: at[2] }) > 0.5);
});
test('the battle given no end goes on past its score, and given its end back has the time left that it had', () => {
  const w = go(own(), 60), left = w.def.timeLimit - w.time; go(w, 1, { sbx: [{ op: 'endless' }] }); assert.equal(w.def.scoreTo, Infinity); go(w, 300); go(w, 1, { sbx: [{ op: 'endless', on: false }] });
  assert.ok(Number.isFinite(w.def.scoreTo)); assert.ok(Math.abs(w.def.timeLimit - (w.time - w.stopT) - left) < 0.1);
});
test('everyone is given other weapons at once, from a mixed battle to one kind and back, and the fight goes on', () => {
  for (const arms of ['standard', 'mixed']) { const w = go(own({ arms }), 200); for (const kit of [{ arms: 'blades' }, { arms: 'mixed', grenades: true }, { arms: 'sniper', mines: true, grenades: false }]) { go(w, 1, { sbx: [{ op: 'kit', ...kit }] }); assert.equal(w.arms, kit.arms); if (kit.arms === 'blades') assert.ok(w.soldiers.every(s => s.hand === 'blade' || !s.hand)); if (kit.mines) assert.ok(w.soldiers.some(s => s.mines > 0)); go(w, 300); } stateHash(w); }
});
test('magazines are given and taken away in the middle of a fight, and the frozen float as long as they are told to', () => {
  const w = go(own({ arms: 'guns' }), 120); assert.ok(w.ammo == null); go(w, 1, { sbx: [{ op: 'kit', mags: 1 }] }); assert.equal(w.ammo, 1); assert.ok(w.soldiers.every(s => s.am && s.am.gun)); go(w, 600); go(w, 1, { sbx: [{ op: 'kit', mags: -1 }] }); assert.ok(w.ammo == null); assert.ok(w.soldiers.every(s => !s.am)); go(w, 300); stateHash(w);
  for (const [s, want] of [[60, 60], [null, 20]]) { const b = go(own(), 60), m = b.soldiers.find(x => x.army.side === 1); go(b, 1, { sbx: [{ op: 'bodies', s }, { op: 'set', id: m.id, ice: 'torso' }] }); assert.ok(Math.abs(m.respawnAt - b.time - want) < 0.1, `${m.respawnAt - b.time}`); }
  const w2 = go(own(), 10); go(w2, 1, { sbx: [{ op: 'bodies', s: 'x' }, { op: 'kit', mags: 99 }] }); assert.ok(!drainEvents(w2).some(e => e.type === 'sbx'));
});
