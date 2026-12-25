#!/usr/bin/env node
// Hold That server. Every setting is an environment variable; nothing about the host is assumed.
//
//   PORT=8790 HOST=0.0.0.0     where to listen
//   MULTIPLAYER=1              multiplayer rooms on /ws (0 turns them off)
//   MAX_ROOMS=32 MAX_CLIENTS=256
//   MAX_CLIENTS_PER_IP=24 MAX_ROOMS_PER_IP=6   what one address may hold (behind a proxy on this machine or Docker's gateway, the address its x-forwarded-for names)
//   MAX_SOLDIERS=640 MAX_SOLDIERS_PER_IP=240   the soldiers (bots and people) of all rooms, and of the rooms one address opened: about eight full 40-against-40 rooms, and three of them for one address
//   TRUSTED_PROXIES=           comma-separated IPv4 addresses or a.b.c.d/bits of proxies whose x-forwarded-for is believed, besides this machine and Docker's gateways (compose.yaml: the file server in front)
//   ALLOWED_ORIGINS=           comma-separated page origins allowed to open /ws (empty: any)
//   DIAGNOSTICS=0              1: accept the page's diagnostics log on POST /log and serve /logs
//   LOGS_TOKEN=                if set, /logs and /logs/stream need ?token=<it> or "Authorization: Bearer <it>"
//   LOG_DIR=./logs LOG_MAX_MB=20 LOG_STDOUT=0
//   STATUS_TOKEN=              if set, the host's status page: /status?token=<it> once (it leaves a cookie), or "Authorization: Bearer <it>"
//                              on /status and /api/status. Not set, or shorter than 16 characters: neither exists. Make it long and random: openssl rand -hex 24
//   BOARD_DIR=                 where the board everybody shares is kept; not set: the title has no Board
//   JOURNEY_DIR=               where anonymous play moments are kept, a file a day (journey-YYYY-MM-DD.jsonl); not set: none are kept, and the page sends none
//   JOURNEY_MAX_MB=50          the folder's cap: past it the oldest days are deleted
//   EXTRAS_DIR=                a folder with server.mjs (and public/) that adds to the game; EXTRAS_KEY_HASH= the scrypt hash of the code that unlocks it (tools/extras-hash.mjs). Not both set: none
//   GIT_COMMIT=                the commit this build is of, for the status page, where there is no .git to read (the Docker image)
import { createGameServer, parseProxies } from './app.mjs';
import { MIN_TOKEN } from './status.mjs';
import { loadExtras } from './extras.mjs';

const env = process.env, flag = (v, d) => (v === undefined || v === '' ? d : v === '1' || v === 'true');
const extras = await loadExtras({ dir: env.EXTRAS_DIR, keyHash: env.EXTRAS_KEY_HASH, log: t => console.log(t) }); // an operator's plug-in folder, see server/extras.mjs; unset: none
const app = createGameServer({
  extras,
  multiplayer: flag(env.MULTIPLAYER, true), events: true,
  diagnostics: flag(env.DIAGNOSTICS, false),
  logDir: env.LOG_DIR || undefined, logMaxMb: +env.LOG_MAX_MB || 20, logStdout: flag(env.LOG_STDOUT, false), logsToken: env.LOGS_TOKEN || '',
  maxRooms: +env.MAX_ROOMS || 32, maxClients: +env.MAX_CLIENTS || 256, maxClientsPerIp: +env.MAX_CLIENTS_PER_IP || 24, maxRoomsPerIp: +env.MAX_ROOMS_PER_IP || 6, maxSoldiers: +env.MAX_SOLDIERS || 640, maxSoldiersPerIp: +env.MAX_SOLDIERS_PER_IP || 240,
  allowedOrigins: (env.ALLOWED_ORIGINS || '').split(',').map(s => s.trim()).filter(Boolean),
  statusToken: env.STATUS_TOKEN || '', trustedProxies: parseProxies(env.TRUSTED_PROXIES),
  inbox: env.INBOX_DIR || '', // where players' reports (F5) land; unset: the game offers no report
  reportsMax: +env.REPORTS_MAX || undefined, reportsHourMax: +env.REPORTS_HOUR_MAX || undefined, reportsDayMax: +env.REPORTS_DAY_MAX || undefined, // notes (F5): an address a ten minutes, the whole server an hour and a day
  journey: env.JOURNEY_DIR || '', journeyMaxMb: +env.JOURNEY_MAX_MB || undefined, // play moments: a folder of daily files; unset: none kept
  board: env.BOARD_DIR || '', // where the board everybody shares is kept (board.json); unset: there is no board
});
const port = +(process.argv[2] || env.PORT || 8790), host = env.HOST || '0.0.0.0';
const addr = await app.listen(port, host);
console.log(`Hold That on http://${host === '0.0.0.0' ? 'localhost' : host}:${addr.port}/`);
if (env.STATUS_TOKEN) console.log(env.STATUS_TOKEN.length >= MIN_TOKEN ? "The host's status page is on /status, for who has STATUS_TOKEN"
  : `The host's status page is OFF: STATUS_TOKEN is shorter than ${MIN_TOKEN} characters, which is short enough to guess. openssl rand -hex 24 makes a good one`);
for (const sig of ['SIGTERM', 'SIGINT']) process.on(sig, () => { app.close().then(() => process.exit(0)); setTimeout(() => process.exit(0), 2000).unref(); });
