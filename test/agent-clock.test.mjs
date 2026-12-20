// What an agent is told about the clock is the time the battle really has left
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createWorld, step, STEP, MODES } from '../src/sim/index.js';
import { AgentView, observe } from '../src/agent/agent.js';

test('an agent in a duel reads the duel\'s own time limit on its clock, not the world\'s, as the page does', () => {
  const w = createWorld({ battle: 'duel', seats: [0], seed: 21 }), v = new AgentView(); v.faceRoom(0);
  for (let i = 0; i < 60; i++) step(w);
  const limit = MODES.duel.timeLimit; assert.ok(Number.isFinite(limit) && limit !== w.timeLimit, 'the duel has a limit of its own');
  assert.equal(observe(w, 0, v).hud.clock, Math.round(limit - w.time));
});

test('an agent in an army battle still reads the world\'s time limit', () => {
  const w = createWorld({ battle: '1', seats: [0], seed: 3 }), v = new AgentView(); v.faceRoom(0); step(w);
  assert.equal(observe(w, 0, v).hud.clock, Math.round(w.timeLimit - w.time));
});
