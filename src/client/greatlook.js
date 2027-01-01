// The Great Tree's numbers as the page needs them (src/sim/greattree.js is the rules' side, greatroom.js draws it): the cloud about it, by the height of the eye, and how far a view may go over its land. No DOM and no WebGL here, so node --test can read it.
import { GREAT, HX, HY, H } from '../sim/index.js';

/* The cloud, metres over the ground. It is the height of the eye and nothing else that says what is seen, so a fall at any speed, a picture from another's eyes and a way up by rope all come out right, and nothing has to follow.
   haze: from where it begins to whiten round an eye on its way up (the highest roof in the city is 140 m, and one who stands on it must see none). white: from here to there all is white but what is within a few metres, and at swap, in the midst of it, what is under the cloud is changed for what is over it.
   clear: over this nothing is left of the white. base: the underside, as it is seen from below. sheet: its upper side, and how far that goes up and down.
   over: how far from the tree's middle the overcast is whole, and where it has ended: the city keeps its own sky */
export const CLOUD = { haze: 145, white: [156, 170], swap: 163, clear: 188, base: 156, sheet: [163, 9], over: [112, 205] };
const ease = u => { u = Math.max(0, Math.min(1, u)); return u * u * (3 - 2 * u); };
// for an eye at y: how white it is round it, 0 to 1, and whether it is over the cloud
export const cloudAt = y => { const h = y - GREAT.floor, C = CLOUD; return { white: h < C.swap ? ease((h - C.haze) / (C.white[0] - C.haze)) : ease((C.clear - h) / (C.clear - C.white[1])), above: h >= C.swap }; };
// how much farther out than round the city what is past the edge must stand, the way a (radians from the east): the land reaches out there. 0 to 1
export const bulge = a => { a = Math.abs(Math.atan2(Math.sin(a), Math.cos(a))); return ease((0.75 - a) / 0.49); };
export const BULGE = 190;
// the ends of the world for a view at p, low and high: the city's, and over the land the land's
// (slack: metres past the ends that one may still go, a ghost: only past those is he over the land, or he would be put back from beside it)
export function roomEnds(p, slack = 0) { const east = p.z >= GREAT.z[0] - slack && p.z <= GREAT.z[1] + slack, out = p.x > HX + slack; return { lo: [-HX, -HY, out ? GREAT.z[0] : -H], hi: [east ? GREAT.x[1] : HX, GREAT.top, out ? GREAT.z[1] : H] }; }
// someone on the land, for the city's map, which ends where the city does: at its east side, and not over its roofs
export const onMapOf = p => ({ x: Math.min(p.x, HX - 2), y: Math.min(p.y, HY), z: p.z });
