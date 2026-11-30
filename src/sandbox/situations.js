// The sandbox's situations: staged moments of play, one definition each. The sandbox page (sandbox.html) runs them in
// the browser against the real game in a frame; the advert (tools/advert/film.cjs) films the ones that carry `advert`.
// A situation is { id, title, watch, mode, tick, seconds, fp, init, frame, tell }:
//   init(b, H) runs once after the battle has been stepped to world.tick === tick; frame(b, H, i, t) runs before each
//   thirtieth of a second (two ticks) and sets the camera and any staged commands; tell(b, H) says in plain words what
//   the world holds right now, and ok: whether the thing the situation is about has happened.
//   play: true is a situation you play yourself: init sets the scene, then the game runs on its own clock with the
//   normal controls and no frame() is called; tell() is still read, every frame.
// init, frame and tell may only use b (window.__battleroom of the game) and H (the helper below): film.cjs sends
// their source text into another page, so nothing from this file's scope comes along.

// The helper that places and commands bots. Self-contained for the same reason: only b comes in.
export function makeHelper(b) {
  const V = b.THREE.Vector3;
  const H = { V, v: (x, y, z) => new V(x, y, z), S: id => b.world.soldiers[id], st: {},
    // where a soldier will be when the frame is drawn (the sim moves two ticks between setting the camera and drawing)
    at: s => s.pos.clone().addScaledVector(s.vel, 1 / 30),
    cam(p, look) { b.freecam(p.toArray(), look.toArray()); },
    // a camera that eases toward where it is asked to be
    ease(p, look, k = 0.2) { const st = H.st; st.p = st.p ? st.p.lerp(p, k) : p.clone(); st.l = st.l ? st.l.lerp(look, Math.min(1, k * 2)) : look.clone(); H.cam(st.p, st.l); },
    // park everyone but these ids far away, still and out of the fight
    park(keep) { let n = 0; for (const m of b.world.soldiers) if (!keep.includes(m.id)) { m.pos.set(300 + 6 * n++, 300, 300); m.vel.set(0, 0, 0); m.dormant = true; if (m.ai) { m.ai.think = 1e9; m.ai.cmd.fire = false; m.ai.cmd.push = null; m.ai.cmd.move = [0, 0]; } } },
    // a bot put somewhere, facing a direction, holding still, doing only what the scene tells it
    place(id, pos, face, hand) { const m = b.world.soldiers[id], c = m.ai.cmd, d = new V(...face).normalize(); m.pos.set(...pos); m.vel.set(0, 0, 0); m.spin.set(0, 0, 0); m.grab = false; m.contact = null; m.crawl = null; m.swing = null; m.shieldT = -99; m.ai.think = 1e9;
      // the command's q is a camera's, looking along -Z: the body faces where it looks
      const q = new b.THREE.Quaternion().setFromUnitVectors(new V(0, 0, -1), d); if (d.z > 0.9999) q.set(0, 1, 0, 0);
      c.q = q.toArray(); c.aim = d.toArray(); c.move = [0, 0]; c.push = null; c.fire = false; c.guard = false; c.slash = false; c.throw = false; c.line = 0; c.grab = false; c.autoCatch = false; c.tuck = false; if (hand) m.hand = hand; return m; },
    aim(id, toward) { const m = b.world.soldiers[id]; m.ai.cmd.aim = toward.clone().sub(m.pos).normalize().toArray(); },
    // which parts of a suit are frozen, in words
    ice: s => { const parts = Object.keys(s.fr).filter(k => s.fr[k]).join(' and '); return s.full ? 'frozen whole' : parts ? 'frozen in the ' + parts : 'not frozen'; },
  };
  return H;
}

