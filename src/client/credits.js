// The Credits page's lists, with no DOM in it so node --test can read it: the contributors first, every one the same row (a picture, or the initial
// where there is none, the name, what they gave, and a link where they have a page), the owner the first of them; then what the game is built with,
// each with the path of its licence text where the game carries one (public/licenses/)
export function creditLists(W) {
  const C = W.credits, row = r => ({ who: r.who, what: r.what, href: r.lic ? `licenses/${r.lic}.txt` : null });
  const person = r => ({ who: r.who, what: r.what, pic: r.pic || null, initial: r.pic ? null : [...r.who][0].toUpperCase(), page: r.href || null });
  return { owner: C.owner, people: C.rows.map(person), built: C.built.map(row) };
}
