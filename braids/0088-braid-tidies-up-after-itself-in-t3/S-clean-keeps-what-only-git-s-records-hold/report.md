# 0088/S: clean keeps what only git's records hold; the hourly clean is off by default

`braid clean` no longer drops git's record of a worktree whose folder isn't at its place while something depends on that record, keeps a folder with an unfinished operation or an autostash, and renames a leftover `.braid-probe` folder back. The board's hourly clean runs only where a project's `BRAID.md` has `clean-sweep: on`. This settles F1, F2 and F3 of the live check of #706; F4 is stated in the docs, not built.

## What changed

1. **Git's record of a gone folder (F2, F3).** It goes only when its commit is safe by the rule for folders, nothing is staged, no operation is unfinished, it holds no submodule's git folder and nobody locked it. A lock T3's creation left keeps it only while no live check ruled out a thread, as for a folder that is there. Otherwise the record, the branch and braid's record stay, and the line says that the folder may have been moved, with `git worktree repair` and `git worktree prune` as the two ways out. It goes in the cleanup request, without a path. All callers use the same `worktreeKept` and `removeWorktree` as for a folder that is there (`goneKept` in `src/braids/remove-worktree.ts`).
   - What does go is reported as `was already gone (moved or deleted)`, never as a removed checkout, and the count leaves it out. The same for a recorded child git doesn't list any more (leftover 2026-12-24-qhtl).
   - A worktree that a rebase or a bisect took off its branch is listed by git as detached. Clean now still counts the branch as that worktree's, whether its folder is there or gone, so the branch stays with it. When the file that names the branch can't be read, `deleteBranchAt` deletes no item's or planning branch while that lasts; a recorded child's merged `t3/…` branch doesn't go through it and may still go. A dry run doesn't see the unreadable file and says `would remove`.
   - When git's list of worktrees can't be read right before a gone folder's record would go, a lock can't be ruled out: the record, the branch and braid's record stay.
   - A gone folder is now also found among git's worktrees when it was recorded through a link or a Windows short name (`normPath` in `src/braids/worktrees.ts`). Without this, such a moved checkout's record in `.braid/` would still have been dropped.
2. **Unfinished operations (F1).** A rebase, am, merge, cherry-pick, revert or bisect, or an autostash, keeps a worktree, a half-deleted one, a submodule's worktree and a repository in an ignored folder. The reason names the operation.
3. **`.braid-probe` (F2).** The in-use check tries for a moment to rename back, and otherwise says where the folder is. The next `--yes` run renames it back before it judges anything; a dry run only says so. Only the worktree's own folder is renamed, told by its `.git` link; another folder of that name is left alone and reported. That, and something else at the folder's place, go in the cleanup request. One that belongs to no listed worktree is reported and never removed.
4. **The hourly clean is off by default**, with no warning from the board; `braid doctor` says that it is off and how to turn it on. The signed-out warning comes only where a project turned it on. Every rule that makes an unsure `BRAID.md` count as off stays.
5. **A dry run names a lock** that `--yes` wouldn't lift; before, it said `would remove`.

## Validation

Local tests are stopped on this computer by the user: **no test, build or gate ran here**, only `npm run typecheck`. CI ran the full suite, green on Windows and Ubuntu on the final code, and the tests of the first push, red on the old code (Verified, below).

Tests: `test/clean-gone.test.ts` (new; gone records, `.braid-probe`, one case per operation, most with a control that goes), `test/board-sweep.test.ts`, `test/doctor.test.ts`, `test/clean-leftovers.test.ts`. Six of the tests came with the review fixes and are **not in the red-proof draft #776, so they have no run on the old code**: `a gone checkout under T3's creation lock …`, `a gone worktree in a rebase, or a bisect that moved HEAD …`, `a .braid-probe folder that isn't the worktree's …`, `something else at the place …`, `when git's list can't be read …` and `a branch stays while the file …`. The sweep's own tests now have `clean-sweep: on`; a new one covers the default.

## Review

