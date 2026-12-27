// What the rooms with a street are made of, for cityroom.js to draw: which rooms they are, and for every box of theirs its cloth, its colour and which of its faces are seen. No DOM and no WebGL here, so node --test can read it.
import { CITY, PLAY } from '../sim/index.js';

const STONES = [[1, 0.95, 0.86], [0.93, 0.86, 0.78], [0.86, 0.9, 0.94], [1, 0.98, 0.95]], BRICKS = [[0.78, 0.42, 0.33], [0.68, 0.36, 0.3], [0.86, 0.62, 0.44], [0.62, 0.5, 0.46], [0.9, 0.8, 0.66]], GLASS = [[1, 1, 1], [0.82, 1, 0.98], [0.9, 0.94, 1.05]];
const SLAB = { look: 'trim', top: 'roof', under: 'trim', col: [1, 0.98, 0.94] }, bits = col => ({ look: 'trim', top: 'trim', under: 'trim', col }), MAST = bits([0.5, 0.53, 0.57]), HUT = bits([0.74, 0.76, 0.78]);
const isSlab = s => s.part === 'roof' || s.part === 'bridge', isSmall = s => s.h.x < 3.2 || s.h.y < 2.2;

// the City: a skin a block for a tower, a skin a house for the houses (rd: the room's own dice)
function citySkins(rd) {
  const skins = new Map(), P = CITY.pitch;
  return s => { if (isSlab(s)) return SLAB; if (isSmall(s)) return s.part === 'tower' ? MAST : HUT;
    const i = Math.round(s.c.x / P), j = Math.round(s.c.z / P), key = i + ',' + j + (s.part === 'tower' ? '' : ',' + (s.c.x > i * P) + (s.c.z > j * P)); if (skins.has(key)) return skins.get(key);
    const k = rd(), look = s.part === 'tower' ? k < 0.5 ? 'glass' : 'stone' : k < 0.72 ? 'brick' : 'stone', list = look === 'glass' ? GLASS : look === 'stone' ? STONES : BRICKS, skin = { look, col: list[Math.floor(rd() * list.length)] }; skins.set(key, skin); return skin; };
}
// The Playground: what you run along, kick off and climb is a bare wall, warm and with no window in it, with a pale edge at its top; the towers round it are cool, with windows, no two neighbours alike.
// (its bare walls have no roof slab over them, so their tops are drawn. A tower's two parts lie along the same stretch of z: one skin)
// (the colours are strong on purpose: under the comic look a pale one in the shade goes to the towers' own green)
const BARE = { wall: [1, 0.68, 0.22], alley: [0.95, 0.36, 0.13], ledges: [1, 0.5, 0.15] }, LOW = [[1, 0.5, 0.15], [1, 0.62, 0.24], [1, 0.75, 0.36]].map(bits);
const BARS = bits([0.16, 0.18, 0.22]), STATION = { look: 'bare', col: [0.62, 0.74, 0.95], top: 'roof', cap: 0 }; // (the police station and its cell's bars: a chase's)
function playSkins() {
  const skins = new Map(), bare = {}; for (const k in BARE) bare[k] = { look: 'bare', col: BARE[k], top: k === 'ledges' ? null : 'roof', cap: k === 'ledges' ? 0 : 0.6 };
  return s => { if (isSlab(s)) return SLAB; if (s.part === 'bar') return BARS; if (s.part === 'station') return STATION; const up = s.max.y - PLAY.floor; if (up < 1.5) return LOW[Math.min(LOW.length, Math.round(up / PLAY.low.rise)) - 1]; if (isSmall(s)) return HUT;
    if (s.part === 'building') return s.c.x < PLAY.street.x[0] ? bare.wall : s.c.x < PLAY.alley.x[1] ? bare.alley : bare.ledges;
    const key = s.c.z.toFixed(2) + ',' + s.h.z.toFixed(2); if (!skins.has(key)) { const n = skins.size, look = n % 2 ? 'stone' : 'glass', list = n % 2 ? STONES : GLASS; skins.set(key, { look, col: list[(n >> 1) % list.length] }); } return skins.get(key); };
}
// size, floor: the room's. skins(rd): a function from a box to { look, col, top, under, cap }: its walls' cloth and colour, the cloth of its top and its underside where they are seen, and how many metres of pale edge its walls end in.
// plain: its shopfronts carry no lettering
const ROOMS = { city: { size: CITY.size, floor: CITY.floor, skins: citySkins }, playground: { size: PLAY.size, floor: PLAY.floor, skins: playSkins, plain: true } };
export const cityRoom = map => Object.hasOwn(ROOMS, map) ? ROOMS[map] : null;
