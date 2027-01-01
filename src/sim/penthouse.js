/* The penthouse: a home high over a city, one big room with a floor, a ceiling, walls on two sides and glass on the other two. It begins empty. Every thing in it is a piece with a name (FURNITURE), and a world has the ones it was made with (createWorld `home`: a list of names) and no other.
   Nobody in it has a weapon. The glass is solid, the front door is shut, and the seed changes nothing. Real sizes: metres, the floor at 0. What is outside is drawn only (src/client/homeview.js) */

// size: the box room round the flat (its hx and h are half of it), tall: its height; nothing of it is seen. x, z: the flat from wall to wall, inside; h: floor to ceiling; thick: a wall, the floor and the ceiling; glass: how thick the glass is.
// The glass is on the north (z least) and the east (x most); the front door in the south wall, its middle, width and height. start: where he stands as he comes in, behind the couch, and the way he looks
export const HOME = { size: 48, tall: 20, x: [-9, 9], z: [-7, 7], h: 3.4, thick: 0.4, glass: 0.2, door: { x: -6.2, w: 1.1, h: 2.3 }, start: { at: [1.2, 1.07, 2.6], face: [0, 0, -1] } };
/* a piece: where the middle of its back stands on the floor (at), the way it faces (yaw: 0 is +z), and its boxes, each [side, up, ahead, wide, high, deep] from there, its middle and its size. seat: true is one a player sits down on (seat.js)
   couch: three seats 0.45 m high, a back to lean on and two arms, looking at the north glass. Its front edge is higher than it is drawn: a body's ball (R) would walk up over a seat this low */
export const FURNITURE = {
  couch: { at: [1.2, 0, -0.1], yaw: Math.PI, boxes: [
    ...[-0.86, 0, 0.86].map(x => ({ at: [x, 0.225, 0.6, 0.86, 0.45, 0.72], seat: true })),
    { at: [0, 0.42, 0.12, 3.06, 0.84, 0.24] }, { at: [0, 0.36, 0.93, 2.58, 0.72, 0.06] }, ...[-1, 1].map(k => ({ at: [k * 1.41, 0.31, 0.5, 0.24, 0.62, 0.98] }))] },
};
// a piece's box where it stands in the room: [x, y, z, sx, sy, sz] (a piece is turned by quarters)
export function pieceBox({ at, yaw }, [x, y, z, sx, sy, sz]) { const q = ((Math.round(yaw / (Math.PI / 2)) % 4) + 4) % 4, [s, c] = [[0, 1], [1, 0], [0, -1], [-1, 0]][q]; return [at[0] + x * c + z * s, at[1] + y, at[2] + z * c - x * s, q % 2 ? sz : sx, sy, q % 2 ? sx : sz]; }
// the pieces asked for that there are, each once, in the order of FURNITURE
export const homePieces = home => Array.isArray(home) ? Object.keys(FURNITURE).filter(k => home.includes(k)) : [];

// { boxes: [[x, y, z, sx, sy, sz, part, seat]], starts, ground(x, z) }, as city.js gives them; seat: the way one who sits there faces
export function penthouseLayout(home) {
  const P = HOME, [x0, x1] = P.x, [z0, z1] = P.z, T = P.thick, G = P.glass, boxes = [], box = (ax, bx, ay, by, az, bz, part) => boxes.push([(ax + bx) / 2, (ay + by) / 2, (az + bz) / 2, bx - ax, by - ay, bz - az, part]);
  box(x0 - T, x1 + T, -T, 0, z0 - T, z1 + T, 'floor'); box(x0 - T, x1 + T, P.h, P.h + T, z0 - T, z1 + T, 'ceiling');
  box(x0 - T, x0, 0, P.h, z0 - T, z1 + T, 'wall'); box(x0, x1 + T, 0, P.h, z1, z1 + T, 'wall'); box(x0, x1 + G, 0, P.h, z0 - G, z0, 'glass'); box(x1, x1 + G, 0, P.h, z0, z1, 'glass');
  for (const k of homePieces(home)) for (const b of FURNITURE[k].boxes) boxes.push([...pieceBox(FURNITURE[k], b.at), k, ...(b.seat ? [FURNITURE[k].yaw] : [])]);
  const [x, , z] = P.start.at; return { boxes, starts: [[x + 9.8, 0, z], [x + 9.8, 0, z]], ground: () => 0 }; // (9.8: a duel's one soldier is the first of a row of eight, world.placeAtGateWall)
}
