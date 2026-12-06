// The Hull's plan with no renderer in it: which look each face of a ship's piece takes, where its lamps sit, and what the Ropes setting asks the world for.
// A piece is one of the world's stars with no `s`: { c, h, part } (centre, half sizes, and hull, keel, bridge, deck, cargo, turret or fin).

// the Ropes setting as the world takes it: true, false, or 'endless' (a rope never uses one up)
export const ropesOf = v => v === 'endless' ? 'endless' : v !== 'off';

// a side face's look by part; a top or an underside is always plating
export const HULL_LOOK = { hull: 'plate', keel: 'plate', fin: 'plate', bridge: 'bridge', cargo: 'cargo', deck: 'hazard', turret: 'hazard' };
// what a part's plating is multiplied by, so a part reads at a distance: the keel dark, the fins pale, cargo in three paints that are no army's colour
const CARGO_PAINT = [[1.05, 0.86, 0.42], [0.62, 0.78, 0.5], [0.95, 0.95, 0.9]];
export const hullPaint = (part, i = 0) => part === 'keel' ? [0.5, 0.53, 0.58] : part === 'fin' ? [0.82, 0.88, 1] : part === 'bridge' ? [1.08, 1.08, 1.1] : part === 'cargo' ? CARGO_PAINT[i % CARGO_PAINT.length] : part === 'turret' ? [0.72, 0.72, 0.78] : part === 'deck' ? [0.88, 0.88, 0.9] : [1, 1, 1];

/* the ship's lamps, each [x, y, z, kind], just proud of the surface it is on:
   run: along both long edges of the deck, in the colour of the half of the room it is in (the way home);
   line: down the middle of the deck, white; mark: the top corners of what stands on the deck, amber; beacon: the top of the bridge and the tips of the fins, red */
export function hullLamps(pieces) {
  const out = [], OFF = 0.18;
  for (const { c, h, part } of pieces) {
    const top = c.y + h.y + OFF;
    if (part === 'hull') {
      for (let z = -h.z + 2; z <= h.z - 2 + 1e-6; z += 8) for (const sx of [-1, 1]) out.push([c.x + sx * (h.x + OFF), c.y + h.y - 0.5, c.z + z, 'run']);
      for (let z = -h.z + 6; z <= h.z - 6 + 1e-6; z += 16) out.push([c.x, top, c.z + z, 'line']);
    } else if (part === 'keel') continue;
    else { const kind = part === 'bridge' || part === 'fin' ? 'beacon' : 'mark'; for (const sx of [-1, 1]) for (const sz of [-1, 1]) out.push([c.x + sx * h.x, top, c.z + sz * h.z, kind]); }
  }
  return out;
}
