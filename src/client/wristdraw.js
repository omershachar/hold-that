// The watch, drawn: a round case, its strap and a lit dial, built from code. makeWatch is the one on the left wrist (render.js puts it on the arm and turns the arm); makeScreen is the dial alone, on a canvas,
// which draws the arm's own.
// The dial is read without words: the ring is everything there is, a picture each, and the wheel turns round it as a bezel; the middle is the chosen thing itself, live: the map, the screen with that panel lit, the
// level as an arc you take hold of, and its name. What each face shows comes from wrist.js and watchapps.js.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { WORDS } from './words.js';
import { HUE, iconOf, ICONS } from './watchicons.js';

const R = 0.0385, D = 0.0165, STRAP = { x: 0.0475, y: 0.0365, z: 0.032 }, S = 512, MID = S / 2, FONT = '"Big Shoulders Display","Arial Narrow",sans-serif', TAU = Math.PI * 2, TOP = -Math.PI / 2;
export const WATCH_AT = { y: 0.0525, z: 0.112 }; // the middle of its screen from the glove's, in the glove's units
const C = { bg: '#070c10', text: '#f2f7f9', dim: '#8fa1ab', off: '#51616b', live: '#ff6b5e', done: '#7fe0a0' }, RING = 208, BARS = 24;

// one part of the body, painted one colour, so the whole watch but its screen is one mesh
const part = (geo, color) => { const g = geo.index ? geo.toNonIndexed() : geo, n = g.attributes.position.count, c = new THREE.Color(color), a = new Float32Array(n * 3); for (let i = 0; i < n; i++) c.toArray(a, i * 3); g.setAttribute('color', new THREE.BufferAttribute(a, 3)); return g; };