// Two blades meeting. late: how many thirtieths of a second the second cut comes after the first
const clashInit = (b, H) => { H.park([1, 6]); const o = H.o = H.v(0, 14, 0); H.place(1, [o.x - 2.0, o.y, o.z], [1, 0, 0], 'blade').vel.set(0.8, 0, 0); H.place(6, [o.x + 2.0, o.y, o.z], [-1, 0, 0], 'blade').vel.set(-0.8, 0, 0); H.done = -1; H.seen = false; };
const clashTell = (b, H) => { const A = H.S(6), B = H.S(1); if (A.clashT >= 0 || B.clashT >= 0) H.seen = true; if (!H.hurt && (A.full || B.full || Object.values(A.fr).some(Boolean) || Object.values(B.fr).some(Boolean))) H.hurt = `left suit ${H.ice(B)}, right suit ${H.ice(A)}`; const hurt = !!H.hurt; // kept: a frozen suit is thawed and sent back in after a few seconds
  return { ok: H.done >= 0, clashed: H.seen, hurt, text: H.done < 0 ? 'The two are closing, blades out.' : H.seen ? `The blades met: both were shoved apart${hurt ? `, but one cut had already landed (${H.hurt}).` : ' and nobody froze.'}` : hurt ? `No clash: a cut landed (${H.hurt}).` : 'Both have cut; nothing has landed yet.' }; };

