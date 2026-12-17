// Every arena: one file a room, made by tools/arena-from-glb.mjs, which writes this list again. Plain data, nothing here reads a model: the rules (and the server, and a replay) take the boxes as they are.
import asteroidField from './asteroid-field.js';
import canyon from './canyon.js';
import cargoBay from './cargo-bay.js';
import colonnade from './colonnade.js';
import hive from './hive.js';
import reactor from './reactor.js';
import skyline from './skyline.js';
import wheel from './wheel.js';
import wreck from './wreck.js';
export const ARENAS = { "asteroid-field": asteroidField, "canyon": canyon, "cargo-bay": cargoBay, "colonnade": colonnade, "hive": hive, "reactor": reactor, "skyline": skyline, "wheel": wheel, "wreck": wreck };
