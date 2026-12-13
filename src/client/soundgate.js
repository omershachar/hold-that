// Which sounds are worth making, with no audio in it, so node --test runs it. Eighty suits bump, shoot and freeze forty times a second: made all of them, they are one grey noise with your own
// gun somewhere in it, and a slow machine's audio falls behind and crackles. So a moment has room for so many sounds, and for fewer of one kind. What is loud, or has you in it (your hit on a man far off), is never refused and takes nobody's room.
export const GATE = { window: 0.1, most: 6, same: 2, loud: 0.5 }; // seconds; sounds begun inside it, of any kind and of one kind; the level from which nothing is refused
export function makeGate(G = GATE) {
  let log = []; const S = { passed: 0, refused: 0 };
  return { stats: S, ask(kind, level, now, mine = false) {
    if (mine || level >= G.loud) { S.passed++; return true; }
    log = log.filter(e => now - e.t < G.window && e.t <= now);
    if (log.length >= G.most || log.filter(e => e.kind === kind).length >= G.same) { S.refused++; return false; }
    log.push({ kind, t: now }); S.passed++; return true; } };
}
// a sound is laid down a little ahead of the audio clock. Laid at the clock's own "now" it is already late: the sound card has moved on by a buffer, so the first milliseconds, the crack of a shot, are cut off,
// more or less of them each time. base: the context's baseLatency, what one buffer is
export const leadOf = base => Math.min(0.05, Math.max(0.012, (base > 0 ? base : 0.01) * 1.25 + 0.003));
// the machine gun's shots, one after another at an even step however unevenly the frames bring them. last: when the last one sounds. Returns when this one does, or -1 for one too many (two guns at once)
export const MG_STEP = 0.062, MG_BEHIND = 0.07;
export const mgAt = (t, last) => { const at = Math.max(t, last + MG_STEP); return at - t > MG_BEHIND ? -1 : at; };
