// The Bot Lab: a battle of bots to look into. The real rules run here, in the page (src/sim/), and are recorded (record.js), so it can be stopped, stepped and run backwards; click a soldier for what it is doing and why.
// mountLab(element) draws everything inside the element. lab.html is a page of nothing else
// Jump in: the game itself opens in a frame over the page, at that second, in the chosen soldier's body (src/client/jumpin.js). What somebody played there comes back as a timeline (timeline.js): a battle of its own,
// played here from its start like the first one, shown under it. start.game is the game's address; a page with no game beside it gives start.live, the lab's own address, and the button goes there.
// Hands: a dot taken with the mouse and let go somewhere else is there from that second on (let go moving, it is thrown), and the chosen one can be frozen or thawed. That is a timeline too
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import * as sim from '../sim/index.js';
import { newRecording, standing, F, I, FULL, OUT, LEGS, ARMS, AWAY, HASGOAL, BLOCK } from './record.js';
import { measureSide, ROWS, show } from './measure.js';
import { shortOf, longOf, codeIndex } from './reasons.js';
import { newLine, branch, touch, handsAt, spans } from './timeline.js';

const BATTLES = [['0', 'Drill 1, both armies at their gates'], ['1', 'Drill 2, the pink army is on the stars first'], ['2', 'Drill 3, forty against eighty'], ['tdm', 'Team fight, 4 on 4'], ['ctf', 'Capture the flag, 4 on 4'], ['duel', 'Duel']];
const STYLE = { own: ['As the drill has it', null], line: ['Attacks in lines', { preset: 'gate', doctrine: 'line' }], crawl: ['Moves star to star', { preset: 'gate', doctrine: 'cover' }], hold: ['Holds the stars', { preset: 'setup', doctrine: 'cover' }] };
const MINDS = [['new', 'New mind'], ['squad', 'Squad mind'], ['old', 'Old mind']];
const el = (tag, cls, html) => { const e = document.createElement(tag); if (cls) e.className = cls; if (html != null) e.innerHTML = html; return e; };
const opts = (list, on) => list.map(([v, t]) => `<option value="${v}"${v === on ? ' selected' : ''}>${t}</option>`).join('');
const clock = t => `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, '0')}`;
const SPEEDS = [0.25, 0.5, 1, 2, 4, 8];