export function makeWatch() {
  const group = new THREE.Group(), face = new THREE.Group(); group.position.z = WATCH_AT.z;
  // the face lies on the back of the wrist: its right is toward the hand and its out away from the arm, so it stands upright when the forearm lies across the view
  const turn = new THREE.Matrix4().makeBasis(new THREE.Vector3(0, 0, -1), new THREE.Vector3(-1, 0, 0), new THREE.Vector3(0, 1, 0)).setPosition(0, WATCH_AT.y, 0);
  const disc = (r0, r1, h, z, n = 48) => new THREE.CylinderGeometry(r1, r0, h, n).rotateX(Math.PI / 2).translate(0, 0, z), bit = (w, h, d, x, y, z, a = 0) => new THREE.BoxGeometry(w, h, d).translate(x, y, z).rotateZ(a);
  // a field watch: a dark case, a bezel cut for a gloved hand to turn, guards round the buttons, a woven strap close round the cuff (STRAP: half its width and height) and its keeper
  const DARK = 0x1c2125, CASE = 0x2b3237, STEEL = 0x515b63, WOVEN = 0x30373a, flat = [part(disc(R * 0.86, R * 0.97, D * 0.7, -D * 0.62, 12), CASE), part(disc(R * 0.99, R, D * 0.34, -D * 0.17), DARK), part(new THREE.RingGeometry(R - 0.0068, R - 0.001, 48).translate(0, 0, 0.0006), STEEL)];
  for (let i = 0; i < 12; i++) flat.push(part(bit(0.0011, 0.0036, 0.0008, 0, R - 0.0037, 0.0009, i * TAU / 12), i % 3 ? DARK : 0xc9d2d6)); // (the hours, cut into the bezel)
  for (const y of [-1, 1]) { flat.push(part(bit(0.0062, 0.0062, D * 0.42, R + 0.0018, y * R * 0.42, -D * 0.62), STEEL), part(bit(0.0062, 0.0062, D * 0.42, -R - 0.0018, y * R * 0.42, -D * 0.62), STEEL), part(bit(STRAP.z * 1.02, 0.013, D * 0.5, 0, y * (R + 0.0035), -D * 0.72), CASE)); }
  flat.push(part(bit(0.008, 0.0105, D * 0.5, R + 0.0024, 0, -D * 0.62), 0xb8542e)); // (the button you talk with)
  const band = (k, w) => { const g = new THREE.CylinderGeometry(1, 1, w, 40, 1, true).rotateX(Math.PI / 2).scale(STRAP.x + k, STRAP.y + k, 1); return g; };
  const body = mergeGeometries([...flat.map(g => g.applyMatrix4(turn)), part(band(0, STRAP.z), WOVEN), part(band(0.0022, STRAP.z * 0.62), DARK), part(band(0.0034, STRAP.z * 0.16).translate(0, 0, STRAP.z * 0.05), WOVEN), part(new THREE.BoxGeometry(0.022, 0.006, STRAP.z * 1.12).translate(0, -STRAP.y - 0.002, 0), STEEL)]);
  const bodyMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.6, metalness: 0.25, emissive: 0x090b0d, side: THREE.DoubleSide });
  group.add(new THREE.Mesh(body, bodyMat), face);
  const lit = makeScreen(), tex = new THREE.CanvasTexture(lit.canvas); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 8;
  const screen = new THREE.Mesh(new THREE.CircleGeometry(R - 0.0065, 48), new THREE.MeshBasicMaterial({ map: tex, toneMapped: false })); screen.position.z = 0.0012; face.applyMatrix4(turn); face.add(screen);
  // optional OLED sapphire glass-sheen lens (Pack C Graphic material upgrade)
  const glassMat = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { uTime: { value: 0 } },
    vertexShader: 'varying vec2 vUv; void main(){ vUv = uv * 2. - 1.; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
    fragmentShader: 'uniform float uTime; varying vec2 vUv; void main(){ float r = length(vUv); float rim = smoothstep(.76, .98, r) * .34; float diag = smoothstep(.18, 0., abs(vUv.x * .72 + vUv.y * .68 - .28 - .06 * sin(uTime * .9))) * .16; float top = smoothstep(.1, .85, vUv.y) * .09; vec3 col = mix(vec3(.78, .94, 1.), vec3(.45, .86, 1.), rim * 2.); gl_FragColor = vec4(col, (rim + diag + top) * (1. - smoothstep(.96, 1., r))); }' });
  const glassLens = new THREE.Mesh(new THREE.CircleGeometry(R - 0.0062, 48), glassMat); glassLens.position.z = 0.0018; glassLens.visible = false; face.add(glassLens);
  // onGlass: the dial is being shown by the page itself, sharp, over the picture (render.js dialOnGlass): its place on the arm is dark meanwhile and nothing is sent to the GPU
  let onGlass = false, stale = false; const r = R - 0.0065, corners = [[-r, r], [r, r], [r, -r], [-r, -r]].map(([a, b]) => new THREE.Vector3(a, b, 0)), _c = new THREE.Vector3();
  return { group, flat: null, flatTall: 0, canvas: lit.canvas, radius: r, get onGlass() { return onGlass; }, set onGlass(v) { if (v === onGlass) return; onGlass = v; screen.visible = !v; if (!v && stale) { tex.needsUpdate = true; stale = false; } },
    setMatUp(on) { glassLens.visible = !!on; bodyMat.roughness = on ? 0.34 : 0.6; bodyMat.metalness = on ? 0.58 : 0.25; },
    tickGlass(t) { if (glassLens.visible) glassMat.uniforms.uTime.value = t; },
    // the dial's four corners as the camera sees them, in its own -1 to 1
    // (lens: how the view model's own shader places a point, render.js vmLensed; without it the page's dial and the arm's would part)
    corners: (camera, lens) => { screen.updateWorldMatrix(true, false); return corners.map(p => { _c.copy(p).applyMatrix4(screen.matrixWorld); if (lens) lens(_c, camera); else _c.project(camera); return [_c.x, _c.y, _c.z]; }); },
    draw(o, now) { if (lit.draw(o, now)) { if (onGlass) stale = true; else tex.needsUpdate = true; } } };
}

