// What a world holds that a replay must reproduce, as plain numbers, for tools/replay-diff.cjs: every soldier's and giant's fields the rules own
export function snapshot(w) {
  const v = x => x ? [x.x, x.y, x.z] : null, out = { tick: w.tick, time: w.time, score: w.score && w.score.slice() };
  out.soldiers = w.soldiers.map(s => ({ id: s.id, pos: v(s.pos), vel: v(s.vel), spin: v(s.spin), gas: s.gas, full: s.full, fr: { ...s.fr }, grab: s.grab, crawl: !!s.crawl, contact: s.contact ? [s.contact.kind, s.contact.star ? s.contact.star.i : -1] : null,
    line: s.line ? [s.line.side, s.line.r, ...v(s.line.at)] : null, line2: s.line2 ? [s.line2.side, s.line2.r, ...v(s.line2.at)] : null, hit: s.hit ? [s.hit.tick, s.hit.speed] : null, stunT: s.stunT, roll: s.roll ? [s.roll.kind, s.roll.end] : null,
    inHand: s.inHand ? [s.inHand.giant, s.inHand.arm] : null, byGiant: !!s.byGiant, respawnAt: s.respawnAt ?? null, shieldT: s.shieldT ?? null, slashCd: s.slashCd, arc: s.arc ? [s.arc.t0, s.arc.hand, s.arc.th] : null,
    q: s.q ? [s.q.x, s.q.y, s.q.z, s.q.w] : null, aim: v(s.aim), up: v(s.up), fwd: v(s.fwd), dormant: !!s.dormant, think: s.ai && s.ai.think, target: s.ai && s.ai.target ? s.ai.target.id : -1 }));
  out.giants = (w.giants || []).map(g => ({ i: g.i, pos: v(g.pos), yaw: g.yaw, look: g.look, mode: g.mode, target: g.target, seenT: g.seenT, cd: g.cd, held: g.held, phase: g.phase, steps: g.steps, down: g.down, upAt: g.upAt,
    act: g.act ? [g.act.kind, g.act.arm, g.act.t0, g.act.T] : null, arms: g.arms.map(A => [...v(A.hand), A.off]), goal: v(g.goal), waitT: g.waitT, boxes: g.boxes.map(b => [...v(b.min), ...v(b.max)]) }));
  return out;
}
// the first place two snapshots differ: 'soldiers[2].vel' and the two values, or null
export function firstDiff(a, b, path = '') {
  if (typeof a !== 'object' || a === null || typeof b !== 'object' || b === null) return Object.is(a, b) ? null : { path, a, b };
  const keys = new Set([...Object.keys(a), ...Object.keys(b)]);
  for (const k of keys) { const d = firstDiff(a[k], b[k], path ? `${path}.${k}` : k); if (d) return d; }
  return null;
}
