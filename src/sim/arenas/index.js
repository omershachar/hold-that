// Every arena: one file a room, made by tools/arena-from-glb.mjs, which writes this list again. Plain data, nothing here reads a model: the rules (and the server, and a replay) take the boxes as they are.
import asteroidField from './asteroid-field.js';
import cargoBay from './cargo-bay.js';
import reactor from './reactor.js';
export const ARENAS = { "asteroid-field": asteroidField, "cargo-bay": cargoBay, "reactor": reactor };
