// The advert's scenes. init and frame run in the page (see film.cjs): they may only use b, H, i, t.
module.exports = {
  // --- a bot battle as it happens (team deathmatch, seed fixed, so a tick is always the same moment) ---
  open: { mode: 'tdm', tick: 186, seconds: 4.4,
    frame: (b, H, i, t) => { const s = H.S(2), p = H.at(s), d = s.vel.length() > 0.5 ? s.vel.clone().normalize() : s.fwd.clone(); H.ease(p.clone().addScaledVector(d, -5).add(H.v(0.8, 1.5, 0)), p.clone().addScaledVector(d, 2), 0.2); } },
  melee: { mode: 'tdm', tick: 2788, seconds: 4.4,
    frame: (b, H, i, t) => { const s = H.S(1), p = H.at(s), a = 2.3 + t * 0.35; H.ease(p.clone().add(H.v(Math.cos(a) * 4.2, 1.1, Math.sin(a) * 4.2)), p, 0.3); } },
  gunfreeze: { mode: 'tdm', tick: 2338, seconds: 2.9,
    frame: (b, H, i, t) => { const s = H.S(1), p = H.at(s), d = s.vel.length() > 0.5 ? s.vel.clone().normalize() : s.fwd.clone(); H.ease(p.clone().addScaledVector(d, -4.5).add(H.v(1.2, 1.3, 0)), p, 0.25); } },

  // --- staged between two bots: A (6, the other army) and B (1) ---
  ret: { mode: 'tdm', tick: 60, seconds: 4.7,
    init: (b, H) => { H.park([1, 6]); const o = H.o = H.v(0, 14, 0); H.place(1, [o.x - 3, o.y, o.z], [1, 0, 0], 'blade'); H.place(6, [o.x + 3, o.y, o.z], [-1, 0, 0]); },
    frame: (b, H, i, t) => { const A = H.S(6), B = H.S(1), ca = A.ai.cmd, cb = B.ai.cmd, o = H.o;
      if (i === 12) cb.guard = true; ca.fire = i === 36 || i === 68; if (i === 38) cb.guard = false; if (i === 66) cb.guard = true; if (i === 105) cb.guard = false;
      H.cam(H.v(o.x - 1.0 + t * 0.25, o.y + 0.5, o.z + 5.5 - t * 0.1), H.v(o.x, o.y - 0.1, o.z));
      if ([37, 70, 139].includes(i)) return { i, A: Object.keys(A.fr).filter(k => A.fr[k]).join() + (A.full ? ' FULL' : ''), Bg: B.guard }; } },
  parry: { mode: 'tdm', tick: 60, seconds: 3.9,
    init: (b, H) => { H.park([1, 6]); const o = H.o = H.v(0, 14, 0); H.place(1, [o.x - 1.1, o.y, o.z], [1, 0, 0], 'blade'); H.place(6, [o.x + 1.1, o.y, o.z], [-1, 0, 0], 'blade'); },
    frame: (b, H, i, t) => { const A = H.S(6), B = H.S(1), ca = A.ai.cmd, cb = B.ai.cmd, o = H.o, d = A.pos.distanceTo(B.pos), mid = A.pos.clone().add(B.pos).multiplyScalar(0.5);
      if (i === 24) cb.guard = true; ca.slash = i === 26; if (i === 36) cb.guard = false; if (i > 28) H.aim(1, H.at(A)); cb.throw = i === 46;
      H.ease(H.v(mid.x + 0.6, o.y + 0.6, o.z + 3.5 + d * 0.38), mid, 0.2);
      if ([27, 54, 116].includes(i)) return { i, A: Object.keys(A.fr).filter(k => A.fr[k]).join() + (A.full ? ' FULL' : ''), Bg: B.guard, Bblade: B.blade, d: +d.toFixed(2) }; } },
  clash: { mode: 'tdm', tick: 60, seconds: 3.7,
    init: (b, H) => { H.park([1, 6]); const o = H.o = H.v(0, 14, 0); H.place(1, [o.x - 2.0, o.y, o.z], [1, 0, 0], 'blade').vel.set(0.8, 0, 0); H.place(6, [o.x + 2.0, o.y, o.z], [-1, 0, 0], 'blade').vel.set(-0.8, 0, 0); H.done = -1; },
    frame: (b, H, i, t) => { const A = H.S(6), B = H.S(1), ca = A.ai.cmd, cb = B.ai.cmd, o = H.o, d = A.pos.distanceTo(B.pos);
      const go = H.done < 0 && d <= 2.3 && i > 10; if (go) H.done = i; ca.slash = cb.slash = go;
      H.cam(H.v(o.x + 0.4, o.y + 0.5, o.z + 3.9 + t * 0.4), H.v(o.x, o.y + 0.1, o.z));
      if (go || i === 110) return { i, d: +d.toFixed(2), Av: +A.vel.x.toFixed(2), Bv: +B.vel.x.toFixed(2), clashT: A.clashT }; } },
  rope: { mode: 'tdm', tick: 60, seconds: 3.5,
    init: (b, H) => { H.park([1]); const o = H.o = H.v(0, 14, 0), m = H.place(1, [o.x, o.y, o.z], [1, 0, 0]);
      // the big star 22 to 34 m away that is most nearly level with it
      const pick = b.world.stars.filter(st => st.s > 4 && st.c.distanceTo(o) > 22 && st.c.distanceTo(o) < 34).sort((x, y) => Math.abs(x.c.y - o.y) - Math.abs(y.c.y - o.y))[0];
      H.star = pick; const to = H.to = pick.c.clone().sub(o).normalize(), side = H.side = H.v(0, 1, 0).cross(to).normalize(); m.vel.copy(side).multiplyScalar(7);
      // a bot only keeps a rope while it has someone to run down: give it one, far behind it
      const far = b.world.soldiers[7]; far.dormant = false; far.pos.copy(o).addScaledVector(to, -200); m.ai.target = far; m.ai.lineFor = 99; },
    frame: (b, H, i, t) => { const B = H.S(1), cb = B.ai.cmd, p = H.at(B), to = H.star.c.clone().sub(B.pos), dist = to.length(); to.normalize();
      if (i <= 20) { cb.aim = to.toArray(); cb.q = new b.THREE.Quaternion().setFromUnitVectors(H.v(0, 0, -1), to).toArray(); }
      // the rope itself is set as the sim's fireLine sets it: a bot's own brain lifts the key before a staged press can land
      if (i === 20) { const hit = B.pos.clone().addScaledVector(to, dist - H.star.s * 0.55); B.line = { side: 1, at: hit, body: null, r: hit.distanceTo(B.pos), u: 0, t: 0, v0: B.vel.length() }; B.lines--; B.wasLine = 1; cb.line = 1; B.ai.lineFor = 99; }
      if (i === 92) cb.line = 0;
      // the camera starts behind and to one side, and goes along at six tenths of the flight, so the rope and the star stay in the picture
      const base = H.o.clone().addScaledVector(H.to, -6).addScaledVector(H.side, -3).add(H.v(0, 2, 0)).add(p.clone().sub(H.o).multiplyScalar(0.72));
      H.ease(base, p.clone().lerp(H.star.c, 0.2), 0.2);
      if (i % 30 === 0) return { i, line: !!B.line, v: +B.vel.length().toFixed(1), dist: +dist.toFixed(1) }; } },
  // --- the pilot's own eyes, with the HUD: a guard raised as the shot comes sends it back ---
  fp: { mode: 'tdm', tick: 60, seconds: 4.2, fp: true,
    init: (b, H) => { H.park([0, 6]); const o = H.o = H.v(0, 14, 0), s = b.player; s.pos.copy(o); s.vel.set(0, 0, 0); s.spin.set(0, 0, 0); s.grab = false; s.contact = null; s.crawl = null; s.shieldT = -99; b.P.bodyQ.identity(); b.P.pitch = 0; b.freecam(null);
      H.place(6, [o.x + 0.6, o.y + 0.1, o.z - 7], [0, 0, 1]); },
    frame: (b, H, i, t) => { const A = H.S(6), s = b.player; s.vel.set(0, 0, 0); H.aim(6, s.pos.clone().addScaledVector(s.up, 0.3));
      if (i === 14) b.swapWeapon(); if (i === 52) { b.P.bladeHold = 1; b.P.pendingGuard = true; } A.ai.cmd.fire = i === 54; if (i === 100) b.P.bladeHold = null;
      if ([13, 30, 53, 56, 60, 110].includes(i)) return { i, hand: s.hand, guard: s.guard, A: Object.keys(A.fr).filter(k => A.fr[k]).join() + (A.full ? ' FULL' : ''), label: (document.getElementById('hitLabel') || {}).textContent }; } },
};
