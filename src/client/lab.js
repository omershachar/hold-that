// The sword lab's truth, the Sandbox panel's Truth switch (World tab; on by itself in the scenes `lab` and `lab-giant`): the overlay, drawn into the game's own scene, and the readout.
// The truth is what the rules test, asked of the rules through the game's hook (b.sim, b.C), never worked out here:
//   a swinging blade is the segment from the rules' grip to the point, bladePoseAt at an angle of the arc. Against a body the rules test that
//   segment, with no thickness, against a sphere of hitR round the body's centre (drawn as a wire ball); against another blade, two segments
//   closer than ARC.thick clash, so each blade is drawn as a capsule ARC.thick / 2 thick. Between two ticks the rules test poses from the
//   last tick's angle (arc.th0) to this one's (arc.th): the bright capsule is this tick's, the faint ones the poses between.
//   A sword held and not swinging is no blade at all to the rules: only the grip is marked (EYE - ARC.drop over the body's centre).
//   A giant is its boxes (g.boxes: legs, torso, head) and the weak spot at the back of its neck (g.weak), drawn as wires.
// The readout: each swing and what came of it, as the events say (glance, cut and its part, stagger, clash, giantHit, giantDown, giantArm), and how far
// the blade drawn on screen is from the rules' blade, each frame: the drawn point against the rules' point. Swinging, the drawn blade is on its way to the next tick's pose, so it reads ahead of this tick's, by up to a tick of the sweep
const SAMPLES = 6; // faint poses between the last tick and this one (the rules take at least ARC.samples, more on a fast sweep: samplesOf is not exported)
const TRUE = 0xff1fd2, NAPE = 0xff3a1a, BOX = 0xffa000; // the overlay's colours: magenta, not a colour the game uses; the nape red, the giant's boxes amber

