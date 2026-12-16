// The watch on the left wrist, drawn: a square case, its strap and a lit screen, built from code, and what the screen shows for each face of wrist.js. render.js puts it on the arm and turns the arm.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { WORDS } from './words.js';

const W = 0.185, H = 0.15, D = 0.03, PW = 512, PH = 416, FONT = '"Big Shoulders Display","Arial Narrow",sans-serif';
export const WATCH_AT = { y: 0.111, z: 0.15 }; // the middle of its screen from the glove's, in the glove's units
const C = { text: '#eef4f6', dim: '#8fa1ab', live: '#ff7a45', done: '#7fe0a0' }, BARS = 13;

const square = p => { const a = W / 2 - p, c = H / 2 - p, r = 0.035 - p / 2, s = new THREE.Shape(); s.moveTo(-a + r, -c); s.lineTo(a - r, -c); s.quadraticCurveTo(a, -c, a, -c + r); s.lineTo(a, c - r); s.quadraticCurveTo(a, c, a - r, c); s.lineTo(-a + r, c); s.quadraticCurveTo(-a, c, -a, c - r); s.lineTo(-a, -c + r); s.quadraticCurveTo(-a, -c, -a + r, -c); return s; };
// one part of the body, painted one colour, so the whole watch but its screen is one mesh
const part = (geo, color) => { const g = geo.index ? geo.toNonIndexed() : geo, n = g.attributes.position.count, c = new THREE.Color(color), a = new Float32Array(n * 3); for (let i = 0; i < n; i++) c.toArray(a, i * 3); g.setAttribute('color', new THREE.BufferAttribute(a, 3)); return g; };

export function makeWatch() {
  const group = new THREE.Group(), face = new THREE.Group(); group.position.z = WATCH_AT.z;
  // the face lies on the back of the wrist: its right is toward the hand and its out away from the arm, so it stands upright when the forearm lies across the view
  const turn = new THREE.Matrix4().makeBasis(new THREE.Vector3(0, 0, -1), new THREE.Vector3(-1, 0, 0), new THREE.Vector3(0, 1, 0)).setPosition(0, WATCH_AT.y, 0);
  const box = (p, depth, z, bevel) => new THREE.ExtrudeGeometry(square(p), { depth, bevelEnabled: bevel, bevelSize: 0.005, bevelThickness: 0.005, bevelSegments: 2, curveSegments: 6 }).translate(0, 0, z);
  const body = mergeGeometries([part(box(0, D, -D, true), 0x39424a), part(box(0.004, 0.004, 0.004, false), 0x0b0d0f), part(new THREE.CylinderGeometry(0.012, 0.012, 0.014, 12).rotateZ(Math.PI / 2).translate(W / 2 + 0.008, 0.02, -0.014), 0xff6a3d)].map(g => g.applyMatrix4(turn))
    .concat(part(new THREE.CylinderGeometry(0.078, 0.078, 0.085, 20, 1, true).rotateX(Math.PI / 2), 0x20262c)));
  group.add(new THREE.Mesh(body, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.55, metalness: 0.35, emissive: 0x0c0f11, side: THREE.DoubleSide })), face);
  const lit = makeScreen(), tex = new THREE.CanvasTexture(lit.canvas); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4;
  const sg = new THREE.ShapeGeometry(square(0.011), 6), p = sg.attributes.position, uv = sg.attributes.uv; for (let i = 0; i < p.count; i++) uv.setXY(i, p.getX(i) / W + 0.5, p.getY(i) / H + 0.5);
  const screen = new THREE.Mesh(sg, new THREE.MeshBasicMaterial({ map: tex, toneMapped: false })); screen.position.z = 0.0095; face.applyMatrix4(turn); face.add(screen);

  return { group, draw(o, now) { if (lit.draw(o, now)) tex.needsUpdate = true; } };
}

