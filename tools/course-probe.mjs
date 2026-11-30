// The course's numbers, measured in a real world with no browser: node tools/course-probe.mjs
// Its length, its sections, rings and pads, whether each ring is in plain sight of where its section starts, and a short scripted run of the first section:
// one rope on the beam from the start pad, let go past the ring, and what the clock and the events said.
import { createWorld, step, setCommand, emptyCommand, drainEvents, bind, rayEnv, COURSE, STEP, EYE, V3 } from '../src/sim/index.js';

const make = () => createWorld({ map: 'course', battle: 'duel', seats: [0] });
const w = make(); bind(w); const C = w.course, f = (x, d = 1) => x.toFixed(d);
const first = C.pads[0].c, last = C.pads[C.pads.length - 1].c;
// what a straight look from a point 2 m over a pad's top (at its edge nearest the ring) to the ring's middle meets: the distance to the first box, or Infinity
export const sight = (from, to) => { const d = to.clone().sub(from), len = d.length(); d.divideScalar(len); const t = rayEnv(from, d, len); return t >= len - 1e-3 ? Infinity : t; };
const padTop = (st, toward) => V3(Math.max(st.min.x, Math.min(st.max.x, toward.x)), st.max.y + 2, Math.max(st.min.z, Math.min(st.max.z, toward.z)));
const rows = [['room', `${w.map}, gravity ${f(w.gravity, 2)} m/s2, ${w.stars.length} boxes, ${w.soldiers.filter(s => !s.dormant).length} suit awake`],
  ['length', `${f(Math.hypot(first.x - last.x, first.z - last.z), 0)} m start pad to finish pad, ${f(C.rings.reduce((a, g, i) => a + (i ? g.c.distanceTo(C.rings[i - 1].c) : g.c.distanceTo(first)), 0), 0)} m ring to ring`]];
COURSE.sections.forEach((sec, k) => { const rs = C.rings.filter(g => g.section === k), pad = C.pads[k];
  const seen = rs.map((g, j) => { const from = j ? rs[j - 1].c : padTop(pad, g.c), t = sight(from, g.c); return t === Infinity ? 'clear' : `blocked at ${f(t)} m`; });
  rows.push([`${String.fromCharCode(97 + k)}. ${sec.name}`, `from pad ${k} (${f(pad.max.y - COURSE.gy)} m up), ${rs.length} ring${rs.length > 1 ? 's' : ''} r ${rs.map(g => g.r).join(', ')} m, ${f(rs[0].c.y - COURSE.gy)} m up, ${f(pad.c.distanceTo(rs[0].c))} m away; in sight: ${seen.join(', ')}`]); });
// a scripted first swing: the right rope on the underside of the beam, held half a second, then let go, and nothing else: through the ring and down onto the next pad
{ const m = make(), s = m.pilots[0].soldier, beam = m.stars.find(st => st.part === 'bridge');
  for (let i = 0; i < 30; i++) { setCommand(m, 0, emptyCommand()); step(m); }
  const aim = V3(beam.c.x, beam.min.y, beam.c.z + 0.5).sub(V3(s.pos.x, s.pos.y + EYE, s.pos.z)).normalize().toArray(); let out = [], held = true, top = 0, land = -1;
  for (let i = 0; i < 60 * 8 && (land < 0 || i < land + 20); i++) { const c = emptyCommand(); c.aim = aim; held = i < 30; c.line = held ? 1 : 0; setCommand(m, 0, c); step(m); top = Math.max(top, s.vel.length()); if (land < 0 && i > 60 && s.contact) land = i;
    for (const e of drainEvents(m)) if (['ring', 'impact', 'linemiss', 'line'].includes(e.type)) out.push(e.type === 'ring' ? `ring ${e.index} at ${f(e.time, 2)} s, ${f(e.speed)} m/s` : e.type === 'impact' ? `impact ${e.tier} ${f(e.speed)} m/s` : e.type); }
  rows.push(['scripted first swing', `${out.join('; ') || 'nothing'}; top speed ${f(top)} m/s; ends ${f(s.pos.y - COURSE.gy)} m up at z ${f(s.pos.z)}${s.contact && s.contact.star && s.contact.star.part === 'pad' ? ', on a pad' : ''}`]); }
const wide = Math.max(...rows.map(r => r[0].length)); for (const [k, v] of rows) console.log(k.padEnd(wide + 2) + v);
