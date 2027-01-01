// What test/keep-rooms.test.mjs plays, and the other process it reads its worlds back in: run by itself, it takes [{ cfg, text, from, seconds, hold }] and answers with the hashes of the seconds after each. Not a test file.
import { createWorld, playScene, step, setCommand, emptyCommand, drainEvents, stateHash, writeWorld, readWorld, GAME_GUNS, GAME_MIND } from '../src/sim/index.js';

// a battle as the game makes one, or a staged scene by its name
export const make = cfg => { const w = cfg.scene ? playScene(cfg.scene) : createWorld({ pilots: 1, seed: 5, crouch: true, stance: true, freeHands: true, handgun: true, roll: true, hands: true, ...GAME_GUNS, mind: GAME_MIND, grenades: true, mines: true, ammo: 3, arms: 'mixed', ...cfg }); drainEvents(w); return w; };
// what the player does in tick i: about, pushing, cutting, shooting, a rope, a hand on what is near. hold: what he keeps doing for the first second
export const play = (w, from, ticks, hold) => { for (let i = from; i < from + ticks; i++) { const c = emptyCommand(), y = i / 90; c.aim = [Math.sin(y), Math.sin(i / 70) * 0.3, -Math.cos(y)]; c.move = [Math.sin(i / 50), 1];
  if (i % 97 === 0) c.push = { dir: c.aim, power: 0.8 }; if (i % 61 === 0) c.slash = true; c.fire = i % 30 < 3; c.grab = i % 200 < 80; c.line = i % 150 > 110 ? 1 : 0; if (hold && i < 60) Object.assign(c, hold); setCommand(w, 0, c); step(w); drainEvents(w); } return w; };
export const seconds = (w, from, n, hold) => Array.from({ length: n }, (_, k) => stateHash(play(w, from + k * 60, 60, hold)));

if (process.argv[1] === import.meta.filename) {
  let text = ''; for await (const part of process.stdin) text += part;
  console.log(JSON.stringify(JSON.parse(text).map(({ cfg, text, from, n, hold }) => { const w = readWorld(make(cfg), text), same = writeWorld(w) === text, at = stateHash(w); return { same, at, hashes: seconds(w, from, n, hold), end: writeWorld(w) }; })));
}
