---
name: release-by-hand
description: The steps of a release done one at a time by hand instead of mise run ship - bump the version in its four files, land it on main, tag it, then build and publish the installers here. Only when the owner asks for a release in his own words; never on an agent's own judgment.
disable-model-invocation: true
---

# Release by hand

**A release happens only when the owner asks for one.** An agent's brief, a handoff file or a green CI is not him asking. `mise run ship` does all of this in one go and then replaces the live game; these are the same steps taken singly, so each can be checked and the live game is left alone. This skill cannot be loaded by a model on its own: the owner types `/release-by-hand`, or the orchestrator reads this file after he asks.

Decide the level (`patch`, `minor` or `major`). The live game on `:8790` is always the latest release (the owner, 2026-12-01: "always update the live game from now on"): step 7 is part of every release, not asked for each time.

## Steps

| # | Step | Command | Check |
|---|---|---|---|
| 1 | Clean `main`, level with GitHub | `git checkout main`, `timeout 60 git fetch origin`, `git status --porcelain`, `git rev-parse HEAD origin/main` | No output from status; the two hashes match |
| 2 | The gates | `mise run ci` on `main`: the release minimum, about four minutes (security, the unit tests and the short browser check, the Docker image, the desktop app). The browser suites a change touches ran on its pull request (`tools/e2e-affected.mjs`); every suite again (`--full`, 15 minutes) only when the owner asks (2026-12-15: "a minimum standard which should be capped at five minutes") | Its four jobs passed, counts as printed |
| 2b | What's new, before the bump | Add the new version's entry at the top of `NEWS` in `src/client/news.js` (sentences a player understands) and land it on `main` in a PR of its own; `node tools/release-notes.mjs X.Y.Z` | It prints the entry: these are the release notes, and what the game shows behind the version. With no entry step 3 refuses |
| 3 | Bump | `mise run bump <level>` | It prints the new version `X.Y.Z`, or refuses with one sentence and changes nothing when `src/client/news.js` has no entry for it (go back to 2b); `git status --porcelain` shows exactly `package.json`, `package-lock.json`, `desktop/package.json`, `desktop/package-lock.json` |
| 4 | Branch and PR | `git checkout -b release/vX.Y.Z`, `git add` those four files by name, `git commit -m "vX.Y.Z"`, `timeout 60 git push -u origin release/vX.Y.Z`, `gh pr create --base main --title "vX.Y.Z" --body "Version bump."` | The PR holds four files and nothing else, and its checks run on GitHub (about six minutes): `gh pr checks release/vX.Y.Z` |
| 5 | Squash-merge, **without** `[skip ci]` in the subject | `gh pr merge release/vX.Y.Z --squash --delete-branch --subject "vX.Y.Z" --body ""` | `git checkout main`, `timeout 60 git pull --ff-only origin main`; `git log -1 --format=%s` is `vX.Y.Z` |
| 6 | Tag | `git tag vX.Y.Z`, `timeout 60 git push origin vX.Y.Z` | `git ls-remote --tags origin vX.Y.Z` shows it. Nothing starts on GitHub |
| 7 | The live game, every release | `mise run up` from `main` at the tag, after the gates passed | `mise run -q status --json` shows the new version. If it does not come up, `mise run rollback <old>` and tell him |
| 8 | The installers, on the tag | `mise run installers --publish` | Its three checks say ok, and `gh release view vX.Y.Z` has the Windows installer |

## What must be true

- The version is never edited by hand: `mise run bump` moves all four files.
- The commit that gets the tag must not carry `[skip ci]`, or GitHub would skip the release workflow when it is started by hand. Nor may the branch commit: `main` takes only a pull request whose checks passed, and with the skip they never come.
- If `gh pr merge` is refused by the permission system, stop there: leave the PR open and tell the owner. Do not work around it.
- Step 6 cannot be taken back cleanly once the release is published. Stop before it if any check above did not hold.

## Not verified by anyone yet

`mise run rollback` was tried on a copy (2026-12-14), never on the live game. The Windows installer was tried under Wine, never opened by a person on Windows. Say so again in your report if it is still true.