export const SITUATIONS = [
  // --- played by you: the real swing, an experiment (PR #135) ---
  { id: 'duel-swing', variants: 'swing', play: true, fp: true, title: 'You against one bot, with blades',
    watch: 'You play this one: click the room and fight. Both of you hold a blade and nothing else, and the bot fights as it does in any duel. Try: a cut while standing still; a cut with a movement key held, which picks the way the blade sweeps; a cut at the end of a rope swing; a rope fired into the bot and a cut as it pulls you together; a cut at the same moment as the bot. A frozen suit thaws back at its own gate; Restart puts you face to face again.',
    mode: 'duel', tick: 60, seconds: 3,
    init: (b, H) => { const w = b.world, s = b.player, e = w.soldiers.find(m => m.army.side !== s.army.side); H.bot = e.id;
      w.arms = 'blades'; w.def = { ...w.def, scoreTo: 99, timeLimit: 1e9 }; w.timeLimit = 1e9; // blades only, and no score or clock ends it
      // the clearest spot near the middle that still has a star within a rope's reach: the two start six metres apart across it
      const rad = st => st.s || (st.h ? Math.max(st.h.x, st.h.y, st.h.z) : 6), gap = p => Math.min(...w.stars.map(st => st.c.distanceTo(p) - rad(st)));
      let o = H.v(0, 0, 0), best = Infinity; for (let x = -24; x <= 24; x += 4) for (let y = -24; y <= 24; y += 4) for (let z = -24; z <= 24; z += 4) { const p = H.v(x, y, z), g = gap(p), score = g + p.length() * 0.05; if (g >= 6 && score < best) { best = score; o = p; } }
      H.o = o; H.near = +gap(o).toFixed(1);
      for (const m of [s, e]) { m.pos.copy(o); m.vel.set(0, 0, 0); m.spin.set(0, 0, 0); m.grab = false; m.contact = null; m.crawl = null; m.swing = null; m.shieldT = -99; m.blade = true; m.stowed = false; m.hand = 'blade'; }
      s.pos.z += 3; e.pos.z -= 3; b.P.bodyQ.identity(); b.P.pitch = 0; b.freecam(null);
      e.q.set(0, 1, 0, 0); e.ai.cmd.q = [0, 1, 0, 0]; e.ai.cmd.aim = [0, 0, 1]; H.cuts0 = b.pilot.stats.cuts; H.swings = 0; H.was = false; },
    tell: (b, H) => { const s = b.player, e = H.S(H.bot), on = !!(s && s.arc); if (on && !H.was) H.swings++; H.was = on;
      return { ok: b.state.mode === 'play' && !!s && !!e, text: `You are ${s ? H.ice(s) : 'out'}; the bot is ${H.ice(e)}, ${s ? s.pos.distanceTo(e.pos).toFixed(0) : '?'} m away. Your cuts that bit: ${b.pilot.stats.cuts - H.cuts0}.${H.swings ? ` Swings: ${H.swings}.` : ''}` }; } },
  // --- staged between two bots: A (6, the other army) and B (1) ---
  { id: 'guard-shot', advert: 'ret', title: 'A guard against a shot', watch: 'The left suit raises its blade just as the shot arrives, and the shot goes back and freezes the shooter. The second time the guard goes up early, so it only blocks.',
    mode: 'tdm', tick: 60, seconds: 4.7,
    init: (b, H) => { H.park([1, 6]); const o = H.o = H.v(0, 14, 0); H.place(1, [o.x - 3, o.y, o.z], [1, 0, 0], 'blade'); H.place(6, [o.x + 3, o.y, o.z], [-1, 0, 0]); },
    frame: (b, H, i, t) => { const A = H.S(6), B = H.S(1), ca = A.ai.cmd, cb = B.ai.cmd, o = H.o;
      if (i === 12) cb.guard = true; ca.fire = i === 36 || i === 68; if (i === 38) cb.guard = false; if (i === 66) cb.guard = true; if (i === 105) cb.guard = false;
      H.cam(H.v(o.x - 1.0 + t * 0.25, o.y + 0.5, o.z + 5.5 - t * 0.1), H.v(o.x, o.y - 0.1, o.z));
      if ([37, 70, 139].includes(i)) return { i, A: Object.keys(A.fr).filter(k => A.fr[k]).join() + (A.full ? ' FULL' : ''), Bg: B.guard }; },
    tell: (b, H) => { const A = H.S(6), B = H.S(1), hit = A.full || Object.values(A.fr).some(Boolean); return { ok: hit && H.ice(B) === 'not frozen', text: `Guard is ${B.guard ? 'up' : 'down'}. The shooter is ${H.ice(A)}; the guarding suit is ${H.ice(B)}.` }; } },
  { id: 'guard-shot-eyes', advert: 'fp', title: 'The same guard, through your own eyes', watch: 'You are the one guarding, with the battle screen on. The blade comes out, goes up as the shot comes, and the shot is sent back.',
    mode: 'tdm', tick: 60, seconds: 4.2, fp: true,
    init: (b, H) => { H.park([0, 6]); const o = H.o = H.v(0, 14, 0), s = b.player; s.pos.copy(o); s.vel.set(0, 0, 0); s.spin.set(0, 0, 0); s.grab = false; s.contact = null; s.crawl = null; s.shieldT = -99; b.P.bodyQ.identity(); b.P.pitch = 0; b.freecam(null);
      H.place(6, [o.x + 0.6, o.y + 0.1, o.z - 7], [0, 0, 1]); },
    frame: (b, H, i, t) => { const A = H.S(6), s = b.player; s.vel.set(0, 0, 0); H.aim(6, s.pos.clone().addScaledVector(s.up, 0.3));
      if (i === 14) b.swapWeapon(); if (i === 52) { b.P.bladeHold = 1; b.P.pendingGuard = true; } A.ai.cmd.fire = i === 54; if (i === 100) b.P.bladeHold = null;
      if ([13, 30, 53, 56, 60, 110].includes(i)) return { i, hand: s.hand, guard: s.guard, A: Object.keys(A.fr).filter(k => A.fr[k]).join() + (A.full ? ' FULL' : ''), label: (document.getElementById('hitLabel') || {}).textContent }; },
    tell: (b, H) => { const A = H.S(6), s = b.player, hit = A.full || Object.values(A.fr).some(Boolean); return { ok: hit && H.ice(s) === 'not frozen', text: `You hold the ${s.hand || 'nothing'}; guard is ${s.guard ? 'up' : 'down'}. The shooter is ${H.ice(A)}; you are ${H.ice(s)}.` }; } },
  { id: 'parry', advert: 'parry', title: 'A guard against a cut, then a thrown blade', watch: 'The right suit cuts. The left one raises its guard in time, the cut is turned and the cutter is left off balance; then the left one throws its blade.',
    mode: 'tdm', tick: 60, seconds: 3.9,
    init: (b, H) => { H.park([1, 6]); const o = H.o = H.v(0, 14, 0); H.place(1, [o.x - 1.1, o.y, o.z], [1, 0, 0], 'blade'); H.place(6, [o.x + 1.1, o.y, o.z], [-1, 0, 0], 'blade'); },
    frame: (b, H, i, t) => { const A = H.S(6), B = H.S(1), ca = A.ai.cmd, cb = B.ai.cmd, o = H.o, d = A.pos.distanceTo(B.pos), mid = A.pos.clone().add(B.pos).multiplyScalar(0.5);
      if (i === 24) cb.guard = true; ca.slash = i === 26; if (i === 36) cb.guard = false; if (i > 28) H.aim(1, H.at(A)); cb.throw = i === 46;
      H.ease(H.v(mid.x + 0.6, o.y + 0.6, o.z + 3.5 + d * 0.38), mid, 0.2);
      if ([27, 54, 116].includes(i)) return { i, A: Object.keys(A.fr).filter(k => A.fr[k]).join() + (A.full ? ' FULL' : ''), Bg: B.guard, Bblade: B.blade, d: +d.toFixed(2) }; },
    tell: (b, H) => { const A = H.S(6), B = H.S(1); return { ok: !B.blade && H.ice(B) === 'not frozen', text: `The guarding suit is ${H.ice(B)} and ${B.blade ? 'still holds its blade' : 'has thrown its blade'}. The cutter is ${H.ice(A)}.` }; } },
  { id: 'clash', advert: 'clash', variants: 'clash', title: 'Two blades clashing', watch: 'Both suits cut at the very same instant. The blades meet, both are shoved apart and nobody freezes. This is the only way a clash happens today.',
    mode: 'tdm', tick: 60, seconds: 3.7, init: clashInit,
    frame: (b, H, i, t) => { const A = H.S(6), B = H.S(1), ca = A.ai.cmd, cb = B.ai.cmd, o = H.o, d = A.pos.distanceTo(B.pos);
      const go = H.done < 0 && d <= 2.3 && i > 10; if (go) H.done = i; ca.slash = cb.slash = go;
      H.cam(H.v(o.x + 0.4, o.y + 0.5, o.z + 3.9 + t * 0.4), H.v(o.x, o.y + 0.1, o.z));
      if (go || i === 110) return { i, d: +d.toFixed(2), Av: +A.vel.x.toFixed(2), Bv: +B.vel.x.toFixed(2), clashT: A.clashT }; },
    tell: clashTell },
  { id: 'clash-late', variants: 'clash', title: 'Two blades, one a moment late', watch: 'The left suit cuts a tenth of a second after the right one. Today that is no clash: the first cut simply lands. Switch the option above to see what each other rule would do with the same moment.',
    mode: 'tdm', tick: 60, seconds: 3.7, init: clashInit,
    frame: (b, H, i, t) => { const A = H.S(6), B = H.S(1), ca = A.ai.cmd, cb = B.ai.cmd, o = H.o, d = A.pos.distanceTo(B.pos);
      const go = H.done < 0 && d <= 2.3 && i > 10; if (go) H.done = i; ca.slash = go; cb.slash = H.done >= 0 && i === H.done + 3;
      H.cam(H.v(o.x + 0.4, o.y + 0.5, o.z + 3.9 + t * 0.4), H.v(o.x, o.y + 0.1, o.z)); },
    tell: clashTell },
  { id: 'rope-swing', advert: 'rope', title: 'A rope swing', watch: 'A suit drifting sideways fires a rope into a far star. The rope goes tight and bends the flight into a swing around the star; then the rope is let go.',
    mode: 'tdm', tick: 60, seconds: 3.5,
    init: (b, H) => { H.park([1]); const o = H.o = H.v(0, 14, 0), m = H.place(1, [o.x, o.y, o.z], [1, 0, 0]);
      // the big star 22 to 34 m away that is most nearly level with it
      const pick = b.world.stars.filter(st => st.s > 4 && st.c.distanceTo(o) > 22 && st.c.distanceTo(o) < 34).sort((x, y) => Math.abs(x.c.y - o.y) - Math.abs(y.c.y - o.y))[0];
      H.star = pick; const to = H.to = pick.c.clone().sub(o).normalize(), side = H.side = H.v(0, 1, 0).cross(to).normalize(); m.vel.copy(side).multiplyScalar(7);
      // a bot only keeps a rope while it has someone to run down: give it one, far behind it
      const far = b.world.soldiers[7]; far.dormant = false; far.pos.copy(o).addScaledVector(to, -200); m.ai.target = far; m.ai.lineFor = 99; },
    frame: (b, H, i, t) => { const B = H.S(1), cb = B.ai.cmd, p = H.at(B), to = H.star.c.clone().sub(B.pos), dist = to.length(); to.normalize();
      if (i <= 20) { cb.aim = to.toArray(); cb.q = new b.THREE.Quaternion().setFromUnitVectors(H.v(0, 0, -1), to).toArray(); }
      // the rope itself is set as the sim's fireLine sets it: a bot's own brain lifts the key before a staged press can land
      if (i === 20) { const hit = B.pos.clone().addScaledVector(to, dist - H.star.s * 0.55); B.line = { side: 1, at: hit, body: null, r: hit.distanceTo(B.pos), u: 0, t: 0, v0: B.vel.length() }; B.lines--; B.wasLine = 1; cb.line = 1; B.ai.lineFor = 99; H.roped = true; }
      if (i === 92) cb.line = 0;
      // the camera starts behind and to one side, and goes along at six tenths of the flight, so the rope and the star stay in the picture
      const base = H.o.clone().addScaledVector(H.to, -6).addScaledVector(H.side, -3).add(H.v(0, 2, 0)).add(p.clone().sub(H.o).multiplyScalar(0.72));
      H.ease(base, p.clone().lerp(H.star.c, 0.2), 0.2);
      if (i % 30 === 0) return { i, line: !!B.line, v: +B.vel.length().toFixed(1), dist: +dist.toFixed(1) }; },
    tell: (b, H) => { const B = H.S(1); return { ok: !!H.roped, text: `${B.line ? 'The rope is out and holding.' : H.roped ? 'The rope has been let go.' : 'No rope yet.'} Speed ${B.vel.length().toFixed(1)} m/s, ${H.star.c.distanceTo(B.pos).toFixed(0)} m from the star.` }; } },
  { id: 'whip-guard', title: 'A whip cut into a guard', watch: 'The right suit holds its blade up in guard. The other swings in on a rope, lets go at speed, which arms the whip, and cuts into the guard from the front. Watch whether the guard stops the cut, and what happens to each of them.',
    mode: 'tdm', tick: 60, seconds: 2.8,
    init: (b, H) => { H.park([1, 6]); const o = H.o = H.v(0, 14, 0), A = H.place(6, [o.x, o.y, o.z], [1, 0, 0], 'blade'), ROPE = 15, HELD = 27; H.ROPE = ROPE; H.HELD = HELD;
      const pick = b.world.stars.filter(st => st.s > 4 && st.c.distanceTo(o) > 22 && st.c.distanceTo(o) < 34).sort((x, y) => Math.abs(x.c.y - o.y) - Math.abs(y.c.y - o.y))[0];
      const to = pick.c.clone().sub(o).normalize(), side = H.v(0, 1, 0).cross(to).normalize(), hit = o.clone().addScaledVector(to, pick.c.distanceTo(o) - pick.s * 0.55);
      // a bot only keeps a rope while it has someone to run down: give it one, far overhead, where it never flies at them
      const far = b.world.soldiers[2]; far.dormant = false; far.pos.copy(o).add(H.v(0, 200, 0)); A.ai.target = far;
      // the rope is set as the sim's fireLine sets it (a bot's own brain lifts the key before a staged press can land); letting go is the real key coming up
      H.rope = () => { A.line = { side: 1, at: hit.clone(), body: null, r: hit.distanceTo(A.pos), u: 0, t: 0, v0: A.vel.length() }; A.lines--; A.wasLine = 1; A.ai.cmd.line = 1; A.ai.lineFor = 99; };
      // a rehearsal nobody sees: the same swing, held as long, to learn where it lets go and which way it flies then. The guard is put on that line
      A.vel.copy(side).multiplyScalar(10); H.rope(); for (let k = 0; k < HELD; k++) b.step(2);
      const p = A.pos.clone(), sp = A.vel.length(), f = H.f = A.vel.clone().normalize(), g = p.clone().addScaledVector(f, sp * 0.55); A.line = null; A.lines++; A.wasLine = 0;
      H.place(6, o.clone().addScaledVector(side, -10 * ROPE / 30).toArray(), side.toArray(), 'blade').vel.copy(side).multiplyScalar(10); A.ai.target = far;
      H.place(1, g.toArray(), f.clone().negate().toArray(), 'blade');
      // side-on: the camera stands level with the two, square to the flight
      H.perp = H.v(0, 1, 0).cross(f).normalize(); if (H.perp.z < 0) H.perp.negate();
      H.plan = { speed: +sp.toFixed(1), guardAt: g.toArray().map(x => +x.toFixed(1)), clear: +Math.min(...b.world.stars.map(st => st.c.distanceTo(g) - st.s)).toFixed(1) }; },
    frame: (b, H, i, t) => { const A = H.S(6), G = H.S(1), ca = A.ai.cmd, cg = G.ai.cmd, now = b.world.time, d = A.pos.distanceTo(G.pos); let note;
      // everything the page says is kept as it happens: a frozen suit is thawed and sent back in a few seconds later
      if (A.whip && !H.armed) H.armed = { speed: A.vel.length() };
      if (H.cut && !H.cut.after) note = H.cut.after = { whip: !!A.whip, guard: G.guard, g: H.ice(G), a: H.ice(A), gStag: G.staggerT > now, aStag: A.staggerT > now, gv: +G.vel.length().toFixed(1), av: +A.vel.length().toFixed(1) };
      if (i === 8) cg.guard = true; if (i === H.ROPE) H.rope(); if (i === H.ROPE + H.HELD) ca.line = 0;
      const go = !!H.armed && !H.cut && d <= 3.6;
      if (!H.cut) { // it looks where it flies, and at the guard when it cuts; the guard looks at it all the way in
        const look = go ? G.pos.clone().sub(A.pos).normalize() : A.vel.clone().normalize(); ca.aim = look.toArray(); ca.q = new b.THREE.Quaternion().setFromUnitVectors(H.v(0, 0, -1), look).toArray(); H.aim(1, H.at(A));
        if (go) H.cut = { i, guard: G.guard, facing: +(-G.aim.dot(look)).toFixed(2), whip: !!A.whip, g: H.ice(G), speed: A.vel.length() }; }
      ca.slash = go;
      const pa = H.at(A), pg = H.at(G), mid = pa.clone().add(pg).multiplyScalar(0.5); H.ease(mid.clone().addScaledVector(H.perp, 4 + Math.min(d, 20) * 0.42).add(H.v(0, 0.6, 0)), mid, 0.25);
      if (i === 0) return H.plan; if (note) return { i, cut: H.cut }; },
    tell: (b, H) => { const c = H.cut, a = c && c.after, armed = !!H.armed, guarded = !!c && c.whip && c.guard && c.facing > 0.9, landed = !!a && c.g === 'not frozen' && a.g !== 'not frozen', yes = x => x ? 'was' : 'was not';
      return { ok: guarded && !!a, armed, guarded, landed, text: !armed ? 'The right suit has its guard up. The other is swinging in on its rope; the whip is not armed yet.'
        : !a ? `The rope was let go at ${H.armed.speed.toFixed(0)} m/s: the whip is armed, and the guard is ${H.S(1).guard ? 'up' : 'down'}.`
        : `The whip was armed at ${H.armed.speed.toFixed(0)} m/s and cut into a guard that was ${c.guard ? 'up' : 'down'}, from the front. ${landed ? `The guard did not stop it: the guarding suit was ${a.g} and shoved away at ${a.gv} m/s` : `The guard stopped it: the guarding suit was ${a.g}`}, and its guard was ${a.guard ? 'still up' : 'down'} afterwards. The guarding suit ${yes(a.gStag)} staggered; the cutter ${yes(a.aStag)} staggered and was ${a.a}, flying on at ${a.av} m/s.` }; } },
  { id: 'frozen-suit', title: 'A frozen suit', watch: 'The far suit shoots the near one until the whole suit is ice. Watch how many shots it takes, and what happens to a frozen suit a few seconds later.',
    mode: 'tdm', tick: 60, seconds: 6,
    init: (b, H) => { H.park([1, 6]); const o = H.o = H.v(0, 14, 0); H.place(1, [o.x - 2.5, o.y, o.z], [1, 0, 0]); H.place(6, [o.x + 4.5, o.y, o.z], [-1, 0, 0]); H.shots = 0; },
    frame: (b, H, i, t) => { const A = H.S(6), B = H.S(1), o = H.o; B.vel.multiplyScalar(0.9);
      // the first shot at the legs, then the chest until it is over
      const at = B.pos.clone().addScaledVector(B.up, H.shots ? 0 : -0.55); H.aim(6, at); if (B.full) H.iced = true;
      const fire = i > 20 && i % 24 === 0 && !B.full; A.ai.cmd.fire = fire; if (fire) H.shots++;
      H.cam(H.v(o.x - 3.6, o.y + 0.7, o.z + 3.6), H.v(o.x - 2.2, o.y, o.z)); },
    tell: (b, H) => { const B = H.S(1); if (B.full) H.iced = true; return { ok: !!H.iced, text: `${H.shots} shot${H.shots === 1 ? '' : 's'} fired. The near suit ${H.iced && !B.full ? 'was frozen whole, has been thawed, and is now' : 'is'} ${H.ice(B)}.` }; } },

  // --- a bot battle as it happens (team deathmatch, seed fixed, so a tick is always the same moment) ---
  { id: 'battle-opening', advert: 'open', title: 'A battle opens', watch: 'Three seconds into a team battle between bots, following one soldier as the armies leave their gates.',
    mode: 'tdm', tick: 186, seconds: 4.4,
    frame: (b, H, i, t) => { const s = H.S(2), p = H.at(s), d = s.vel.length() > 0.5 ? s.vel.clone().normalize() : s.fwd.clone(); H.ease(p.clone().addScaledVector(d, -5).add(H.v(0.8, 1.5, 0)), p.clone().addScaledVector(d, 2), 0.2); },
    tell: (b, H) => ({ ok: b.world.tick >= 186 && b.state.mode === 'play', text: `${b.world.time.toFixed(1)} seconds into the battle.` }) },
  { id: 'battle-blades', advert: 'melee', title: 'Bots fighting with blades', watch: 'Forty-six seconds into the same battle: a close fight with blades between bots, circled by the camera. It takes a moment to open, because the battle is played out up to here first.',
    mode: 'tdm', tick: 2788, seconds: 4.4,
    frame: (b, H, i, t) => { const s = H.S(1), p = H.at(s), a = 2.3 + t * 0.35; H.ease(p.clone().add(H.v(Math.cos(a) * 4.2, 1.1, Math.sin(a) * 4.2)), p, 0.3); },
    tell: (b, H) => ({ ok: b.world.tick >= 2788 && b.state.mode === 'play', text: `${b.world.time.toFixed(1)} seconds into the battle. The followed soldier is ${H.ice(H.S(1))}.` }) },
  { id: 'battle-gun', advert: 'gunfreeze', title: 'A bot is shot in a real battle', watch: 'Thirty-nine seconds into the same battle, following one soldier as shots come in. It takes a moment to open, because the battle is played out up to here first.',
    mode: 'tdm', tick: 2338, seconds: 2.9,
    frame: (b, H, i, t) => { const s = H.S(1), p = H.at(s), d = s.vel.length() > 0.5 ? s.vel.clone().normalize() : s.fwd.clone(); H.ease(p.clone().addScaledVector(d, -4.5).add(H.v(1.2, 1.3, 0)), p, 0.25); },
    tell: (b, H) => ({ ok: b.world.tick >= 2338 && b.state.mode === 'play', text: `${b.world.time.toFixed(1)} seconds into the battle. The followed soldier is ${H.ice(H.S(1))}.` }) },
];

