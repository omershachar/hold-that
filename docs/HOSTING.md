# Hosting a game

Running Hold That on a machine of yours so other people can play on it. It needs [mise](https://mise.jdx.dev) and [Docker](https://docs.docker.com/engine/install/), from a clone of this repository. `npm ci` once, then the commands below.

## The commands

Every one runs without a prompt and can be run again safely.

| Command | What it does |
|---|---|
| `mise run up` | Builds the game, runs every unit test, starts the server in the background and prints where it is, or replaces the running one with what is checked out. It stays up when you log out and comes back after a reboot. It exits 0 only once the new version answers |
| `mise run status` | Is it up, which version, how many are connected, the addresses to give people, and the link to your status page (the link is its key: it is printed whole only in a terminal, never with `--json`) |
| `mise run eyes` | Everything on one screen: this checkout, the live game and whether it is behind it, GitHub (pull requests, workflow runs, the latest release, open issues), sizes. It only reads; `--json` for a script |
| `mise run logs` | What the server has printed: one line when someone joins, a battle starts or ends, someone drops. `-f` keeps following, `-n 500` shows more. Times are UTC |
| `mise run console` | The host's view in tmux: status across the top, the log and the containers' load under it. Run it again to come back; `Ctrl-b d` leaves it running. Run with no terminal, it starts the tmux session and says how to attach |
| `mise run share on` / `off` | Open or close a public link for someone outside your network (below). `share on` prints the link on its first line |
| `mise run stats` | Measure what a game costs to host (below) |
| `mise run down` | Stop it, and close the public link. Everyone in a battle is dropped |
| `mise run rollback` | Put the previous version back, when an update went wrong |

To update: `git pull && mise run up`. People in a battle are dropped for the few seconds the swap takes, and the page reconnects on its own.

## Who can reach it

`mise run status` lists the addresses that exist on your machine.

| The other person is | Give them | What it takes |
|---|---|---|
| On the same machine | `http://localhost:8790/` | Nothing |
| On your [Tailscale](https://tailscale.com) network | `http://<machine>.<tailnet>.ts.net:8790/` | Both machines on the tailnet, and its access rules letting them reach yours |
| On the same Wi-Fi or LAN | `http://<this machine's address>:8790/` | Your firewall letting port 8790 in |
| Anywhere else | The link `mise run share on` prints | Nothing on their side |

They open the address in a browser, or type it on the Multiplayer screen of the desktop app. One of you makes a room and reads out its four-letter code.

A page served over plain `http` cannot keep a phone's screen awake during a battle, so there the phone sleeps on its own timer; over `https` or on `localhost` it can.

**Someone outside your network.** `mise run share on` starts a [Cloudflare quick tunnel](https://try.cloudflare.com/) beside the game and prints an `https://<four-words>.trycloudflare.com/` address. It is free and needs no account, no open port and no change to a firewall: the tunnel dials out.

- Anyone who has the link can play on your machine until `mise run share off` or `mise run down`. There are no accounts; a private room is private by its code only.
- The address is new every time, and the tunnel is not restarted after a reboot, so a link never comes back on its own.
- Cloudflare offers quick tunnels for testing, with no promise of uptime. For friends on a game night it is right; for a server that is always public, use a named tunnel on a domain of your own.
- Play goes host → Cloudflare → player, so it adds a little delay next to a direct address. People who can use a tailnet or LAN address should.

**On Windows**, run it inside WSL, from a clone in the Linux home. `localhost` on the same PC always works; phones and other machines reach it only with WSL's mirrored networking (`networkingMode=mirrored` under `[wsl2]` in `%UserProfile%\.wslconfig`, then `wsl --shutdown`) and the port allowed through the Windows firewall.

## What it costs

No money: the game, Docker, a tailnet and the quick tunnel are all free. What it uses is network and a little of one CPU core. `mise run stats` measures it on your machine, on a server of its own, in about a minute; these are from one run (two players a battle who move and shoot the whole time; one player's share shown):

| Battle | Soldiers | Down, kbit/s | Up, kbit/s | MB an hour, one player | Server CPU, one core |
|---|---|---|---|---|---|
| Duel | 2 | 11 | 19 | 14 | 11% |
| Dead Orbit | 52 | 20 | 19 | 18 | 12% |
| Capture the Flag | 12 | 34 | 19 | 24 | 13% |
| Team Deathmatch | 12 | 40 | 19 | 27 | 13% |
| Co-op drill | 80 | 104 | 19 | 55 | 15% |
| Versus | 80 | 158 | 19 | 80 | 17% |

- The host carries every player's share: three people in a Team Deathmatch are about 80 MB an hour through the host's connection.
- A first visit downloads the page, 1.9 MB (about 1.1 MB wherever it is compressed on the way). After that the browser keeps it.
- The server holds about 25 MB of memory idle and about 120 MB after many battles. An open tunnel with nobody on it moves about 1 MB an hour.
- Cheapest on the network: a Duel, then Dead Orbit. Most expensive: the two 80-soldier battles, which cost four to seven times a Team Deathmatch.
- The numbers leave out TCP/IP and TLS headers; add about a tenth.

## Settings

Put them in a file named `.env` next to `compose.yaml` (git ignores it), then `mise run up`. The tasks and the server read the same file.

| Setting | Default | Meaning |
|---|---|---|
| `PORT` | `8790` | Where the game is served |
| `PORT2` | `5174` | A second port for the same game; set it to another free port if 5174 is taken |
| `MULTIPLAYER` | `1` | `0` serves single player only |
| `MAX_ROOMS`, `MAX_CLIENTS` | `32`, `256` | Caps for the whole server |
| `ALLOWED_ORIGINS` | empty: any | Comma-separated page origins that may connect |
| `STATUS_TOKEN` | made by `mise run up` | The key of the host's status page on `/status`. `mise run up` makes it once, keeps it in `.env` (mode 600) and never prints it; `mise run status` in a terminal prints the link with it. Your own must be at least 16 characters, or the page stays off. A line `STATUS_TOKEN=` with nothing after it keeps the page off |
| `INBOX`, `INBOX_DIR` | `./inbox`, on | Where players' reports land (Tell us): their words, a picture, and a name, a contact and a voice note if they gave them. Read them with `mise run inbox`. `INBOX` names another folder; `INBOX_DIR=` turns reports off. Through `mise run share` every player arrives from one address, so the five reports in ten minutes are for all of them together |
| `DIAGNOSTICS`, `LOGS_TOKEN` | `0`, empty | The page's own diagnostics log; see "Server settings" in [CONTRIBUTING.md](../CONTRIBUTING.md) |

**Players' reports are on by default, and they are other people's data.** A report can hold a player's voice, a name and a contact. When you host for people outside your own home, tell them their reports come to you, keep the inbox folder to yourself, and close reports when you are done with them (`mise run inbox status <id> merged`, or `declined`, deletes the voice). If you do not want to hold any of it, put `INBOX_DIR=` in `.env`: the game then offers no report.

## For a script or an AI agent

`mise run -q status --json` prints one object and nothing else:

```json
{
  "running": true, "version": "0.11.4", "protocol": 10, "multiplayer": true, "rooms": 1, "clients": 2, "port": 8790,
  "container": { "state": "running", "health": "healthy", "since": "Up 3 minutes" },
  "addresses": [
    { "who": "this machine", "url": "http://localhost:8790/" },
    { "who": "anyone on your tailnet", "url": "http://host.example.ts.net:8790/" }
  ],
  "share": { "on": false, "url": null }
}
```

| | |
|---|---|
| `running` | What the server itself answered on `GET /api/info`, so it is true however the server was started |
| `container` | Null when Docker is not what runs it |
| `mise run -q stats --json` | The cost table above as numbers |
| `node tools/host.mjs --require` | Exits 1 when the game is down |

## Without Docker

`npm run build && npm start` runs the same server in the foreground, for trying a change. Nothing restarts it and `logs`, `down` and `rollback` do not apply; `status` still works.
