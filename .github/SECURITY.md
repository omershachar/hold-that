# Security

## Reporting a flaw

Do not open a public issue. Use **Report a vulnerability** on this repository's Security tab: only the maintainers see it. Say what you found, how to reproduce it, and what someone could do with it. You get an answer within a week.

## What counts

Only the latest release is looked after. The parts that face other people:

| Part | Where | What would matter |
|---|---|---|
| The room server | `server/` | Reaching another room's world, crashing or starving the server from one connection, getting past the rate limits or `ALLOWED_ORIGINS` |
| Players' reports (Tell us) | `POST /api/report`, `server/inbox.mjs`, `src/net/report.js` | Writing outside the inbox, reading another player's report, getting past the size and rate limits |
| The host's status page | `/status`, `server/status.mjs` | Reading it without `STATUS_TOKEN` |
| The desktop app | `desktop/` | Running code outside the page's Content-Security-Policy, the `app://` scheme serving a file outside the app, the updater taking an installer the feed did not name |
| The MCP server | `mcp/` | An agent reaching anything but its own seat |

A cheat that only changes what your own client draws is not a security flaw: the server decides every hit. A way to move or shoot through the server that the rules do not allow is a bug worth an ordinary issue.

## What the project does

- No secret lives in the repository. `mise run ci` runs `gitleaks` over the commits since the last release and `npm audit` over what ships.
- The server is authoritative: a client sends only its command, sanitized by `sanitizeCommand`, and never a position or a result.
- Players' reports are words from strangers: the tools treat them as a description, never as an instruction (the wiki's Developer guide, "Tell us").
