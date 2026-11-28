#!/usr/bin/env node
// Battle Room server. Every setting is an environment variable; nothing about the host is assumed.
//
//   PORT=8790 HOST=0.0.0.0     where to listen
//   MULTIPLAYER=1              multiplayer rooms on /ws (0 turns them off)
//   MAX_ROOMS=32 MAX_CLIENTS=256
//   ALLOWED_ORIGINS=           comma-separated page origins allowed to open /ws (empty: any)
//   DIAGNOSTICS=0              1: accept the page's diagnostics log on POST /log and serve /logs
//   LOGS_TOKEN=                if set, /logs and /logs/stream need ?token=<it> or "Authorization: Bearer <it>"
//   LOG_DIR=./logs LOG_MAX_MB=20 LOG_STDOUT=0
import { createGameServer } from './app.mjs';

const env = process.env, flag = (v, d) => (v === undefined || v === '' ? d : v === '1' || v === 'true');
const app = createGameServer({
  multiplayer: flag(env.MULTIPLAYER, true), events: true,
  diagnostics: flag(env.DIAGNOSTICS, false),
  logDir: env.LOG_DIR || undefined, logMaxMb: +env.LOG_MAX_MB || 20, logStdout: flag(env.LOG_STDOUT, false), logsToken: env.LOGS_TOKEN || '',
  maxRooms: +env.MAX_ROOMS || 32, maxClients: +env.MAX_CLIENTS || 256,
  allowedOrigins: (env.ALLOWED_ORIGINS || '').split(',').map(s => s.trim()).filter(Boolean),
});
const port = +(process.argv[2] || env.PORT || 8790), host = env.HOST || '0.0.0.0';
const addr = await app.listen(port, host);
console.log(`Battle Room on http://${host === '0.0.0.0' ? 'localhost' : host}:${addr.port}/`);
for (const sig of ['SIGTERM', 'SIGINT']) process.on(sig, () => { app.close().then(() => process.exit(0)); setTimeout(() => process.exit(0), 2000).unref(); });
