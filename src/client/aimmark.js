// The rope's mark: the size, in metres, of the ring drawn where a rope fired now would catch, and whether it is shown. No renderer, so tests can run it.
// The ring keeps about the same size on screen (a share of its distance: a little over twice the crosshair, which it rings when the rope would catch straight ahead) between a floor and a ceiling
export const MARK = { share: 0.04, min: 0.12, max: 1.6 };
export const markSize = dist => Math.min(MARK.max, Math.max(MARK.min, dist * MARK.share));
// the rope's lookup is throttled for its cost (the room's geometry), but looked up again at once when the aim has turned or the eye moved enough that the mark would trail the crosshair.
// last keeps the eye and the aim of the last lookup as plain numbers, so the frame allocates nothing
export const RELOOK = { turn: Math.cos(1.5 * Math.PI / 180), move: 0.5 };
export const aimMoved = (last, pos, aim) => !last.set || (pos.x - last.px) ** 2 + (pos.y - last.py) ** 2 + (pos.z - last.pz) ** 2 > RELOOK.move * RELOOK.move || aim.x * last.ax + aim.y * last.ay + aim.z * last.az < RELOOK.turn;
export function keepAim(last, pos, aim) { last.set = true; last.px = pos.x; last.py = pos.y; last.pz = pos.z; last.ax = aim.x; last.ay = aim.y; last.az = aim.z; return last; }
// shown only to a pilot in a battle that is running, with the hint on and an anchor to show
export const markShown = ({ playing, watching, paused, hint, aim }) => !!(playing && !watching && !paused && hint && aim);
