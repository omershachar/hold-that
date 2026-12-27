// The game's page under omershachar.com/hold-that: files, and nothing else. No room server is behind it, so there is no multiplayer, no Board and no report from here.
// The files are served before this runs (wrangler.jsonc). What is left is what has no file. The page asks /api/info at the root of whatever site it is on: a plain "no" here,
// because the rest of that site is behind a password, and its answer would open a login box over the game.
export default { fetch(request) { const { pathname } = new URL(request.url); return pathname === '/hold-that' ? Response.redirect(new URL('/hold-that/', request.url).href, 301) : new Response('Not here.', { status: 404, headers: { 'content-type': 'text/plain; charset=utf-8', 'cache-control': 'no-store' } }); } };
