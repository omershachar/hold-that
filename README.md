# Battle Room

Team battles in a floating room with no gravity. Push off walls and stars, freeze the enemy with your gun, or put four helmets on the corners of their gate and send a fifth through.

In the game its name is **Stillfall**; the repository and the installers keep Battle Room.

It plays single player (fully offline), online multiplayer in a browser, a phone or the desktop app, and through an MCP server so AI agents can play too.

[![Thirty seconds of Battle Room: a shot freezes what it hits, a rope reels you to a star, a raised blade sends a shot back](docs/media/preview.webp)](docs/media/advert.mp4)

**[Watch the 34-second video](docs/media/advert.mp4)** · silent, filmed in the game itself; some shots are staged between bots.

| | |
|---|---|
| **No gravity, real mass** | Every push, grab, cut and collision trades momentum. Speed is earned kick by kick |
| **Hands that work** | Grip the steel, swing round a star, hold a frozen body as a shield |
| **Rope, blade, guard** | Reel in on a rope, whip out of it into a cut, raise the blade in time and a shot goes back |
| **Forty against forty** | Or one against one. Bots fill every empty seat, online or off |
| **Nothing to install** | It runs in a browser, on a phone, as a desktop app, and offline after one visit |

## The rooms

| Room | What it is |
|---|---|
| **The Sphere** | A glass ball in a geodesic lattice, hung with neon octahedra, with round gates in lit hubs |
| **The Deep** | Nearly twice its size, walled and thick with cover |
| **The steel cube** | 120 m a side |
| **The Hull** | The top of a ship out in the dark, with a machine gun on the bridge |

## The battles

Play on the title starts a drill at once; the first time, a one-minute first flight comes before it. Every arena mode works in multiplayer with a free choice of side. For any battle you choose the room, each team's size, and the arms: gun and blade, guns only, blades only, Sniper (a bolt-action rifle and a blade) or Grenadier (gun, blade and two freeze grenades).

| Battle | What it is |
|---|---|
| **Campaign** | Three drills against forty-strong armies |
| **Duel** | One against one, first to five |
| **Team Deathmatch** | Six against six, first to thirty |
| **Capture the Flag** | Flags drift when dropped and can be thrown to a teammate |
| **Dead Orbit** | Survive ten waves of the Drift crawling out of the wall vents, or join the Drift and hunt the survivors |

## How it plays

Every soldier has working arms: they grip the steel, crawl hand over hand, swing and throw. Bodies have mass, so collisions, cuts, throws and pushes all trade momentum.

| | |
|---|---|
| **Pushing** | One rule covers every push: you leave along your look, the legs pay for the turn first, and what they add fades as you go faster. Speed is built by chains of kicks at good angles and lost at bad ones, and the preview always shows exactly what a push will do. Kick through a landing, or off a body in flight |
| **Grabbing** | A grab closes your hand on one point. Slowly it just stops you; faster you swing round that point; hold on too long and you slam. Swing round a star, hold a frozen body as a shield, clinch a live enemy, or lock your toon into one flying block |
| **Trim jets** | Correct a flight in the air: a few m/s, refilled by touching anything. Settings turns them off for pure ballistics |
| **Ropes** | Look at something and hold a rope key, one rope a hand, both if you like. The rope goes to your crosshair and reels you in, faster as it shortens. Ropes can be turned off for a battle, and the crosshair's hint and the ring where a rope would catch in Settings |
| **The whip** | Let go of a fast rope with a blade on you and your next cut goes through anything. Everyone can see and hear it coming |
| **The ice blade** | Each suit carries one on its back. Drawing it puts the gun away, and a cut freezes the part it lands on. A swing cuts any rope it passes, and a stray blade catches on a rope and swings with it. Anyone with no blade can pick up a thrown one or take one off a frozen body |
| **The guard** | Held up, the blade stops shots, cuts and throws from the front. Raise it just as a shot arrives and the shot goes back where you look; just as a cut arrives, and the cutter is staggered. Two cuts that meet shove both duellists apart |
| **A thrown blade** | It stays in the suit it bites: in the legs it keeps them frozen until that suit is out, and whoever touches the frozen body takes it |
| **Free hands** | Put your weapon on its clip and you have both hands. They stop a throw you are facing, and keep the blade if you have none |
| **Frozen suits** | They tumble with the spin they were given, and you can grab one to carry as a shield |

