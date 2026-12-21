# One sword: the swords today (df5452b)

| Room | Swords | Length | Style table | Swing | Directions that can land, and what limits them |
|---|---|---|---|---|---|
| Sphere, steel, deep, hull, cube (weightless) | 1 (`blade`) | BLADE.reach 2.5 m | STYLES (even pace) | only with createWorld({swing:true}) (SET.swing, default off) or TUNE.swing; otherwise the instant cut, slash(): a cone (BLADE.cone) round the aim, no direction | swing on: the move keys pick the sweep (8 ways, analog too); no keys (< ARC.dead) = right to left only. Lands on ARC.weak (5 m/s blade speed), whip on ARC.strong, a bite with no flight (ARC.fly) only reels |
| Dojo (solo duel, scene duel-swing) | 1 (arms 'blades') | 2.5 m | STYLES | on: world swing:true (not TUNE.swing) | as above: the reference |
| Forest, wilds, deepwood, lab (gravity) | 2: `blade` + `blade2` (loadout 'twin', GRAVITY_ARMS); a tapped guard key swings the left (GRAV.tapTicks), GUARD.twin widens the guard 1.3x | GRAV.sword 7.5 m (whipOf adds WHIP's margin) | GRAV_STYLES (wind-up, draw-back, peak, lift, magnet) | always on (heavy) | forward/back flipped (chopSign -1), a down sweep lifted (lift), the plane bent by MAGNET toward a nape, graded strike: bite = speed x edge (a flat or sliding blade bites nothing) vs STRIKE.limb, decide needs STRIKE.fly and never both on feet (onFeet), above the legs short of deciding only reels |
| Lab range | 2 (twin) | per-world `w.sword` from the command's `sword` (RANGE.sword) | GRAV_STYLES | on | as the forest |

TUNE.swing: a development override turning the swing on in any world (sandbox, tests). Not the dojo's sword.
