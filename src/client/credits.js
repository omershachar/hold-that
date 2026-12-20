// The Credits page's lists, with no DOM in it so node --test can read it: the people first (the owner is the page's head, above them),
// then what the game is built with, each with the path of its licence text where the game carries one (public/licenses/)
export function creditLists(W) {
  const C = W.credits, row = r => ({ who: r.who, what: r.what, href: r.lic ? `licenses/${r.lic}.txt` : null });
  return { owner: C.owner, people: C.rows.map(row), built: C.built.map(row) };
}