export function makeLab(b) {
  const T = b.THREE, scene = b.scene, root = new T.Group(); root.name = 'sword-lab'; root.renderOrder = 999; scene.add(root);
  const mat = (color, opacity, wire = false) => new T.MeshBasicMaterial({ color, transparent: true, opacity, depthTest: false, depthWrite: false, wireframe: wire });
  const capGeo = new T.CylinderGeometry(1, 1, 1, 10, 1, true), endGeo = new T.SphereGeometry(1, 10, 8), ballGeo = new T.SphereGeometry(1, 14, 10), boxGeo = new T.BoxGeometry(1, 1, 1);
  const M = { cap: mat(TRUE, 0.38), ghost: mat(TRUE, 0.12), ball: mat(TRUE, 0.22, true), grip: mat(TRUE, 0.9), box: mat(BOX, 0.7, true), nape: mat(NAPE, 0.9, true) };
  const pools = {}, used = {};
  const take = (kind, geo, m) => { const p = pools[kind] || (pools[kind] = []), n = used[kind] = (used[kind] || 0) + 1; if (p.length < n) { const o = new T.Mesh(geo, m); o.renderOrder = 999; o.frustumCulled = false; root.add(o); p.push(o); } const o = p[n - 1]; o.visible = true; return o; };
  const Y = new T.Vector3(0, 1, 0), _d = new T.Vector3(), _q = new T.Quaternion(), pose = { grip: new T.Vector3(), tip: new T.Vector3() }, drawn = { from: new T.Vector3(), tip: new T.Vector3() };
  function capsule(a, c, r, m) {
    _d.subVectors(c, a); const len = _d.length(); if (len < 1e-6) return; const o = take(m === M.cap ? 'cap' : 'ghost', capGeo, m);
    o.position.addVectors(a, c).multiplyScalar(0.5); o.quaternion.setFromUnitVectors(Y, _d.divideScalar(len)); o.scale.set(r, len, r);
    for (const p of [a, c]) { const e = take(m === M.cap ? 'capEnd' : 'ghostEnd', endGeo, m); e.position.copy(p); e.scale.setScalar(r); }
  }
  function wireBox(bx, m) { const o = take(m === M.nape ? 'nape' : 'box', boxGeo, m); o.position.copy(bx.c); o.quaternion.identity(); o.scale.set(bx.h.x * 2, bx.h.y * 2, bx.h.z * 2); }
  const lab = { on: true, gaps: {}, log: [], swings: {}, vel: [] };
  // each frame, after the soldiers are posed and before the picture: the overlay, and the gap between what was drawn and what the rules hold
  b.onDraw(w => {
    for (const k in used) { for (let i = 0; i < used[k]; i++) pools[k][i].visible = false; used[k] = 0; }
    root.visible = lab.on; const C = b.C, len = b.sim.swordOf(w), thick = C.ARC.thick / 2;
    // your own body's marks are not drawn while you look out of it (the view model is up): from inside, its ball and grip are lines across the whole view. The dummy's and the giant's stay
    const fp = !!(b.viewModel && b.viewModel.visible), me = b.player;
    w.soldiers.forEach((s, i) => {
      if (s.dormant || !(s.blade || s.blade2)) return;
      const show = lab.on && !(fp && s === me);
      if (show) { const ball = take('ball', ballGeo, M.ball); ball.position.copy(s.pos); ball.scale.setScalar(b.sim.hitR(w, s)); }
      const a = s.arc;
      if (a) {
        if (show) { for (let k = 0; k < SAMPLES; k++) { const th = a.th0 + (a.th - a.th0) * k / SAMPLES; if (b.sim.bladePoseAt(s, len, th, pose)) capsule(pose.grip, pose.tip, thick, M.ghost); }
          if (b.sim.bladePose(s, len, null, pose)) capsule(pose.grip, pose.tip, thick, M.cap); }
        // the gap: the drawn point against the rules' point this tick, and against the nearest of the poses the rules test between the last tick and this one, the drawn body's offset (rpos) taken out
        const hand = a.hand === 0 ? 0 : 1, d = b.drawnBlade(i, hand, drawn);
        if (d && b.sim.bladePose(s, len, null, pose)) {
          const tick = d.tip.distanceTo(pose.tip), off = s.rpos ? _d.subVectors(s.rpos, s.pos).length() : 0; let near = Infinity;
          for (let k = 0; k <= 20; k++) { b.sim.bladePoseAt(s, len, a.th0 + (a.th - a.th0) * k / 20, pose); if (s.rpos) pose.tip.add(_d.subVectors(s.rpos, s.pos)); near = Math.min(near, d.tip.distanceTo(pose.tip)); }
          // ahead: along the arc, how far the drawn point is past the rules' point this tick, the way the blade is turning (a frame between two ticks is drawn on the way to the next tick's pose, so it is ahead, never behind)
          let bt = a.th, bd = Infinity; const lo = -(a.bk || 0), hi = a.ang ?? a.th; for (let k = 0; k <= 400; k++) { const th = lo + (hi - lo) * k / 400; b.sim.bladePoseAt(s, len, th, pose); if (s.rpos) pose.tip.add(_d.subVectors(s.rpos, s.pos)); const dd = d.tip.distanceTo(pose.tip); if (dd < bd) { bd = dd; bt = th; } }
          const ahead = (bt - a.th) * (Math.sign(a.th - a.th0) || 1) * len;
          b.sim.bladePose(s, len, null, pose); const reach = d.tip.distanceTo(pose.grip);
          lab.gaps[s.id] = { swinging: true, tick: +tick.toFixed(3), between: +near.toFixed(3), ahead: +ahead.toFixed(2), body: +off.toFixed(3), drawnReach: +reach.toFixed(2), rulesReach: +len.toFixed(2) };
        }
      } else {
        // held: the rules have no blade; the grip is theirs. The drawn blade's reach is measured from it
        _d.copy(s.up || Y).multiplyScalar(C.EYE - C.ARC.drop); pose.grip.copy(s.pos).add(_d);
        if (show) { const g = take('grip', endGeo, M.grip); g.position.copy(pose.grip); g.scale.setScalar(0.12); }
        const d = b.drawnBlade(i, 1, drawn);
        lab.gaps[s.id] = d ? { swinging: false, drawnReach: +d.tip.distanceTo(pose.grip).toFixed(2), rulesReach: +len.toFixed(2), fromGrip: +d.from.distanceTo(pose.grip).toFixed(2) } : { swinging: false, drawn: false };
      }
    });
    if (lab.on) for (const g of w.giants || []) { if (g.down) continue; for (const bx of g.boxes) wireBox(bx, M.box); wireBox(g.weak, M.nape); }
  });
  // every tick: the swings that start and end, what the events say came of them, and the closing speed read before the tick (the events do not carry it)
  lab.tick = (w, phase) => {
    // before the tick: every suit's velocity, for the closing speed. The lab only reads the world
    if (!phase) { lab.vel = w.soldiers.map(s => s.vel.clone()); return; }
    // a swing that starts this tick opens its row before the events are read; one that ended is closed after them, so what it met is its own
    for (const s of w.soldiers) { const a = s.arc, was = lab.swings[s.id];
      if (a && (!was || was.t0 !== a.t0)) { if (was && !was.done && !was.hits.length) row(was, 'nothing'); lab.swings[s.id] = { who: s.id, t0: a.t0, style: a.st, tick: w.tick, done: false, hits: [] }; } }
    for (const e of w.events) { const by = e.by ?? e.a; if (by == null || by < 0) continue; if (!['cut', 'glance', 'stagger', 'clash', 'giantHit', 'giantDown', 'giantArm', 'bladehit'].includes(e.type)) continue;
      // a swing that landed on its first tick is over before the lab saw it start: the event opens its row
      let sw = lab.swings[by]; if (!sw || sw.done) { const m = w.soldiers[by]; sw = lab.swings[by] = { who: by, t0: m.arc ? m.arc.t0 : w.tick, style: m.arc ? m.arc.st : m.style, tick: w.tick, done: !m.arc, hits: [] }; }
      const o = e.id != null && e.id >= 0 ? w.soldiers[e.id] : null, me = w.soldiers[by], v0 = lab.vel[by], v1 = o && lab.vel[o.id];
      let close = null; if (o && v0 && v1) { const rel = v0.clone().sub(v1), dir = o.pos.clone().sub(me.pos).normalize(), along = rel.dot(dir), raw = rel.length(); close = Math.sqrt(Math.max(0, raw * raw - (along < 0 ? along * along : 0))); }
      const bite = e.speed != null && e.angle != null ? e.speed * Math.cos(e.angle * Math.PI / 180) : null;
      sw.hits.push(e.type); row(sw, e.type, { part: e.part, froze: e.froze, whip: e.whip, speed: e.speed, bite, close, giant: e.giant, weak: e.weak, arm: e.arm, on: o ? o.id : null });
    }
    for (const s of w.soldiers) { const was = lab.swings[s.id]; if (!s.arc && was && !was.done) { if (!was.hits.length) row(was, 'nothing'); was.done = true; } }
  };
  function row(sw, what, x = {}) { lab.log.unshift({ who: sw.who, style: sw.style, tick: sw.tick, what, ...x }); if (lab.log.length > 12) lab.log.length = 12; }
  lab.dispose = () => { b.onDraw(null); scene.remove(root); };
  return lab;
}

