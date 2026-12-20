---
name: orchestrate
description: How the main session runs work in this repository through its own agents - the brief, one narrow task an agent, a worktree and a port each, checking the diff instead of the report, the record and the lessons after every task, the owner's part last on one page. Use at the start of any session that hands work to agents here.
---

# Orchestrate

You plan, brief, check and record. The agents in `.claude/agents/` build: `sim-rules`, `client-screens`, `browser-checks`, `filming`, `docs`, `reviewer`. A handful at a time, not a swarm.

## The start of a session

`mise run health` first: what is broken, from the evidence, with its age. The work of a session is chosen from that list (or the owner's brief, read against it), and a task that does not fix something on it says why it comes first.

## The loop, once a task

| # | Step | How |
|---|---|---|
| 1 | Cut the task narrow | One goal, one role, files that no other running agent touches, under 30 minutes. Two roles means two tasks. Before sending, read the role's own file list in `.claude/agents/<role>.md` and take out of the brief every file outside it (`tools/`, `docs/`, `server/`, `mcp/` are not sim-rules' or client-screens'): three briefs on 2026-12-07 came back half done for this. |
| 2 | Give it a place | The writing agents start in a worktree of their own (`isolation: worktree`). In the brief: a branch name and a port, `8810` upward, one an agent, never reused while it runs. |
| 3 | Brief it | The template below. The brief stands alone: the agent knows nothing you did not write. |
| 4 | Go on | Do not wait on it. Start the next task; look when the notice comes. |
| 5 | Check the diff, not the report | Read the diff yourself. Run again each command the report says passed, or the cheapest one that would catch a lie. Code changes: give `reviewer` the brief, a diff file and the worktree path. |
| 6 | Record | One row in `notes/record.md` (local, git-ignored): date, role, what was asked, wall time and tokens (from the notice the run ends with), PR, each claim you checked as held or did not hold. |
| 7 | Learn | If something went wrong, in the agent's work or in your brief, one row in `.claude/lessons.md`. A lesson that keeps recurring belongs in a tool, a check or the agent's file, not in a longer list. |
| 8 | Park | Every PR stays open for the owner, who merges. Anything a player sees or feels carries before and after pictures. |

## The brief

```
Task: <one sentence, the result wanted>
Why: <what it is for, one line>
Branch: <name>   Port: <8810+>   Time: <minutes>
Files: <where the work is; what to read first>
Ruled out: <what not to touch, what was already tried>
Setup: git worktree list  (the first line is the main checkout), then
       ln -s <main checkout>/node_modules node_modules     # never npm install
Verify: <the exact commands that must pass>
Finish: commit (a plain sentence; add files by path), push, gh pr create. Do not merge.
Report: the form in your agent file, under 200 words.
```

`reviewer` gets instead: the task's brief, a diff file (`git diff main...<branch> > <scratch>/<branch>.diff`) and the worktree's path. `filming` has no worktree of its own: it writes into `clips/` of the checkout it is started in.

## Rules that hold for every task

- Every command that waits has `timeout`. A deadline that fires is a result.
- `:8790` is the owner's live game: nothing tests, films or kills there. `mise run up`, `down`, `rollback`, `ship`, `share` only when he asks; a release only when he asks (`.claude/skills/release-by-hand/SKILL.md`).
- The network is metered: no installs, no downloads, light research.
- Your own gates are `timeout 180 npm test` and the smoke check (the `run-one-suite` skill). CI is `mise run ci pr/<n>`, on this machine, before a merge: say its four results in the PR. Once the repository is public GitHub also runs `ci.yml` on every pull request (the owner, 2026-12-15: open source makes Actions free); while it is private its jobs are skipped. `mise run ci` stays the quick gate here, and `--full` (every browser check) only when he asks.
- One browser job at a time on this machine (checks, clips, the audit, the test room's check), and `uptime` first: three at once pushed the load past 40 and none finished. A brief cannot serialise agents: you start the next one when the last has ended.
- In the brief's Verify line, name the smallest set of checks that would catch a mistake. A claim you inherit ("believed fixed") is run again before you build on it.
- Agents cannot merge here: the permission classifier refuses `gh pr merge`. Do not work around it; leave the PR open and list it.
- Do not stop to ask the owner. What needs his eye or his decision is prepared, verified and listed.

## The end of a session

1. Test everything: `npm test`, the smoke check, then each suite alone on your own server, each with a deadline. Failures are reported as they are.
2. The `docs` agent checks every doc against what changed.
3. One page for the owner, in a folder of `clips/`, served with `mise run page <folder>`: what landed; what is open for him and why, with before and after pictures; `notes/record.md` and the new lessons; the test results as run; what was not verified. Send the link in your last message.
4. Stop your servers by pid and check the ports are free.
