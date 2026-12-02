// The graded strike in a room with gravity: what a swing does is decided by how it comes in, the blade's speed against the body and how squarely its edge leads (STRIKE in constants.js).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createWorld, step, setCommand, emptyCommand, drainEvents, STRIKE, GRAV, FOREST, EYE, ARC, R } from '../src/sim/index.js';
import { stillBots } from './helpers.mjs';

const forest = () => stillBots(createWorld({ map: 'forest', battle: 'duel', seats: [0], seed: 7 }));
const yawQ = ([x, , z]) => { const y = Math.atan2(-x, -z); return [0, Math.sin(y / 2), 0, Math.cos(y / 2)]; };
// the pilot hangs in the air looking down -Z, flying at `vel`; the other hangs still at [x, z] off the pilot's grip (gravity pulls both alike). One swing, with no keys: it sweeps from the right to the left
// the other faces `yaw` radians round from the pilot's look, moving at out.foe if given; out.ground: both stand on the forest floor instead, the other's grip as high as the pilot's ('foe': only the other, the pilot half a metre over it); out.mash: Slash pressed every tick from the second, for out.ticks ticks. out.score is the duel's score after, out.was before, out.events all that happened
function strike(vel, [x, z], style = 2, yaw = 0, out = {}) {
  const w = forest(), s = w.pilots[0].soldier, e = w.soldiers.find(m => m.army.side !== s.army.side);
  for (const m of [s, e]) { m.vel.set(0, 0, 0); m.spin.set(0, 0, 0); m.grab = false; m.contact = null; m.dormant = false; m.blade = true; m.hand = 'blade'; m.guard = false; }
  e.ai.think = 1e9; const y = out.ground ? FOREST.floor + R : 40; s.pos.set(0, out.ground === 'foe' ? y + 0.5 : y, 0); e.pos.set(x, out.ground ? y : y + EYE - ARC.drop, z); s.vel.set(...vel); if (out.foe) e.vel.set(...out.foe); e.q.set(0, Math.sin(yaw / 2), 0, Math.cos(yaw / 2));
  const ev = []; out.was = [...w.score];
  for (let i = 0; i < (out.ticks || 30); i++) { const c = emptyCommand(); c.aim = [0, 0, -1]; c.q = yawQ([0, 0, -1]); c.slash = out.mash ? i >= 1 : i === 1; c.style = style; setCommand(w, 0, c); step(w); ev.push(...drainEvents(w)); }
  out.score = [...w.score]; out.events = ev;
  return ev.find(x => (x.type === 'cut' || x.type === 'glance') && x.id === e.id);
}
const decisive = h => h && h.type === 'cut' && h.whip;

test('in the forest a swing made standing against a still, unguarded body freezes the legs at most, never the whole suit, whatever the style', () => {
  for (const style of [1, 2, 3]) for (const d of [1, 1.8, 2.5]) for (const x of [-0.8, 0, 0.8]) {
    const h = strike([0, 0, 0], [x, -d], style); assert.ok(h, `style ${style} at ${d} m reaches`);
    assert.ok(!decisive(h), `style ${style} at ${d} m: ${JSON.stringify(h)}`); if (h.type === 'cut') assert.equal(h.part, 'legs', JSON.stringify(h));
  }
});

test('in the forest a swing made flying past a body with the edge leading freezes the whole suit', () => {
  const h = strike([-20, 0, 0], [-3, -2]); // flying left, the way the blade sweeps, past a body ahead on the left (3 m off: the snappy sweep's blade is still gathering speed when it reaches one 2 m off)
  assert.ok(decisive(h), JSON.stringify(h)); assert.ok(h.speed * Math.cos(h.angle * Math.PI / 180) >= STRIKE.decide); assert.ok(h.angle < 45, `edge on: ${h.angle}`);
});

test('in the forest the same flight against the way the blade sweeps does not decide, and faster the blade comes in further along its length and glances', () => {
  const h = strike([20, 0, 0], [3, -1.5]); assert.ok(h && !decisive(h), JSON.stringify(h)); // (3 m off: the long swing's blade would be past a body 2 m off before it got there)
  const g = strike([30, 0, 0], [3, -2]); assert.equal(g && g.type, 'glance', JSON.stringify(g)); assert.ok(g.angle > h.angle + 10, `along the blade: ${g.angle} against ${h.angle}`); // (the snappy sweep's edge leads harder than the long one's: 30 degrees, where the long one slid at 60)
});

