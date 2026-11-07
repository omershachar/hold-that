# Battle Room

Zero-gravity team battles, in **the Sphere** (a glass ball in a geodesic lattice, hung with neon octahedra, with round gates in lit hubs), **the Deep**, nearly twice its size, walled and thick with cover, or a 120 m steel cube. Push off walls and stars, freeze the enemy with your flash gun, or put four helmets on the corners of their gate and send a fifth through. Single player (fully offline), online multiplayer, and an MCP server so AI agents can play too.

**Modes.** Three campaign drills against forty-strong armies, plus the arena: **Duel** (one against one, first to five), **Team Deathmatch** (six against six, first to thirty), **Capture the Flag** (flags drift when dropped and can be thrown to a teammate) and **Dead Orbit** (survive ten waves of the Drift crawling out of the wall vents, or join the Drift and hunt the survivors). Bots fill every empty seat; every arena mode works in multiplayer with a free choice of side.

**Hands and physics.** Every soldier has working arms: they grip the steel, crawl hand over hand, swing and throw. Each suit carries an **ice blade** on its back: drawing it puts the gun away, a cut freezes the part it lands on, and anyone with no blade can pick up a thrown one or take one off a frozen body. Choose gun and blade, guns only or blades only, the room, and each team's size for any battle. Contact keeps momentum, and one rule covers every push: you leave along your look, the legs pay for the turn first, and what they add fades as you go faster, so speed is built by chains of kicks at good angles and lost at bad ones, and the preview always shows exactly what a push will do. A grab closes your hand on one point: slowly it just stops you, faster you swing round that point, and hold on too long and you slam. Stow your weapon for both hands. Kick through a landing, swing round a star, kick off a body in flight, hold a frozen body as a shield or clinch a live enemy, lock your toon into one flying block. Bodies have mass, so collisions, cuts, throws and pushes all trade momentum. Suit trim jets correct a flight in the air (WASD, a few m/s, refilled by touching anything; Settings turns them off for pure ballistics). Look at something and hold Q or E, one rope a hand, both if you like (Ropes can be turned off for a battle, and the crosshair's hint in Settings): a **rope** goes to your crosshair and reels you in, faster as it shortens; let go of a fast one with a blade on you and the **whip** is on: your next cut goes through anything, and everyone can see and hear it coming. A blade's swing cuts any rope it passes, and a stray blade catches on one and swings with it. Frozen suits tumble with the spin they were given, and you can grab a frozen body to carry as a shield.

## Play

**Desktop.** Nothing else needs to be installed. From [Releases](../../releases), download:

| System | File | Then |
|---|---|---|
| Windows | `BattleRoom-<version>-win-x64.exe` | Run it. If Windows warns that the app is unrecognised: **More info → Run anyway**. It adds Battle Room to the desktop and the Start menu |
| macOS | `BattleRoom-<version>-mac-<arch>.dmg` | Open it and drag Battle Room to Applications. The first time: right-click the app → **Open** |
| Linux | `BattleRoom-<version>-linux-x86_64.AppImage` or `-amd64.deb` | `chmod +x` the AppImage and run it, or `sudo apt install ./<file>.deb` |

**Server** (single player in the browser, and multiplayer for everyone who can reach it). From a clone of this repository, with Docker or Node.js 22+:

```bash
scripts/run.sh                                                  # Linux, macOS, WSL
powershell -ExecutionPolicy Bypass -File scripts\run.ps1         # Windows
```

It builds, starts the game at `http://localhost:8790/` and opens the browser. Other players on your network join at `http://<your address>:8790/`, phones included (touch controls; turn the phone sideways). Over https or on localhost the screen stays on during a battle; browsers don't offer that to plain http pages, so there the phone sleeps on its own timer. Set `PORT` to use another port. `scripts/run.sh --stop` (or `run.ps1 -Stop`) stops the Docker version.

**On Windows, if `run.ps1` does not work** (no Node.js or Docker Desktop on the Windows side, or a script policy that blocks it), run the Linux script from WSL instead. The game opens in your Windows browser all the same:

```bash
./scripts/run.sh      # inside WSL, from a clone in the Linux home (not under /mnt/c, which is slow)
```

From WSL, `localhost` on the same PC always works. Phones and other machines can reach it only with WSL's mirrored networking (`networkingMode=mirrored` under `[wsl2]` in `%UserProfile%\.wslconfig`, then `wsl --shutdown`) and the port allowed through the Windows firewall.

**Agents** (MCP, from a clone of this repository after `npm ci`):

```bash
claude mcp add battleroom -- node /path/to/battleroom/mcp/server.mjs
```

---

[Contributing and development](CONTRIBUTING.md) · [Multiplayer](docs/MULTIPLAYER.md) · [Agents and MCP](docs/MCP.md) · MIT licensed
