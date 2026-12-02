// The shape of a sword, as plain arrays (positions, vertex colours, triangles): render.js makes them into geometry, node --test checks them. No DOM, no WebGL.
// Both parts are one unit long along +Y, from -0.5 to 0.5, so a drawing stretches them along their length (a blade to the sword's length, a hilt to the
// glove) and never across it: a blade 7.5 m long is as slim as one 1 m long.

// The blade: a flat diamond in section (a ridge down each face, an edge each side), its flat across Z and its thickness across X, tapering from the guard
// (-0.5) to where the point starts and coming to the point at 0.5. The widths are fractions of the unit the drawing gives across it.
// Its colours: the ridges full, the edges a shade under, so a blade drawn in one flat colour (the saber's white core) still reads as a blade with an edge
export const BLADE = { base: 0.6, near: 0.36, point: 0.05, thick: 0.5, thinNear: 0.7, edge: 0.62 };
export function bladeShape(B = BLADE) {
  const rows = [[-0.5, B.base, B.thick], [0.5 - B.point, B.near, B.thick * B.thinNear], [0.5, 0, 0]], pos = [], col = [], idx = [];
  // each row: the right edge, the front ridge, the left edge, the back ridge
  for (const [y, w, t] of rows) { pos.push(0, y, w / 2, t / 2, y, 0, 0, y, -w / 2, -t / 2, y, 0); col.push(B.edge, B.edge, B.edge, 1, 1, 1, B.edge, B.edge, B.edge, 1, 1, 1); }
  for (let r = 0; r < rows.length - 1; r++) for (let k = 0; k < 4; k++) { const a = r * 4 + k, b = r * 4 + (k + 1) % 4, c = a + 4, d = b + 4; idx.push(a, b, c, b, d, c); } // (outward, counter-clockwise seen from outside)
  idx.push(0, 2, 1, 0, 3, 2); // the end at the guard, facing back
  return { pos, col, idx };
}

// The hilt: a grip one unit long (from -0.5, the back of the hand, to 0.5, the guard) and HILT.grip across, a pommel at its back end, and a cross-guard at its
// front end, HILT.guard across along Z (the blade's flat), where the blade starts. Boxes, as [centre, size] pairs
export const HILT = { grip: 0.62, guard: 3.2, guardT: 0.9, guardY: 0.24, pommel: 1.05 };
export function hiltBoxes(H = HILT) {
  return [[[0, -0.06, 0], [H.grip, 0.88, H.grip]], [[0, 0.5 - H.guardY / 2, 0], [H.guardT, H.guardY, H.guard]], [[0, -0.5, 0], [H.pommel, 0.2, H.pommel]]];
}
