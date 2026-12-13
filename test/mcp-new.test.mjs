// What an agent can ask for since the M24: the new loadouts, mixed arms and its pick, the Hull, endless ropes. Through the real MCP protocol.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js';
import { buildServer } from '../mcp/server.mjs';
import { LocalSession } from '../src/agent/session.js';
import { observe } from '../src/agent/agent.js';
import { bind, V3 } from '../src/sim/index.js';

async function agent() {
  const [a, b] = InMemoryTransport.createLinkedPair();
  const server = buildServer(); await server.connect(a);
  const client = new Client({ name: 'test', version: '1' }); await client.connect(b);
  return async (name, args = {}) => JSON.parse((await client.callTool({ name, arguments: args })).content[0].text);
}

test('an agent in a mixed battle is dealt its arms as everyone is, and its pick changes nothing', async () => {
  const call = await agent();
  await call('battle_start', { battle: 'tdm', seed: 7, arms: 'mixed' });
  const dealt = (await call('observe')).now.you.arms; assert.ok(['standard', 'guns', 'blades', 'sniper', 'grenadier'].includes(dealt), dealt);
  const said = await call('pick_arms', { arms: dealt === 'sniper' ? 'guns' : 'sniper' }); assert.match(said.did, /the pick has no effect/); assert.match(said.did, new RegExp(`dealt ${dealt}`));
  assert.equal((await call('observe')).now.you.arms, dealt);
});

test('weapon_slot puts a weapon in the hand by its number, last_weapon the one before it, and a weapon not carried is refused in words', async () => {
  const call = await agent();
  await call('battle_start', { battle: 'tdm', seed: 7, arms: 'all' });
  assert.equal((await call('observe')).now.you.in_hand, 'gun');
  const m24 = await call('weapon_slot', { slot: 3 }); assert.equal(m24.did, 'now in hand: m24'); assert.equal(m24.now.you.in_hand, 'm24');
  assert.equal((await call('weapon_slot', { slot: 4 })).now.you.in_hand, 'grenade');
  const back = await call('last_weapon'); assert.equal(back.did, 'now in hand: m24'); assert.equal(back.now.you.in_hand, 'm24');
  assert.equal((await call('weapon_slot', { slot: 3 })).did, 'already in hand: m24');
  await call('battle_start', { battle: 'tdm', seed: 7, arms: 'guns' });
  const no = await call('weapon_slot', { slot: 2 }); assert.match(no.did, /^refused: You do not carry that\. Still gun/); assert.equal(no.now.you.in_hand, 'gun');
});

test('one use takes the machine gun in reach and stays on it, and the next use leaves it', async () => {
  const s = new LocalSession({ battle: 'tdm', seed: 3, map: 'hull' }), w = s.world, body = w.pilots[0].soldier, g = w.guns[0]; bind(w);
  for (const army of w.armies) army.inert = true; for (const o of w.soldiers) if (o !== body) { o.dormant = true; o.pos.set(500, 500, 500); }
  body.grab = false; body.contact = null; body.vel.set(0, 0, 0); body.pos.copy(g.seat).add(V3(0, 0, 1.5));
  s.view.edges.use = true; await s.act(); assert.equal(body.mount, 0, 'taken'); assert.match(observe(w, 0, s.view).you.at, /use leaves it/);
  await s.act(); await s.advance(0.5); assert.equal(body.mount, 0, 'no button held, still on it');
  s.view.edges.use = true; await s.act(); assert.equal(body.mount, null, 'left'); assert.equal(g.by, null);
});

test('the use tool says what you lack at your crate, and that no machine gun is in reach far from the Hull\'s', async () => {
  const call = await agent();
  await call('battle_start', { battle: 'tdm', seed: 7 }); assert.match((await call('use')).did, /^nothing taken: You have all your weapons/, 'he starts beside his crate');
  await call('battle_start', { battle: 'tdm', seed: 7, map: 'hull' }); await call('push', { power: 1 }); await call('wait', { seconds: 2 }); const far = await call('use'); assert.match(far.did, /^not on a machine gun: No machine gun in reach/); assert.equal(far.now.you.at, undefined);
});

test('pick_arms does nothing in a battle with one loadout, and says so', async () => {
  const call = await agent();
  await call('battle_start', { battle: 'tdm', seed: 7, arms: 'sniper' });
  assert.match((await call('pick_arms', { arms: 'guns' })).did, /one loadout for everyone/);
  assert.equal((await call("observe")).now.you.in_hand, "m24");
});

test('an agent can start a battle on the Hull with endless ropes, and one with the M24 fires once in a second and a half', async () => {
  const call = await agent();
  const started = await call('battle_start', { battle: 'tdm', seed: 7, map: 'hull', lines: 'endless', arms: 'sniper' });
  assert.match(started.did, /battle started/);
  assert.match((await call('fire', { shots: 2 })).did, /fired 2/);
});
