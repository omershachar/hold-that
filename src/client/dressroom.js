// The dressing room: a squad stood in a row in a small scene of its own (its own canvas and renderer, made when the screen opens and let go when it closes), and the choices beside it.
// The suits are the battle's own (bodies.js), so what you see here is what you meet in the room
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { bodyParts, bodyMaterial, bodyFrame, KINDS, SUITS } from './bodies.js';
import { solveArm, HIP, LEG } from './rig.js';
import { PARTS, BUILD, SQUADS, MEN, SWATCH, placeOf, suitFor, resetAt, randomLook } from './wardrobe.js';
import { WORDS } from './words.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z), LIMBS = ['upper', 'fore', 'hand', 'fing', 'thigh', 'shin', 'boot'], SHOULDER = [V(-0.33, 0.47, 0.02), V(0.33, 0.47, 0.02)], GAP = 1.05, DPR = () => Math.min(devicePixelRatio || 1, 2);
let R = null; // the open room's scene
function makeScene(canvas) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true }); renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 0.95;
  const scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(28, 1, 0.1, 60), pm = new THREE.PMREMGenerator(renderer), env = pm.fromScene(new RoomEnvironment(), 0.04).texture; pm.dispose();
  scene.add(new THREE.HemisphereLight(0xbfd6e6, 0x1a2026, 1.3)); const key = new THREE.DirectionalLight(0xffffff, 2.4); key.position.set(-3, 5, 6); scene.add(key); const back = new THREE.DirectionalLight(0x9fd0ff, 1.6); back.position.set(4, 3, -6); scene.add(back);
  const floor = new THREE.Mesh(new THREE.CylinderGeometry(0.46, 0.5, 0.06, 40), new THREE.MeshStandardMaterial({ color: 0x2a3138, roughness: 0.6, metalness: 0.4 })), discs = Array.from({ length: MEN }, (_, i) => { const d = floor.clone(); d.material = floor.material.clone(); d.position.set((i - (MEN - 1) / 2) * GAP, -1.04, 0); scene.add(d); return d; });
  const parts = bodyParts(), inst = { iPick: [4], iTwo: [3], iThree: [3], iBuild: [2] }; for (const k in inst) inst[k] = new THREE.InstancedBufferAttribute(new Float32Array(MEN * inst[k][0]), inst[k][0]);
  for (const k in parts) for (const a in inst) parts[k].setAttribute(a, inst[a]);
  const mats = { head: bodyMaterial(0, env), torso: bodyMaterial(1, env), limb: bodyMaterial(3, env) }, mesh = {}, add = (k, geo, mat) => { const m = new THREE.InstancedMesh(geo, mat, MEN); m.frustumCulled = false; scene.add(m); mesh[k] = m; };
  add('head', parts.head, mats.head); add('torso', parts.torso, mats.torso); for (const k of LIMBS) for (const L of 'LR') add(k + L, parts[k], mats.limb);
  return { renderer, scene, cam, env, parts, mats, mesh, inst, discs, turn: 0.35, spin: 0, x: 0, dist: 13, raf: 0 };
}
const _m = new THREE.Matrix4(), _root = new THREE.Matrix4(), _q = new THREE.Quaternion(), _one = V(1, 1, 1), _el = V(0, 0, 0), _hd = V(0, 0, 0), _a = V(0, 0, 0), _b = V(0, 0, 0), _d = V(0, 0, 0), _c = new THREE.Color(), UP = V(0, 1, 0);
// a man stood at ease, breathing, each on his own beat
function pose(i, t, turn) {
  const b = Math.sin(t * 1.6 + i * 1.7) * 0.012, put = (k, m) => R.mesh[k].setMatrixAt(i, _m.multiplyMatrices(_root, m)), P = new THREE.Matrix4();
  _root.compose(V((i - (MEN - 1) / 2) * GAP, 0, 0), _q.setFromAxisAngle(UP, turn), _one); put('torso', P.makeTranslation(0, b, 0)); put('head', P.makeRotationY(Math.sin(t * 0.5 + i * 2.3) * 0.22).setPosition(0, 0.8 + b, 0));
  for (let s = 0; s < 2; s++) { const L = s ? 'R' : 'L', x = s ? 1 : -1, hip = HIP[s];
    solveArm(hip, V(x * 0.17, -0.89, s ? 0.04 : -0.03), V(x * 0.15, 0, 1), LEG.thigh, LEG.shin, _el, _hd); put('thigh' + L, bodyFrame(hip, _el, P)); put('shin' + L, bodyFrame(_el, _hd, P)); _a.copy(_hd).add(V(0, 0.0, -0.06)); _b.copy(_hd).add(V(x * 0.04, -0.05, 0.2)); put('boot' + L, bodyFrame(_a, _b, P));
    const sh = _a.copy(SHOULDER[s]).setY(0.47 + b); solveArm(sh, V(x * (0.4 + (i % 3) * 0.02), -0.07 + b, 0.1), V(x * 0.6, 0, -0.7), 0.31, 0.3, _el, _hd); put('upper' + L, bodyFrame(sh, _el, P)); put('fore' + L, bodyFrame(_el, _hd, P));
    _d.subVectors(_hd, _el).normalize(); _b.copy(_hd).addScaledVector(_d, 0.1); put('hand' + L, bodyFrame(_hd, _b, P)); _a.copy(_b).addScaledVector(_d, -0.02); _b.copy(_a).addScaledVector(_d.add(V(-x * 0.25, 0, 0.2)).normalize(), 0.12); put('fing' + L, bodyFrame(_a, _b, P)); }
}
// api: { root (the screen), wardrobe (), base (), colors: { ours, theirs } (the armies' own), save (), done () }
export function dressRoom(api) {
  const root = api.root, $ = s => root.querySelector(s), S = { side: 'ours', scope: 'army', t: 0, i: 0 }, W = () => api.wardrobe(), D = WORDS.dress, css = c => '#' + c.toString(16).padStart(6, '0');
  const colour = () => W()[S.side].color ?? api.colors[S.side], mine = i => S.scope === 'me' && i === 0, look = i => suitFor(W(), api.base(), S.side, S.t, i, mine(i));
  function wear() { if (!R) return; const I = R.inst; _c.setHex(colour());
    for (let i = 0; i < MEN; i++) { const u = look(i); for (const k in R.mesh) R.mesh[k].setColorAt(i, _c); I.iPick.setXYZW(i, ...u.pick); const a = new THREE.Color(u.second), b = new THREE.Color(u.accent); I.iTwo.setXYZ(i, a.r, a.g, a.b); I.iThree.setXYZ(i, b.r, b.g, b.b); I.iBuild.setXY(i, u.bulk, u.big); }
    for (const k in I) I[k].needsUpdate = true; for (const k in R.mesh) R.mesh[k].instanceColor.needsUpdate = true; }
  const swatches = (k, list, now) => `<div class="sw" data-c="${k}">${list.map(c => `<button data-v="${c}" aria-pressed="${c === now}" style="--c:${css(c)}" aria-label="${css(c)}"></button>`).join('')}<label class="own" style="--c:${css(now)}"><input type="color" value="${css(now)}" aria-label="${D.any}"></label></div>`;
  function draw() {
    const u = look(S.scope === 'man' ? S.i : 0), one = S.scope === 'man' || S.scope === 'me';
    $('#dressSide').innerHTML = ['ours', 'theirs'].map(k => `<button data-side="${k}" aria-pressed="${k === S.side}">${D[k]}</button>`).join('');
    $('#dressScope').innerHTML = ['army', 'squad', 'man', 'me'].filter(k => k !== 'me' || S.side === 'ours').map(k => `<button data-scope="${k}" aria-pressed="${k === S.scope}">${D[k]}</button>`).join('');
    $('#dressWho').innerHTML = S.scope === 'me' ? '' : Array.from({ length: SQUADS }, (_, t) => `<button data-t="${t}" aria-pressed="${t === S.t}">${'ABCDE'[t]}</button>`).join('') + (one ? `<span class="gap"></span>` + Array.from({ length: MEN }, (_, i) => `<button data-i="${i}" aria-pressed="${i === S.i}">${i + 1}</button>`).join('') : '');
    $('#dressForm').innerHTML = `<div class="ready">${Object.entries(SUITS).filter(([, s]) => !s.fig).map(([k, s]) => `<button data-ready="${k}">${s.name}</button>`).join('')}</div>`
      + PARTS.map((k, n) => `<div class="row"><span>${D[k]}</span><div class="pickp" data-p="${k}"><button data-d="-1" aria-label="${D.prev}">‹</button><b>${KINDS[k][u.pick[n]]}</b><button data-d="1" aria-label="${D.next}">›</button></div></div>`).join('')
      + (S.scope === 'army' ? `<div class="row"><span>${D.color}</span>${swatches('color', SWATCH.army, colour())}</div>` : '') + `<div class="row"><span>${D.second}</span>${swatches('second', SWATCH.second, u.second)}</div><div class="row"><span>${D.accent}</span>${swatches('accent', SWATCH.accent, u.accent)}</div>`
      + Object.entries(BUILD).map(([k, [a, b]]) => `<label class="row"><span>${D[k]}</span><input type="range" data-b="${k}" min="${a}" max="${b}" step="0.02" value="${u[k]}"></label>`).join('');
    wear();
  }
  const put = (k, v) => { if (k === 'color') W()[S.side].color = v; else placeOf(W(), S.side, S.scope, S.t, S.i)[k] = v; api.save(); };
  root.addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; const d = b.dataset; api.click();
    if (d.side) { S.side = d.side; if (S.scope === 'me') S.scope = 'army'; } else if (d.scope) S.scope = d.scope; else if (d.t) S.t = +d.t; else if (d.i) S.i = +d.i;
    else if (d.ready) { const s = SUITS[d.ready]; PARTS.forEach((k, n) => put(k, s.pick[n])); put('second', s.second); }
    else if (d.d) { const k = b.parentElement.dataset.p, n = KINDS[k].length, now = look(S.scope === 'man' ? S.i : 0).pick[PARTS.indexOf(k)]; put(k, (now + +d.d + n) % n); }
    else if (d.v) put(b.parentElement.dataset.c, +d.v);
    else if (b.id === 'dressMix') { if (S.scope === 'army' || S.scope === 'squad') { for (let t = 0; t < SQUADS; t++) if (S.scope === 'army' || t === S.t) for (let i = 0; i < MEN; i++) W()[S.side].men[`${t}-${i}`] = randomLook(); } else Object.assign(placeOf(W(), S.side, S.scope, S.t, S.i), randomLook()); api.save(); }
    else if (b.id === 'dressReset') { resetAt(W(), S.side, S.scope, S.t, S.i); api.save(); } else if (b.id === 'dressDone') { close(); api.done(); return; } else return;
    draw(); });
  root.addEventListener('input', e => { const t = e.target; if (t.dataset.b) put(t.dataset.b, +t.value); else if (t.type === 'color') { put(t.closest('.sw').dataset.c, parseInt(t.value.slice(1), 16)); t.parentElement.style.setProperty('--c', t.value); } else return; wear(); });
  // drag turns them; a press on one picks him
  const cv = $('#dressView'); let drag = null;
  cv.addEventListener('pointerdown', e => { drag = { x: e.clientX, x0: e.clientX }; cv.setPointerCapture(e.pointerId); });
  cv.addEventListener('pointermove', e => { if (!drag || !R) return; R.turn += (e.clientX - drag.x) * 0.012; drag.x = e.clientX; R.held = performance.now(); });
  cv.addEventListener('pointerup', e => { if (!drag || !R) return; const moved = Math.abs(e.clientX - drag.x0) > 6; drag = null; if (moved || S.scope === 'me') return; const r = cv.getBoundingClientRect(), p = V((e.clientX - r.left) / r.width * 2 - 1, 0, 0.5).unproject(R.cam).sub(R.cam.position), x = R.cam.position.x + p.x * (R.cam.position.z / -p.z), i = Math.round(x / GAP + (MEN - 1) / 2);
    if (i >= 0 && i < MEN) { S.scope = 'man'; S.i = i; api.click(); draw(); } });
  function frame() { if (!R) return; R.raf = requestAnimationFrame(frame); const w = cv.clientWidth, h = cv.clientHeight, d = DPR(); if (!w || !h) return; if (cv.width !== Math.round(w * d) || cv.height !== Math.round(h * d)) { R.renderer.setPixelRatio(d); R.renderer.setSize(w, h, false); }
    const t = performance.now() / 1000, one = S.scope === 'man' || S.scope === 'me', at = S.scope === 'me' ? 0 : S.i, asp = w / h, half = Math.tan(14 * Math.PI / 180), dist = one ? Math.max(2.5 / (2 * half), 1.5 / (2 * half * asp)) : Math.max(2.6 / (2 * half), (MEN * GAP + 0.5) / (2 * half * asp)), x = one ? (at - (MEN - 1) / 2) * GAP : 0;
    R.x += (x - R.x) * 0.14; R.dist += (dist - R.dist) * 0.14; R.cam.aspect = asp; R.cam.position.set(R.x, 0.12, R.dist); R.cam.lookAt(R.x, -0.02, 0); R.cam.updateProjectionMatrix();
    if (one && !(performance.now() - (R.held || 0) < 2500) && api.motion()) R.turn += 0.006;
    for (let i = 0; i < MEN; i++) { pose(i, api.motion() ? t : 0, R.turn); R.discs[i].material.color.setHex(one && i === at ? colour() : 0x2a3138); } for (const k in R.mesh) R.mesh[k].instanceMatrix.needsUpdate = true; R.renderer.render(R.scene, R.cam); }
  function open() { if (!R) { R = makeScene(cv); } draw(); frame(); }
  function close() { if (!R) return; cancelAnimationFrame(R.raf); const r = R; R = null; for (const k in r.parts) r.parts[k].dispose(); for (const k in r.mats) r.mats[k].dispose(); r.env.dispose(); r.renderer.dispose(); }
  return { open, close, state: S };
}
