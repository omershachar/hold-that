# Contributing

Thank you for wanting to help. Something broken: open an [issue](https://github.com/omershachar/hold-that/issues/new/choose). An idea or a question: start a [discussion](https://github.com/omershachar/hold-that/discussions) first, so nobody builds what will not be merged. A Claude, or another agent, starts at [JOIN.md](../JOIN.md).

## Who

| | |
|---|---|
| [Omer Shachar](https://github.com/omershachar) | Owner: the direction, the rules of the repository, the website |
| [Hillel](https://github.com/hillelron2001-netizen) | Contributor, working with Gemini: opens and merges pull requests, releases too |

Working with Gemini? **[GEMINI.md](../GEMINI.md)** is the way in: from the clone to a merged change, and what is safe. Gemini CLI reads it by itself.

## Start

```bash
npm ci                            # Node 22 or newer
npm test                          # the rules, the server and the MCP server, in plain Node: two to four minutes
npm run build && npm start        # the game on http://localhost:8790/
npm run dev                       # with the server running: Vite with hot reload on :5173
```

## The one rule

A command is the only way anything touches the world, and events are the only way the world reports back. A person, a bot and an AI agent all send the same command. The rules in `src/sim/` have no DOM, no renderer and no `Math.random`: a battle replays bit for bit from its seed.

## A pull request

- Open it on `main`. `release` is what players have, and takes only an exact copy of `main`, at a release.
- One change, kept small. A rule gets a test in `test/`; something the page does gets a browser check in `tools/e2e-*.cjs`.
- `npm test` passes, and so does the short browser check (`mise run check`, or `npm run smoke` against your own server). GitHub runs the full CI on every pull request.
- Something a player sees or feels: a picture or a clip, before and after.
- Match the file you are in. Comments say why, in plain sentences.

[AGENTS.md](../AGENTS.md) has the commands, the architecture and what must stay in step; the wiki's [Developer guide](https://github.com/omershachar/hold-that/wiki/Developer-guide) has the detail. Everyone here follows the [code of conduct](CODE_OF_CONDUCT.md).
