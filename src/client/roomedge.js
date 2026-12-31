// The end of a room whose walls are drawn as open sky (the City, the Playground): how near one must be to be shown, and how strongly. No DOM and no WebGL here; cityroom.js draws it.
// far: metres from a wall at which its grid begins to show. near: where it is all there. wide: how far round the point nearest you it reaches, on the wall. cell: metres between two lines
export const ROOM_EDGE = { far: 25, near: 10, wide: 16, cell: 2 };
// how much of a wall this far away is shown, 0 to 1
export const edgeAt = d => { const u = Math.max(0, Math.min(1, (ROOM_EDGE.far - d) / (ROOM_EDGE.far - ROOM_EDGE.near))); return u * u * (3 - 2 * u); };
// the metres from a point to the nearest wall or the ceiling of a room (size: wall to wall, floor: its ground, the ceiling as far above the middle). The ground is drawn, so it is not counted
export const edgeGap = (p, { size, floor }) => Math.min(size / 2 - Math.abs(p.x), size / 2 - Math.abs(p.z), -floor - p.y);

/* The end of the Open City. The city stands on a giant rock in space, and nobody is told: one has to go to the edge and see (the owner, 2027-01-01). All of it follows one number, the metres to the nearest side wall: far out nothing is drawn or changed;
   from `dusk` the light turns to sunset while a mist comes over the sea and the skyline; at `swap` the mist is whole, and what is behind it is changed for the rock and the stars; from there to `open` it clears.
   swap is nearer than the far flag of the Capture the Flag (24 m from the west wall): a game played there sees an evening and no more. cityrim.js draws it */
export const RIM = { dusk: [80, 26], mist: [62, 18], swap: 17, open: [17, 3], fast: 40, slow: 7, back: 24 };
const between = ([a, b], d) => { const u = Math.max(0, Math.min(1, (a - d) / (a - b))); return u * u * (3 - 2 * u); };
// at so many metres: how far the light has turned, how thick the mist is, whether the rock is there, and how much of it is clear. The rock is only ever there behind a whole mist
export const rimAt = d => ({ dusk: between(RIM.dusk, d), mist: between(RIM.mist, d), rock: d < RIM.swap, open: between(RIM.open, d) });
// the metres to the nearest side wall; the ceiling is not an edge of the world
export const sideGap = (p, size) => Math.min(size / 2 - Math.abs(p.x), size / 2 - Math.abs(p.z));
// the number the picture follows: he may fly at the edge at thirty metres a second, and the mist still takes its time to open. On his way back it closes sooner, or he would see the stars from the middle of a street
export const rimFollow = (now, to, dt) => { to = Math.max(0, Math.min(100, to)); const most = (Math.min(now, to) < RIM.swap + 3 ? to < now ? RIM.slow : RIM.back : RIM.fast) * dt; return now + Math.max(-most, Math.min(most, to - now)); };
