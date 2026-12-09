---
id: '0085/B'
title: "clean without a number sweeps every finished item, and names each kept worktree"
status: To Do
labels: ["kind:story", "tier:L"]
dependencies: ['0085/A']
order: 20
---

## Goal

`braid clean` without a number sweeps every finished item of the project (idea 2026-11-25-npvd), and nothing is skipped silently: every worktree of the repository that clean keeps gets one line saying why. The user then sees at once what stays and why.

Expected size: about 150 lines in 2-3 files, tests included.

## Start here

- `src/commands/clean.ts` (after 0085/A): `cleanCommand` loops over `loadLiveBraids(root)` without a number; find which finished braids that misses (a Done braid merged into `main` whose item branches, records or worktrees remain) and which worktrees clean never looks at.
- `src/braids/branches.ts` (`loadLiveBraids`, `loadKnownBraids`), `src/braids/reviews.ts` (the children records), `src/braids/worktree-folders.ts` (`agentsDirs`).
- Idea 2026-11-25-npvd (`braid inbox --no-fetch`): "`braid clean --yes` without a braid number cleans every braid's checkouts, including other coordinators' in the same repository".

## Change

- Without a number, clean covers every item of the project whose PR is merged, whichever braid it belongs to and wherever its brief lives, plus merged planning branches. Another coordinator's unfinished braid stays untouched (its braid branch, its running threads' checkouts), as today's `held` checks and "its braid is not Done" ensure; say in report.md how npvd's concern is met.
- After its removals, clean lists each remaining worktree of the repository (other than the main checkout) once, with why it stays: the item isn't finished, a thread runs in it, in use, has work (0085/A's reason), not a braid worktree (no record, not in a braid worktree folder), or the reason git gave. One line per worktree, never two; a dry run says the same.
- Unrecorded T3 subagent checkouts (scope widened by the user, request shiny-lantern-f5fi, 2026-12-03): a `t3-*` worktree in the braid worktree folder that braid has no record of is removed through 0085/A's safe removal only when all of these hold: its HEAD is contained in a remote branch (`git branch -r --contains`); its work is merged (a strand's commits are in its braid branch; a detached checkout counts once its commit is pushed); it and every submodule have no uncommitted or unpushed work; and no running T3 thread uses it (ask T3 for threads whose worktree is this path that are running or have running children). When T3 can't be read, keep it and say why. Any failed condition keeps it with that reason.
- A short count at the end: removed, kept.
- The merged check (in clean's item and plan loops, not in 0085/A's safe removal) compares against the remote base, `origin/<base>` after the caller's fetch, never the main checkout's local HEAD, and treats a squash merge explicitly (for example the PR merged on GitHub, or the patch-id contained in the base); say which in report.md. The PM measured 2026-12-09 that 39 merged branches were skipped as "not merged" because the local HEAD was 7 commits behind origin, and squash-merged PRs the same way (braid log, Decided:).
- Tracked files are never deleted: no sweep removes anything inside a worktree other than through `git worktree remove` after the checks (a tracked folder named `bin` exists in that project).

## Already decided

- Clean removes what a record or a braid's branch ties to a finished item, plus unrecorded `t3-*` checkouts in the braid worktree folder under the four conditions above; any other unknown worktree is named, never removed.
- "Merged" for a strand means merged into its braid branch, not into `main`.
- Measured by the PM (2026-12-03, read-only) in a project with submodules: 151 worktrees, about 390 GB, about 220 GB in `t3-*` checkouts; each worktree holds a 0.7 to 1.1 GB submodule clone under `.git/worktrees`, freed by `git worktree remove`.
- Tests use temp repos and faked GitHub and T3 (`Sources`), never real ones.

## Out of scope

- Opening requests for the user: 0085/C.

## Plan

1. Merged check in clean's item and plan loops: the branch tip in `origin/<base>` (a strand's braid branch, else main; the local base too), or the merged PR's head (squash); `git branch -D` once merged.
2. T3 folders: the braid worktree folder plus the parent folder of every `t3-*` checkout a child record holds or a running thread uses; a merged item's worktree there is cleaned without naming the strand.
3. After items and plans (no number): every other worktree once, an unrecorded `t3-*` in a T3 folder removed under the four conditions (running subagent children read from the running threads' `pendingBackgroundTasks`), the rest named `keep <path>: <why>`; a count line.
4. Tests in `test/clean-sweep.test.ts` (temp repo with a submodule, faked GitHub and T3); update `start-clean`, `reviews`; docs `cli.md`, `braids-format.md`, `board.md`, `decisions.md`, CLI help.

## Completion

- [x] `braid clean` without a number cleans a finished braid's leftovers that it misses today, with a test
- [x] It leaves another coordinator's unfinished braid and its running threads' checkouts alone, with a test
- [x] It removes an unrecorded `t3-*` checkout in the braid worktree folder only when HEAD is on a remote branch, the work is merged (a strand's into its braid branch), it and its submodules have no uncommitted or unpushed work, and no running T3 thread uses it; otherwise, and when T3 can't be read, it keeps it with the reason
  Proof: new tests on a temp repo with submodules and faked T3: one removed case, and one kept case per failed condition (HEAD on no remote, strand not in its braid branch, dirty submodule, running thread, T3 unreadable); each kept line names its reason.
- [x] A merged item counts as merged when the main checkout's local HEAD is behind `origin/<base>`, and when its PR was squash-merged
  Proof: tests on a temp repo with a remote: the local base behind origin with the item merged on origin is removed; a squash-merged item is removed; an unmerged item with the same file changes is kept with its reason.
- [x] Every worktree it keeps gets exactly one line with its reason, dry run and `--yes`, with a test
- [x] Docs from BRAID.md `docs` that this change makes untrue are updated, or report.md says none are affected
- [x] The gate command from BRAID.md passes
- [x] report.md written: what changed, why, validation, anything open
