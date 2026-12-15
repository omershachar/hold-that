// The flag carrier's strike, a delayed action (src/sim/windup.js): the slash key while carrying raises the flag, and the blow lands FLAG_STRIKE.windup later.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createWorld, step, setCommand, emptyCommand, drainEvents, freezePart, bind, STEP, EYE, BLADE, ARC, FLAG_STRIKE, V3 } from '../src/sim/index.js';
import { createMirror, applySnapshot, encodeSnapshot, worldConfig } from '../src/net/protocol.js';
import { stillBots } from './helpers.mjs';

const WIND = Math.round(FLAG_STRIKE.windup / STEP);
const cmd = (w, extra = {}) => { const c = emptyCommand(); Object.assign(c, extra); setCommand(w, 0, c); };
const types = w => drainEvents(w).map(e => e.type);
// a capture the flag battle in the cube, the pilot carrying their flag, one foe `gap` m in front of him, everyone else far away and still
function carrier({ gap = 2.4, carry = true } = {}) {
  const w = stillBots(createWorld({ battle: 'ctf', seats: [0], map: 'steel', seed: 3 })); bind(w);
  const me = w.pilots[0].soldier, foe = w.soldiers.find(s => s.army.side === 1), flag = w.flags[1];
  if (carry) { me.pos.copy(flag.home); me.grab = false; me.contact = null; step(w); assert.equal(flag.carrier, me); }
  for (const s of w.soldiers) if (s !== me && s !== foe) s.pos.set(40 + s.id * 3, 50, 0);
  me.pos.set(0, 30, 0); foe.pos.set(0, 30, -gap);
  for (const s of [me, foe]) { s.vel.set(0, 0, 0); s.grab = false; s.contact = null; s.shieldT = -1; s.slashCd = 0; }
  drainEvents(w); return { w, me, foe, flag };
}
// the look from the pilot's eye to a point on the foe, `down` m under his middle
const lookAt = (me, foe, down = 0) => V3().copy(foe.pos).addScaledVector(foe.up, -down).sub(V3().copy(me.pos).addScaledVector(me.up, EYE)).normalize().toArray();
const press = (w, aim, extra = {}) => { cmd(w, { aim, slash: true, ...extra }); step(w); cmd(w, { aim }); };

test('The carrier\'s strike lands when its wind-up ends and not a tick before', () => {
  const { w, me, foe } = carrier(), aim = lookAt(me, foe);
  press(w, aim); assert.ok(me.windup && me.windup.act === 'flag', 'the flag is raised'); assert.ok(types(w).includes('strikeWindup'));
  for (let i = 1; i < WIND; i++) step(w);
  assert.ok(!types(w).includes('slash') && foe.staggerT < w.time && foe.vel.length() < 1e-6, 'nothing has landed during the wind-up');
  step(w); const ev = types(w);
  assert.ok(ev.includes('slash') && ev.includes('stagger'), ev.join()); assert.equal(me.windup, null); assert.ok(foe.vel.z < -1, `the foe is shoved away: ${foe.vel.z.toFixed(2)} m/s`);
});

test('Frozen arms during the wind-up call the strike off, and nothing lands', () => {
  const { w, me, foe } = carrier(), aim = lookAt(me, foe);
  press(w, aim); step(w); freezePart(me, 'arms', foe); drainEvents(w);
  for (let i = 0; i < WIND + 5; i++) step(w);
  const ev = types(w); assert.ok(ev.includes('strikeCancel'), ev.join()); assert.ok(!ev.includes('stagger') && foe.staggerT < w.time); assert.equal(me.windup, null);
});

test('A carrier staggered during his wind-up loses the strike', () => {
  const { w, me, foe } = carrier(), aim = lookAt(me, foe);
  press(w, aim); me.staggerT = w.time + 0.3; step(w); assert.equal(me.windup, null); assert.ok(types(w).includes('strikeCancel'));
});

test('The flag strike is weaker than a sword cut at the same hit: the cut freezes the suit, the flag only makes him reel', () => {
  // the same place, the same look, the same closing speed (over ARC.fly, where a weightless cut freezes) at the moment each lands
  const sword = carrier({ carry: false }), aim = lookAt(sword.me, sword.foe);
  sword.me.vel.set(0, 0, -(ARC.fly + 1)); press(sword.w, aim); assert.ok(sword.foe.full, 'the sword cut freezes the suit whole');
  const flag = carrier(); press(flag.w, aim); for (let i = 1; i < WIND; i++) { flag.me.pos.set(0, 30, 0); flag.me.vel.set(0, 0, 0); step(flag.w); }
  flag.me.pos.set(0, 30, 0); flag.me.vel.set(0, 0, -(ARC.fly + 1)); flag.foe.pos.set(0, 30, -2.4); flag.foe.vel.set(0, 0, 0); step(flag.w);
  assert.ok(!flag.foe.full && !flag.foe.fr.torso && !flag.foe.fr.arms, 'the flag froze nothing'); assert.ok(flag.foe.staggerT > flag.w.time, 'he reels');
});

test('A flag strike on the legs freezes them and puts nobody Out', () => {
  const { w, me, foe } = carrier(), aim = lookAt(me, foe, 1.5);
  press(w, aim); for (let i = 1; i <= WIND; i++) step(w);
  assert.ok(foe.fr.legs && !foe.full && foe.outT == null, 'legs frozen, still in the fight');
});

test('A carrier keeps the flag through his strike, and cannot throw it while it is raised', () => {
  const { w, me, foe, flag } = carrier(), aim = lookAt(me, foe);
  press(w, aim); cmd(w, { aim, throw: true }); step(w); assert.equal(flag.carrier, me, 'the throw is refused during the wind-up');
  cmd(w, { aim }); for (let i = 2; i <= WIND; i++) step(w);
  assert.equal(flag.state, 'carried'); assert.equal(flag.carrier, me); assert.ok(me.slashCd > 0, 'and waits before the next');
});

test('An action with no wind-up happens on the press as before, and a wind-up in its data delays it', () => {
  assert.equal(BLADE.windup, 0);
  const now = carrier({ carry: false }), aim = lookAt(now.me, now.foe);
  press(now.w, aim); assert.ok(types(now.w).includes('slash'), 'a cut lands on the tick of the press'); assert.equal(now.me.windup, null);
  BLADE.windup = 0.1; try {
    const late = carrier({ carry: false }); press(late.w, aim); assert.ok(!types(late.w).includes('slash') && late.me.windup.act === 'cut');
    for (let i = 1; i <= 6; i++) step(late.w); assert.ok(types(late.w).includes('slash'), 'the cut lands 0.1 s later');
  } finally { BLADE.windup = 0; }
});

test('A mirror sees the carrier\'s wind-up from the snapshot, and loses it when the blow lands', () => {
  const { w, me, foe } = carrier(), aim = lookAt(me, foe), m = createMirror(worldConfig(w));
  press(w, aim); applySnapshot(m, JSON.parse(JSON.stringify(encodeSnapshot(w))), 0);
  assert.deepEqual({ ...m.soldiers[me.id].windup, dir: null }, { ...me.windup, dir: null }); assert.ok(m.soldiers[me.id].windup.dir.every((v, i) => Math.abs(v - me.windup.dir[i]) < 1e-3));
  for (let i = 1; i <= WIND; i++) step(w); applySnapshot(m, JSON.parse(JSON.stringify(encodeSnapshot(w))), 0.6);
  assert.equal(m.soldiers[me.id].windup, null); assert.ok(!('windups' in encodeSnapshot(w)), 'nobody winding up, no field');
});
