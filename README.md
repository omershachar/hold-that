# Battle Room

Zero-gravity team battles in a 120 m steel cube. Push off walls and stars, freeze the enemy with your flash gun, or put four helmets on the corners of their gate and send a fifth through. Single player, online multiplayer, and an MCP server so AI agents can play too.

## Run

**Desktop:** download the installer for your system from [Releases](../../releases) (Windows `.exe`, macOS `.dmg`, Linux `.AppImage` / `.deb`).

**Server** (single player and multiplayer for everyone who can reach it):

```bash
docker compose up -d --build
```

Then open `http://localhost:8790/`. Set `PORT` to use another port.

**Agents** (MCP, from a clone of this repository after `npm ci`):

```bash
claude mcp add battleroom -- node /path/to/battleroom/mcp/server.mjs
```

---

[Contributing and development](CONTRIBUTING.md) · [Multiplayer](docs/MULTIPLAYER.md) · [Agents and MCP](docs/MCP.md) · MIT licensed
