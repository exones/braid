# 0088/S: clean keeps what only git's records hold; the hourly clean is off by default

`braid clean` no longer drops git's record of a worktree whose folder isn't at its place while something depends on that record, keeps a folder with an unfinished operation or an autostash, and renames a leftover `.braid-probe` folder back. The board's hourly clean runs only where a project's `BRAID.md` has `clean-sweep: on`. This settles F1, F2 and F3 of the live check of #706; F4 is stated in the docs, not built.

## What changed

1. **Git's record of a gone folder (F2, F3).** It goes only when its commit is safe by the rule for folders, nothing is staged, no operation is unfinished, it holds no submodule's git folder and it isn't locked. Otherwise the record, the branch and braid's record stay, and the line says that the folder may have been moved, with `git worktree repair` and `git worktree prune` as the two ways out. It goes in the cleanup request, without a path. All callers use the same `worktreeKept` and `removeWorktree` as for a folder that is there (`goneKept` in `src/braids/remove-worktree.ts`).
   - What does go is reported as `was already gone (moved or deleted)`, never as a removed checkout, and the count leaves it out. The same for a recorded child git doesn't list any more (leftover 2026-12-24-qhtl).
   - A gone folder is now also found among git's worktrees when it was recorded through a link or a Windows short name (`normPath` in `src/braids/worktrees.ts`). Without this, such a moved checkout's record in `.braid/` would still have been dropped.
2. **Unfinished operations (F1).** A rebase, am, merge, cherry-pick, revert or bisect, or an autostash, keeps a worktree, a half-deleted one, a submodule's worktree and a repository in an ignored folder. The reason names the operation.
3. **`.braid-probe` (F2).** The in-use check tries for a moment to rename back, and otherwise says where the folder is. The next `--yes` run renames it back before it judges anything; a dry run only says so. One that belongs to no listed worktree is reported and never removed.
4. **The hourly clean is off by default**, with no warning from the board; `braid doctor` says that it is off and how to turn it on. The signed-out warning comes only where a project turned it on. Every rule that makes an unsure `BRAID.md` count as off stays.
5. **A dry run names a lock** that `--yes` wouldn't lift; before, it said `would remove`.

## Validation

Local tests are stopped on this computer by the user: **no test, build or gate ran here**, only `npm run typecheck`. CI runs the tests. Its results on this code, and on the old code with only the test files, are pending and not yet in this report.

Tests: `test/clean-gone.test.ts` (new; gone records, `.braid-probe`, one case per operation, each with a control that goes), `test/board-sweep.test.ts`, `test/doctor.test.ts`, `test/clean-leftovers.test.ts`. The sweep's own tests now have `clean-sweep: on`; a new one covers the default.

## Docs

- Updated: `docs/cli.md`, `docs/board.md`, `docs/getting-started.md`, `docs/braids-format.md`, `docs/decisions.md` (D0088.2, D0088.3, new D0088.5), `README.md` (its line on `braid clean` also still said that an idle thread's worktree can go, untrue since 0088/K).
- Unchanged, searched for `clean-sweep`, "hourly", "sweep" and `braid clean`: `docs/autonomy.md`, `docs/development.md`, `docs/roadmap.md`, `docs/npm-distribution.md`, `docs/agents-md.md`, the help text in `src/cli.ts`.

## Open

- The diff is about twice the expected 350 lines; the new test file alone is over 300.
- This repository's `BRAID.md` has no `clean-sweep` line, so its own hourly clean stops with this change.

Decisions: the PM's and the coordinator's are in the brief. Mine: an "already gone" worktree counts neither as removed nor as kept; the hand-made planning worktree is left for later (log, 2026-12-24).
For later items:

- `braid clean` without a number removes a worktree someone made by hand outside the usual folders when it is on a merged `plan/…` branch (`plans()` in `src/commands/clean.ts`). An item's worktree there stays unless its strand is named. `plans()` doesn't know the usual folders, and a test of `braid start` cleans a planning worktree outside them.
- A linked worktree of a clone or a submodule, moved by hand, counts as gone when clean decides about the folder that holds the clone (`usedOutside` in `src/braids/remove-worktree.ts`), so a commit only its record names would go with the clone.
- Refs a worktree keeps for itself (`refs/worktree/…`) aren't looked at before its folder or record goes.
- Leftover 2026-12-24-jnu4 (commits only notes or a repository's reflog hold) stays open.

Needs the user: none

## Impact

- components: `braid clean` keeps more and words gone folders in another way; the board's hourly clean is off unless turned on; `braid doctor` says so. The skills aren't changed and don't mention either.
- components: `normPath` gives a path that isn't there its nearest existing folder's real path plus the rest; a path that exists gives the same as before. Its readers, by search in `src`: `src/board/t3.ts`, `src/board/t3-mcp.ts`, `src/t3/thread-folders.ts`, `src/projects/list.ts`, `src/commands/` (`clean`, `coordinate`, `requests`, `start`) and `src/braids/` (`leftovers`, `remove-worktree`, `sizes`). All but `sizes.ts` compare two paths that both go through it. `sizes.ts` uses it as the key of `~/.braid/sizes.json`, where a gone folder's entry only ages out.
- components: `dropGoneRecord` is private now; only `src/commands/clean.ts` imported it. `sweepOff`'s readers are `src/board/sweep.ts` and `src/commands/doctor.ts`.
- data: git's worktree records and `.braid/reviews.json` entries stay in cases where they went before. No format changes.
- upgrade: a project that relied on the hourly clean needs `clean-sweep: on` in its `BRAID.md`.
- docs: as listed above.
- client communication: the hourly clean's new default, to running coordinators and PMs after the merge into `main`.

## Verified

- The code, tests included, type-checks: `npm run typecheck`, exit 0, on the final code.
- What git leaves behind during each operation, and that `git status` is empty then: log, `Found:`, 2026-12-24.

## Assumed or not checked

- not run here: every test, the worker gate, and `braid clean` on any real project. CI's result is pending.
- inferred: agents amend and rebase in most checkouts, so keeping a folder for its reflog would keep nearly all (the coordinator's, in the brief).
- not tested: a real process holding a folder between the two renames; the test makes the rename back fail instead.
