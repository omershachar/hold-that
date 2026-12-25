// The M24's scope, and what a press of the blade button means with each weapon in hand. The scope is the client's alone: nothing of it is in the command.
// No DOM, no WebGL, so node --test runs it.

// zoom: how many times narrower the view is, fully in. ease: how fast it comes in and goes out (1/s). ring: from how far in the ring is drawn and the hands are hidden
export const SCOPE = { zoom: 4, ease: 14, ring: 0.5 };
// the rifle's sights: held, the blade button brings them to your eye, and the view narrows a little. tap: a press shorter than this (s) is the cut it always was. The client's alone, as the scope is: a shot flies as it did
export const SIGHTS = { zoom: 1.4, tap: 0.24 };
// a suit that can put its eye to the scope: the M24 in a hand that works
export const canScope = s => !!s && s.hand === 'm24' && !s.zombie && !s.carry && !s.full && !s.dormant && !(s.fr && s.fr.arms);
// What the blade button (right mouse button, the pad's left trigger) does when it goes down:
//   'scope': the M24 is in hand, and the button is its scope for as long as it is held
//   'aim':   the rifle is in hand: held, its sights are at your eye; a tap draws the blade and cuts
//   'guard': the blade is out, and the button is the guard for as long as it is held
//   'cut':   another weapon is in hand: the press draws the blade and cuts
//   'timed': a flag carrier or the Drift's claws: a tap or a hold, told apart when it is let go
// scopeOk false: a control whose blade button never scopes (a phone: its Blade button is its only way to the blade, and the scope has a button of its own)
const works = s => !s.zombie && !s.carry && !s.full && !s.dormant && !(s.fr && s.fr.arms);
export const canAim = s => !!s && (s.hand === 'gun' || s.hand === 'pistol') && works(s) && !s.hold && !s.crawl && !s.rlK && s.mount == null;
export function bladePress(s, scopeOk = true) {
  if (!s) return null;
  if (s.zombie || s.carry) return 'timed';
  if (scopeOk && canScope(s)) return 'scope';
  if (scopeOk && (s.hand === 'gun' || s.hand === 'pistol') && works(s)) return 'aim'; // (the handgun's sight: held, it is at your eye as the rifle's is)
  if (scopeOk && s.hand === 'grenade') return 'soft';
  return s.hand === 'blade' ? 'guard' : 'cut';
}
// A phone has no swap key: a tap of its Blade button is the swap whenever the hand holds something the blade button does not draw from
// (the blade itself, or a grenade), and the swap has somewhere else to go. next: what the sim's nextWeapon gives
export const tapSwaps = (s, next) => !!s && !s.zombie && (s.hand === 'blade' || s.hand === 'grenade') && !!next && next !== 'blade';
// Does the left mouse button, held down, keep the flash gun firing: only where the battle's fire rate is above Normal, which is faster than a finger clicks. At Normal and Slow a click is one shot, as it always was
// (a thumb on Fire and a pad's trigger fire for as long as they are held at every rate)
export const holdFires = (w, s) => w.fireRate > 1 && !!s && s.hand === 'gun';
// how far in the scope is, 0 to 1, a frame of dt later
export const scopeEase = (k, want, dt) => { const to = want ? 1 : 0, n = k + (to - k) * (1 - Math.exp(-dt * SCOPE.ease)); return Math.abs(to - n) < 0.004 ? to : n; };
// the field of view (degrees) and the look's speed, k of the way in. The look slows as the picture grows, so a turn of the hand moves the picture as far as it did
const half = fov => Math.tan(fov * Math.PI / 360);
const grown = (k, a) => (1 + (SCOPE.zoom - 1) * Math.max(0, Math.min(1, k))) * (1 + (SIGHTS.zoom - 1) * Math.max(0, Math.min(1, a))); // (k of the way into the scope, a of the way to the sights)
export const scopeFov = (fov, k, a = 0) => k <= 0 && a <= 0 ? fov : Math.atan(half(fov) / grown(k, a)) * 360 / Math.PI;
export const scopeLook = (k, a = 0) => 1 / grown(k, a);
// the bolt: how much of the M24's wait is left, 0 (ready) to 1 (just fired)
export const boltLeft = (left, cd) => cd > 0 ? Math.max(0, Math.min(1, left / cd)) : 0;
// the grenade's light: on or off, blinking faster as the fuse runs down (fuse: seconds left, of total). Its phase is the fuse's own, so every screen blinks alike
export const fuseBlink = (fuse, total) => { const u = Math.max(0, Math.min(1, 1 - fuse / total)); return Math.sin(2 * Math.PI * (2 * u + 5 * u * u)) >= 0; };
