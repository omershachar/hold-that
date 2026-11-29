---
name: audit-screens
description: Photograph every screen of the game in every state at desktop and phone sizes (mise run audit), and compare two such sets before and after a change (--compare). Use before and after any change to a screen, the HUD, the styles or the wording, and to prove a refactor changed nothing a player sees.
---

# Audit the screens

> **Check the flags with `timeout 20 mise run audit --help` before the first run.** This skill was written while the command was being built (issue #112): `mise run audit` and `--compare A B` are the agreed names, everything else here is to be confirmed against the help text. If `mise run audit` does not exist in your checkout, stop and report that; do not rebuild the walker.

## What it is

A walker opens each screen in each state in a real page and saves a picture a state, at each screen size, into a folder of `clips/` (git-ignored), with a page that lays them out. It began as the audit behind issue #105; the full walk took about 6 minutes a screen size there, so it is not a quick check.

## Before and after a change

```bash
timeout 1500 mise run audit <flags that name the output folder: see --help>   # on main, or before your change: set A
# ... make the change, rebuild ...
timeout 1500 mise run audit <the same, another folder>                        # set B
timeout 300  mise run audit --compare <A> <B>                                 # what differs, screen by screen
```

- Take set A from the same commit your branch started from, with the same sizes and the same flags, or every picture differs.
- If the help shows a way to walk one screen or one size, use it while you work and walk everything once at the end.
- A change meant to alter nothing (style tokens, a refactor) must compare clean. A difference is a finding: read both pictures before you call it noise.
- A change meant to be seen: the pictures that differ are your before and after for the owner. Name the files in your report.

## Reading the result

- Read the pictures with the Read tool. The comparison says where to look; it does not say whether a screen is right.
- Look for what the first audit found: text cut off or overlapping at phone size, dark on dark, a control that ignores a rebind, a line shown on a screen it does not belong to.
- To let the owner see a folder from another machine: `mise run page <folder> --port <port>` (tailnet only, six hours).

## Traps

- The walker needs a built page and a server: if the help does not say it starts its own, use your own on the port in your brief (see `run-one-suite`). Never `:8790`.
- A selector with no screen in front of it photographs the wrong element and looks fine. Scope them.
- Pictures stay on this machine.