test('in the forest a cut and a glance carry the blade’s speed against the body and the angle it came in at', () => {
  for (const h of [strike([30, 0, 0], [3, -2]), strike([-20, 0, 0], [-3, -2])]) { assert.ok(h.speed > 0, JSON.stringify(h)); assert.ok(h.angle >= 0 && h.angle <= 90, JSON.stringify(h)); }
});

test('in a forest duel a standing swing at a still, unguarded foe at its best range, from every side and in every style, never changes the score', () => {
  for (const style of [1, 2, 3]) for (const d of [1.8, 2.4]) for (let k = 0; k < 8; k++) { const o = {}, h = strike([0, 0, 0], [0, -d], style, k * Math.PI / 4, o);
    assert.ok(h, `style ${style} at ${d} m, side ${k}: it lands`); assert.deepEqual(o.score, o.was, `style ${style} at ${d} m, side ${k}: ${JSON.stringify(h)}`); assert.ok(!o.events.some(x => x.type === 'out')); }
});

test('in a forest duel a swing that lands on the arms or the chest short of deciding makes the foe reel instead of freezing anything', () => {
  const o = {}, h = strike([0, 0, 0], [0, -2.2], 2, 0, o); assert.equal(h.type, 'glance', JSON.stringify(h));
  assert.ok(o.events.some(x => x.type === 'stagger' && x.id === h.id && x.t === STRIKE.stagger)); assert.ok(!o.events.some(x => x.type === 'freeze'));
});

test('in a forest duel walking into a strong swing, edge on or straight in, does not change the score', () => {
  for (const [vel, at] of [[[-GRAV.walk, 0, 0], [-2, -1.5]], [[0, 0, -GRAV.walk], [0, -3]]]) { const o = {}, h = strike(vel, at, 3, 0, o);
    assert.ok(h && !decisive(h), JSON.stringify(h)); assert.deepEqual(o.score, o.was); }
});

test('in a forest duel a roll on the ground into a foe walking at you, with a strong swing, does not change the score: two suits on their feet never decide', () => {
  const o = { foe: [0, 0, GRAV.walk], ground: true }, h = strike([0, 0, -GRAV.rollBurst], [0, -3.2], 3, 0, o); assert.ok(h && !decisive(h), JSON.stringify(h)); assert.deepEqual(o.score, o.was);
});

test('in a forest duel a fast pass along the ground decides only from the air: two suits on their feet do not, and a flier over a standing foe does', () => {
  let h = strike([-20, 0, 0], [-3, -2], 2, 0, { ground: true }); assert.ok(h && !decisive(h), JSON.stringify(h));
  h = strike([-20, 1, 0], [-3, -2], 2, 0, { ground: 'foe' }); /* (rising a little: the wind-up's ticks would bring a flier half a metre up down onto the floor first) */ assert.ok(decisive(h), JSON.stringify(h));
});

test('in a forest duel a suit already reeling is not reeled again: quick swings pressed on and on reel it only once it has recovered', () => {
  const o = { mash: true, ticks: 90 }; strike([0, 0, 0], [0, -2.2], 1, 0, o);
  const at = o.events.flatMap((x, i) => x.type === 'stagger' ? [o.events[i - 1].t] : []); // (a stagger's own `t` is how long: when is the glance's just before it)
  const glances = o.events.filter(x => x.type === 'glance').length;
  assert.ok(at.length >= 1, 'the first swing reels'); assert.ok(glances > at.length, `swings landed while it reeled: ${glances} glances, ${at.length} reels`);
  for (let i = 1; i < at.length; i++) assert.ok(at[i] - at[i - 1] >= STRIKE.stagger - 1e-9, JSON.stringify(at));
});

test('in a forest duel a fast pass with the edge leading scores', () => {
  const o = {}, h = strike([-20, 0, 0], [-3, -2], 2, 0, o); assert.ok(decisive(h), JSON.stringify(h)); assert.notDeepEqual(o.score, o.was);
});