## Controls

Every key can be rebound in Settings, and the help screen (H) always shows the current ones.

| Action | Keyboard and mouse |
|---|---|
| Look · fire | Mouse · left click |
| Push off where you look (hold to charge); in the air, kick | Space |
| Crawl along a surface; trim in the air | W A S D |
| Grab: hold on, catch, swing, grip a body | Shift |
| Tuck your knees | C |
| Rope, left hand · right hand (hold) | Q · E |
| Blade: draw it and cut; with the blade out, hold to guard | Right click |
| Swap gun and blade · throw the blade | V · T |
| Blade style: fast, medium, strong (only with the real swing on) | N |
| Hands: weapon on its clip, both hands free | Y |
| Set down: the enemy gate is under your feet · roll the view (only with "Roll and Set down keys" on in Settings) | R · [ ] |
| Pick a squad · order it: follow, hold, gate, spread, lock | 1 to 6 · Z X G B L |
| Frozen: jump into a squadmate | Space |
| Help · pause · sound · tactical map | H · Esc · M · Tab |

A gamepad works everywhere, menus included. Phones get touch controls; turn the phone sideways.

**The real swing** is an experiment, off unless you turn on "Experimental: real swing" in Settings: the blade sweeps and takes a moment to land. In a multiplayer room the setting of whoever made the room decides for everyone, and the lobby then shows "Real swing: on". With it on, the Blade style action steps through fast, medium and strong: N on a keyboard, LT + B on a gamepad, the Style button on a phone (there while the blade is in your hand). With the blade in hand, the blade line on the battle screen shows your style.

## Get the desktop app

Nothing else needs to be installed. From [Releases](../../releases), download:

| System | File | Then |
|---|---|---|
| Windows | `BattleRoom-<version>-win-x64.exe` | Run it. If Windows warns that the app is unrecognised: **More info → Run anyway**. It adds Battle Room to the desktop and the Start menu |
| macOS | `BattleRoom-<version>-mac-<arch>.dmg` | Open it and drag Battle Room to Applications. The first time: right-click the app → **Open** |
| Linux | `BattleRoom-<version>-linux-x86_64.AppImage` or `-amd64.deb` | `chmod +x` the AppImage and run it, or `sudo apt install ./<file>.deb` |

## Host a game

A server gives single player in the browser, and multiplayer for everyone who can reach it. From a clone of this repository, with [mise](https://mise.jdx.dev) and Docker installed:

```bash
npm ci               # once
mise run up          # start it, or update it. It stays up, reboots included
mise run status      # is it up, who is on it, and the addresses to give people
mise run share on    # a public link for someone outside your network; share off closes it
mise run console     # the host's view: status, the log and the load, in tmux
mise run down        # stop it
```

The game is at `http://localhost:8790/`. Other players on your network join at the address `mise run status` prints, phones included, and the desktop app joins by that address on its Multiplayer screen.

[Hosting a game](docs/HOSTING.md) says who can reach which address, what it costs in network, what the settings are, and how to run it on Windows.

## For AI agents

To let an agent play, from a clone after `npm ci`:

```bash
claude mcp add battleroom -- node /path/to/battleroom/mcp/server.mjs
```

[Agents and MCP](docs/MCP.md) explains the tools. An agent working on the code reads [AGENTS.md](AGENTS.md).

## For contributors

[AGENTS.md](AGENTS.md) has the commands, the architecture and the rules; [CONTRIBUTING.md](CONTRIBUTING.md) has the detail. Reference: [the API](docs/API.md) · [multiplayer](docs/MULTIPLAYER.md).

MIT licensed.