export function mountLab(root, start = {}) {
  const levels = sim.DIFF.map((d, i) => [String(i), d.name]), styles = Object.entries(STYLE).map(([k, v]) => [k, v[0]]);
  root.classList.add('lab');
  root.innerHTML = `
  <form class="setup">
    <label>Battle<select name="battle">${opts(BATTLES, start.battle ?? '0')}</select></label>
    <label>Room<select name="map">${opts([...Object.entries(sim.MAPS), ...Object.keys(sim.ARENAS).map(id => [id, sim.ARENAS[id].name + ' (arena, not offered yet)'])], start.map ?? 'sphere')}</select></label>
    <div class="side s0" role="group" aria-label="Teal side"><b>Teal side</b><span><select name="level0" aria-label="Teal level">${opts(levels, '1')}</select><select name="style0" aria-label="Teal style">${opts(styles, 'line')}</select><select name="mind0" aria-label="Teal mind">${opts(MINDS, start.mind0 ?? 'new')}</select></span></div>
    <div class="side s1" role="group" aria-label="Pink side"><b>Pink side</b><span><select name="level1" aria-label="Pink level">${opts(levels, '1')}</select><select name="style1" aria-label="Pink style">${opts(styles, 'own')}</select><select name="mind1" aria-label="Pink mind">${opts(MINDS, start.mind1 ?? 'old')}</select></span></div>
    <label>Battle number<input name="seed" type="number" min="1" max="999999" value="${start.seed ?? 500}"></label>
    <button class="go" type="submit">Run it</button><button type="button" data-do="another">Another one</button>
  </form>
  <div class="room"><canvas aria-label="The room. Drag to turn, scroll to come closer, click a soldier"></canvas>
    <div class="count"></div>
    <div class="show" role="group" aria-label="Show">${[['aims', 'Aim'], ['goals', 'Going to'], ['shots', 'Shots'], ['squads', 'Squad stars'], ['tags', 'Squad\'s reasons'], ['follow', 'Follow']].map(([k, t]) => `<button type="button" data-show="${k}" aria-pressed="false">${t}</button>`).join('')}</div>
    <div class="maps"><figure><canvas data-map="top"></canvas><figcaption>From above</figcaption></figure><figure><canvas data-map="side"></canvas><figcaption>From the side</figcaption></figure></div>
    <div class="tags"></div>
    <div class="looks" role="group" aria-label="How real it looks"><button type="button" data-look="dots">Dots</button><button type="button" data-look="suits">Suits</button>${start.game ? '<button type="button" data-do="fly" title="The real game from here, at this second. You fly in it as a ghost">Fly in</button>' : ''}</div>
  </div>
  <aside><div><div class="who"></div><div class="doing" hidden><button type="button" class="go jump" data-do="jump">Jump in</button><button type="button" class="ice" data-do="ice">Freeze</button></div></div><div><h3>Squads</h3><div class="squads"></div></div><div><h3>So far in this battle</h3><table class="nums"></table></div></aside>
  <div class="time"><div class="keys"><button type="button" class="play" data-do="play">Pause</button><button type="button" data-do="back" aria-label="Back five seconds">-5 s</button><button type="button" data-do="prev" aria-label="One step back">&lsaquo;</button><button type="button" data-do="next" aria-label="One step on">&rsaquo;</button><button type="button" data-do="slower" aria-label="Slower">&minus;</button><button type="button" data-do="speed" aria-label="Speed, back to normal">1&times;</button><button type="button" data-do="faster" aria-label="Faster">+</button></div>
    <div class="line"><canvas class="band" aria-label="The battle in time. Click to go there"></canvas><canvas class="lane" aria-label="What the chosen soldier was doing. Click to go there"></canvas></div>
    <div class="lines" hidden></div><span></span><div class="note"></div></div>`;
  const $ = s => root.querySelector(s), form = $('form'), room = $('.room'), canvas = $('.room>canvas'), tagBox = $('.tags');
  const on = { aims: true, goals: false, shots: true, squads: false, tags: true, follow: false };
  let want = null, rec = null, t = 0, playing = true, speed = 1, pick = -1, last = performance.now(), numsAt = 0, whoKey = '', squadKey = '', C = {}, dead = false, lines = [], linesKey = '', frame = null, dive = null, look = 'dots', coming = null, held = null; const moved = new Map();

  /* ---- the room ---- */
  const gl = new THREE.WebGLRenderer({ canvas, antialias: true }); gl.setPixelRatio(Math.min(devicePixelRatio, 2));
  const scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(50, 1, 0.5, 2000), orbit = new OrbitControls(cam, canvas); orbit.enableDamping = true; orbit.dampingFactor = 0.12;
  scene.add(new THREE.HemisphereLight(0xffffff, 0x8899a0, 2.6)); const sun = new THREE.DirectionalLight(0xffffff, 1.2); sun.position.set(0.5, 1, 0.3); scene.add(sun);
  let world = null, bodies, rims, aimL, goalL, shotL, squadL, ring, goalDot;
  const colour = v => new THREE.Color(getComputedStyle(root).getPropertyValue(v).trim() || '#888');
  const strokes = (n, opacity) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 6), 3)); g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(n * 6), 3)); const l = new THREE.LineSegments(g, new THREE.LineBasicMaterial({ vertexColors: true, transparent: true, opacity })); l.frustumCulled = false; return l; };
  function paint() { for (const k of ['panel', 'ink', 'our', 'foe', 'ice', 'fill', 'soft', 'line']) C[k] = colour('--' + k); C.side = [C.our, C.foe]; scene.background = C.panel; }
  // a suit: small, plain, and turned as the body is, so you see which way it looks and what it aims
  const figure = () => { const at = (g, x, y, z, rx = 0) => { const q = g.index ? g.toNonIndexed() : g; q.rotateX(rx); q.translate(x, y, z); return q; }; return mergeGeometries([at(new THREE.SphereGeometry(0.34, 14, 10), 0, 1.05, 0.04), at(new THREE.BoxGeometry(0.3, 0.14, 0.1), 0, 1.07, 0.36), at(new THREE.CapsuleGeometry(0.36, 0.5, 3, 10), 0, 0.25, 0), at(new THREE.BoxGeometry(0.5, 0.6, 0.26), 0, 0.35, -0.4), at(new THREE.CapsuleGeometry(0.13, 0.62, 2, 8), -0.45, 0.4, 0.34, 1.25), at(new THREE.CapsuleGeometry(0.13, 0.62, 2, 8), 0.45, 0.4, 0.34, 1.25), at(new THREE.BoxGeometry(0.12, 0.16, 1.3), 0.4, 0.5, 1.05), at(new THREE.CapsuleGeometry(0.17, 0.75, 2, 8), -0.2, -0.75, 0.05, 0.18), at(new THREE.CapsuleGeometry(0.17, 0.75, 2, 8), 0.2, -0.75, -0.08, -0.12)]); };
  function build() {
    if (world) { scene.remove(world); world.traverse(o => { o.geometry?.dispose(); o.material?.dispose(); }); } world = new THREE.Group(); scene.add(world); paint();
    const { H, HX, HY, R, round, gates } = rec.room, ink = new THREE.LineBasicMaterial({ color: C.ink }), faint = new THREE.LineBasicMaterial({ color: C.soft, transparent: true, opacity: 0.35 });
    if (round) for (const r of [[0, 0], [Math.PI / 2, 0], [0, Math.PI / 2]]) { const g = new THREE.BufferGeometry().setFromPoints(new THREE.EllipseCurve(0, 0, R, R).getPoints(96)), l = new THREE.LineLoop(g, faint); l.rotation.set(r[0], r[1], 0); world.add(l); }
    else world.add(new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.BoxGeometry(HX * 2, HY * 2, H * 2)), faint));
    gates.forEach((z, side) => { const g = new THREE.Mesh(new THREE.TorusGeometry(5.6, 0.5, 8, 40), new THREE.MeshBasicMaterial({ color: C.side[side] })); g.position.z = z; world.add(g); });
    for (const st of rec.stars) { const g = st.s ? new THREE.OctahedronGeometry(st.s) : new THREE.BoxGeometry(st.h[0] * 2, st.h[1] * 2, st.h[2] * 2), m = new THREE.Mesh(g, new THREE.MeshLambertMaterial({ color: C.fill, transparent: true, opacity: 0.7, polygonOffset: true, polygonOffsetFactor: 1, flatShading: true })), e = new THREE.LineSegments(new THREE.EdgesGeometry(g), ink); m.position.fromArray(st.c); e.position.copy(m.position); world.add(m, e); }
    const ball = look === 'suits' ? figure().scale(1.15, 1.15, 1.15) : new THREE.SphereGeometry(1.15, 16, 12); bodies = new THREE.InstancedMesh(ball, new THREE.MeshLambertMaterial(), rec.n); rims = new THREE.InstancedMesh(ball, new THREE.MeshBasicMaterial({ color: C.ink, side: THREE.BackSide }), rec.n); if (look === 'suits') rims.material.onBeforeCompile = s => { s.vertexShader = s.vertexShader.replace('#include <begin_vertex>', 'vec3 transformed = position + normalize(normal) * 0.09;'); }; bodies.frustumCulled = rims.frustumCulled = false;
    aimL = strokes(rec.n, 0.5); goalL = strokes(rec.n, 0.6); shotL = strokes(64, 1); squadL = strokes(16, 0.9);
    ring = new THREE.Mesh(new THREE.TorusGeometry(2.4, 0.22, 8, 40), new THREE.MeshBasicMaterial({ color: C.ink })); goalDot = new THREE.Mesh(new THREE.OctahedronGeometry(0.9), new THREE.MeshBasicMaterial({ color: C.ink, wireframe: true })); ring.visible = goalDot.visible = false;
    world.add(bodies, rims, aimL, goalL, shotL, squadL, ring, goalDot);
    const tall = room.clientHeight > room.clientWidth; cam.position.set(H * (tall ? 1.1 : 1.6), H * (tall ? 1 : 0.8), H * (tall ? 1.9 : 0.35)); orbit.target.set(0, 0, 0); orbit.maxDistance = H * 5;
  }
  function size() { const r = room.getBoundingClientRect(); if (!r.width) return; gl.setSize(r.width, r.height, false); cam.aspect = r.width / r.height; cam.fov = cam.aspect < 1 ? 68 : 50; cam.updateProjectionMatrix(); for (const c of root.querySelectorAll('.maps canvas,.line canvas,.lines canvas')) { const b = c.getBoundingClientRect(), k = Math.min(devicePixelRatio, 2); c.width = Math.round(b.width * k); c.height = Math.round(b.height * k); } drawTime(); drawMaps(); }

  /* ---- a battle ---- */
  let most = 300; function run() {
    const v = Object.fromEntries(new FormData(form)), drill = /^\d$/.test(v.battle), mind = i => ({ level: +v['level' + i], mind: v['mind' + i], ...(drill && STYLE[v['style' + i]][1]) });
    most = drill ? 300 : 240; rec = newRecording(sim, { battle: drill ? +v.battle : v.battle, map: v.map, seed: Math.max(1, v.seed | 0), minds: [mind(0), mind(1)] }, { most }); lines = [rec];
    for (const i of [0, 1]) form.elements['style' + i].disabled = !drill;
    coming = null; moved.clear(); want = null; t = 0; playing = true; pick = -1; whoKey = squadKey = ''; numsAt = -9; build(); size(); say();
  }
  const name = s => { const w = rec.who[s], a = rec.armies.find(x => x.id === w.army); return a.arena ? `${a.name} ${w.idx + 1}` : `${a.name}, squad ${w.toon + 1}, no. ${w.idx + 1}`; };
  const frameAt = x => Math.min(rec.frames - 1, Math.max(0, Math.floor(x / rec.every + 1e-6)));
  const _m = new THREE.Matrix4(), _p = new THREE.Vector3(), _q = new THREE.Quaternion(), _s = new THREE.Vector3(), _c = new THREE.Color(); let pos = new Float32Array(0);
  function place(k) { // everyone, between two frames; somebody who came back at his gate does not fly there
    const a = rec.f[k], b = rec.f[Math.min(k + 1, rec.frames - 1)], u = Math.min(1, t / rec.every - k); if (pos.length !== rec.n * 3) pos = new Float32Array(rec.n * 3);
    for (let s = 0; s < rec.n; s++) { const o = s * F; let d = 0; for (let i = 0; i < 3; i++) d = Math.max(d, Math.abs(b[o + i] - a[o + i])); for (let i = 0; i < 3; i++) pos[s * 3 + i] = d > 6 ? a[o + i] : a[o + i] + (b[o + i] - a[o + i]) * Math.max(0, u); const m = moved.get(s); if (m && m.at) pos.set(m.at, s * 3); }
  }
  function seg(l, n, x0, y0, z0, x1, y1, z1, c) { const p = l.geometry.attributes.position.array, k = l.geometry.attributes.color.array; p.set([x0, y0, z0, x1, y1, z1], n * 6); k.set([c.r, c.g, c.b, c.r, c.g, c.b], n * 6); }
  const close = (l, n, vis) => { l.visible = vis && n > 0; l.geometry.setDrawRange(0, n * 2); l.geometry.attributes.position.needsUpdate = l.geometry.attributes.color.needsUpdate = true; };
  const mates = s => (s < 0 ? [] : rec.who.map((w, i) => i).filter(i => rec.who[i].army === rec.who[s].army && rec.who[i].toon === rec.who[s].toon));
  const iced = (s, st) => { const m = moved.get(s); return !m || m.ice == null ? st : m.ice ? st | OUT | FULL : st & ~(OUT | FULL | LEGS | ARMS); }; // (done by hand a moment ago, and the battle not built again yet)
  const away = (it, s) => it[s * I] & AWAY;
  function draw() {
    const k = frameAt(t), it = rec.i[k], f = rec.f[k]; place(k); const P = (s, i) => pos[s * 3 + i]; let na = 0, ng = 0, ns = 0, nq = 0;
    for (let s = 0; s < rec.n; s++) { const st = iced(s, it[s * I]), side = rec.who[s].side, full = st & OUT, r = away(it, s) ? 0 : full ? 0.8 : 1;
      _p.set(P(s, 0), P(s, 1), P(s, 2)); const suits = look === 'suits'; if (suits) _q.fromArray(rec.q[k], s * 4); else _q.identity(); const big = suits ? (r ? 1 : 0) : r; bodies.setMatrixAt(s, _m.compose(_p, _q, _s.setScalar(big))); rims.setMatrixAt(s, _m.compose(_p, _q, _s.setScalar(big * (rec.you[k] === s ? (suits ? 1.12 : 1.6) : suits ? 1 : 1.2)))); // (a thick rim: a player is in there)
      _c.copy(C.side[side]); if (full) _c.lerp(C.ice, 0.85); else if (st & (LEGS | ARMS)) _c.lerp(C.ice, 0.4); bodies.setColorAt(s, _c); if (full || !r) continue;
      const tg = it[s * I + 1], mine = pick < 0 || s === pick; if (tg >= 0 && (on.aims || s === pick) && (mine || rec.who[pick].side === side)) seg(aimL, na++, P(s, 0), P(s, 1), P(s, 2), P(tg, 0), P(tg, 1), P(tg, 2), C.side[side]);
      if ((st & HASGOAL) && (on.goals || s === pick)) seg(goalL, ng++, P(s, 0), P(s, 1), P(s, 2), f[s * F + 3], f[s * F + 4], f[s * F + 5], s === pick ? C.ink : C.soft); }
    bodies.instanceMatrix.needsUpdate = rims.instanceMatrix.needsUpdate = true; if (bodies.instanceColor) bodies.instanceColor.needsUpdate = true;
    if (on.shots) for (let i = rec.shots.length - 1; i >= 0 && ns < 64; i--) { const e = rec.shots[i]; if (e.t > t) continue; if (e.t < t - 0.35) break; seg(shotL, ns++, ...e.from, ...e.to, e.hit >= 0 ? C.ink : C.side[rec.who[e.by]?.side ?? 0]); }
    if (on.squads) { const o = rec.orders[Math.min(rec.orders.length - 1, Math.floor(k / 5))]; rec.armies.forEach((a, ai) => a.toons.forEach((tn, ti) => { const st = o[ai].toons[ti]?.[0]; const live = tn.filter(s => !(it[s * I] & (OUT | AWAY))); if (!(st >= 0) || !live.length || nq >= 16) return; const c = rec.stars[st].c, m = [0, 1, 2].map(i => live.reduce((n, s) => n + P(s, i), 0) / live.length); seg(squadL, nq++, ...m, ...c, C.side[a.side]); })); }
    close(aimL, na, true); close(goalL, ng, true); close(shotL, ns, true); close(squadL, nq, true);
    ring.visible = pick >= 0 && !away(it, pick); goalDot.visible = ring.visible && !!(it[pick * I] & HASGOAL) && !(it[pick * I] & OUT);
    if (ring.visible) { ring.position.set(P(pick, 0), P(pick, 1), P(pick, 2)); ring.quaternion.copy(cam.quaternion); if (goalDot.visible) goalDot.position.set(f[pick * F + 3], f[pick * F + 4], f[pick * F + 5]);
      if (on.follow) { _p.copy(ring.position).sub(orbit.target).multiplyScalar(0.15); orbit.target.add(_p); cam.position.add(_p); } }
    orbit.update(); if (dive) { _p.set(P(dive.s, 0), P(dive.s, 1), P(dive.s, 2)); cam.position.lerp(_p, dive.k); cam.lookAt(_p); } gl.render(scene, cam); tags(it);
  }
  const tagEls = []; function tags(it) {
    const list = pick < 0 ? [] : on.tags ? mates(pick) : [pick], w = room.clientWidth, h = room.clientHeight, was = rec.i[frameAt(Math.max(0, t - 1.5))]; let n = 0;
    for (const s of list) { if (it[s * I] & (OUT | AWAY) && s !== pick) continue; _p.set(pos[s * 3], pos[s * 3 + 1], pos[s * 3 + 2]).project(cam); if (_p.z > 1) continue;
      const e = tagEls[n] || (tagEls[n] = tagBox.appendChild(el('div', 'tag'))); n++; e.className = s === pick ? 'tag' : 'tag mate'; const txt = it[s * I] & OUT ? 'Frozen' : it[s * I + 5] > was[s * I + 5] ? 'Stuck: jumps anywhere' : shortOf(it[s * I + 2]); if (e.textContent !== txt) e.textContent = txt; e.style.transform = `translate(${((_p.x + 1) / 2 * w + 12).toFixed(1)}px,${((1 - _p.y) / 2 * h - 26).toFixed(1)}px)`; e.style.zIndex = s === pick ? 2 : 1; e.hidden = false; }
    for (; n < tagEls.length; n++) tagEls[n].hidden = true;
  }

  /* ---- the two maps: where everyone is, over where they have been ---- */
  const CELLS = 26; function drawMaps() {
    if (!rec) return; const k = frameAt(t), top = rec.room.round ? rec.room.R : Math.max(rec.room.H, rec.room.HX), css = n => '#' + C[n].getHexString();
    for (const c of root.querySelectorAll('.maps canvas')) { const g = c.getContext('2d'), W = c.width, up = c.dataset.map === 'top' ? 0 : 1, at = v => (v / top + 1) / 2, heat = [new Float32Array(CELLS * CELLS), new Float32Array(CELLS * CELLS)]; g.clearRect(0, 0, W, W);
      for (let j = 0; j <= k; j += 5) { const f = rec.f[j], it = rec.i[j]; for (let s = 0; s < rec.n; s++) { if (it[s * I] & (OUT | AWAY)) continue; const x = Math.floor(at(-f[s * F + 2]) * CELLS), y = Math.floor(at(f[s * F + up]) * CELLS); if (x >= 0 && y >= 0 && x < CELLS && y < CELLS) heat[rec.who[s].side][y * CELLS + x]++; } }
      const q = W / CELLS; for (const side of [0, 1]) { let m = 1; for (const v of heat[side]) if (v > m) m = v; g.fillStyle = css(side ? 'foe' : 'our'); for (let i = 0; i < heat[side].length; i++) if (heat[side][i]) { g.globalAlpha = 0.08 + 0.5 * Math.sqrt(heat[side][i] / m); g.fillRect(i % CELLS * q, W - (Math.floor(i / CELLS) + 1) * q, q + 0.5, q + 0.5); } }
      g.globalAlpha = 1; const f = rec.f[k], it = rec.i[k], d = W / 60; for (let s = 0; s < rec.n; s++) { if (it[s * I] & (OUT | AWAY)) continue; g.fillStyle = css(rec.who[s].side ? 'foe' : 'our'); g.strokeStyle = css('ink'); g.beginPath(); g.arc(at(-f[s * F + 2]) * W, W - at(f[s * F + up]) * W, s === pick ? d * 2 : d, 0, 7); g.fill(); if (s === pick) { g.lineWidth = d * 0.8; g.stroke(); } } }
  }

  /* ---- time ---- */
  const span = () => Math.max(1, ...lines.map(r => Math.max(r.time, r.done ? 1 : 60)));
  function drawTime() {
    if (!rec) return; const css = n => '#' + C[n].getHexString(), b = $('.band'), g = b.getContext('2d'), W = b.width, H = b.height, T = span(); g.clearRect(0, 0, W, H);
    for (let x = 0; x < W; x += 2) { const tt = x / W * T; if (tt > rec.time) break; const k = frameAt(tt), s = rec.score[k], [a, c] = s && s[0] + s[1] ? s : standing(rec, k), u = a + c ? a / (a + c) : 0.5; g.fillStyle = css('our'); g.fillRect(x, H * (1 - u), 2, H * u); g.fillStyle = css('foe'); g.fillRect(x, 0, 2, H * (1 - u)); }
    g.fillStyle = css('panel'); for (const n of rec.notes) g.fillRect(n.t / T * W - 1, H * 0.35, 2, H * 0.3);
    g.fillStyle = css('ink'); g.fillRect(t / T * W - 2, 0, 4, H); drawLines(css, T);
    const l = $('.lane'), q = l.getContext('2d'), LW = l.width, LH = l.height, k = Math.min(devicePixelRatio, 2); q.clearRect(0, 0, LW, LH); q.textBaseline = 'middle'; q.font = `${13 * k}px Barlow, system-ui, sans-serif`;
    if (pick < 0) { q.fillStyle = css('soft'); q.fillText(LW / k < 500 ? 'Click a soldier to see what it did' : 'Click a soldier to see here what it did, and when it changed its mind', 2, LH / 2); return; }
    let from = 0, cur = null, odd = 0; const code = j => { const it = rec.i[j]; return it[pick * I] & OUT ? -1 : it[pick * I + 2]; };
    for (let j = 0; j <= rec.frames; j++) { const c = j < rec.frames ? code(j) : null; if (c === cur && j < rec.frames) continue; if (cur !== null) { const x0 = from * rec.every / T * LW, x1 = j * rec.every / T * LW, txt = cur < 0 ? 'Frozen' : shortOf(cur); q.fillStyle = css(cur < 0 ? 'ice' : odd++ % 2 ? 'panel' : 'fill'); q.fillRect(x0, 0, x1 - x0, LH); q.strokeStyle = css('line'); q.strokeRect(x0, 0.5, x1 - x0, LH - 1); if (q.measureText(txt).width + 10 * k < x1 - x0) { q.fillStyle = css('ink'); q.fillText(txt, x0 + 5 * k, LH / 2); } } from = j; cur = c; }
    q.fillStyle = css('ink'); q.fillRect(t / T * LW - 1, 0, 2 * k, LH);
  }

  // the timelines, the bots' own battle first: the same share of each side over time, faint until it parts from the one it left, with a bar where somebody played
  const short = (s, a = rec.armies.find(x => x.id === rec.who[s].army)) => a.arena ? `${a.name} ${rec.who[s].idx + 1}` : `${a.name} ${rec.who[s].toon + 1}-${rec.who[s].idx + 1}`;
  function lineWords(r) { if (!r.line) return ['The bots alone', '']; const me = spans(r.line), at = me.at(-1), hand = r.line.ops.at(-1), [tk, fz, th] = [o => o.at, o => o.ice, o => o.whole].map(f => new Set((hand ? r.line.ops.filter(o => o[0] === hand[0]).flatMap(o => o[1]) : []).filter(f).map(o => o.id)).size), did = [tk && `moved ${tk}`, fz && `froze ${fz}`, th && `thawed ${th}`].filter(Boolean).join(', ');
    if (hand && (!at || at.from < hand[0])) return [`Your hand at ${clock(hand[0] / 60)}`, (r.same === false ? 'Did not replay the same. ' : '') + `You ${did}`];
    const froze = r.outs.filter(o => me.some(m => o.by === m.id && o.t * 60 > m.from && (m.to == null || o.t * 60 <= m.to + 1))).length; return [`You as ${at.id < 0 ? 'a ghost' : short(at.id)} from ${clock(at.from / 60)}`, (r.same === false ? 'Did not replay the same. ' : '') + (froze ? `You froze ${froze}` : '')]; }
  const endOf = r => { if (!r.done) return ''; const s = r.score.at(-1) || standing(r, r.frames - 1); return `<i class="c0">${s[0]}</i> : <i class="c1">${s[1]}</i>`; };
  function drawLines(css, T) {
    const box = $('.lines'), key = lines.length < 2 ? '' : lines.map(r => [r.done, r.same, ...lineWords(r)].join()).join('|') + lines.indexOf(rec);
    if (key !== linesKey) { linesKey = key; box.hidden = !key; box.innerHTML = !key ? '' : lines.map((r, i) => { const [a, b] = lineWords(r); return `<div class="row"${r === rec ? ' aria-current="true"' : ''}><button type="button" data-line="${i}"><b>${a}</b><span>${b}</span><em>${endOf(r)}</em></button>${i ? `<button type="button" class="drop" data-drop="${i}" aria-label="Remove this timeline">&times;</button>` : ''}</div><canvas data-line="${i}" aria-label="${a}. Click to go there"></canvas>`; }).join(''); size(); return; }
    box.querySelectorAll('canvas').forEach((c, i) => { const r = lines[i], g = c.getContext('2d'), W = c.width, H = c.height, me = r.line ? spans(r.line) : [], from = r.line ? Math.max(0, ...me.map(m => m.from), ...r.line.ops.map(o => o[0])) / 60 : 0; g.clearRect(0, 0, W, H);
      for (let x = 0; x < W; x += 2) { const tt = x / W * T; if (tt > r.time) break; const k = Math.min(r.frames - 1, Math.floor(tt / r.every + 1e-6)), s = r.score[k], [a, b] = s && s[0] + s[1] ? s : standing(r, k), u = a + b ? a / (a + b) : 0.5; g.globalAlpha = tt < from ? 0.25 : 1; g.fillStyle = css('our'); g.fillRect(x, H * (1 - u), 2, H * u); g.fillStyle = css('foe'); g.fillRect(x, 0, 2, H * (1 - u)); }
      g.globalAlpha = 1; g.fillStyle = css('ink'); for (const m of me) { const x = m.from / 60 / T * W, e = (m.to == null ? r.time : m.to / 60) / T * W; g.fillRect(x, H * 0.36, Math.max(3, e - x), H * 0.28); } if (r.line) for (const o of r.line.ops) { g.beginPath(); g.arc(o[0] / 60 / T * W, H / 2, H * 0.2, 0, 7); g.fill(); } g.fillRect(t / T * W - 1, 0, 2, H); });
  }
  function showLine(i, at = t) { if (!lines[i]) return; const r = lines[i]; coming = { r, t: at, play: playing }; if (r.time >= at || r.done) arriveLine(); }
  // (a timeline is built from its first second: the picture stays as it was until that one has come as far)
  function arriveLine() { const c = coming; coming = null; moved.clear(); rec = c.r; want = null; whoKey = squadKey = ''; numsAt = -9; go(c.t); playing = c.play; linesKey = ''; say(); drawTime(); drawMaps(); }

  /* ---- jump in ---- */
  const YOU = codeIndex('you'), tickOf = k => k * Math.round(rec.every * 60), may = () => !(rec.done && frameAt(t) >= rec.frames - 1), mayTouch = () => pick >= 0 && !away(rec.i[frameAt(t)], pick) && may(), mayJump = () => !!(start.game || start.live) && mayTouch();
  function addLine(line) { const r = newRecording(sim, rec.cfg, { most: Math.max(most, (line.check ? line.check[0] : line.ops.at(-1)[0]) / 60 + 60), line }); lines.push(r); return r; }
  // fly: not into the chosen one but into nobody, as a ghost, from where you look into the room now
  function jump(fly = false) {
    if (!(fly ? start.game && may() : mayJump()) || frame) return; settle(); const k = frameAt(t), tick = tickOf(k), v = Object.fromEntries(new FormData(form)); if (!start.game) { window.open(start.live + '#' + new URLSearchParams({ ...v, t: (tick / 60).toFixed(1), pick }), '_blank', 'noopener'); return; }
    playing = false; t = k * rec.every; const cameFrom = cam.position.clone(), was = pick, id = fly ? -1 : pick, at = tick / 60; if (!fly) dive = { s: id, k: 0.06 };
    frame = el('iframe', 'game'); frame.title = 'The game'; frame.allow = 'fullscreen; microphone; gamepad; autoplay; screen-wake-lock'; const mine = frame; frame.born = Infinity;
    const back = line => { if (frame !== mine) return; frame.remove(); frame = null; dive = null; delete window.__labJump; cam.position.copy(cameFrom); last = performance.now(); canvas.focus({ preventScroll: true }); if (line) { addLine(line); pick = was; speed = 1; playing = true; showLine(lines.length - 1, at); } else linesKey = ''; say(); };
    window.__labJump = { line: branch(rec.line || newLine(rec.cfg), tick, id), name: fly ? 'a ghost' : name(id), clock: clock(at), view: { p: cam.position.toArray(), q: cam.quaternion.toArray() }, cover() { mine.classList.add('on'); mine.born = performance.now(); }, ready() { frame.contentWindow.focus(); }, keep: line => { addLine(structuredClone(line)); }, done: line => setTimeout(() => back(line && structuredClone(line))) };
    frame.src = start.game; root.append(frame);
  }

  /* ---- hands ---- */
  // what was done by hand at this second: a timeline of its own, or one thing more in the one just made
  function doByHand(id, op) {
    const k = frameAt(t), tick = tickOf(k), base = coming ? coming.r : rec, same = handsAt(base.line, tick), line = touch(base.line || newLine(rec.cfg), tick, [{ op: 'set', id, ...op }]); t = k * rec.every;
    if (same) lines.splice(lines.indexOf(base), 1); addLine(line); const m = moved.get(id) || {}; if (op.at) m.at = op.at; if (op.ice) m.ice = true; if (op.whole) m.ice = false; const keep = new Map(moved).set(id, m); pick = id; whoKey = ''; playing = false; showLine(lines.length - 1, t); if (coming) { moved.clear(); for (const [a, b] of keep) moved.set(a, b); } say();
  }
  const settle = () => { if (coming) { while (coming.r.time < coming.t && !coming.r.done) coming.r.run(200); arriveLine(); } };
  // a place a body can be: inside the room's walls and outside every star
  function clear(p) {
    const { round, R, H, HX, HY } = rec.room, m = 1.4; if (round) { const l = Math.hypot(...p); if (l > R - m) p = p.map(v => v * (R - m) / l); } else p = p.map((v, i) => Math.max(m - [HX, HY, H][i], Math.min([HX, HY, H][i] - m, v)));
    for (const s of rec.stars) { const d = p.map((v, i) => v - s.c[i]); if (s.s) { const l = Math.abs(d[0]) + Math.abs(d[1]) + Math.abs(d[2]), need = s.s + m * 1.8; if (l < need) p = l < 0.01 ? [s.c[0], s.c[1] + need, s.c[2]] : s.c.map((c, i) => c + d[i] * need / l); } else if (d.every((v, i) => Math.abs(v) < s.h[i] + m)) { let a = 0, b = Infinity; d.forEach((v, i) => { const o = s.h[i] + m - Math.abs(v); if (o < b) { b = o; a = i; } }); p = p.slice(); p[a] = s.c[a] + (Math.sign(d[a]) || 1) * (s.h[a] + m); } }
    return p;
  }

  /* ---- words ---- */
  function say() {
    const k = frameAt(t), it = rec.i[k], s = standing(rec, k), sc = rec.score[k];
    $('.count').innerHTML = `<i class="a">${sc ? sc[0] : s[0]}</i> : <i class="b">${sc ? sc[1] : s[1]}</i><small>${sc ? 'points' : 'still fighting'} · ${clock(t)}</small>`;
    const me = $('.who'), st = pick < 0 ? 0 : it[pick * I]; let key = 'none';
    if (pick >= 0) { const tg = it[pick * I + 1], with_ = tg < 0 ? 0 : rec.who.filter((w, i) => i !== pick && w.side === rec.who[pick].side && it[i * I + 1] === tg && !(it[i * I] & OUT)).length;
      const d = tg < 0 ? 0 : Math.round(Math.hypot(...[0, 1, 2].map(i => pos[tg * 3 + i] - pos[pick * 3 + i]))); key = [pick, st & (OUT | LEGS | ARMS | BLOCK), it[pick * I + 2], it[pick * I + 3], tg, with_, it[pick * I + 5], Math.round(d / 4)].join();
      if (key !== whoKey) { const c = it[pick * I + 2], a = it[pick * I + 3]; me.className = 'who s' + rec.who[pick].side;
        me.innerHTML = `<h3>${name(pick)}</h3>` + (st & OUT ? '<p>Frozen. Out of the fight.</p>' : `<dl><dt>Doing</dt><dd><b>${shortOf(c)}</b><span>${longOf(c)}</span></dd><dt>Aims at</dt><dd>${tg < 0 ? 'Nobody. It sees no enemy in range.' : `<b>${name(tg)}</b>, about ${d} m<span>${longOf(a)}${with_ ? ` ${with_} teammate${with_ > 1 ? 's aim' : ' aims'} at the same one.` : ' Nobody else aims at it.'}</span>`}</dd><dt>Body</dt><dd>${st & LEGS ? 'Legs frozen' : st & ARMS ? 'Arms frozen' : 'Whole'}</dd><dt>Luck</dt><dd>${it[pick * I + 5] ? `Jumped in a random direction ${it[pick * I + 5]} time${it[pick * I + 5] > 1 ? 's' : ''} so far` : 'No random jumps so far'}</dd></dl>`); } }
    else if (whoKey !== key) { me.className = 'who'; me.innerHTML = `<h3>Click a soldier</h3><p>You will see what it is doing, why, who it aims at and how many teammates aim at the same one. Clicking a squad below works too.${start.game ? ' Double-click one to jump into the game as that soldier.' : ''}</p>`; }
    whoKey = key; { const b = $('.jump'), may = mayTouch(); b.hidden = !(start.game || start.live); if ($('.doing').hidden === may) $('.doing').hidden = !may; if (may) { const i = $('.ice'), f = iced(pick, st) & OUT ? 'Thaw' : 'Freeze'; if (i.textContent !== f) i.textContent = f; const w = `${st & OUT ? 'Be his ghost' : 'Jump in'}, from ${clock(t)}`; if (b.textContent !== w) b.textContent = w; } }
    const o = rec.orders[Math.min(rec.orders.length - 1, Math.floor(k / 5))], rows = []; rec.armies.forEach((a, ai) => a.toons.forEach((tn, ti) => { if (!tn.length) return; const live = tn.filter(x => !(it[x * I] & (OUT | AWAY))), [star, why] = o[ai].toons[ti] || [-1, 0]; rows.push([a, ti, live.length, tn.length, a.arena ? 'Everyone for themselves' : shortOf(why), star, live[0] ?? tn[0]]); }));
    const sk = rows.map(r => r.slice(1)).join('|'); if (sk !== squadKey) { squadKey = sk; $('.squads').innerHTML = [0, 1].map(side => `<div>${rows.filter(r => r[0].side === side).map(([a, ti, n, all, why, star, first]) => `<button type="button" data-pick="${first}"><b class="c${side}">${a.name} ${a.arena ? '' : ti + 1}</b> <b>${n} of ${all}</b><span>${why}</span></button>`).join('')}</div>`).join(''); }
    const note = rec.notes.filter(n => n.t <= t && n.t > t - 8).at(-1); $('.note').textContent = note ? `${clock(note.t)}  ${note.text}` : rec.done && t >= rec.time - 0.05 ? 'The battle is over. Click anywhere on the line to go back.' : '';
    $('[data-do=play]').textContent = playing ? 'Pause' : 'Play'; $('[data-do=speed]').textContent = speed + '×'; for (const b of root.querySelectorAll('[data-look]')) b.setAttribute('aria-pressed', b.dataset.look === look); for (const b of root.querySelectorAll('[data-show]')) b.setAttribute('aria-pressed', on[b.dataset.show]);
  }
  function nums() { const m = [0, 1].map(i => measureSide(rec, i, 0, Math.max(t, 1.1))), A = i => rec.armies.find(a => a.side === i).name; $('.nums').innerHTML = `<tr><th></th><th class="c0">${A(0)}</th><th class="c1">${A(1)}</th></tr>` + ROWS.filter(r => !['openings', 'chance', 'noWay'].includes(r[0])).map(([k, n, kind, what]) => `<tr title="${what}"><td>${n}</td><td>${show(m[0][k], kind)}</td><td>${show(m[1][k], kind)}</td></tr>`).join(''); }

  // a moment to look at: { battle, map, seed, style0, style1, level0, level1, mind0, mind1, t, pick, show, speed }. It runs the battle up to there and stops, or goes on slowly. pick: a soldier, or 'crowd': one of those who aim at the most aimed at enemy
  function moment(m) { for (const k of ['battle', 'map', 'seed', 'style0', 'style1', 'level0', 'level1', 'mind0', 'mind1']) if (m[k] != null) form.elements[k].value = m[k]; if (m.show) for (const k in on) on[k] = m.show.includes(k); run(); speed = m.speed ?? 1; want = m; }
  function arrive() { const m = want; want = null; go(m.t); playing = !!m.speed; let s = m.pick ?? -1; if (s === 'crowd') { const it = rec.i[frameAt(t)], c = {}; let tg = -1; for (let i = 0; i < rec.n; i++) { const g = it[i * I + 1]; if (g >= 0 && rec.who[i].side === 0 && !(it[i * I] & OUT)) { c[g] = (c[g] || 0) + 1; if (tg < 0 || c[g] > c[tg]) tg = g; } } s = rec.who.findIndex((w, i) => w.side === 0 && it[i * I + 1] === tg && !(it[i * I] & OUT)); } choose(s); say(); }

  /* ---- hands ---- */
  const go = x => { t = Math.max(0, Math.min(rec.time, x)); numsAt = -9; };
  const choose = s => { pick = s; whoKey = ''; drawTime(); drawMaps(); };
  const act = { play: () => { if (!playing && rec.done && t >= rec.time - 0.05) t = 0; playing = !playing; }, back: () => go(t - 5), prev: () => { playing = false; go(t - rec.every); }, next: () => { playing = false; go(t + rec.every); }, slower: () => { speed = SPEEDS[Math.max(0, SPEEDS.indexOf(speed) - 1)]; }, faster: () => { speed = SPEEDS[Math.min(SPEEDS.length - 1, SPEEDS.indexOf(speed) + 1)]; }, speed: () => { speed = 1; }, another: () => { form.elements.seed.value = 1 + Math.floor(Math.random() * 99999); run(); }, jump: () => jump(), fly: () => jump(true), ice: () => { if (!mayTouch()) return; doByHand(pick, iced(pick, rec.i[frameAt(t)][pick * I]) & OUT ? { whole: true } : { ice: 'torso' }); } };
  root.addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; if (b.dataset.do) act[b.dataset.do](); else if (b.dataset.show) { on[b.dataset.show] = !on[b.dataset.show]; } else if (b.dataset.look) { look = b.dataset.look; keepView(build); } else if (b.dataset.pick) choose(+b.dataset.pick); else if (b.dataset.drop) { const gone = lines.splice(+b.dataset.drop, 1)[0]; linesKey = ''; if (coming && coming.r === gone) { coming = null; moved.clear(); } if (gone === rec) showLine(0); } else if (b.dataset.line) showLine(+b.dataset.line); say(); });
  canvas.addEventListener('dblclick', () => jump()); $('.lines').addEventListener('pointerdown', e => { const c = e.target.closest('canvas'); if (!c) return; const r = c.getBoundingClientRect(); showLine(+c.dataset.line, (e.clientX - r.left) / r.width * span()); });
  form.addEventListener('submit', e => { e.preventDefault(); run(); }); form.addEventListener('change', e => { if (e.target.name !== 'seed') run(); });
  root.addEventListener('keydown', e => { if (/INPUT|SELECT|BUTTON/.test(e.target.tagName) && e.key === ' ' || /INPUT|SELECT/.test(e.target.tagName)) return; const k = { ' ': 'play', ',': 'prev', '.': 'next', ArrowLeft: 'back', j: 'jump' }[e.key]; if (k) { e.preventDefault(); act[k](); say(); } });
  function keepView(f) { const p = cam.position.clone(), q = orbit.target.clone(); f(); cam.position.copy(p); orbit.target.copy(q); }
  // the dot under the mouse, near enough; taken, it moves in the plane that faces you, and time stands while you hold it
  const under = (e, near) => { const r = canvas.getBoundingClientRect(), it = rec.i[frameAt(t)]; let best = -1, bd = near; for (let s = 0; s < rec.n; s++) { if (it[s * I] & AWAY) continue; _p.set(pos[s * 3], pos[s * 3 + 1], pos[s * 3 + 2]).project(cam); if (_p.z > 1) continue; const d = Math.hypot((_p.x + 1) / 2 * r.width - (e.clientX - r.left), (1 - _p.y) / 2 * r.height - (e.clientY - r.top)); if (d < bd) { bd = d; best = s; } } return best; };
  const ray = new THREE.Raycaster(), plane = new THREE.Plane(), _n = new THREE.Vector3(), _h = new THREE.Vector3(), aimAt = e => { const r = canvas.getBoundingClientRect(); ray.setFromCamera({ x: (e.clientX - r.left) / r.width * 2 - 1, y: 1 - (e.clientY - r.top) / r.height * 2 }, cam); return ray.ray.intersectPlane(plane, _h) ? _h.toArray() : null; };
  canvas.addEventListener('pointerdown', e => { if (e.button !== 0 || frame) return; const s = under(e, e.pointerType === 'touch' ? 22 : 13); if (s < 0 || !may()) return; const at = [0, 1, 2].map(i => pos[s * 3 + i]); plane.setFromNormalAndCoplanarPoint(cam.getWorldDirection(_n), _p.fromArray(at)); held = { s, from: [e.clientX, e.clientY], at, way: [[e.timeStamp, at]], on: false, was: playing, orbit: orbit.enabled }; orbit.enabled = false; canvas.setPointerCapture(e.pointerId); }, true);
  canvas.addEventListener('pointermove', e => { if (!held) { if (!e.buttons) canvas.style.cursor = may() && under(e, 13) >= 0 ? 'grab' : ''; return; } if (!held.on && Math.hypot(e.clientX - held.from[0], e.clientY - held.from[1]) <= 6) return;
    if (!held.on) { held.on = true; playing = false; t = frameAt(t) * rec.every; canvas.style.cursor = 'grabbing'; choose(held.s); } const p = aimAt(e); if (!p) return; held.at = p; held.way.push([e.timeStamp, p]); while (held.way.length > 2 && held.way[0][0] < e.timeStamp - 90) held.way.shift(); moved.set(held.s, { ...moved.get(held.s), at: p }); say(); });
  const drop = e => { if (!held) return; const h = held; held = null; orbit.enabled = h.orbit; canvas.style.cursor = ''; if (!h.on) return; down = null; if (e.type === 'pointercancel') { moved.delete(h.s); return; }
    const [a, b] = [h.way[0], h.way.at(-1)], pace = Math.max(100, (b[0] - h.way.at(-2)[0]) * 2), dt = (b[0] - a[0]) / 1000, vel = dt > 0.015 && e.timeStamp - b[0] < pace ? b[1].map((v, i) => (v - a[1][i]) / dt) : [0, 0, 0], l = Math.hypot(...vel), k = l < 6 ? 0 : Math.min(1, 45 / l), r2 = v => Math.round(v * 100) / 100; doByHand(h.s, { at: clear(h.at).map(r2), vel: vel.map(v => r2(v * k)) }); };
  canvas.addEventListener('pointerup', drop); canvas.addEventListener('pointercancel', drop);
  let down = null; canvas.tabIndex = 0; canvas.addEventListener('pointerdown', e => { down = [e.clientX, e.clientY]; });
  canvas.addEventListener('pointerup', e => { if (!down || Math.hypot(e.clientX - down[0], e.clientY - down[1]) > 6) return; choose(under(e, 26)); say(); });
  for (const c of root.querySelectorAll('.line canvas')) { const to = e => { const r = c.getBoundingClientRect(); go((e.clientX - r.left) / r.width * span()); say(); drawTime(); }; c.addEventListener('pointerdown', e => { c.setPointerCapture(e.pointerId); to(e); }); c.addEventListener('pointermove', e => { if (e.buttons) to(e); }); }
  const ro = new ResizeObserver(size); ro.observe(room); const dark = matchMedia('(prefers-color-scheme: dark)'), theme = () => { if (rec) keepView(build); }; dark.addEventListener('change', theme); const mo = new MutationObserver(theme); mo.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
  let slow = 0, seen = true; const io = new IntersectionObserver(x => { seen = x.at(-1).isIntersecting; }); io.observe(root); // (out of sight it rests)
  function tick(now) { if (dead) return; requestAnimationFrame(tick); const dt = Math.min(0.1, (now - last) / 1000); last = now; if (!rec || !seen) return;
    if (frame) { if (dive) { dive.k = Math.min(0.2, dive.k + 0.004); draw(); if (now - frame.born > 1200) dive = null; } return; } // (the game is over the page: it has the machine to itself)
    if (coming) { coming.r.run(Math.max(playing ? 24 : 40, dt * 600)); if (coming.r.time >= coming.t || coming.r.done) arriveLine(); } else if (!rec.done) rec.run(want ? 24 : Math.max(9, dt * 300)); else { const r = lines.find(x => !x.done); if (r) r.run(Math.max(9, dt * 300)); } if (want && (rec.time >= want.t || rec.done)) arrive(); if (playing && !want) { t = Math.min(rec.time, t + dt * speed); if (rec.done && t >= rec.time) playing = false; }
    draw(); if (now - slow > 100) { slow = now; say(); drawTime(); drawMaps(); if (Math.abs(t - numsAt) >= 1) { numsAt = t; nums(); } } }
  if (start.moment) moment(start.moment); else run(); requestAnimationFrame(tick);
  return { get rec() { return rec; }, get lines() { return lines; }, get coming() { return !!coming; }, get looks() { return look; }, showLine, jump, pos: s => [0, 1, 2].map(i => pos[s * 3 + i]), screen: s => { _p.set(pos[s * 3], pos[s * 3 + 1], pos[s * 3 + 2]).project(cam); const r = canvas.getBoundingClientRect(); return [r.left + (_p.x + 1) / 2 * r.width, r.top + (1 - _p.y) / 2 * r.height]; }, get t() { return t; }, go, choose, set playing(v) { playing = v; }, set speed(v) { speed = v; }, run, moment, stop() { dead = true; ro.disconnect(); mo.disconnect(); io.disconnect(); gl.dispose(); } };
}
