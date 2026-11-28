# Hosting a game

One way to run Battle Room on a machine of yours so other people can play on it. It needs [mise](https://mise.jdx.dev) and [Docker](https://docs.docker.com/engine/install/), from a clone of this repository.

```bash
npm ci            # once
mise run up       # start it, or update it to what is checked out
```

`up` builds the game, runs every unit test, starts the server in the background and prints where it is. It stays up when you log out and comes back after a reboot, until `mise run down`.

## The five commands

| Command | What it does |
|---|---|
| `mise run up` | Start the game, or replace the running one with what is checked out. Safe to run twice |
| `mise run status` | Is it up, which version, how many are connected, and the addresses to give people |
| `mise run logs` | What the server has printed. `-f` keeps following, `-n 500` shows more |
| `mise run down` | Stop it. Everyone in a battle is dropped |
| `mise run rollback` | Put the previous version back, when an update went wrong |

To update: `git pull && mise run up`. People in a battle are dropped for the few seconds the swap takes, and the page reconnects on its own.

## Who can reach it

`mise run status` lists the addresses that exist on your machine. Which one to give depends on where the other person is:

| The other person is | Give them | What it takes |
|---|---|---|
| On the same machine | `http://localhost:8790/` | Nothing |
| On your [Tailscale](https://tailscale.com) network | `http://<machine>.<tailnet>.ts.net:8790/` | Both machines on the tailnet, and its access rules letting them reach yours |
| On the same Wi-Fi or LAN | `http://<this machine's address>:8790/` | Your firewall letting port 8790 in |
| Anywhere else | Nothing yet | See below |

They open the address in a browser, or type it on the Multiplayer screen of the desktop app. One of you makes a room and reads out its four-letter code.

**Someone outside your network.** This project does not open a machine to the internet for you. That takes a tunnel (Tailscale Funnel, Cloudflare Tunnel) or a forwarded port on your router, and it is your decision: anyone who has the address can then connect. The simplest thing that needs none of that is to invite the person to your tailnet, or to share the machine with them from the Tailscale admin console.

A page served over plain `http` cannot keep a phone's screen awake during a battle; over `https` or on `localhost` it can.

## Settings

Put them in a file named `.env` next to `compose.yaml` (git ignores it), then `mise run up`. The tasks and the server read the same file.

| Setting | Default | Meaning |
|---|---|---|
| `PORT` | `8790` | Where the game is served |
| `MULTIPLAYER` | `1` | `0` serves single player only |
| `MAX_ROOMS`, `MAX_CLIENTS` | `32`, `256` | Caps for the whole server |
| `ALLOWED_ORIGINS` | empty: any | Comma-separated page origins that may connect |
| `DIAGNOSTICS`, `LOGS_TOKEN` | `0`, empty | The page's own diagnostics log; see `server/serve.mjs` |

## For a script or an AI agent

Every command above runs without a prompt and can be run again safely. `mise run -q status --json` prints one object and nothing else:

```json
{
  "running": true,
  "version": "0.11.4",
  "protocol": 8,
  "multiplayer": true,
  "rooms": 1,
  "clients": 2,
  "port": 8790,
  "container": { "state": "running", "health": "healthy", "since": "Up 3 minutes" },
  "addresses": [
    { "who": "this machine", "url": "http://localhost:8790/" },
    { "who": "anyone on your tailnet", "url": "http://host.example.ts.net:8790/" }
  ]
}
```

`running` is what the server itself answered on `GET /api/info`, so it is true however the server was started. `container` is null when Docker is not what runs it. `up` exits 0 only once the new version answers; `node tools/host.mjs --require` exits 1 when the game is down.

## Without Docker

`npm run build && npm start` runs the same server in the foreground, for trying a change. Nothing restarts it and `logs`, `down` and `rollback` do not apply; `status` still works.
