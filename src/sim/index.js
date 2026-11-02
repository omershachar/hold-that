// Public surface of the simulation. The client, the tests, tools/sim.mjs and a future server import from here only.
export * from './constants.js';
export { BATTLES, TRAINING, OUR_ARMY, DIFF, starLayout } from './battles.js';
export { createWorld, setCommand, step, drainEvents, emptyCommand, takeoverCandidates, canTakeover, countActive, finishTraining, probe, pilotEye, stateHash, isActive } from './world.js';
export { nearestSurface, rayAABB, rayEnv, pushDir, nearestStar } from './physics.js';
export { zoneOf, freezePart, fireRay } from './combat.js';
export { ORDER_NAMES } from './ai.js';
export { bind } from './ctx.js';
