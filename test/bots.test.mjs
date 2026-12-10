// One interface: a bot's brain only fills in the command a pilot sends, and one function applies it. So a seat does not care who is in it.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createWorld, step, setCommand, setPilotConnected, stateHash, emptyCommand, bind, PILOT_CRAWL, STEP, MODES } from '../src/sim/index.js';

// the same seed twice: in one a bot flies the soldier, the seat's owner gone from the start; in the other a pilot sends, tick by tick, the commands that bot wrote
function replay(opts, seconds) {
  const seats = opts.seats || [0], a = createWorld({ ...opts, seats }), b = createWorld({ ...opts, seats }), s = a.pilots[0].soldier, n = Math.round(seconds / STEP);
  bind(a); setPilotConnected(a, 0, false); assert.equal(s.pilot, null, 'a bot has the seat'); assert.equal(b.pilots[0].soldier.pilot, 0, 'a person has the other');
  let moved = 0;
  for (let i = 0; i < n && !a.result; i++) {
    const c = JSON.parse(JSON.stringify(s.ai.cmd)); if (c.push || c.fire || c.slash) moved++;
    step(a); setCommand(b, 0, c); step(b);
    assert.equal(stateHash(b), stateHash(a), `the same world at tick ${i}`);
  }
  assert.ok(moved > 0, 'the seat did something'); return moved;
}
test('a bot\'s command stream, sent by a pilot, is the same battle to the last bit: duel, blades, a whole drill', () => {
  for (const seed of [5, 6]) {
    // (a frozen bot stays out longer than a pilot unless the battle says otherwise, BOT_RESPAWN.out: here it says the mode's, so the seat comes back at one time whoever is in it)
    replay({ battle: 'duel', seed, map: 'sphere', botRespawn: MODES.duel.respawn }, 45);
    replay({ battle: 'duel', seed, map: 'steel', arms: 'blades', botRespawn: MODES.duel.respawn }, 45);
    replay({ battle: 0, seed, map: 'sphere' }, 30);
  }
});
test('the brain has no hands of its own: it reaches the world through its command, and the rules do not ask who sent it', () => {
  const ai = readFileSync(new URL('../src/sim/ai.js', import.meta.url), 'utf8'), rules = ['physics', 'line'].map(f => readFileSync(new URL(`../src/sim/${f}.js`, import.meta.url), 'utf8')).join('\n');
  for (const act of ['push', 'kickThrough', 'pushOffBody', 'grabBody', 'releaseBody', 'slash', 'throwBlade', 'fireLine', 'releaseLine', 'draw', 'launch', 'fireRay', 'startAbsorb']) assert.ok(!new RegExp(`[^.\\w]${act}\\(`).test(ai), `ai.js calls ${act}`);
  assert.ok(!/\bs\.(vel|grab|crawl|wantGrab|aim|charge|up|fwd|q|tucked)\b(\.\w+\()?\s*=[^=]/.test(ai), 'ai.js writes a body directly');
  assert.ok(!/pilot == null/.test(rules), 'a rule that asks whether anyone is flying');
});
test('a bot crawls with a player\'s hands', () => {
  const w = createWorld({ battle: 'tdm', seats: [], seed: 5, map: 'sphere' }); bind(w); let crawl = 0;
  for (let i = 0; i < 40 / STEP; i++) { step(w); w.events.length = 0; for (const s of w.soldiers) if (s.crawl && !s.fr.arms && !s.fr.legs) crawl = Math.max(crawl, s.crawl.length()); }
  assert.ok(crawl > PILOT_CRAWL * 0.9 && crawl < PILOT_CRAWL * 1.01, `a crawl goes at ${crawl}`);
});
test('a pilot gone: the seat goes on from where they left it, and comes back the same way', () => {
  const w = createWorld({ battle: 'duel', seats: [0], seed: 5, map: 'sphere' }); bind(w); const s = w.pilots[0].soldier, aim = [0.6, 0, -0.8]; const c = emptyCommand(); c.aim = aim; c.line = 0; c.grab = true; setCommand(w, 0, c); step(w);
  setPilotConnected(w, 0, false); assert.deepEqual(s.ai.cmd.aim, aim, 'looking where they looked'); assert.equal(s.ai.cmd.grab, false, 'nothing held down');
  for (let i = 0; i < 300; i++) step(w); assert.ok(s.ai.goal, 'the brain has it');
  setPilotConnected(w, 0, true); assert.equal(s.pilot, 0); assert.equal(s.ai.goal, null); const was = s.pos.clone(); setCommand(w, 0, emptyCommand()); step(w); assert.ok(s.pos.distanceTo(was) < 1, 'no jump');
});
