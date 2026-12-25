// The draw: as a battle's intro hands over to play, what you carry comes up off its clip into your hand, each weapon in its own way.
// The gun swings up canted and levels, and its sight lights as it settles; a blade comes up dark and lights along its length; the M24's
// bolt closes as it arrives; a grenade's lamp wakes. It is only a picture: no input waits for it, and a shot fired in the middle of it is a shot.
// No DOM and no renderer here: It stays testable in Node. render.js draws what this says (updateViewModel's o.draw).

// dur: the whole of it, s. up: the part of it in which the hands rise. lit: where in it the sight or the blade starts to light
export const DRAW = { dur: 0.7, up: 0.65, lit: 0.4 };
const clamp01 = v => Math.max(0, Math.min(1, v));
const smooth = u => u * u * (3 - 2 * u);
// up evenly, a little past its place in the second half, and back: the weapon arrives and settles
const settle = u => smooth(clamp01(u / DRAW.up)) + 0.06 * Math.sin(Math.PI * clamp01((u - 0.5) / 0.5));
// on its clip, under the view: the pose before the draw begins
const AWAY = { rise: 1, roll: 0, ignite: 0, lamp: 0, bolt: 0 };

/* the draw `t` seconds in, for what is in `hand` ('gun', 'm24', 'grenade', 'blade', or nothing: two open hands).
   null: no draw, the weapon is simply in hand: it is over, or the motion setting is off (the plain version).
   rise: 1 the hands are down out of the view, 0 they are where they stay (it dips under 0 as they settle)
   roll: the gun's cant about its barrel, radians · ignite: 0..1 how much of the blade's length is lit
   lamp: the sight's light, 0 dark, 1 as it always is, over 1 its flash · bolt: the M24's bolt, 1 open to 0 closed */
export function drawIn(t, hand, motion = true) {
  if (!motion || !(t < DRAW.dur)) return null;
  if (t < 0) return AWAY;
  const u = t / DRAW.dur, up = settle(u), late = clamp01((u - DRAW.lit) / (1 - DRAW.lit));
  const gun = hand === 'gun' || hand === 'm24' || hand === 'grenade' || hand === 'pistol';
  return {
    rise: 1 - up,
    roll: gun ? (1 - smooth(clamp01(u / DRAW.up))) * 0.6 : 0,
    ignite: hand === 'blade' ? smooth(late) : 1,
    // dark until it is nearly up, then a flash that falls back to its own light
    lamp: !gun ? 1 : late < 0.45 ? 0 : 1 + 1.6 * (1 - (late - 0.45) / 0.55),
    bolt: hand === 'm24' ? 1 - smooth(late) : 0,
  };
}
