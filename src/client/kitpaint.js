// The operator kit's fabric, painted on canvases in code: the camo pattern (in shades of grey, so one map serves both sides: the instance colour is the side's), the cordura's
// fleck for the gear, and the weave's normal map. Each is drawn once from its own seed, so it is the same picture every time
import * as THREE from 'three';
import { mulberry } from '../sim/constants.js';
import { CAMO_LEVELS } from './kitlook.js';

const cv = n => { const c = document.createElement('canvas'); c.width = c.height = n; return [c, c.getContext('2d')]; };
function toTex(c, srgb, rep = 1) { const t = new THREE.CanvasTexture(c); if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(rep, rep); t.anisotropy = 4; return t; }
const grey = v => `rgb(${v},${v},${v})`;
// the camo: a ground and three layers of soft-edged blotches, drawn across each edge so the tile repeats with no line, a faint weave over it
export function camoMap(rep = 2, seed = 5) {
  const N = 512, r = mulberry(seed), [c, x] = cv(N); x.fillStyle = grey(CAMO_LEVELS[0]); x.fillRect(0, 0, N, N);
  for (let L = 1; L < CAMO_LEVELS.length; L++) { x.fillStyle = grey(CAMO_LEVELS[L]); for (let b = 0; b < 60; b++) { const px = r() * N, py = r() * N, rad = 10 + r() * 24, k = []; for (let a = 0; a < 9; a++) k.push(rad * (0.55 + r() * 0.6));
    for (const ox of [-N, 0, N]) for (const oy of [-N, 0, N]) { x.beginPath(); for (let a = 0; a < 9; a++) { const t = a / 9 * Math.PI * 2; x.lineTo(px + ox + Math.cos(t) * k[a] * 1.5, py + oy + Math.sin(t) * k[a]); } x.fill(); } } }
  for (let j = 0; j < N; j += 2) { x.fillStyle = `rgba(0,0,0,${j % 4 ? 0.08 : 0.03})`; x.fillRect(0, j, N, 1); }
  return toTex(c, true, rep);
}
// cordura: the gear's own colour comes from the instance; the map is near white with dark and pale flecks
export function corduraMap(seed = 9) {
  const N = 256, r = mulberry(seed), [c, x] = cv(N); x.fillStyle = grey(225); x.fillRect(0, 0, N, N);
  for (let k = 0; k < 2400; k++) { x.fillStyle = `rgba(${r() < 0.5 ? '0,0,0' : '255,255,255'},${0.05 + r() * 0.07})`; x.fillRect(r() * N, r() * N, 1 + r() * 3, 1); }
  return toTex(c, true, 2);
}
// the weave: a basket of 4-pixel threads as a normal map
export function weaveNormal(rep = 6) {
  const N = 256, [hc, hx] = cv(N); hx.fillStyle = '#808080'; hx.fillRect(0, 0, N, N);
  for (let j = 0; j < N; j += 4) for (let i = 0; i < N; i += 4) { const o = ((i + j) / 4) % 2; hx.fillStyle = o ? '#b0b0b0' : '#505050'; hx.fillRect(i, j, 4, 2); hx.fillStyle = o ? '#505050' : '#b0b0b0'; hx.fillRect(i, j + 2, 4, 2); }
  const src = hx.getImageData(0, 0, N, N).data, [c, x] = cv(N), img = x.createImageData(N, N), h = (i, j) => src[(((j + N) % N) * N + ((i + N) % N)) * 4] / 255;
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const dx = (h(i + 1, j) - h(i - 1, j)) * 1.4, dy = (h(i, j + 1) - h(i, j - 1)) * 1.4, l = Math.hypot(dx, dy, 1), k = (j * N + i) * 4;
    img.data[k] = (-dx / l * 0.5 + 0.5) * 255; img.data[k + 1] = (dy / l * 0.5 + 0.5) * 255; img.data[k + 2] = (1 / l * 0.5 + 0.5) * 255; img.data[k + 3] = 255; }
  x.putImageData(img, 0, 0); return toTex(c, false, rep);
}
