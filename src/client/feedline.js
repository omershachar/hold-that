// One line of the feed, and how long it stands. No DOM of its own: node --test gives it plain objects.
export const FEED = { most: 3, fade: 5000, gone: 5800 };
// the line already standing that says the same in the same colour, or null: a repeat renews it, so nothing stands twice. (One on its way out counts: it comes back)
export const sameLine = (lines, text, cls = '') => { for (const d of lines) if (d.said === text && d.kind === cls) return d; return null; };
