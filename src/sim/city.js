/* The city: a room with gravity for swinging, climbing and running along things. Seven blocks by seven with streets between them, a square in the middle where you start, and round it towers up to 120 m that step back as
   they rise, lower houses with alleys between, ledges to run on and hang from, bridges over some streets and things on the roofs. Every piece is a plain box in the world's stars, as the wilds' town is, so ropes, hands and feet
   treat it as they treat a trunk or a roof. Made from the seed alone; the streets are the room's own floor. How it is drawn: src/client/cityroom.js */
import { mulberry } from './constants.js';

// size: metres wall to wall. pitch: from one block's middle to the next. block: a block's side, so a street is pitch - block wide. n: blocks each way from the middle. floor: the streets' height. ledge: how far a ledge stands out and how thick it is
export const CITY = { size: 320, tall: 160, pitch: 44, block: 30, n: 3, floor: -80, storey: 3.5, ledge: [1, 0.6], lip: [0.7, 1] };

// { boxes: [[x, y, z, sx, sy, sz, part]], starts, giants, town, ground(x, z) }, as wilds.js gives them
export function cityLayout(seed) {
  const C = CITY, r = mulberry(Math.imul((seed >>> 0) ^ 0x5c17, 0x9E3779B1)), boxes = [], y0 = C.floor, tops = {}, storeys = h => Math.round(h / C.storey) * C.storey, pick = (a, b) => a + (b - a) * r();
  const box = (x, z, sx, sz, from, h, part) => boxes.push([x, y0 + from + h / 2, z, sx, h, sz, part]);
  // a roof is a slab that stands out over the wall all round: the lip you climb over, or hang from
  const roof = (x, z, sx, sz, at) => box(x, z, sx + C.lip[0] * 2, sz + C.lip[0] * 2, at, C.lip[1], 'roof');
  // what stands on a roof: a hut, a tank, a row of machines
  const onRoof = (x, z, sx, sz, at) => { const k = Math.floor(r() * 3), px = x + pick(-0.2, 0.2) * sx, pz = z + pick(-0.2, 0.2) * sz; if (k === 0) box(px, pz, 5, 4, at, 3.2, 'building'); else if (k === 1) { box(px, pz, 1.2, 1.2, at, 3, 'building'); box(px, pz, 4, 4, at + 3, 4, 'building'); } else for (const d of [-3, 0, 3]) box(px + d, pz, 2, 2.4, at, 1.6, 'building'); };
  // a tower: one to three steps, each narrower, with a ledge round some of them; on the tallest a mast
  const tower = (x, z, side, h) => { let at = 0, w = side, d = side - Math.floor(r() * 3) * 2; const steps = h > 85 ? 3 : h > 50 ? 2 : 1, cut = steps === 3 ? [0.45, 0.32, 0.23] : steps === 2 ? [0.62, 0.38] : [1];
    cut.forEach((k, i) => { const tall = storeys(h * k); box(x, z, w, d, at, tall, 'tower'); if (tall > 24) box(x, z, w + C.ledge[0] * 2, d + C.ledge[0] * 2, at + storeys(tall * 0.55), C.ledge[1], 'roof'); at += tall; roof(x, z, w, d, at); at += C.lip[1]; if (i < cut.length - 1) { w -= 4; d -= 4; } });
    if (h > 100) box(x, z, 1.4, 1.4, at, 16, 'tower'); else onRoof(x, z, w, d, at); return at; };
  const tall = new Map([['1,-1', 118], ['-1,-1', 92], ['-1,1', 74], ['1,1', 56], ['0,-2', 104], ['2,0', 84], ['-2,0', 62], ['0,2', 70]]); // the towers round the square, always there: something high to swing from whichever way you look
  for (let j = -C.n; j <= C.n; j++) for (let i = -C.n; i <= C.n; i++) { const x = i * C.pitch, z = j * C.pitch, key = i + ',' + j; if (!i && !j) { box(x, z, 4, 4, 0, 2, 'building'); box(x, z, 1.6, 1.6, 2, 9, 'tower'); continue; } // (the square: a column on a base)
    if (tall.has(key)) tops[key] = tower(x, z, 24, tall.get(key) + pick(-4, 4)); else if (r() < 0.4) tops[key] = tower(x, z, pick(20, 26), pick(36, 98));
    // else four houses with alleys between them, wide enough to fly
    else for (const [a, b] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) { const h = storeys(pick(10, 38)), sx = 11 + Math.floor(r() * 2), sz = 11 + Math.floor(r() * 2), hx = x + a * (C.block / 2 - sx / 2 - 0.7), hz = z + b * (C.block / 2 - sz / 2 - 0.7); box(hx, hz, sx, sz, 0, h, 'building'); roof(hx, hz, sx, sz, h); if (h > 18) box(hx, hz, sx + C.ledge[0] * 2, sz + C.ledge[0] * 2, 7, C.ledge[1], 'roof'); if (r() < 0.6) onRoof(hx, hz, sx * 0.6, sz * 0.6, h + C.lip[1]); }
  }
  // bridges between neighbours tall enough for one, over the street
  for (const [a, b] of [['1,-1', '0,-2'], ['-1,-1', '-1,1'], ['1,1', '2,0'], ['2,0', '3,0'], ['0,-2', '0,-3'], ['-1,1', '0,2']]) { const [ax, az] = a.split(',').map(n => n * C.pitch), [bx, bz] = b.split(',').map(n => n * C.pitch); if (!tops[a] || !tops[b] || (ax !== bx && az !== bz)) continue; const at = storeys(Math.min(tops[a], tops[b]) * 0.4); if (ax === bx) box(ax, (az + bz) / 2, 4, Math.abs(az - bz) - 18, at, 0.8, 'bridge'); else box((ax + bx) / 2, az, Math.abs(ax - bx) - 18, 4, at, 0.8, 'bridge'); }
  return { boxes, starts: [[0, y0, 20], [0, y0, -20]], giants: [], town: null, ground: () => y0 };
}
