// A battle's `grenades` setting: every soldier, bots too, carries grenades on top of his loadout (the grenadier's count), refilled by his respawn and at his crate, and the bots throw them.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createWorld, step, setCommand, emptyCommand, drainEvents, freezePart, bind, crateAt, LOADOUTS, GATE_Z, STEP, R } from '../src/sim/index.js';
import { createMirror, worldConfig } from '../src/net/protocol.js';
import { configOf } from '../src/sandbox/record.js';
import { run } from './helpers.mjs';

const N = LOADOUTS.grenadier.grenades;
const tdm = o => createWorld({ battle: 'tdm', seats: [0], seed: 3, map: 'steel', ...o });
const cmd = (w, extra = {}) => setCommand(w, 0, { ...emptyCommand(), ...extra });

test('With grenades on every soldier of every loadout, bots too, starts with the grenadier\'s grenades and keeps his own weapons', () => {
  for (const arms of ['standard', 'guns', 'blades', 'sniper', 'grenadier', 'mixed']) {
    const w = tdm({ arms, grenades: true }); assert.equal(w.grenadesOn, true);
    for (const s of w.soldiers) assert.equal(s.grenades, N, `${arms} ${s.id}`);
  }
  const w = tdm({ arms: 'blades', grenades: true }), a = w.pilots[0].soldier; assert.equal(a.hand, 'blade');
  for (let i = 0; i < 3 && a.hand !== 'grenade'; i++) { cmd(w, { swap: true }); step(w); } assert.equal(a.hand, 'grenade', 'the swap key reaches them');
});

test('The grenades setting is true or nothing: any other value leaves the loadout as it was', () => {
  for (const v of [false, 1, 'true', null, undefined, {}]) { const w = tdm({ grenades: v }); assert.ok(!('grenadesOn' in w), String(v)); assert.equal(w.pilots[0].soldier.grenades, 0); }
});

test('A soldier who threw his grenades gets them back when he respawns and at his own crate', () => {
  const w = tdm({ grenades: true }); bind(w); const a = w.pilots[0].soldier;
  a.grenades = 0; freezePart(a, 'torso', null); run(w, 5, () => cmd(w)); assert.ok(!a.full, 'thawed'); assert.equal(a.grenades, N);
  a.grenades = 0; const c = crateAt(w, 0); a.pos.set(c.x + 1, c.y, GATE_Z[0] - (R + 0.05)); a.vel.set(0, 0, 0); run(w, 0.2, () => cmd(w, { grab: true }));
  cmd(w, { grab: true, take: 'standard' }); step(w); assert.equal(a.grenades, N);
});

test('With grenades on the bots of a team fight throw them', () => {
  const w = createWorld({ battle: 'tdm', pilots: 0, seed: 7, map: 'steel', grenades: true }); let thrown = 0;
  for (let i = 0; i < Math.round(90 / STEP); i++) { step(w); thrown += drainEvents(w).filter(e => e.type === 'grenade').length; }
  assert.ok(thrown >= 4, `${thrown} grenades thrown in 90 s`);
  const off = createWorld({ battle: 'tdm', pilots: 0, seed: 7, map: 'steel' }); let none = 0;
  for (let i = 0; i < Math.round(30 / STEP); i++) { step(off); none += drainEvents(off).filter(e => e.type === 'grenade').length; } assert.equal(none, 0);
});

test('The grenades setting reaches the mirror, a recording\'s config and nothing in a world without it', () => {
  const w = tdm({ grenades: true }), c = JSON.parse(JSON.stringify(worldConfig(w)));
  assert.equal(c.grenades, true); assert.equal(createMirror(c).grenadesOn, true); assert.equal(configOf(w).grenades, true);
  assert.ok(!('grenades' in worldConfig(tdm()))); assert.ok(!('grenades' in configOf(tdm())));
});
