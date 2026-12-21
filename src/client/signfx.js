// How a sign looks (sim/signs.js says who signs what): its colour, how long it lasts, what the arm does, and whom it marks. No DOM and no renderer: render.js draws it, node --test reads it.
// The colour says the meaning, the same everywhere: a red-orange line is "that one", a ring in the side's colour is "hold here", green is "with me", gold "the gate", cyan "spread out",
// white "as one block", a white-hot pulse "look", amber "help". Colours are above 1, so the bloom makes them glow
export const SIGN_LOOK = {
  that:   { rgb: [2.6, 0.75, 0.2], life: 1.6, arm: 'point' },
  hold:   { rgb: null, life: 2.2, arm: 'palm' }, // (null: the signer's side colour)
  follow: { rgb: [0.45, 2.5, 0.8], life: 2.0, arm: 'beckon' },
  gate:   { rgb: [2.6, 1.9, 0.45], life: 2.0, arm: 'point' },
  spread: { rgb: [0.4, 2.1, 2.6], life: 1.8, arm: 'sweep' },
  lock:   { rgb: [2.3, 2.3, 2.5], life: 1.8, arm: 'fist' },
  look:   { rgb: [2.8, 2.8, 2.8], life: 2.2, arm: 'point' },
  help:   { rgb: [2.8, 1.35, 0.15], life: 2.6, arm: 'wave' },
};
// how strong a sign is u seconds in: quick to come, held, fading out over its last third
export function signAlpha(kind, u) { const L = (SIGN_LOOK[kind] || SIGN_LOOK.that).life; if (u < 0 || u >= L) return 0; return Math.min(1, u / 0.12) * Math.min(1, (L - u) / (L / 3)); }
// the arm's part, in the body's frame (X right, Y head, Z chest), for a hand that starts at the shoulder sh: dir is the way to what it shows (unit, the body's frame); t the clock in seconds.
// Returns the hand's place in out and how closed the hand is (0 open, 1 a fist)
export function signHand(arm, sh, dir, t, out) {
  switch (arm) {
    case 'palm': { const push = 0.5 + 0.08 * Math.max(0, Math.sin(t * 9)); out.x = sh.x + dir.x * push; out.y = sh.y + dir.y * push; out.z = sh.z + dir.z * push; return 0; }
    case 'beckon': { const k = 0.3 + 0.18 * (0.5 + 0.5 * Math.sin(t * 11)); out.x = sh.x + dir.x * k; out.y = sh.y + 0.22 + dir.y * k; out.z = sh.z + dir.z * k; return 0.35; }
    case 'wave': { out.x = sh.x + 0.18 * Math.sign(sh.x || 1) + 0.16 * Math.sin(t * 9); out.y = sh.y + 0.55; out.z = sh.z + 0.08; return 0; }
    case 'fist': { out.x = sh.x * 0.2; out.y = sh.y - 0.12; out.z = sh.z + 0.26; return 1; }
    case 'sweep': { const a = Math.sin(t * 5) * 0.5; out.x = sh.x + Math.sign(sh.x || 1) * 0.5; out.y = sh.y + 0.05; out.z = sh.z + 0.28 + a * 0.3; return 0; }
    default: { out.x = sh.x + dir.x * 0.62; out.y = sh.y + dir.y * 0.62; out.z = sh.z + dir.z * 0.62; return 0.25; } // point: the arm straight along the line
  }
}
// the soldiers a pilot's order marks: the members of the squad it went to (which: 0-4, 5 every squad), the signer left out, at most `most`
export function marked(army, which, signer, most = 16) {
  if (!army || which == null || which < 0) return [];
  const out = [], toons = which === 5 ? army.toons : [army.toons[which] || []];
  for (const t of toons) for (const m of t) { if (m !== signer && !m.full) out.push(m); if (out.length >= most) return out; }
  return out;
}
