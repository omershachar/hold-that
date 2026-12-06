// A mixed battle's own loadout, for the screens: which picks are offered, what is sent, what the HUD says.
// No DOM and no renderer in this file: node --test loads it (test/arms.test.mjs). The rules are the sim's (MIXED, isMixed, armsOf).
import { LOADOUTS, MIXED, isMixed, armsOf } from '../sim/index.js';

// the saved pick, or the one a pilot who never picked is issued
export const myPick = set => set && MIXED.pick.includes(set.myArms) ? set.myArms : MIXED.unpicked;
// the picks to offer under a battle's Arms, as [id, name], or null when that Arms is not Mixed
export const picksFor = arms => LOADOUTS[arms] && LOADOUTS[arms].mixed ? MIXED.pick.map(id => [id, LOADOUTS[id].name]) : null;
// the loadout to put in this frame's command (`arm` is an edge), or null: once at the start of a mixed battle, and again when the pick changes
export const armToSend = (world, pilot, want, sent) => world && pilot && isMixed(world) && MIXED.pick.includes(want) && want !== sent ? want : null;
// the HUD's line in a mixed battle: what this suit carries, and the pick that waits for the next suit; null anywhere else
export function kitLine(world, pilot, soldier) {
  if (!world || !soldier || !isMixed(world)) return null;
  const id = armsOf(world, soldier), next = pilot && pilot.arms && pilot.arms !== soldier.arms ? pilot.arms : null;
  return { id, carry: LOADOUTS[id] ? LOADOUTS[id].name : id, next: next && LOADOUTS[next] ? LOADOUTS[next].name : null };
}
