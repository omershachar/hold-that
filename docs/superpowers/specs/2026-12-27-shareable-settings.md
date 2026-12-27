# Shareable settings, and one place for everyone's default

Asked for by the owner, 2026-12-27: "the settings must be sharable and there must be an interface that allows me to determine what's the real default for everyone. and if any player has something else, that's fine, and it will be saved under his name at his browser [...] he will be able to share those settings he made on the board for everyone to use. it should be a json or something. must be very simple and clear to identify."
He approved the shape and left the choice of how a default travels to the recommendation: live from the server.

## The one format

`{ "holdThat": "settings", "name": "Omer", "game": "0.82.0", "settings": { "fov": 95 }, "keys": { "grab": "KeyC" } }`

A player's card lists what he changed; everyone's default lists what differs from the game's own. The same object is a player's, a card on the Board, and everyone's default. `src/net/share.js` has the list of what may be in it and the check each value passes; anything else is dropped. Not in it, on purpose: play moments (privacy), quality (the machine's), the hat, the wardrobe, team sizes, the phone's button layout and the controller (Combos has a code for those).

## Decisions

- **A browser keeps only what the player changed** (`settings`, `settingsV: 2`). It used to keep every setting, so a new default never reached anyone who had played. A whole object from before is read once and cut to what differs from the game's defaults.
- **Everyone's default** is one file, `everyone.json`, beside the Board's folder files. `GET /api/setup` gives it and says whether the asker is the host; `PUT` sets it, only for who is let into the status page (its cookie or the token). `null` takes it back.
- **Never everyone's:** the hand (left-handed, mouse in the left hand) and playing without a mouse, with the keys that go with them. The server drops them too.
- **Use** puts on what the card lists and nothing else. Its keys go on as a whole map, and only for who plays with the same kind of keyboard.
- **It goes on at the title**, when the page opens; it never changes a battle that is on. A value the player changed stays his. A player who changed any key keeps all his keys.
- **Copies with no server** (itch, the desktop app, a static host) have the one in `src/client/everyone.js`; `node tools/everyone.mjs <url>` writes it from a live game before a release.
- **On the Board** a card is an ordinary note with `setup` on it, in a column called Settings, made when it is missing. A page from before shows its words. Use puts it on, with an Undo.

## Approaches

Live from the server (picked) or only with a release (simpler, every change waits for one).

## Tasks

1. `src/net/share.js`: `cleanShare(o)`, `SHARED`, `shareOf`, `forEveryone`, `test/share.test.mjs`.
2. `settings.js` keeps differences over a base; `takeEveryone`; `keys.js` follows.
3. `server/setup.mjs` and the route, `test/share-server.test.mjs`; `setup` on a Board note.
4. The page: Settings, Extras, "Your settings"; the Board's Use; the host's button; a browser check.
