// The Steel Cube's textures, painted on canvases in code: painted steel panels (seams, bolts, grime, scuffs) with their normal and roughness maps,
// hazard stripes, cargo crates and the worn sector stencils. Each is drawn once, from its own seed, so it is the same picture every time
import * as THREE from 'three';
import { mulberry } from '../sim/constants.js';

const cv = n => { const c = document.createElement('canvas'); c.width = c.height = n; return [c, c.getContext('2d')]; };
function toTex(c, srgb, rep = 1) { const t = new THREE.CanvasTexture(c); if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(rep, rep); t.anisotropy = 8; return t; }
// a normal map from a height canvas (grey = flat): seams sink, bolts stand
function normalFrom(hc, strength) {
  const n = hc.width, src = hc.getContext('2d').getImageData(0, 0, n, n).data, [c, x] = cv(n), img = x.createImageData(n, n), h = (i, j) => src[(((j + n) % n) * n + ((i + n) % n)) * 4] / 255;
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const dx = (h(i + 1, j) - h(i - 1, j)) * strength, dy = (h(i, j + 1) - h(i, j - 1)) * strength, l = Math.hypot(dx, dy, 1), k = (j * n + i) * 4;
    img.data[k] = (-dx / l * 0.5 + 0.5) * 255; img.data[k + 1] = (dy / l * 0.5 + 0.5) * 255; img.data[k + 2] = (1 / l * 0.5 + 0.5) * 255; img.data[k + 3] = 255; }
  x.putImageData(img, 0, 0); return c;
}
// painted steel, two panels each way a tile: a dark seam with a shadow under it, a row of bolts along each seam, grime blotches and pale scuffs
export function steelMaps(base, rep, seed = 11) {
  const N = 1024, r = mulberry(seed), [c, x] = cv(N), [hc, hx] = cv(N), [rc, rx] = cv(N);
  x.fillStyle = base; x.fillRect(0, 0, N, N); hx.fillStyle = '#888'; hx.fillRect(0, 0, N, N); rx.fillStyle = '#9a9a9a'; rx.fillRect(0, 0, N, N);
  // grime and scuffs are drawn three times across each edge so the tile repeats with no line. The grime is faint: the tile repeats 16 times a wall,
  // and a strong blotch repeated reads as a pattern from across the room
  const wrap = f => { for (const ox of [-N, 0, N]) for (const oy of [-N, 0, N]) f(ox, oy); };
  for (let k = 0; k < 90; k++) { const px = r() * N, py = r() * N, rr = 30 + r() * 120, a = 0.03 + r() * 0.06; wrap((ox, oy) => { const g = x.createRadialGradient(px + ox, py + oy, 0, px + ox, py + oy, rr); g.addColorStop(0, `rgba(20,16,10,${a})`); g.addColorStop(1, 'rgba(20,16,10,0)'); x.fillStyle = g; x.fillRect(px + ox - rr, py + oy - rr, rr * 2, rr * 2); }); }
  for (let k = 0; k < 60; k++) { const py = r() * N, px = r() * N, w = 20 + r() * 160, th = 1 + r() * 2, a = 0.05 + r() * 0.08; wrap((ox, oy) => { x.fillStyle = `rgba(200,195,185,${a})`; x.fillRect(px + ox, py + oy, w, th); rx.fillStyle = '#5a5a5a'; rx.fillRect(px + ox, py + oy, w, 2); }); }
  for (const p of [0, N / 2]) {
    for (const [X, Y, W, H] of [[p, 0, 6, N], [0, p, N, 6]]) { x.fillStyle = '#0d0f10'; x.fillRect(X, Y, W, H); hx.fillStyle = '#222'; hx.fillRect(X, Y, W, H); }
    const gr = x.createLinearGradient(0, p + 6, 0, p + 90); gr.addColorStop(0, 'rgba(10,8,6,0.45)'); gr.addColorStop(1, 'rgba(10,8,6,0)'); x.fillStyle = gr; x.fillRect(0, p + 6, N, 84);
    for (let b = 24; b < N; b += 64) for (const [bx, by] of [[b, p + 18], [p + 18, b]]) {
      x.fillStyle = '#2b2f31'; x.beginPath(); x.arc(bx, by, 5, 0, 7); x.fill(); x.fillStyle = 'rgba(255,255,255,0.18)'; x.beginPath(); x.arc(bx - 1.5, by - 1.5, 2, 0, 7); x.fill();
      hx.fillStyle = '#ddd'; hx.beginPath(); hx.arc(bx, by, 5, 0, 7); hx.fill();
    }
  }
  x.fillStyle = 'rgba(255,255,255,0.04)'; for (let k = 0; k < 9000; k++) x.fillRect(r() * N, r() * N, 1, 1);
  return { map: toTex(c, true, rep), normalMap: toTex(normalFrom(hc, 3), false, rep), roughnessMap: toTex(rc, false, rep) };
}
// hazard stripes, yellow and black at 45 degrees, worn. Laid by metres (the gate's band has its UVs in metres / 2), so the stripes run on round the corners
export function hazardMap(hex, seed = 7) {
  const N = 256, r = mulberry(seed), [c, x] = cv(N); x.fillStyle = hex; x.fillRect(0, 0, N, N); x.fillStyle = '#141414';
  for (let k = -N; k < 2 * N; k += 64) { x.beginPath(); x.moveTo(k, 0); x.lineTo(k + 32, 0); x.lineTo(k + 32 + N, N); x.lineTo(k + N, N); x.fill(); }
  x.fillStyle = 'rgba(30,25,20,0.35)'; for (let k = 0; k < 400; k++) x.fillRect(r() * N, r() * N, r() * 18, r() * 4);
  return toTex(c, true);
}
// a cargo crate's face: painted steel, a dark metal rim with corner plates, and a hazard band across the middle.
// Light paint, because each crate's team tint (instance colour) multiplies it: a dark crate would take no tint
export function crateMaps(seed = 3) {
  const N = 512, r = mulberry(seed), [c, x] = cv(N), [hc, hx] = cv(N);
  x.fillStyle = '#8a8c84'; x.fillRect(0, 0, N, N); hx.fillStyle = '#888'; hx.fillRect(0, 0, N, N);
  for (let k = 0; k < 40; k++) { const px = r() * N, py = r() * N, rr = 20 + r() * 80, g = x.createRadialGradient(px, py, 0, px, py, rr); g.addColorStop(0, `rgba(30,24,16,${0.08 + r() * 0.12})`); g.addColorStop(1, 'rgba(30,24,16,0)'); x.fillStyle = g; x.fillRect(px - rr, py - rr, rr * 2, rr * 2); }
  // the hazard band
  x.save(); x.beginPath(); x.rect(0, N * 0.44, N, N * 0.12); x.clip(); x.fillStyle = '#e0a020'; x.fillRect(0, 0, N, N); x.fillStyle = '#161616';
  for (let k = -N; k < 2 * N; k += 48) { x.beginPath(); x.moveTo(k, N * 0.44); x.lineTo(k + 24, N * 0.44); x.lineTo(k + 24 + N * 0.12, N * 0.56); x.lineTo(k + N * 0.12, N * 0.56); x.fill(); } x.restore();
  hx.fillStyle = '#999'; hx.fillRect(0, N * 0.44, N, N * 0.12);
  // vertical ribs, pressed into the panel
  for (const px of [N * 0.3, N * 0.7]) { x.fillStyle = 'rgba(0,0,0,0.18)'; x.fillRect(px - 3, 40, 6, N * 0.4 - 40); x.fillRect(px - 3, N * 0.6, 6, N * 0.4 - 40); hx.fillStyle = '#666'; hx.fillRect(px - 3, 40, 6, N * 0.4 - 40); hx.fillRect(px - 3, N * 0.6, 6, N * 0.4 - 40); }
  // the rim and its corner plates, dark metal
  const e = 34; x.fillStyle = '#26292b'; for (const [X, Y, W, H] of [[0, 0, N, e], [0, N - e, N, e], [0, 0, e, N], [N - e, 0, e, N]]) { x.fillRect(X, Y, W, H); hx.fillStyle = '#bbb'; hx.fillRect(X, Y, W, H); }
  x.fillStyle = '#34383a'; for (const [X, Y] of [[0, 0], [N - 70, 0], [0, N - 70], [N - 70, N - 70]]) { x.fillRect(X, Y, 70, 70); hx.fillStyle = '#ddd'; hx.fillRect(X + 4, Y + 4, 62, 62); }
  x.fillStyle = 'rgba(255,255,255,0.22)'; for (const [X, Y] of [[18, 18], [N - 18, 18], [18, N - 18], [N - 18, N - 18]]) { x.beginPath(); x.arc(X, Y, 5, 0, 7); x.fill(); }
  return { map: toTex(c, true), normalMap: toTex(normalFrom(hc, 2), false) };
}
// the stencils' atlas: one row of cells, each a worn word in pale paint on nothing. Cell i is u from i / n to (i + 1) / n
export function stencilAtlas(words, color = '#e2d6ba') {
  const S = 512, n = words.length, c = document.createElement('canvas'); c.width = S * n; c.height = S; const x = c.getContext('2d'), r = mulberry(29);
  x.font = '600 300px Oswald, Impact, Arial Narrow, sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillStyle = color; x.globalAlpha = 0.62;
  words.forEach((w, i) => x.fillText(w, S * i + S / 2, S / 2 + 10));
  x.globalAlpha = 1; x.globalCompositeOperation = 'destination-out'; for (let k = 0; k < 2600 * n; k++) { x.fillStyle = `rgba(0,0,0,${r() * 0.6})`; x.fillRect(r() * S * n, r() * S, 2 + r() * 10, 1 + r() * 3); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
}
