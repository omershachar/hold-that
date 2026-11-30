// What the HUD says in a room with gravity (the forest): the status line, the hint line and the word for a landing.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { WORDS, gravSurface, gravState, gravStatus, gravHint, gravImpact } from '../src/client/words.js';

const up = { y: 1 }, side = { y: 0 }, trunk = { part: 'trunk' }, bough = { part: 'bough' };
const S = o => ({ contact: null, grab: false, crawl: null, line: null, line2: null, gas: 6, ...o });

test('in the forest nothing is called a wall or a star: the ground, a trunk, a bough, the edge', () => {
  assert.equal(gravSurface('wall', null, 1), 'the ground'); assert.equal(gravSurface('star', trunk, 0), 'a trunk'); assert.equal(gravSurface('star', bough, 1), 'a bough'); assert.equal(gravSurface('wall', null, 0), 'the edge');
  assert.equal(gravStatus(S({ contact: { kind: 'wall', star: null, n: up }, grab: true })), 'Standing on the ground');
  assert.equal(gravStatus(S({ contact: { kind: 'star', star: bough, n: up } })), 'Standing on a bough');
  assert.equal(gravStatus(S({ contact: { kind: 'star', star: trunk, n: side }, grab: true })), 'Holding a trunk');
  assert.equal(gravStatus(S({ contact: { kind: 'star', star: trunk, n: side }, crawl: {} })), 'Climbing a trunk');
  assert.equal(gravStatus(S({ contact: { kind: 'star', star: trunk, n: side } })), 'Against a trunk');
  assert.equal(gravStatus(S({ line2: {} })), 'On a rope'); assert.equal(gravStatus(S()), 'In the air'); assert.equal(gravStatus(S({ contact: { kind: 'wall', star: null, n: up } }), true), 'Staggered');
});

test('the hint line names the move the moment has: the pull on a rope, the roll in the air, Grab at a trunk, and an empty tank', () => {
  assert.equal(gravState(S({ line: {} })), 'rope'); assert.match(gravHint(S({ line: {} })), /it pulls/); assert.match(gravHint(S({ line: {}, gas: 0 })), /tank empty/);
  assert.match(gravHint(S()), /just before you land rolls/); assert.match(gravHint(S({ contact: { kind: 'star', star: trunk, n: side } })), /to hold on/);
  assert.match(gravHint(S({ contact: { kind: 'wall', star: null, n: up } })), /walk .* jump .* rope .* rolls/); assert.match(gravHint(S(), true), /staggered/);
});

test('a landing is named by its tier, and a roll that took one off is named with it', () => {
  assert.equal(gravImpact({ tier: 'stagger', rolled: false }), 'Staggered'); assert.equal(gravImpact({ tier: 'legs', rolled: true }), 'Legs frozen · rolled');
  assert.equal(gravImpact({ tier: 'full', rolled: false }), 'Frozen'); assert.equal(gravImpact({ tier: 'none', rolled: true }), 'Rolled clear'); assert.ok(WORDS.grav.miss && WORDS.grav.broke);
});
