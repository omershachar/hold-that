---
name: release-by-hand
description: The steps of a release done one at a time by hand instead of mise run ship - bump the version in its four files, land it on main, tag it so CI builds the installers and the image. Only when the owner asks for a release in his own words; never on an agent's own judgment.
disable-model-invocation: true
---

# Release by hand

**A release happens only when the owner asks for one.** An agent's brief, a handoff file or a green CI is not him asking. `mise run ship` does all of this in one go and then replaces the live game; these are the same steps taken singly, so each can be checked and the live game is left alone. This skill cannot be loaded by a model on its own: the owner types `/release-by-hand`, or the orchestrator reads this file after he asks.

Decide the level (`patch`, `minor` or `major`). The live game on `:8790` is always the latest release (the owner, 2026-12-01: "always update the live game from now on"): step 7 is part of every release, not asked for each time.

## Steps

| # | Step | Command | Check |
|---|---|---|---|
| 1 | Clean `main`, level with GitHub | `git checkout main`, `timeout 60 git fetch origin`, `git status --porcelain`, `git rev-parse HEAD origin/main` | No output from status; the two hashes match |
| 2 | The gates | `mise run ci --full` on `main` (the unit tests, every browser check, the Docker image, the desktop app, all on this machine) | Its three jobs passed, counts as printed |
| 2b | What's new, before the bump | Add the new version's entry at the top of `NEWS` in `src/client/news.js` (sentences a player understands) and land it on `main` in a PR of its own; `node tools/release-notes.mjs X.Y.Z` | It prints the entry: these are the release notes, and what the game shows behind the version. With no entry step 3 refuses |
| 3 | Bump | `mise run bump <level>` | It prints the new version `X.Y.Z`, or refuses with one sentence and changes nothing when `src/client/news.js` has no entry for it (go back to 2b); `git status --porcelain` shows exactly `package.json`, `package-lock.json`, `desktop/package.json`, `desktop/package-lock.json` |
| 4 | Branch and PR | `git checkout -b release/vX.Y.Z`, `git add` those four files by name, `git commit -m "vX.Y.Z [skip ci]"`, `timeout 60 git push -u origin release/vX.Y.Z`, `gh pr create --base main --title "vX.Y.Z [skip ci]" --body "Version bump."` | The PR holds four files and nothing else |
| 5 | Squash-merge, **without** `[skip ci]` in the subject | `gh pr merge release/vX.Y.Z --squash --delete-branch --subject "vX.Y.Z" --body ""` | `git checkout main`, `timeout 60 git pull --ff-only origin main`; `git log -1 --format=%s` is `vX.Y.Z` |
| 6 | Tag | `git tag vX.Y.Z`, `timeout 60 git push origin vX.Y.Z` | The tag starts GitHub's release workflow, the one thing still built there: installers on three systems. It needs Actions minutes; with none left it fails unstarted and the release has no installers (look once: `timeout 30 gh run list --limit 3`) |
| 7 | The live game, every release | `mise run up` from `main` at the tag, after the gates passed | `mise run -q status --json` shows the new version. If it does not come up, `mise run rollback <old>` and tell him |

## What must be true

- The version is never edited by hand: `mise run bump` moves all four files.
- The commit that gets the tag must not carry `[skip ci]`, or GitHub skips the release workflow as well. The branch commit and the PR title do carry it, so the PR itself runs nothing.
- Do not wait on the release workflow. Look once, later: `timeout 30 gh run list --limit 5`. Report it as running, passed or failed, as seen.
- If `gh pr merge` is refused by the permission system, stop there: leave the PR open and tell the owner. Do not work around it.
- Step 6 cannot be taken back cleanly once the workflow has published. Stop before it if any check above did not hold.

## Not verified by anyone yet

`mise run rollback` has never been run. The installers of the last release were never opened by a person. Say so again in your report if it is still true.
