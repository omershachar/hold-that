// The end of a room whose walls are drawn as open sky (the City, the Playground): how near one must be to be shown, and how strongly. No DOM and no WebGL here; cityroom.js draws it.
// far: metres from a wall at which its grid begins to show. near: where it is all there. wide: how far round the point nearest you it reaches, on the wall. cell: metres between two lines
export const ROOM_EDGE = { far: 25, near: 10, wide: 16, cell: 2 };
// how much of a wall this far away is shown, 0 to 1
export const edgeAt = d => { const u = Math.max(0, Math.min(1, (ROOM_EDGE.far - d) / (ROOM_EDGE.far - ROOM_EDGE.near))); return u * u * (3 - 2 * u); };
// the metres from a point to the nearest wall or the ceiling of a room (size: wall to wall, floor: its ground, the ceiling as far above the middle). The ground is drawn, so it is not counted
export const edgeGap = (p, { size, floor }) => Math.min(size / 2 - Math.abs(p.x), size / 2 - Math.abs(p.z), -floor - p.y);