// the lit screen alone, on a canvas: the wrist's (above) and the menus' (menuwatch.js)
export function makeScreen() {
  const cv = document.createElement('canvas'); cv.width = PW; cv.height = PH; const x = cv.getContext('2d');
  const say = (s, px, y, color = C.text, at = PW / 2, align = 'center') => { x.font = `900 ${px}px ${FONT}`; x.fillStyle = color; x.textAlign = align; x.textBaseline = 'middle'; const w = x.measureText(s).width, max = PW - 70; x.save(); x.translate(at, y); if (w > max) x.scale(max / w, max / w); x.fillText(s, 0, 0); x.restore(); };
  const two = ([a, b], color = C.text) => { say(a, 92, b ? 165 : PH / 2, color); if (b) say(b, 54, 265, C.dim); };
  const T = WORDS.watch, levels = new Array(BARS).fill(0); let drawn = '', nextBar = 0, rows = null; // rows: where the list stands, for a pointer
  const FACES = {
    // the arm is down and points ahead: the time is turned so you read it along the arm
    rest(o) { x.save(); x.translate(PW / 2, PH / 2); x.rotate(Math.PI / 2); say(o.clock, 150, 4, C.text, 0); x.restore(); },
    open() { two([T.open]); },
    // talked to: the words as they are heard, and under them what they will do
    listen(o) { if (o.talk && o.live && o.live.words) { x.fillStyle = C.live; for (let i = 0; i < BARS; i++) { const h = 6 + levels[i] * 44; x.beginPath(); x.roundRect(76 + i * 28.5, 52 - h / 2, 16, h, 8); x.fill(); } say(o.live.words, 58, 150, C.dim); if (o.live.name) { say(o.live.name, 96, 252, C.done); if (o.live.mark) say(o.live.mark, 60, 346, C.done); } return; } x.fillStyle = C.live; x.beginPath(); x.arc(176, 74, 14, 0, 7); x.fill(); say(`0:${String(Math.floor(o.seconds)).padStart(2, '0')}`, 76, 76, C.text, 206, 'left');
      levels.forEach((v, i) => { const h = 14 + v * 130; x.fillStyle = C.live; x.beginPath(); x.roundRect(76 + i * 28.5, 208 - h / 2, 16, h, 8); x.fill(); }); say(o.talk ? T.talk : o.free ? T.listenFree : T.listen, 54, 342); },
    sent(o) { x.strokeStyle = C.done; x.lineWidth = 24; x.lineCap = x.lineJoin = 'round'; x.beginPath(); x.moveTo(192, 132); x.lineTo(240, 180); x.lineTo(326, 82); x.stroke(); const [a, b] = o.kept ? T.kept : T.sent; say(a, 98, 266); say(b, 46, 350, C.dim); },
    word(o) { two(o.word); },
    // the rows round the chosen one, under the menu's name when it has one
    time(o) { say(o.clock, 170, PH / 2 + 8); },
    menu(o) { rows = null; if (o.menu.items[o.menu.sel].map && !o.map) { say(o.clock, 190, PH / 2 - 10); say(T.roll, 46, PH - 60, C.dim); return; } if (o.map) { const s = Math.min(PW, PH) - 8; x.drawImage(o.map, (PW - s) / 2, 4, s, s); say(o.clock, 40, 52, C.text, PW - 44, 'right'); return; } // the map's own face: the same map as the screen's
      const { title, items, sel } = o.menu, n = Math.min(items.length, title ? 3 : 4), top = title ? 100 : 22, h = (PH - 22 - top) / n, from = Math.max(0, Math.min(items.length - n, sel - (n >> 1))); if (title) say(title, 46, 60, C.dim); rows = { top, h, from, n };
      items.slice(from, from + n).forEach((it, i) => { const on = from + i === sel, y = top + h * (i + 0.5), tone = C[it.tone] || C.text; if (on) { x.fillStyle = tone; x.beginPath(); x.roundRect(34, y - h / 2 + 4, PW - 68, h - 8, 22); x.fill(); } say(it.mark ? `${it.label}  ${it.mark}` : it.label, 64, y + 2, on ? '#0a1116' : tone); }); },
  };
  return { canvas: cv,
    // which item of the menu is at this height of the screen (0 the top, 1 the bottom), or -1
    rowAt(k) { if (!rows) return -1; const i = Math.floor((k * PH - rows.top) / rows.h); return i < 0 || i >= rows.n ? -1 : rows.from + i; },
    // o: { face, menu, word (wrist.js's), kept (the note is saved here and not sent), clock, seconds, level (0 to 1, how loud the voice is now) }. The picture is made again only when what it shows has changed; true when it was
    draw(o, now) {
      if (o.face === 'listen') { if (now >= nextBar) { nextBar = now + 60; levels.push(Math.min(1, o.level)); levels.shift(); } } else if (levels[BARS - 1] || levels[0]) levels.fill(0);
      const key = o.face === 'listen' ? `listen ${nextBar}` : o.face === 'rest' || o.face === 'time' ? `${o.face} ${o.clock}` : o.face === 'menu' ? (o.map ? `map ${Math.floor(now / 66)}` : JSON.stringify(o.menu) + (o.menu.items[o.menu.sel].map ? o.clock : '')) : o.face === 'word' ? `word ${o.word}` : o.face; if (key === drawn) return false; drawn = key;
      x.fillStyle = '#0a1116'; x.fillRect(0, 0, PW, PH); (FACES[o.face] || (() => two(T[o.face])))(o); return true;
    } };
}
