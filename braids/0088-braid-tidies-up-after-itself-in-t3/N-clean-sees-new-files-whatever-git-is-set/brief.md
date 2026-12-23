---
id: '0088/N'
title: "clean sees new files whatever git is set to"
status: Planned
labels: ["kind:task", "tier:S"]
dependencies: ['0088/M']
order: 33
---

## Goal

`braid clean` keeps a folder with new files also where git is set not to show them. With `status.showUntrackedFiles=no`, in the repository or the global config, `git status --porcelain` lists no untracked file, so clean takes a worktree with a new file for clean and deletes it. The board runs clean by itself every hour. Found by the review of the early PR #706.

Expected size: about 60 lines in 5 files, tests and docs included.

## Start here

- The review: https://github.com/exones/braid/pull/706#issuecomment-7989245538 (blocking 1 and 2, and the suggestion about `--no-pause`).
- `src/braids/remove-worktree.ts`: the two `git status --porcelain` calls (the worktree and a submodule). They already force `--ignore-submodules=none`.

## Change

- Both calls pass `--untracked-files=all`. Look for other git settings that could hide work from these two calls or from the orphan folders' check (`src/braids/leftovers.ts`), such as `core.excludesFile` or `core.untrackedCache`; fix one only if a scratch check shows it hides work that isn't ignored, and list what you checked in report.md.
- `docs/cli.md`, "What it removes": the bullet on Dropped and closed items says the worktree goes only when the branch tip is on `origin`. True for the item's own branch worktree; a recorded child's checkout goes also when its commits are only on a local branch, which then stays with them. A detached `t3-*` checkout goes once its commit is on a remote branch, merged or not. Say both.
- `docs/cli.md`, "What it never removes" or next to it: only a T3 thread, or a process that keeps the folder busy on Windows, holds a finished folder; a terminal, an editor or an agent started outside T3 doesn't by itself.
- `docs/board.md`, "Clean sweep" and "Turning it off": the sweep also records Done and opens or updates the cleanup request on `braid-requests`, so it pushes to the project's remote; `clean-sweep: off` doesn't stop a sweep that is running; `braid board --no-pause` also starts no sweep and archives no subagent (the help line of `--no-pause` too, if it fits).

## Already decided

- The coordinator, 2026-12-23: a recorded child's checkout whose commits are only on a local branch still goes, because the commits stay on that branch; the texts are corrected instead.
- 0097/B (braid clean ends in seconds, PR #656) changes `src/braids/remove-worktree.ts` too: keep the change to the two calls and move nothing.

## Out of scope

- The rename probe (`.braid-probe`) and `git worktree prune` beside another clean: leftovers.

## Plan

1. `--untracked-files=all` in the two `git status` calls of `remove-worktree.ts`.
2. Scratch checks of other git settings; fix only what hides work that isn't ignored, without touching the calls further or moving code.
3. Tests through `braid clean --yes`; the docs and the `--no-pause` help line.

## Completion

- [x] With `status.showUntrackedFiles=no`, a worktree with a new file is kept, and so is one whose submodule has a new file
  Proof: a test for each through `braid clean --yes` in a scratch repository; both fail on the code before this strand.
- [x] Docs from BRAID.md `docs` that this change or the review shows to be untrue are updated (`docs/cli.md`, `docs/board.md`)
  Proof: report.md lists each doc checked as updated or unchanged.
- [x] CI's full suite is green on Windows and Ubuntu on the final code (local tests stopped by the user on 2026-12-23)
  Proof: the CI run on 168699f9, the last commit that changed code or tests: https://github.com/exones/braid/actions/runs/51415750742
- [x] report.md written: what changed, why, validation, anything open, with the Impact, Verified and Assumed or not checked sections
  Proof: report.md in the PR.
