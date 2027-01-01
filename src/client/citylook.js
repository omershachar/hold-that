// What the rooms with a street are made of, for cityroom.js to draw: which rooms they are, and for every box of theirs its cloth, its colour and which of its faces are seen. No DOM and no WebGL here, so node --test can read it.
import { CITY, PLAY, ROOFS, OPEN, HOME } from '../sim/index.js';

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
// The Rooftops: the two roofs you play on are warm bare walls, the flag towers pale stone, every other tower a skin of its own (a tower's parts share its middle)
function roofSkins(rd) {
  const skins = new Map(); return s => { if (isSlab(s)) return SLAB; if (isSmall(s)) return HUT; if (s.part === 'building') return { look: 'bare', col: Math.abs(s.c.z) < 1 ? BARE.ledges : BARE.wall, top: null, cap: 0 };
    const key = s.c.x + ',' + s.c.z; if (!skins.has(key)) { const flag = !s.c.z && Math.abs(s.c.x) === ROOFS.pitch * 2, k = rd(), look = flag ? 'stone' : k < 0.5 ? 'glass' : k < 0.8 ? 'stone' : 'brick', list = look === 'glass' ? GLASS : look === 'stone' ? STONES : BRICKS; skins.set(key, { look, col: flag ? STONES[3] : list[Math.floor(rd() * list.length)] }); } return skins.get(key); };
}
// The Open City: the Playground and the Rooftops as they are drawn at home; the old town of rough stone, timbered houses and red tiles; the wood; and streets where every tower and house has a skin of its own
// foot: false: a wall that stands on the ground and has no shopfront
const own = (look, col, more) => ({ look, col, foot: false, top: look, under: look, cap: 0, ...more }), PLASTER = [[1, 0.93, 0.78], [0.98, 0.84, 0.62], [0.93, 0.74, 0.6], [0.86, 0.9, 0.82], [1, 0.97, 0.9]], TILES = [[1, 0.52, 0.34], [0.92, 0.44, 0.3], [0.8, 0.42, 0.34]], LEAVES = [[0.42, 0.92, 0.2], [0.3, 0.8, 0.22], [0.6, 0.98, 0.16], [1, 0.72, 0.12]];
const PARTS = { ground: own('rubble', [0.86, 0.84, 0.8], { top: null, under: null, cap: 0.5 }), land: own('rubble', [0.86, 0.84, 0.8], { top: null, under: null, cap: 0.5 }), hill: own('grass', [1, 1, 1], { under: null }), trunk: own('bark', [1, 0.58, 0.28]), bough: own('bark', [1, 0.58, 0.28]), root: own('bark', [0.9, 0.5, 0.24]), log: own('bark', [1, 0.66, 0.34]), rock: own('rubble', [0.72, 0.76, 0.8]), rail: own('trim', [0.96, 0.92, 0.84]), pylon: own('trim', [0.9, 0.36, 0.24]), wall: own('rubble', [1, 0.8, 0.5]),
  /* the giant buildings (halls.js): dark panels, pale ledges, a pale frame round each door */ hall: own('bare', [0.36, 0.42, 0.5]), hallrib: own('trim', [0.6, 0.68, 0.78]), hallrim: own('trim', [0.92, 0.95, 1]), hallgate: own('trim', [0.96, 0.98, 1]) };
const inTown = s => { const [x, z] = OPEN.town.at, r = OPEN.town.r + 2; return Math.abs(s.c.x - x) < r && Math.abs(s.c.z - z) < r; };
function openSkins(rd) {
  const play = playSkins(rd), roofs = roofSkins(rd), skins = new Map(), pick = a => a[Math.floor(rd() * a.length)], [rx, rz] = OPEN.roofs, half = PLAY.size / 2, once = (key, make) => { if (!skins.has(key)) skins.set(key, make()); return skins.get(key); };
  return s => { const { x, z } = s.c, at = x.toFixed(1) + ',' + z.toFixed(1); if (s.part === 'leaf') return once('leaf' + at, () => own('leaf', pick(LEAVES))); if (Object.hasOwn(PARTS, s.part)) return PARTS[s.part];
    if (s.part === 'bar' || s.part === 'station' || Math.abs(x) <= half && Math.abs(z) <= half) return s.part === 'bridge' ? SLAB : play(s);
    if (Math.abs(x - rx) < ROOFS.pitch * 2.5 && Math.abs(z - rz) < ROOFS.pitch * 2.4) return roofs({ part: s.part, h: s.h, c: { x: x - rx, y: s.c.y, z: z - rz } });
    if (inTown(s)) return s.part === 'building' ? once('house' + at, () => own('timber', pick(PLASTER), { top: null, under: null })) : s.part === 'roof' ? once('tile' + at, () => own('tile', pick(TILES))) : SLAB;
    if (isSlab(s)) return SLAB; if (isSmall(s)) return s.part === 'tower' ? MAST : HUT;
    return once(at, () => { const k = rd(), look = s.part === 'tower' ? k < 0.45 ? 'glass' : k < 0.8 ? 'stone' : 'brick' : k < 0.7 ? 'brick' : 'stone'; return { look, col: pick(look === 'glass' ? GLASS : look === 'stone' ? STONES : BRICKS) }; }); };
}
// indoors: a home, drawn by homeroom.js and lit by its own lamps (the page treats it as the city's rooms: a ground, no gates, no foe)
// tile: a large room is drawn in squares this wide, so what is behind you is not drawn. fine: pixels across its ground's picture. land: its ground is the tops of its slabs, not one plane, and there is water between them
const ROOMS = { opencity: { size: OPEN.size, floor: OPEN.floor, skins: openSkins, plain: true, tile: 208, fine: 4096, land: OPEN }, city: { size: CITY.size, floor: CITY.floor, skins: citySkins }, playground: { size: PLAY.size, floor: PLAY.floor, skins: playSkins, plain: true }, rooftops: { size: ROOFS.size, floor: ROOFS.floor, skins: roofSkins, plain: true }, penthouse: { size: HOME.size, floor: 0, indoors: true } };
export const cityRoom = map => Object.hasOwn(ROOMS, map) ? ROOMS[map] : null;
