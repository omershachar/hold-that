// A teaser in the menu: a short film behind the hat on the title. The hat stays until the film has been watched once in this browser
// (SET.teaser, kept with the settings); Settings has a switch that puts it back. The film is public/teaser/, outside the service worker's
// list (vite.config.js lists the bundle, the icons and the manifest only), so it is downloaded when the hat is pressed and never on a visit.
export const TEASER_SRC = 'teaser/teaser.mp4';
export const teaserShown = set => !!set.teaser;
// watched: the hat goes until the switch brings it back
export function teaserWatched(set) { set.teaser = 0; return set; }

// The player over everything: black, the film, one line, a close button. The press on the hat is the gesture that lets it play with sound
// and go full screen. Esc, the close button, leaving full screen and the film's end each close it, once; onEnd then hides the hat.
// While it is open every key is its own, so nothing under it (the title's menu, the watch) moves.
export function teaserPlayer({ box, video, close, onEnd }) {
  let open = false, full = false;
  const end = () => {
    if (!open) return; open = false;
    video.pause(); video.removeAttribute('src'); video.load(); box.hidden = true;
    if (full && document.fullscreenElement) document.exitFullscreen().catch(() => { }); full = false;
    onEnd();
  };
  video.addEventListener('ended', end); close.addEventListener('click', end);
  // Esc in full screen is the browser's own: it leaves full screen and the page never sees the key
  document.addEventListener('fullscreenchange', () => { if (open && full && !document.fullscreenElement) end(); });
  window.addEventListener('keydown', e => { if (!open) return; e.preventDefault(); e.stopImmediatePropagation(); if (e.code === 'Escape' && !e.repeat) end(); }, true);
  function play() {
    if (open) return; open = true; box.hidden = false;
    video.src = TEASER_SRC; video.muted = false; video.volume = 1;
    // play before full screen: a browser that will not play it (no H.264) leaves the black screen and the line until it is closed
    const p = video.play(); if (p) p.catch(() => { });
    if (box.requestFullscreen) box.requestFullscreen({ navigationUI: 'hide' }).then(() => { full = open; }, () => { });
    close.focus({ preventScroll: true });
  }
  return { play, end, get open() { return open; } };
}
