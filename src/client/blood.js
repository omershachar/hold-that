// Blood (the Gore setting; with it off, the same sprays are dust): drops thrown out of a wound that fall under gravity and leave a stain where they land, all of it out of two
// fixed pools (drops and stains), reused oldest first, so there is never more of it than the pool and nothing is allocated in a frame. `cap` is how much of each pool the
// quality level uses (Low a third). No renderer: render.js draws the arrays, and a test can run them.
export const BLOOD = { drops: 520, stains: 160, g: 9.81, life: 1.6, stainLife: 45, low: 1 / 3 };
export function makeBlood(nd = BLOOD.drops, ns = BLOOD.stains) {
  return { nd, ns, cap: 1, pos: new Float32Array(nd * 3), vel: new Float32Array(nd * 3), age: new Float32Array(nd), life: new Float32Array(nd), size: new Float32Array(nd), dark: new Float32Array(nd), mist: new Float32Array(nd), head: 0,
    spos: new Float32Array(ns * 3), ssize: new Float32Array(ns), sage: new Float32Array(ns).fill(1e9), sdark: new Float32Array(ns), shead: 0, stainsOn: true };
}
// how much of the pools to use: 1 at Medium and High, a third at Low
export function setCap(B, level) { B.cap = level === 0 ? BLOOD.low : 1; }
const live = B => Math.max(1, Math.floor(B.nd * B.cap)), liveStains = B => Math.max(1, Math.floor(B.ns * B.cap));
// n drops out of `at` (x, y, z) along `dir` at `speed` m/s, scattered by `spread` m/s: a spray, an arc. dark: a giant's blood, darker. big: how large the drops are (1 as a bite's).
// mist: a fine cloud instead, big soft puffs that hang and fade and stain nothing. rnd: a random 0 to 1 (the client's own)
export function spray(B, at, dir, n, speed, spread, dark = 0, rnd = Math.random, big = 1, mist = 0) {
  n = Math.max(1, Math.round(n * B.cap)); const L = live(B);
  for (let i = 0; i < n; i++) { const k = B.head % L; B.head = (B.head + 1) % L; const o = k * 3;
    B.pos[o] = at.x; B.pos[o + 1] = at.y; B.pos[o + 2] = at.z; const sp = speed * (0.5 + rnd());
    B.vel[o] = dir.x * sp + (rnd() - 0.5) * 2 * spread; B.vel[o + 1] = dir.y * sp + (rnd() - 0.5) * 2 * spread; B.vel[o + 2] = dir.z * sp + (rnd() - 0.5) * 2 * spread;
    B.age[k] = 0; B.life[k] = BLOOD.life * (0.6 + 0.8 * rnd()) * (mist ? 0.7 : 1); B.size[k] = mist ? 0.7 + 0.9 * rnd() : (0.14 + 0.3 * rnd()) * big; B.dark[k] = dark; B.mist[k] = mist; }
}
// a stain of radius r where a drop landed (on the ground: ground(x, z) is its height there)
export function stain(B, x, y, z, r, dark = 0) { if (!B.stainsOn) return; const L = liveStains(B), k = B.shead % L; B.shead = (B.shead + 1) % L; B.spos[k * 3] = x; B.spos[k * 3 + 1] = y; B.spos[k * 3 + 2] = z; B.ssize[k] = r; B.sage[k] = 0; B.sdark[k] = dark; }
// one frame: drops fall and die; one that meets the ground stains it (one in two drops: the pool caps how many stay)
export function stepBlood(B, dt, ground) {
  for (let k = 0; k < B.nd; k++) { if (B.life[k] <= 0) continue; B.age[k] += dt; const o = k * 3;
    if (B.age[k] >= B.life[k]) { B.life[k] = 0; continue; }
    if (B.mist[k]) { B.vel[o] *= 1 - 3 * dt; B.vel[o + 1] = B.vel[o + 1] * (1 - 3 * dt) - 0.4 * dt; B.vel[o + 2] *= 1 - 3 * dt; } else B.vel[o + 1] -= BLOOD.g * dt; /* a mist hangs; a drop falls */ B.pos[o] += B.vel[o] * dt; B.pos[o + 1] += B.vel[o + 1] * dt; B.pos[o + 2] += B.vel[o + 2] * dt;
    const gy = ground(B.pos[o], B.pos[o + 2]); if (B.pos[o + 1] <= gy) { if (!B.mist[k] && k % 2 === 0) stain(B, B.pos[o], gy + 0.03, B.pos[o + 2], Math.min(2.6, 0.45 + B.size[k] * 4.5), B.dark[k]); B.life[k] = 0; } }
  for (let k = 0; k < B.ns; k++) if (B.sage[k] < 1e8) B.sage[k] += dt;
}
// how big a stain is drawn at its age: it spreads in a moment, stays, and shrinks away at the end of its life
export function stainScale(age, r) { if (age >= BLOOD.stainLife) return 0; const grow = Math.min(1, age * 4), fade = age > BLOOD.stainLife - 5 ? (BLOOD.stainLife - age) / 5 : 1; return r * grow * fade; }
export const alive = B => { let n = 0; for (let k = 0; k < B.nd; k++) if (B.life[k] > 0) n++; return n; };
