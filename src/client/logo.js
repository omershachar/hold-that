// The game's mark, "Held", drawn from code as every picture in the game is: two white posts, and a frozen soldier in ice between them whose arms are the crossbar.
// It reads three ways: the H of the name, a pause sign, a soldier held where he was hit.
// The colours are the style sheet's tokens, so it follows them; the title sizes it to the wordmark's capitals (style.css, `#title .logo-mark`).
// `tools/icons.cjs` (`mise run icons`) draws every icon file from these same strings, so a change here is one command away from the page's icons and the desktop app's.
export const LOGO_DRAWING = '<rect x="6" y="5" width="12" height="54" fill="#fff"/><rect x="46" y="5" width="12" height="54" fill="#fff"/><g fill="none" stroke="var(--ice)" stroke-width="5.5" stroke-linecap="round" stroke-linejoin="round"><path d="M18 34 46 27M32 30.5 33 43 25 55M33 43 42 52"/></g><circle cx="31" cy="19" r="6" fill="var(--ice)"/>';
export const LOGO_MARK = `<svg viewBox="0 0 64 64" aria-hidden="true">${LOGO_DRAWING}</svg>`;
// The same mark for the two smallest icons, where the full figure thins to a smear. Both are drawn on the icon's own 16 by 16 grid, tile included, so every edge of the posts lands on a pixel,
// and the posts are drawn last, over the ends of the arms, so their edges stay clean.
// At 32 px: posts six pixels wide, a head six across, the arms a bar four thick, the body and legs one short forked stroke.
const POSTS_16 = '<rect x="2" y="2" width="3" height="12" fill="#fff"/><rect x="11" y="2" width="3" height="12" fill="#fff"/>';
export const LOGO_SMALL = `<circle cx="8" cy="5" r="1.5" fill="var(--ice)"/><g fill="none" stroke="var(--ice)"><path d="M4.5 9.55 11.5 7.45" stroke-width="2"/><path d="M8 9 8 11 6.6 13.6M8 11 9.6 13.4" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round"/></g>${POSTS_16}`;
// At 16 px the legs are a blur between the posts, so they go: the posts, the head and the arms, which is still the H and the pause sign with somebody in it.
export const LOGO_TINY = `<circle cx="8" cy="4.5" r="1.6" fill="var(--ice)"/><path d="M4.5 9.75 11.5 7.45" fill="none" stroke="var(--ice)" stroke-width="2.2"/>${POSTS_16}`;