// Open decisions: a switch between the options inside the same situation. set(TUNE) changes the tuning of the game
// in the frame only (the shipped values are untouched); the first option is always what ships today. set also gets the
// whole constants module (C), for a value that is not in TUNE. `open` names the option a link with no variant opens
// (the first, when it is not given); `head` replaces the "Open decision (issue #n)" in front of the title.
export const VARIANTS = {
  swing: { head: 'Experiment (PR #135)', title: 'What is a cut?', open: 'swing', options: [
    { id: 'today', label: 'Today: the cut lands at once', note: 'What ships: a cut lands the instant you press, on whoever is in front of you and in reach.', set: (T, C) => { T.swing = 0; C.ARC.weak = 9; } },
    { id: 'swing', label: 'A real swing', note: 'The blade sweeps an arc for about a third of a second and hits what it passes through, as hard as it is moving against it: too slow and it only glances off and shoves, fast enough and it cuts like a whip. Two blades that meet clash, and the faster one wins.', set: (T, C) => { T.swing = 1; C.ARC.weak = 9; } },
    { id: 'easy', label: 'A real swing that bites more easily', note: 'The same swing, but a blade moving at 5 m/s against the body already cuts (9 in the option before): fewer cuts glance off.', set: (T, C) => { T.swing = 1; C.ARC.weak = 5; } },
  ] },
  clash: { issue: 108, title: 'When do two cuts clash?', options: [
    { id: 'today', label: 'Only at the same instant (today)', note: 'Two cuts clash only if both land on the same sixtieth of a second. Between two people that is a rare accident.', set: T => { T.clashWindow = 0; T.cutWindup = 0; } },
    { id: 'windup', label: 'Every cut takes a moment to land', note: 'A cut lands a fifth of a second after it is asked for, and two cuts on their way at each other clash. Every cut in the game would feel slower.', set: T => { T.clashWindow = 0; T.cutWindup = 12; } },
    { id: 'window', label: 'A cut just after the other’s cut', note: 'No delay on cuts. A cut that lands within a fifth of a second of the other’s cut becomes a clash; but the first cut has already landed, and when it freezes the suit, as it does here, there is no second cut to clash with.', set: T => { T.clashWindow = 12; T.cutWindup = 0; } },
  ] },
};

// the advert's scenes, by the names tools/advert/film.cjs knows them by
export const ADVERT = Object.fromEntries(SITUATIONS.filter(s => s.advert).map(s => [s.advert, s]));