https://github.com/exones/braid/pull/775#issuecomment-8018117377, one blocking point: a gone folder under T3's creation lock was kept for ever. Fixed, with its three small suggestions (the branch in a rebase or bisect, whose `.braid-probe` folder it is, something else at the folder's place). The fourth, `refs/worktree/…`, stays for later. The re-check at 55e3ec7c, https://github.com/exones/braid/pull/775#issuecomment-8018272237, found nothing blocking; its suggestions 2, 3 and 4 (an unreadable worktree list or branch name, and a test with a T3 thread that names a gone, locked folder) are in, suggestion 1 is for later. The third review, at a6c8bb38, https://github.com/exones/braid/pull/775#issuecomment-8018377541, found nothing blocking; its three suggestions are for later, and the sentence it named is corrected above.

## Docs

- Updated: `docs/cli.md`, `docs/board.md`, `docs/getting-started.md`, `docs/braids-format.md`, `docs/decisions.md` (D0088.2, D0088.3, new D0088.5), `README.md` (its line on `braid clean` also still said that an idle thread's worktree can go, untrue since 0088/K).
- Unchanged, searched for `clean-sweep`, "hourly", "sweep" and `braid clean`: `docs/autonomy.md`, `docs/development.md`, `docs/roadmap.md`, `docs/npm-distribution.md`, `docs/agents-md.md`, the help text in `src/cli.ts`.

## Open

- The diff is about 1,000 added lines in 19 files, nearly three times the expected 350: about 480 in tests, 410 in `src`, the rest docs and this item's texts. The review rounds added about a third of it.
- This repository's `BRAID.md` has no `clean-sweep` line, so its own hourly clean stops with this change.

Decisions: the PM's and the coordinator's are in the brief. Mine: an "already gone" worktree counts neither as removed nor as kept; the hand-made planning worktree is left for later (log, 2026-12-24).
For later items:

- `braid clean` without a number removes a worktree someone made by hand outside the usual folders when it is on a merged `plan/…` branch (`plans()` in `src/commands/clean.ts`). An item's worktree there stays unless its strand is named. `plans()` doesn't know the usual folders, and a test of `braid start` cleans a planning worktree outside them.
- A linked worktree of a clone or a submodule, moved by hand, counts as gone when clean decides about the folder that holds the clone (`usedOutside` in `src/braids/remove-worktree.ts`), so a commit only its record names would go with the clone.
- A `<name>.braid-probe` folder of a recorded checkout whose git record was pruned: braid's record stays as `busy, retry later` on every run, but no run renames the folder back (`restoreProbed` looks only at listed worktrees), and it never reaches the cleanup request (`probedWhy` and `isProbed` in `src/braids/remove-worktree.ts`). Nothing is lost, and the folder is reported as an orphan.
- When the one `git worktree list` at the start of a run fails, clean sees no worktrees (`worktrees()` in `src/commands/clean.ts` ignores the exit status, as on `main`). It then drops braid's record of a recorded child whose folder is gone, without asking `goneKept`. Git's record and the commit stay. Keeping such a record when the list can't be read would close it.
- A recorded child's `t3/…` branch is deleted with `git branch -D` or `-d` in `reviewThreads` (`src/commands/clean.ts`), not through `deleteBranchAt`. Git refuses while a rebase of it is stopped, but not when `head-name` can't be read. Only a branch that is merged or on origin gets there, so no commit is lost.
- A half-deleted folder under T3's creation lock goes without the live check when `git worktree list` fails right before (`t3CreateLock` in `removeWorktree`, `src/braids/remove-worktree.ts`, as on `main`). It has passed `halfDeletedUnsafe`, so it holds no work. The exit status check of the gone path would fit there too.
- Refs a worktree keeps for itself (`refs/worktree/…`) aren't looked at before its folder or record goes.
- Leftover 2026-12-24-jnu4 (commits only notes or a repository's reflog hold) stays open.

Needs the user: none

## Impact

- components: `braid clean` keeps more and words gone folders in another way; the board's hourly clean is off unless turned on; `braid doctor` says so. The skills aren't changed and don't mention either.
- components: `normPath` gives a path that isn't there its nearest existing folder's real path plus the rest; a path that exists gives the same as before. Its readers, by search in `src`: `src/board/t3.ts`, `src/board/t3-mcp.ts`, `src/t3/thread-folders.ts`, `src/projects/list.ts`, `src/commands/` (`clean`, `coordinate`, `requests`, `start`) and `src/braids/` (`leftovers`, `remove-worktree`, `sizes`). All but `sizes.ts` compare two paths that both go through it. `sizes.ts` uses it as the key of `~/.braid/sizes.json`, where a gone folder's entry only ages out.
- components: `userCanAct` (`src/braids/cleanup-request.ts`; its other reader is `src/commands/clean.ts`) now also leaves out `still in use, retry later`, which was never asked before either. `worktrees` and `deleteBranchAt` in `src/commands/clean.ts` give a worktree in a rebase or bisect its branch; every such worktree is kept by the operation itself.
- components: `dropGoneRecord` is private now; only `src/commands/clean.ts` imported it. `sweepOff`'s readers are `src/board/sweep.ts` and `src/commands/doctor.ts`.
- data: git's worktree records and `.braid/reviews.json` entries stay in cases where they went before. No format changes.
- upgrade: a project that relied on the hourly clean needs `clean-sweep: on` in its `BRAID.md`.
- docs: as listed above.
- client communication: the hourly clean's new default, to running coordinators and PMs after the merge into `main`.

## Verified

- The code, tests included, type-checks: `npm run typecheck`, exit 0, on the final code.
- What git leaves behind during each operation, and that `git status` is empty then: log, `Found:`, 2026-12-24.
- Git lists a worktree in a stopped rebase, or in a bisect that moved HEAD, as `detached`, keeps the branch's name in `rebase-merge/head-name` or `BISECT_START`, and `git worktree prune` leaves a locked record alone: scratch repository, git 2.55; log, `Found:`, 2026-12-24.
- CI's full suite is green on the final code, a6c8bb38. Ubuntu: 2718 tests, 2714 passed, 0 failed, 4 skipped (https://github.com/exones/braid/actions/runs/51495989561/job/159142908828). Windows: 2718 tests, 2715 passed, 0 failed, 3 skipped (https://github.com/exones/braid/actions/runs/51495989561/job/159142908549). The commit after it changes only `braids/`.
- Records kept, and a safe one goes with the "already gone" line: `a recorded checkout moved by hand …`, `a moved checkout whose record names its folder through a link …`, `a checkout whose folder is gone and whose work is safe …`, `git's record of an item's gone worktree stays …`, `every other path drops the record …` and `a folder that can't be renamed back …`, green in that run.
- `.braid-probe`: `a folder an earlier run's in-use check left …`, `a folder that can't be renamed back …`, `a folder another run is checking right now …` and `a .braid-probe folder of no listed worktree …`, green in that run.
- Unfinished operations, a case per operation: `a rebase, am, merge, cherry-pick, revert or bisect in progress …` and `a half-deleted worktree, a submodule and a repository in an ignored folder …`, green in that run.
- The hourly clean: `the sweep is off by default …` in `test/board-sweep.test.ts` and `doctor says that the board's hourly clean is off by default …` in `test/doctor.test.ts`, green in that run.
- Only the test files of the first push on the old code (4e0a6e16, draft #776, closed) are red, with the same 14 failures on both systems. Ubuntu: 2712 tests, 2694 passed, 14 failed, 4 skipped (https://github.com/exones/braid/actions/runs/51494244522/job/159137217266). Windows: 2712 tests, 2695 passed, 14 failed, 3 skipped (https://github.com/exones/braid/actions/runs/51494244522/job/159137217646). The 14 are the 11 of `test/clean-gone.test.ts`, the new default test in `test/board-sweep.test.ts`, `a T3 creation lock is lifted …` in `test/clean-leftovers.test.ts` (the dry run's line for a lock) and `doctor says that the board's hourly clean is off by default …` in `test/doctor.test.ts`. The log shows, for example, `removed … thread kid` for the moved folder and for the one left at `.braid-probe`, and `would remove` for all eight unfinished operations, the stopped rebase with an autostash among them.

## Assumed or not checked

- not run here: every test, the worker gate, and `braid clean` on any real project.
- not shown on the old code: the six tests of the review fixes, and what each red test checks after its first failure.
- inferred: agents amend and rebase in most checkouts, so keeping a folder for its reflog would keep nearly all (the coordinator's, in the brief).
- not tested: a real process holding a folder between the two renames; the test makes the rename back fail instead.
