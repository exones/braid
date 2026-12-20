---
id: '0085'
title: "braid clean works in repos with submodules"
status: In Progress
labels: ["kind:story", "tier:L"]
dependencies: []
related: ['0077']
delivery: epic
autonomy: free
---

## Goal

Programme pm/autonomous-dev-machine (PM thread 9b3a8157-f696-45de-ac39-f35a4a90cf9b). The user, 2026-11-26 (from another project's PM's finding; idea 2026-11-26-tk9f): `git worktree remove` refuses worktrees with checked-out submodules (a few of them, in a large repository), so `braid clean` silently leaves item worktrees and reviewers' checkouts behind; that repository had about 70 worktrees, one of them 15 GB, and a full system drive.

After this braid, in any repository, with or without submodules:

1. `braid clean` removes a finished item's worktrees (item worktrees, reviewers' checkouts, T3 subagent checkouts it recorded) that have submodules: it checks the branch is merged and that the worktree and every submodule have no uncommitted or unpushed work, then deinits the submodules and removes the worktree (`--force` only after those checks).
2. No silent skips: every worktree clean keeps gets one line saying why.
3. When clean can't remove something it should, the user is asked to act: a request on the board ("Needs you") naming the folder, its size and the reason (the user: "if it's not good I will see it and at least asked to take action to clean up").
4. `braid clean` without a number sweeps every finished item of the project (idea 2026-11-25-npvd).
5. Tests on a repository with submodules, run on Windows and Linux.

## Already decided

- The goal above is the user's, quoted from the PM's launch message (2026-11-28); changing it or a Completion box goes to the PM.
- Data loss is a stop case: never remove a worktree or submodule with uncommitted or unpushed work. `--force` (on `git worktree remove` or `git submodule deinit`) only after the checks in strand A passed.
- Tests never touch real repositories: `C:\code\everix4` is read-only for agents. Fixture repositories with submodules are built in temp folders (local `file://` submodules need `-c protocol.file.allow=always`).
- Programme rules (the user): don't overblow skills, make things easier, no spaghetti states, lean to reliable calls such as requests. Strand C uses the request record as it is on `main`; it adds no new state file. One open cleanup request per project lists every kept folder (the PM, 2026-11-28, approving the plan), not one per folder.
- Related to 0077 (The board stays fast under load, on `braid/0077-the-board-stays-fast-under-load`): 0077 changes `src/commands/clean.ts` (git through `gitSync`) and merges into `main` first; merge `main` into this braid branch before each strand once it has, and before the final PR.
- Related to 0084 (P31, several open questions per item) and 0086 (P5, board lanes, Held lane), planned in parallel by the PM: strand C opens a request with today's record; 0084 changes the rule so questions on an item stop replacing each other (the PM, 2026-11-28); if it lands first, its rule applies; the coordinator tells the PM of any contact.
- Scope widened by the user (request shiny-lantern-f5fi, answer A, 2026-12-03, via the PM): `braid clean` also removes T3 subagent checkouts in the braid worktree folder (`t3-*`, made by `delegate_task`), even when braid has no record of them, only when all of these hold: (1) the checkout's HEAD is contained in a remote branch; (2) its work is merged: a strand's commits are in its braid branch, and a detached checkout counts once its commit is pushed; (3) the worktree and every submodule have no uncommitted or unpushed work (0085/A's checks); (4) no running T3 thread uses it: T3 is asked for threads whose worktree is this path that are running or have running children; when T3 can't be read, the checkout is kept and the line says why. Measured by the PM the same day (read-only) in a project with submodules: 151 worktrees, about 390 GB, about 220 GB of it in `t3-*` checkouts; `.git/worktrees` holds one submodule clone per worktree (0.7 to 1.1 GB each), freed by `git worktree remove`.
- "Merged" for a strand means merged into its braid branch, not into `main`; a braid or story is merged when its PR into `main` is.
- Disk use on the board and sharing submodules between worktrees are P26, not here. Per-item caches under `~/.braid` (idea 2026-11-25-v2ub) are not here either.

## Out of scope

- Disk use per project on the board; shared submodule checkouts (`--reference`, alternates); cache folders under `~/.braid`.
- Worktrees braid has no record of and that are outside the braid worktree folder: clean names them (0085/B) but doesn't remove them. Unrecorded T3 subagent checkouts inside the braid worktree folder are in scope (below).

## Completion

- [x] `braid clean --yes` removes a merged item's worktree with checked-out submodules, and keeps one with uncommitted or unpushed work in it or a submodule, on Windows and Linux CI
- [x] Every worktree clean keeps gets one line with its reason
- [x] A worktree clean should remove but can't shows as a request for the user on the board, naming folder, size and reason
- [x] `braid clean` without a number covers every finished item of the project
- [x] `braid clean` removes an unrecorded `t3-*` checkout in the braid worktree folder when its HEAD is on a remote branch, its work is merged (a strand's into its braid branch), it and its submodules have no uncommitted or unpushed work, and no running T3 thread uses it; it keeps it, with the reason, when any of these fails or T3 can't be read
  Proof: 0085/B's tests on a temp repo with faked T3: one removed case and one kept case per failed condition, T3 unreadable included.
- [x] Docs from BRAID.md `docs` are up to date with the braid (docs strand)
- [x] report.md written: what changed, why, validation, anything open

## Autonomy

PM-run (thread 9b3a8157-f696-45de-ac39-f35a4a90cf9b): security, data and outward: always ask. architecture, dependency and scope: ask when expensive to reverse (the platform or technology, the form of the product, a contract with another braid); scope: also ask for any change to the goal or the Completion boxes; otherwise decide and log it. Before merging a story or the final PR into main, send the PM the PR and its head, and merge only on the PM's go.
