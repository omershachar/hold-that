// Everything beside the game that a server runs, opened together. Only server/beside.mjs imports this, and only server/app.mjs and server/serve.mjs call what that gives.
import { openBoard } from './board/api.mjs';
import { openInbox } from './tellus/api.mjs';
import { openCounts } from './counts/api.mjs';
import { openStatus, statusLine } from './status/api.mjs';
export { loadExtras } from './extras/extras.mjs';

// set: createGameServer's settings these services know by name (inbox, board, journey, statusToken and their limits). game: what the game lends them (see server/app.mjs)
export function openServices({ extras = null, ...set }, game) {
  const counts = openCounts(set, game), board = openBoard(set, game), inbox = openInbox(set, game), status = openStatus(set, game);
  const doors = [extras && { handle: (req, res, url, ip) => url.pathname.startsWith('/x/') && extras.http(req, res, url, ip, game.SECURITY) }, board, counts, inbox, status].filter(Boolean);
  return {
    info: () => ({ inbox: !!inbox, board: !!board, journey: !!counts, extras: !!extras, ...(extras && extras.entries.length ? { entries: extras.entries } : {}) }),
    handle: (req, res, url, ip) => doors.some(d => d.handle(req, res, url, ip)),
    board: !!board, watched: !!status, hear: line => { if (status) status.hear(line); }, host: (req, url) => !!status && status.host(req, url),
    close() { if (inbox) inbox.close(); return board ? board.close() : undefined; },
  };
}
export const startLines = env => statusLine(env.STATUS_TOKEN);
