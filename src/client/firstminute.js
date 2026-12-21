// The first minute (an experiment, off unless the watch's Experiments turns it on): a new player lands in the Launch Room alone and is taught one verb in three prompts,
// then an easy bot match starts at once. No DOM here and no renderer (test/firstminute.test.mjs): main.js feeds the machine what the body did each tick and
// acts on what it answers. The sim is not touched: a prompt advances only on what the sim's own counters and contacts say, and the way back to the start
// wall is the room started again, which any player could ask for.

// the prompts in order, by the ids the first flight's marks know: 'catch' makes the nearest star carry its mark (main.js guideTarget)
export const FM_STEPS = ['push', 'glide', 'catch'];
// a prompt stays at least this long before what it asks for counts, so a push made before it was read does not skip it (s)
export const FM_DWELL = 0.4;
// glide: this far flown with nothing touching (m), added up across hops
export const FM_GLIDE = 2.5;
// adrift: no surface within FM_FAR (m) of the suit's edge and not touching; slow (under FM_SLOW m/s) for FM_STUCK s, or at any speed for FM_LOST s, brings the player back
export const FM_FAR = 3, FM_SLOW = 1, FM_STUCK = 3, FM_LOST = 10;
// the bot match that follows: the smallest side the game has, the lowest bot level (DIFF[0]), the room the game starts with
export const FM_MATCH = { battle: 'tdm', opts: { side: 0, team: 1, diff: 0 } };

// the name a player gets in a room link or a first minute when none is saved
export const rookieName = rand => `Rookie ${100 + Math.floor(rand() * 900)}`;

// the answer of a tick or a skip is a list of events: 'advance' (a prompt done; `step` is the next), 'ready' (the last one done), 'return' (adrift: start the room again), 'skip'
export function createFirstMinute() {
  const M = { step: 0, done: false, skipped: false, t: 0, free: 0, adrift: 0, slow: 0, pushes: null,
    get id() { return M.done ? null : FM_STEPS[M.step]; },
    // o: { dt, pushes (the body's count so far), speed (m/s), touching (any surface), held (a star held by the grab), gap (m from the suit's edge to the nearest surface) }
    tick(o) {
      if (M.done) return [];
      const ev = [], pushed = M.pushes !== null && o.pushes > M.pushes; M.pushes = o.pushes; M.t += o.dt;
      // adrift only counts once a step beyond the first is on: at the start the player is on the wall
      if (M.step > 0 && !o.touching && o.gap > FM_FAR) { M.adrift += o.dt; M.slow = o.speed < FM_SLOW ? M.slow + o.dt : 0; } else M.adrift = M.slow = 0;
      if (M.adrift > 0 && (M.slow >= FM_STUCK || M.adrift >= FM_LOST)) { M.adrift = M.slow = 0; M.pushes = null; ev.push({ type: 'return', step: M.step }); return ev; }
      if (M.step === 1 && !o.touching) M.free += o.speed * o.dt;
      const ok = M.t > FM_DWELL && (M.step === 0 ? pushed : M.step === 1 ? M.free >= FM_GLIDE : o.held);
      if (!ok) return ev;
      M.step++; M.t = 0; M.adrift = M.slow = 0;
      if (M.step >= FM_STEPS.length) { M.done = true; ev.push({ type: 'ready' }); } else ev.push({ type: 'advance', step: M.step });
      return ev;
    },
    // Skip, from any prompt: the machine is finished and answers once
    skip() { if (M.done) return []; M.done = M.skipped = true; return [{ type: 'skip', step: M.step }]; },
    // the room was started again: the body's counters begin from nothing
    restarted() { M.pushes = null; M.t = 0; M.adrift = M.slow = 0; },
  };
  return M;
}
