// A timeline: a battle of bots with a player in it for a while (the Bot Lab's Jump in). The rules are the same every time, so it is kept as what made it: the battle (cfg), who he was from which tick (acts) and
// every command he gave (log), not as a picture. Played through it is the same battle again, and it can be left at any tick for another one. No DOM: the lab, the game and the tests read it
//   acts: [tick, soldier id] into a body, [tick, null] out of it. log: [tick, { what changed in the command since the last tick it was sent }], [tick, null] no command from here on
//   check: [tick, the battle's hash when he left], so a replay can say whether it is the same battle
export const newLine = cfg => ({ cfg, acts: [], log: [], check: null });
// another timeline out of this one: the same up to `tick`, and there into a soldier
export const branch = (line, tick, soldier) => ({ cfg: line.cfg, acts: [...line.acts.filter(a => a[0] < tick), [tick, soldier]], log: line.log.filter(e => e[0] < tick), check: null });
// when and whom a player was: [{ from, to (null: to the end), id }], the last one the newest
export const spans = line => line.acts.flatMap(([from, id], i) => (id == null ? [] : [{ from, id, to: line.acts[i + 1]?.[0] ?? null }]));

// play(world) just before each tick does what was done on it
export function playLine(sim, line) {
  let a = 0, l = 0, cmd = null;
  return w => {
    while (a < line.acts.length && line.acts[a][0] <= w.tick) { const id = line.acts[a++][1]; cmd = null; if (id == null) sim.jumpOut(w); else if (sim.jumpIn(w, id)) cmd = sim.emptyCommand(); }
    let on = l > 0 && line.log[l - 1][1] !== null; while (l < line.log.length && line.log[l][0] <= w.tick) { const c = line.log[l++][1]; on = c !== null; if (on) cmd = { ...(cmd || sim.emptyCommand()), ...c }; }
    if (on && cmd && w.pilots[0] && w.pilots[0].connected) sim.setCommand(w, 0, cmd);
  };
}
// keep(world) just before a tick, after the page has set its command: what the seat holds goes into the line. leave(world) ends it: the body is the bot's again from this tick
export function keepLine(sim, line) {
  let was = null, quiet = false; const start = line.acts.at(-1)[0];
  return {
    keep(w) {
      const p = w.pilots[0]; if (p.consumed) { if (!quiet && w.tick > start) line.log.push([w.tick, null]); quiet = true; return; }
      const base = was || sim.emptyCommand(), d = {}; let n = 0; for (const k in p.cmd) { const v = p.cmd[k], o = base[k]; if (v === o || (v && typeof v === 'object' && JSON.stringify(v) === JSON.stringify(o))) continue; d[k] = v; n++; }
      if (n || quiet || !was) line.log.push([w.tick, JSON.parse(JSON.stringify(d))]); was = { ...p.cmd }; quiet = false;
    },
    leave(w) { line.acts.push([w.tick, null]); line.check = [w.tick, sim.stateHash(w)]; return line; },
  };
}
// a command in few digits, so a minute of play is some hundred kilobytes: a millionth of a turn is nobody's aim
const few = v => Math.round(v * 1e6) / 1e6;
export function shorten(c) { c.q = c.q.map(few); c.aim = c.aim.map(few); c.move = c.move.map(few); c.charge = few(c.charge); return c; }