// the readout over the game: how far the drawn blade is from the rules' for you and one other suit, then the last swings, newest first. L: WORDS.sbx.lab
const esc = t => String(t).replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
export function labHtml(lab, me, L) {
  const gap = (id, who) => { const g = lab.gaps[id]; return !g ? '' : g.swinging ? L.swinging({ who, ...g }) : g.drawn === false ? L.noBlade({ who }) : L.held({ who, ...g }); };
  const other = Object.keys(lab.gaps).map(Number).find(id => id !== me), lines = [gap(me, L.you), other != null ? gap(other, L.suit({ id: other })) : ''].filter(Boolean);
  return lines.map(l => `<p class="gap">${esc(l)}</p>`).join('') + (lab.log.length ? '<ol>' + lab.log.slice(0, 6).map(r => `<li>${esc(labRow(r, me))}</li>`).join('') + '</ol>' : `<p class="sub">${esc(L.none)}</p>`);
}
// one row of the readout in words: what the events said, the blade's speed and bite, the closing speed
const n1 = v => v == null ? '?' : v.toFixed(1);
export function labRow(r, me) {
  const who = r.who === me ? 'You' : 'Suit ' + r.who, x = r.what;
  const res = x === 'nothing' ? 'met nothing' : x === 'cut' ? `cut: ${r.whip ? 'decisive' : r.part === 'arms' || r.part === 'legs' ? 'limb (' + r.part + ')' : r.part}${r.froze ? ', froze it' : ''}` : x === 'glance' ? (r.giant != null ? `glance off giant ${r.giant}${r.arm != null ? ' (arm)' : ' (nape too slow)'}` : 'glance') : x === 'stagger' ? 'it reels (a bite short of deciding, or a guard broken)' : x === 'giantHit' ? `hit giant ${r.giant}'s body` : x === 'giantDown' ? `giant ${r.giant} down: the nape` : x === 'giantArm' ? `cut giant ${r.giant}'s arm` : x;
  const nums = x === 'nothing' ? '' : ` · blade ${n1(r.speed)} m/s${r.bite != null ? ', bite ' + n1(r.bite) : ''}${r.close != null ? ', closing ' + n1(r.close) : ''}`;
  return `${who}, ${r.style || 'medium'}: ${res}${nums}`;
}
