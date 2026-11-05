// How much of the room a screen shows: the vertical field of view to use at an aspect. No renderer, so tests can run it.
export const PORTRAIT_ACROSS = 70, WIDE_ASPECT = 16 / 9, TALLEST = 120;
const tanHalf = deg => Math.tan(deg * Math.PI / 360), fromTan = t => Math.atan(t) * 360 / Math.PI;
// an upright phone widens until it sees PORTRAIT_ACROSS degrees across; past 16:9 it narrows to what fov shows at 16:9 (capWide: a desktop browser window is often wider than its 16:9 monitor, and stays as it is)
export function viewFov(fov, aspect, capWide = true) {
  if (aspect > WIDE_ASPECT) return capWide ? fromTan(tanHalf(fov) * WIDE_ASPECT / aspect) : fov;
  return Math.max(fov, Math.min(TALLEST, fromTan(tanHalf(PORTRAIT_ACROSS) / aspect)));
}
