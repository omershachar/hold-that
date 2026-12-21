# The ghost menu: fly into the battle behind the title

Date: 2026-12-21. Agreed with the owner in chat.

## Intent

The ghost is the most peaceful, fun part of the game: drifting through a battle that goes on without you. The owner wants that from the menu. Press O on the title and you "break the fourth wall": you leave the menu and fly as a ghost through the battle playing behind it. Aim at a soldier and press to become him. Restart plays that battle again from the start with you in it. Fly out through the room's wall and the next battle fades in. No screen in between unless you ask for one: faster, and O works anywhere. Online, in a friend's room, the dead can talk to the living: what a ghost types appears in the room's messages.

## Goals

1. **O on the title** (and in the title's menus, the end screen, and in battle once out, as today) leaves the menu and makes you a ghost in the battle behind it, where the camera already is. Esc brings the menu back with the battle still running behind it.
2. **Enter a body**: the ghost's own enter (aim + push, `ghostEnter`) works on the background battle: you play that soldier from that moment, normal HUD and end screen.
3. **A match you jumped into does not count** toward the record or unlocks (as the Bot Lab's Jump in: "nothing played there is saved as a standing"). **Restart** builds that same battle fresh, with you in it, and that one counts as any battle does.
4. **Fly out to leave**: a ghost that flies past the room's wall (beyond `FLY.out`) fades to the next background battle, a different room or mode, and stays a ghost in it.
5. **The showreel**: jumping into a reel clip turns it into a live battle from that tick; the reel stops (it plays on for real, not as recorded). Fine by the owner.
6. **Online, the dead talk**: in a room on a server, a player who is out (a ghost) or watching can type a line; it appears in everyone's messages (the log), marked as from the dead, with the name.

## Non-goals

- Entering bodies or any ghost power beyond flying in a room on a server (a person's body is never taken). Online stays fly-only, as now.
- Voice. Typed lines only.
- New menus or screens: this removes screens, it adds none beyond the line to type in.

## Anti-goals (a failure even if it works)

- The menu stops being clickable or the title slows down: the ghost on the title costs nothing until O.
- A ghost line can be used to flood or abuse a room: it is short, rate-limited, and escaped like every name.
- An old recording or replay stops replaying: the background battle becomes a world of your own only when you press O (or the reel clip is copied first), never by changing old worlds.

## Constraints

- The one rule: a command is the only way in, events the only way out. Entering is `jumpIn` (world.js), refused unless `w.own`; the title's battle is built with `own: !state.attract` today, so it has to be made a world of your own when O is pressed (or built own from the start, without changing its hash for the reel tests).
- A ghost line is a new client message (`say`), so: a `PROTOCOL` bump, a row on the wiki's API page and a line on Multiplayer. The server checks the sender is out or watching, caps the length (about 120 characters), limits the rate (about one line every 2 s per connection), and sends it as a `log` event; the page escapes it.
- Play moments (`src/net/journey.js`) note nothing new.

## Approaches

1. **Chosen: the ghost works on the title's own battle.** Reuse the ghost, `jumpIn` and Restart as they are; the new parts are O on the title, the fly-out line, and `say`. Small, and every part is already tested.
2. A separate "ghost lobby" scene. Rejected: a new place to build and keep, and not the battle he saw.
3. Watch-mode camera made free. Rejected: watching is for rooms on a server; the title's battle is local and can be entered, which is the point.

## Decided by the owner

- The battle behind the title, not a friend's room, is where O takes you; in a friend's room the ghost only flies and talks.
- A jumped-into match does not count; Restart gives a fresh one that does.
- The dead can talk in a friend's room, in the messages.

## Left to the builder

- The key to start typing a line as a ghost (Enter is the likely one; check `keys.js` for clashes) and how the line looks in the log.
- Whether the living see ghost lines in their own colour or with a mark.
- The fade and the choice of the next battle on fly-out (the title already rotates its battles).
- Phones: O has no key; a ghost button on the title's strip.