// the lit dial alone, on a canvas
export function makeScreen() {
  const cv = document.createElement('canvas'); cv.width = cv.height = S; const x = cv.getContext('2d'), paths = new Map(), T = WORDS.watch, levels = new Array(BARS).fill(0); let wave = []; // (all that was said, for the drawing of it going)
  // at: where the light on the ring is (it glides there), menu: whose ring it is, born: when this ring came up, pop: when the chosen one last changed
  const A = { at: 0, menu: '', born: -1e9, sel: -1, pop: -1e9, last: 0 }; let drawn = '', nextBar = 0, ring = null;
  const path = d => { let p = paths.get(d); if (!p) paths.set(d, p = new Path2D(d)); return p; };
  const icon = (ic, cx, cy, size, color, width = 2) => { x.save(); x.translate(cx - size / 2, cy - size / 2); x.scale(size / 24, size / 24); x.lineCap = x.lineJoin = 'round'; x.lineWidth = width; x.strokeStyle = x.fillStyle = color; if (ic.f) x.fill(path(ic.f)); if (ic.d) x.stroke(path(ic.d)); x.restore(); };
  const say = (s, px, y, color = C.text, max = 300, cx = MID) => { x.font = `900 ${px}px ${FONT}`; x.fillStyle = color; x.textAlign = 'center'; x.textBaseline = 'middle'; const w = x.measureText(s).width; x.save(); x.translate(cx, y); if (w > max) x.scale(max / w, max / w); x.fillText(s, 0, 0); x.restore(); };
  const disc = (cx, cy, r, color) => { x.fillStyle = color; x.beginPath(); x.arc(cx, cy, r, 0, TAU); x.fill(); }, arc = (r, a, b, w, color) => { x.strokeStyle = color; x.lineWidth = w; x.lineCap = 'round'; x.beginPath(); x.arc(MID, MID, r, a, b); x.stroke(); };
  const glow = (color, k) => { const g = x.createRadialGradient(MID, MID, 10, MID, MID, MID); g.addColorStop(0, color); g.addColorStop(1, 'transparent'); x.save(); x.globalAlpha = k; x.fillStyle = g; x.fillRect(0, 0, S, S); x.restore(); };
  const ease = k => 1 - (1 - k) ** 3, clamp = v => Math.max(0, Math.min(1, v));
  // the screen's own map, over a lit ground and laid on twice: made see-through for the glass, it would be faint here
  const mapFace = (m, r, dark) => { x.save(); x.beginPath(); x.arc(MID, MID, r, 0, TAU); x.clip(); x.fillStyle = '#12394a'; x.fillRect(0, 0, S, S); x.drawImage(m, MID - r, MID - r, 2 * r, 2 * r); x.drawImage(m, MID - r, MID - r, 2 * r, 2 * r); x.restore(); if (dark) arc(RING, 0, TAU, 86, 'rgba(7,12,16,.74)'); };
  // the player's screen, small, its panels where they stand (p: [x, y, w, h] of it): the chosen one solid, the rest lit or only outlined
  const glass = (rows, sel, color) => { const w = 236, h = 133, X = MID - w / 2, Y = 152; x.fillStyle = '#0f181f'; x.strokeStyle = C.dim; x.lineWidth = 4; x.beginPath(); x.roundRect(X, Y, w, h, 12); x.fill(); x.stroke();
    for (const it of rows) { if (!it.place) continue; const [a, b, c, d] = it.place, me = it === sel || sel.every; x.beginPath(); x.roundRect(X + a * w, Y + b * h, Math.max(9, c * w), Math.max(9, d * h), 4); x.fillStyle = x.strokeStyle = me ? color : C.dim; x.lineWidth = me ? 5 : 2; x.globalAlpha = it === sel || it.on ? 1 : 0.5; if (it.on) x.fill(); else x.stroke(); x.globalAlpha = 1; } };
  // a side, as that many little men in ranks, in a space w wide and h tall round cx, cy
  const crowd = (n, cx, cy, w, h, color) => { if (!n) { disc(cx, cy, 5, C.off); return; } const cols = n <= 5 ? n : n <= 12 ? Math.ceil(n / 2) : n <= 24 ? 8 : 10, rows = Math.ceil(n / cols), cell = Math.min(w / cols, h / rows / 1.75, 46), k = cell * 0.88; x.fillStyle = color;
    for (let i = 0; i < n; i++) { const r = Math.floor(i / cols), inRow = r === rows - 1 ? n - r * cols : cols, X = cx + (i % cols - (inRow - 1) / 2) * cell, Y = cy + (r - (rows - 1) / 2) * cell * 1.75; x.beginPath(); x.arc(X, Y - k * 0.5, k * 0.27, 0, TAU); x.fill(); x.beginPath(); x.roundRect(X - k * 0.36, Y - k * 0.16, k * 0.72, k * 0.92, [k * 0.34, k * 0.34, 2, 2]); x.fill(); } };
  // the soldiers themselves, in what they wear (it.wear: [{ color, second, accent, bulk, big }]), side by side round cx, cy, each h tall
  const css = c => '#' + c.toString(16).padStart(6, '0');
  const squad = (men, cx, cy, h) => { const k = h / 100, gap = 60 * k; men.forEach((u, i) => { const X = cx + (i - (men.length - 1) / 2) * gap, at = (dx, dy, w, t, r, c) => { x.fillStyle = css(c); x.beginPath(); x.roundRect(X + (dx - w / 2) * k, cy + (dy - t / 2) * k, w * k, t * k, r * k); x.fill(); }, b = u.bulk, g = u.big;
    for (const s of [-1, 1]) { at(s * 20 * b, 2, 10 * b, 34, 5, u.second); at(s * 8.5 * b, 37, 13 * b, 28, 4, u.second); at(s * 8.5 * b, 47, 14 * b, 8, 3, 0x1d2227); } at(0, 2, 31 * b, 36, 8, u.color); at(0, 13, 31 * b, 5, 1, u.second); at(0, -32, 28 * g, 28 * g, 11 * g, u.second); at(0, -31, 20 * g, 12 * g, 5 * g, u.accent); }); };
  // a room from above (chooser.js roomPlan), its two gates left and right
  const plan = (p, cx, cy, r, color) => { const k = r / p.half; x.save(); x.beginPath(); if (p.round) x.arc(cx, cy, r, 0, TAU); else x.rect(cx - r, cy - r, 2 * r, 2 * r); x.fillStyle = '#0f1d26'; x.fill(); x.lineWidth = 5; x.strokeStyle = color; x.stroke(); x.clip(); x.fillStyle = color;
    for (const [z, v, hz, hx, box] of p.stars) { x.beginPath(); const X = cx + z * k, Y = cy + v * k, a = Math.max(2.5, hz * k), b = Math.max(2.5, hx * k); if (box) x.rect(X - a, Y - b, 2 * a, 2 * b); else { x.moveTo(X - a, Y); x.lineTo(X, Y - b); x.lineTo(X + a, Y); x.lineTo(X, Y + b); } x.globalAlpha = p.pieces.length ? 0.3 : 0.75; x.fill(); }
    for (const [z, v, hz, hx] of p.pieces) { x.globalAlpha = 0.7; x.fillRect(cx + (z - hz) * k, cy + (v - hx) * k, 2 * hz * k, 2 * hx * k); } x.globalAlpha = 1; x.restore();
    for (const [s, c] of [[-1, HUE.orders], [1, C.live]]) { x.fillStyle = c; x.fillRect(cx + s * r - 5, cy - 18, 10, 36); } };
  const toggle = (y, on, color) => { x.fillStyle = on ? color : '#26323a'; x.beginPath(); x.roundRect(MID - 42, y - 21, 84, 42, 21); x.fill(); disc(MID + (on ? 21 : -21), y, 16, on ? '#0a1116' : C.dim); };
  // which way the wheel and the click go, until they have been used: a mouse with its wheel lit, or its button
  const mouse = (cx, cy, now) => { const k = Math.sin(now / 260) * 4; x.strokeStyle = C.dim; x.lineWidth = 4; x.beginPath(); x.roundRect(cx - 17, cy - 25, 34, 50, 17); x.stroke(); x.strokeStyle = C.live; x.lineWidth = 7; x.lineCap = 'round'; x.beginPath(); x.moveTo(cx, cy - 13 + k); x.lineTo(cx, cy - 4 + k); x.stroke(); };
  const lines = (ic, color, a, b) => { glow(color, 0.2); if (ic) icon(ic, MID, 176, 150, color, 1.8); say(a, 66, 318, C.text, 400); if (b) say(b, 42, 382, C.dim, 340); };
  const hue = (id, app) => (app === 'arrange' && HUE[id]) || HUE[app] || HUE[id] || C.text;

  const FACES = {
    // the arm is down and the dial lies at a slant: the map stands upright to the eye in as much of it as is seen, you in its middle, as large as the screen's own (o.flat: how far across and down the view a step
    // along the dial's two sides goes, which is undone here). With no map, or none of that known, the time, or the map along the arm
    rest(o) { if (o.map && o.flat) { const [a, b, c, d] = o.flat, q = a * d - b * c, m = o.map.width; if (Math.abs(q) > 1e-4) { x.fillStyle = '#12394a'; x.fillRect(0, 0, S, S); x.save(); x.translate(MID, MID); x.transform(d / q, -b / q, -c / q, a / q, 0, 0); const k = o.flatTall / 170; x.scale(k, k); for (let i = 0; i < 2; i++) x.drawImage(o.map, -m / 2, -m * (o.low ? 0.67 : 0.5), m, m); x.restore(); arc(MID - 7, 0, TAU, 10, '#9fe3ff'); return; } }
      x.save(); x.translate(MID, MID); x.rotate(Math.PI / 2); x.translate(-MID, -MID); if (o.map) { mapFace(o.map, MID - 4); } else say(o.clock, 170, MID + 6, C.text, 440); x.restore(); },
    time(o) { arc(236, TOP, TOP + TAU * ((+o.clock.split(':')[1] || 0) / 60 || 1), 14, HUE.play); say(o.clock, 190, MID + 8, C.text, 400); },
    open() { lines(ICONS.tell, C.dim, T.open); },
    // talked to: the rim is the voice, the middle what is heard and the picture of what it will do
    listen(o, now) {
      const col = o.talk && o.live && o.live.icon ? o.live.color : o.talk ? HUE.map : C.live; for (let i = 0; i < BARS * 2; i++) { const v = levels[BARS - 1 - (i < BARS ? i : BARS * 2 - 1 - i)], a = TOP + (i + 0.5) * TAU / (BARS * 2), h = 8 + v * 62; x.strokeStyle = col; x.lineWidth = 11; x.lineCap = 'round'; x.beginPath(); x.moveTo(MID + Math.cos(a) * (246 - h), MID + Math.sin(a) * (246 - h)); x.lineTo(MID + Math.cos(a) * 246, MID + Math.sin(a) * 246); x.stroke(); }
      if (o.talk) { const l = o.live; if (!l || !l.words) { icon(ICONS.tell, MID, 216, 130, C.text, 1.8); say(T.talk, 60, 338, C.dim); return; }
        if (l.icon) { glow(l.color, 0.22); icon(l.icon, MID, 176, 112, l.color, 1.9); say(l.name, 64, 284, C.text, 340); if (l.mark) say(l.mark, 44, 336, l.color, 260); say(l.words, 36, l.mark ? 384 : 356, C.dim, 300); } else say(l.words, 62, MID, C.text, 350); return; }
      disc(MID, 168, 34 + Math.sin(now / 220) * 5, C.live); say(`0:${String(Math.floor(o.seconds)).padStart(2, '0')}`, 108, 276); say(o.free ? (matchMedia('(pointer: coarse)').matches ? T.listenTouch : T.listenFree) : T.listen, 44, 360, C.dim, 300);
    },
    // on its way: what was said stands round the rim and is drawn into the letter in the middle, while it can still be taken back
    sent(o, now) { const k = clamp((now - A.born) / 2000), n = 48; glow(C.live, 0.1 + 0.16 * k);
      for (let i = 0; i < n; i++) { const v = wave.length ? wave[Math.floor(i * wave.length / n)] : 0.15, p = ease(clamp(k * 1.5 - i / n * 0.5)), a = TOP + (i + 0.5) * TAU / n + p * 0.7, r = 246 - p * 168, h = (10 + v * 58) * (1 - p * 0.75); x.globalAlpha = 1 - p * p; x.strokeStyle = C.live; x.lineWidth = 10 - 5 * p; x.lineCap = 'round'; x.beginPath(); x.moveTo(MID + Math.cos(a) * (r - h), MID + Math.sin(a) * (r - h)); x.lineTo(MID + Math.cos(a) * r, MID + Math.sin(a) * r); x.stroke(); }
      x.globalAlpha = 1; const [a, b] = o.kept ? T.kept : T.sent; icon(ICONS.plane, MID - 4, 176, 92 + 34 * k, C.text, 1.8); say(a, 58, 290, C.text, 300); say(b, 36, 342, C.dim, 280); },
    // it has left, and nobody has answered yet
    going(o, now) { const t = now - A.born, a = now / 260; arc(240, a, a + 1.5, 12, C.dim); icon(ICONS.plane, MID + Math.min(26, t / 12), 190 - Math.min(26, t / 12) + Math.sin(now / 180) * 5, 126, C.text, 1.8); say(T.going[0], 56, 330, C.dim, 300); },
    // the server has it: the rim closes and the tick lands
    done(o, now) { const t = now - A.born, k = ease(clamp(t / 380)), p = clamp((t - 180) / 300), pop = p <= 0 ? 0 : 1 + 0.35 * Math.sin(p * Math.PI) * (1 - p); glow(C.done, 0.3 * k); arc(236, TOP, TOP + TAU * k + 0.001, 18, C.done); if (pop) icon(ICONS.yes, MID, 190, 170 * pop, C.done, 2.6); x.globalAlpha = p; say((o.kept ? T.saved : T.done)[0], 70, 336, C.text, 340); x.globalAlpha = 1; },
    word(o) { const w = o.word, l = Array.isArray(w) ? w : [w]; lines(w.icon || ICONS[w.ok === false ? 'no' : 'yes'], w.color || (w.ok === false ? C.dim : C.done), l[0], l[1]); },
    menu(o, now) {
      const m = o.menu, n = m.items.length, it = m.items[m.sel], app = m.app || it.id, col = it.hue || hue(it.id, m.app), big = Math.max(44, 76 - n * 2.5), born = ease(clamp((now - A.born) / 220)), pop = 0.82 + 0.18 * ease(clamp((now - A.pop) / 160));
      ring = { n, map: !!it.map };
      if (it.map && o.map) mapFace(o.map, MID - 2, true); else glow(col, 0.16);
      if (m.grab && !m.carry) { // the level in hand: the whole rim is it
        arc(226, Math.PI * 0.75, Math.PI * 2.25, 30, '#1c272e'); arc(226, Math.PI * 0.75, Math.PI * (0.75 + 1.5 * Math.max(0.004, it.level || 0)), 30, col);
        if (it.wear) squad(it.wear, MID, 206, 190); else if (it.men != null) crowd(it.men, MID, 142, 210, 104, col); else icon(iconOf(it.id, app), MID, 150, 92, col); say(it.mark, 128, 272, C.text, 300); say(it.label, 46, 358, C.dim, 260); mouse(MID, 438, now); return; }
      const rr = RING * (0.72 + 0.28 * born); x.globalAlpha = born;
      { const a = TOP + A.at * TAU / n; disc(MID + Math.cos(a) * rr, MID + Math.sin(a) * rr, big * (m.carry ? 0.95 : 0.8), col); }
      m.items.forEach((t, i) => { const a = TOP + i * TAU / n, on = i === m.sel, c = on ? C.bg : t.on === false || t.tone === 'dim' || t.away ? C.off : t.hue || hue(t.id, m.app); icon(iconOf(t.as || t.id, t.id in HUE ? t.id : m.app), MID + Math.cos(a) * rr, MID + Math.sin(a) * rr, big * (on ? 0.98 : 0.86), c, 2.1); if (t.now && !on) disc(MID + Math.cos(a) * (rr - 38), MID + Math.sin(a) * (rr - 38), 6, col); });
      x.globalAlpha = 1; if (it.map) { if (!o.map) say(o.clock, 150, MID + 4, C.text, 300); return; }
      if (it.place || it.every) { glass(m.items, it, col); say(it.label, 48, 322, C.text, 250); toggle(368, it.on, col); return; }
      const sw = it.on !== undefined, step = it.level !== undefined;
      if (step) { arc(148, Math.PI * 0.75, Math.PI * 2.25, 12, '#1c272e'); arc(148, Math.PI * 0.75, Math.PI * (0.75 + 1.5 * Math.max(0.004, it.level)), 12, col); }
      if (it.wear) { squad(it.wear, MID, step ? 196 : 206, (step ? 128 : 166) * pop); say(it.label, step ? 50 : 58, step ? 306 : 334, C.text, step ? 216 : 262); return; } if (it.plan) plan(it.plan, MID, 214, 82 * pop, col); else if (it.men != null) crowd(it.men, MID, 178, 190, 92, col); else icon(iconOf(it.as || it.id, app), MID, sw ? 190 : step ? 178 : 222, (sw ? 112 : step ? 92 : 132) * pop, sw && !it.on ? C.dim : col, 1.9); say(it.label, step ? 50 : 58, sw ? 286 : step ? 264 : 334, C.text, step ? 216 : 262); if (sw) toggle(342, it.on, col); else if (step) say(it.mark, 70, 326, col, 200);
      if (o.fresh && !m.app) mouse(MID, 138, now);
    },
  };
  return { canvas: cv,
    // which item is under this point of the dial (0 to 1 each way): -1 the middle or nothing. Over the ring only
    itemAt(u, v) { if (!ring) return -1; const a = u * S - MID, b = v * S - MID, d = Math.hypot(a, b); if (d < RING - 52 || d > MID + 8) return -1; return Math.round((Math.atan2(b, a) - TOP) / TAU * ring.n + ring.n) % ring.n; },
    // o: { face, menu, word (wrist.js's), kept (the note is saved here and not sent), clock, seconds, level (0 to 1, how loud the voice is now), live (what is heard so far), map (a canvas), fresh (never used: show how) }.
    // The picture is made again only when what it shows has changed or still moves; true when it was
    draw(o, now) {
      const dt = Math.min(50, now - A.last); A.last = now; let moving = false;
      if (o.face === 'listen') { if (now >= nextBar) { nextBar = now + 45; levels.push(Math.min(1, o.level)); levels.shift(); if (A.menu !== 'listen') wave = []; wave.push(Math.min(1, o.level)); if (wave.length > 1600) wave.shift(); } } else if (levels[BARS - 1] || levels[0]) levels.fill(0);
      const who = o.face === 'menu' ? `${o.menu.app || ''}/${o.menu.items.length}/${!!o.menu.grab && !o.menu.carry}` : o.face; if (who !== A.menu) { A.menu = who; A.born = now; A.at = o.face === 'menu' ? o.menu.sel : 0; A.sel = -1; }
      if (o.face === 'menu') { const n = o.menu.items.length, s = o.menu.sel; if (s !== A.sel) { A.sel = s; A.pop = now; } let d = ((s - A.at) % n + n * 1.5) % n - n / 2; if (Math.abs(d) < 0.01) A.at = s; else { A.at = (A.at + d * (1 - Math.exp(-dt / 45)) + n) % n; moving = true; } if (now - A.born < 260 || now - A.pop < 200) moving = true; }
      const live = o.map && (o.face === 'rest' || (o.face === 'menu' && o.menu.items[o.menu.sel].map)), slow = moving || o.face === 'sent' || o.face === 'going' || (o.face === 'done' && now - A.born < 700) || (o.face === 'menu' && (o.fresh || (o.menu.grab && !o.menu.carry)));
      const key = moving ? `m${now}` : live ? `map ${o.face} ${Math.floor(now / 50)}` : o.face === 'listen' ? `l ${nextBar}` : o.face === 'menu' ? JSON.stringify([o.menu, o.clock, o.fresh]) + (slow ? Math.floor(now / 40) : '') : o.face === 'word' ? `w ${[].concat(o.word)}` : slow ? `s ${Math.floor(now / 40)}` : `${o.face} ${o.clock}`;
      if (key === drawn) return false; drawn = key; if (o.face !== 'menu') ring = null;
      x.fillStyle = C.bg; x.fillRect(0, 0, S, S); (FACES[o.face] || (() => lines(ICONS[o.face === 'undone' || o.face === 'done' ? 'yes' : 'tell'], o.face === 'failed' || o.face === 'none' || o.face === 'quiet' || o.face === 'ask' || o.face === 'deaf' ? C.live : C.done, ...T[o.face])))(o, now); return true;
    } };
}
