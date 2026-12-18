// The page's end of play moments (journey.js): finds out whether this server keeps them, listens for the first input and for the page being hidden, and sends by
// fetch or, at the last moment, by beacon. The only file of it that touches the page. Nothing leaves while the switch in Settings is off.
import { createJourney } from './journey.js';
import { journeyOn } from '../net/journey.js';

const day = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };

// SET: the settings (SET.journey 1 or 0); store: the saves; isTouch: the phone's layout; version: this build. Returns the journey, which does nothing until the server says it keeps one.
export function startJourney({ SET, store, isTouch, version }) {
  const nav = navigator, dnt = nav.doNotTrack === '1' || window.doNotTrack === '1', gpc = !!nav.globalPrivacyControl;
  let server = false; const chosen = () => !!store.get('journeyChosen', false);
  // a browser that asks not to be tracked starts with the switch off; what the player then picks is kept and rules
  if (!chosen() && (dnt || gpc)) SET.journey = 0;
  const on = () => journeyOn({ server, setting: SET.journey, chosen: chosen(), dnt, gpc });
  const J = createJourney({ on, kv: store, now: () => Date.now(), rand: Math.random, later: (f, ms) => setTimeout(f, ms), day, layout: isTouch ? 'phone' : 'desk', version,
    post: (body, final) => {
      const text = JSON.stringify(body);
      try { if (final && nav.sendBeacon && nav.sendBeacon('/api/journey', new Blob([text], { type: 'application/json' }))) return; } catch { }
      fetch('/api/journey', { method: 'POST', headers: { 'content-type': 'application/json' }, body: text, keepalive: true }).catch(() => { });
    } });
  // only a page served by a game server asks; the desktop app and a file have none to ask
  if (/^https?:$/.test(location.protocol)) fetch('/api/info', { cache: 'no-store' }).then(r => r.json()).then(info => { server = !!(info && info.journey); J.start(); }).catch(() => { });
  for (const ev of ['keydown', 'pointerdown', 'touchstart']) addEventListener(ev, () => J.input(), { capture: true, passive: true });
  addEventListener('pagehide', () => { if (!document.hidden) J.hide(); }); addEventListener('visibilitychange', () => { if (document.hidden) J.hide(); });
  return J;
}
