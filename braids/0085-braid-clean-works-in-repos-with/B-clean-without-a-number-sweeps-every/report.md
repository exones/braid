# 0085/B report: clean without a number sweeps every finished item, and names each kept worktree

## What changed

- **Merged check** (`src/commands/clean.ts`, the item and plan loops): a merged item's branch counts as merged when its tip is in its base on origin (a strand: `origin/<braid branch>`, then `origin/<main>`; a braid or story: `origin/<main>`; a planning branch: any braid branch or main) or in the local base branch. It is never compared with this checkout's HEAD. A **squash merge** counts when the tip is the merged PR's head (`headRefOid`) or an ancestor of it. A patch-id check would call an unmerged item with the same changes merged, which is why the PR's head is used. A merged branch is deleted with `git branch -D`. Any other branch is kept with `merged on GitHub, but its commits are not in origin/… and its tip is not the merged PR's head: fetch first, or delete it by hand`.
- **Finding the folder T3 uses**: T3 doesn't say where it puts subagent checkouts. Clean takes the braid worktree folder, plus the parent folder of every `t3-*` checkout that a child record (`.braid/reviews.json`) holds or a running T3 thread uses. In this repository that adds `C:/worktrees/agento`. A merged item's worktree that is such a `t3-*` checkout is cleaned without naming its strand. Any other folder still needs the strand named, as before.
- **Unrecorded `t3-*` checkouts** (without a number): a `t3-*` worktree in one of those folders with no record is removed through 0085/A's `removeWorktree` only when all of these hold:
  - T3 was read.
  - No running thread uses it: a listed thread, a recorded child, or a running thread's subagent child.
  - Its HEAD is on a remote branch (`git branch -r --contains`).
  - On a branch, its work is merged: in `origin/<main>`, in a braid branch of a braid with strands, or in a merged PR's branch. A detached checkout counts once its commit is pushed.
  - It and its submodules hold no work (`removeWorktree`'s checks).

  Any failed condition keeps it, and the line names the reason. T3 unreadable keeps every such checkout.
- **Subagent children**: `t3 thread list` leaves subagents out. The T3 snapshot (`src/board/t3.ts`) now also carries `children`, the `childThreadId`s of the running listed threads' subagent tasks. This costs no extra T3 call. Clean asks `t3 thread show` for each child only when an unrecorded candidate exists, and one it can't show keeps every candidate.
- **One line per worktree**: after the items and plans, a run without a number names every other worktree once, except the main checkout: `keep <path>: <why>`. The reasons are:
  - the item isn't finished (its lane);
  - a recorded child's checkout of an unmerged item;
  - a running thread uses it;
  - this checkout;
  - a planning PR not merged;
  - not a braid worktree;
  - the reason from `removeWorktree`.

  A worktree already named on an item's line is not named again. A recorded child's checkout on an item branch gets one line, and the branch line then speaks of the branch only. A last line counts the result: `worktrees: N removed, M kept` (dry run: `would be removed`).
- **npvd's concern** (another coordinator's braids): clean removes only what a merged PR finished. A braid branch stays until its braid is Done (`its braid is not Done`). An unfinished strand's worktree is named and kept. Checkouts of running threads (listed, recorded or subagent children) are held by `holder` or the children check. A merged strand of another coordinator's braid is removed, because its work is in the braid branch on origin.

## Why

The PM measured 39 merged branches kept as "not merged" because the local HEAD was behind origin, and squash merges kept the same way. In this repository, `braid clean` ran from a strand checkout and named only 22 of 88 worktrees. The 38 detached and 22 `t3/*` T3 checkouts got no line at all (log, Found).

## Validation

- New `test/clean-sweep.test.ts`, on a temp repository with a submodule and faked GitHub and T3:
  - Strand A is merged on origin only: removed while this checkout and the local braid branch lack it.
  - Strand C has the same change and an open PR: kept as unfinished.
  - Unrecorded `t3-*` checkouts:
    - removed: one detached and one on a branch, with an initialised submodule;
    - kept, each with its reason: HEAD on no remote, work not merged (on an unmerged strand), dirty submodule, a running listed thread, a running subagent child, T3 unreadable, outside every braid folder.
  - A T3 folder outside the braid folder is found from a running thread's checkout.
  - One line per worktree is asserted for the dry run and `--yes`, and the counts are checked.
- `test/start-clean.test.ts`: the squash test now proves the squash-merged branch is removed when its tip is the PR head, kept when GitHub gives no head or a commit follows the head, and removed after that commit is undone. Other expectations follow the new wording and the keep lines.
- `test/reviews.test.ts`: a recorded reviewer of an unmerged item is kept and named once.
- Gate: `npm run verify -- -Tests` passed, 124 of 124 tests, 548 s. The test picker suggested every test because `src/cli.ts` (shared) changed. BRAID.md says CI runs the full suite, so I ran a chosen set instead:
  - the clean tests: clean-sweep, start-clean, clean-submodules, reviews, start, trace-events;
  - the T3 snapshot readers that touch subagent tasks or MCP: board-background-work, board-t3-mcp, board-cheaper-reads, board-no-false-stalls, board-sprinter.

  I dropped the other board tests: they read the snapshot, but the new field is absent unless a running thread has subagent tasks.

## Docs

- `docs/cli.md`: the `braid clean` row.
- `docs/braids-format.md`: the clean paragraph's merged rule.
- `docs/board.md`: what clean reads from T3.
- `docs/decisions.md`: D0085.2.
- The CLI help line in `src/cli.ts`.

## Open

- An idle (not running) thread's `t3-*` checkout is removed when it meets the four conditions, as the user's rule says. A thread resumed later finds its checkout gone. The read-only dry run here would remove 63 such checkouts.
- Subagent grandchildren are not read: a running child's own child in a third `t3-*` checkout is seen only through its parent's status.
- A local strand branch whose braid has no brief anywhere is not swept: loadLiveBraids already loads every braid that has a brief or a braid branch. Its worktree is named (`the branch of <id>, which no brief here describes`).

For later items: none.
Needs the user: none.

## Impact

- components: the `braid` CLI's `clean` (merged rule, T3 folders, unrecorded `t3-*` sweep, per-worktree lines and count). The T3 snapshot gains an optional `children` field. Its one reader (`rg ".childrenb" src`): `src/commands/clean.ts`; the board ignores it.
- data: worktrees and local branches in the user's repositories. Clean now removes unrecorded `t3-*` checkouts and force-deletes merged item branches (`-D`), always through `removeWorktree`'s no-loss checks; tracked files are never deleted outside `git worktree remove`.
- docs: `docs/cli.md`, `docs/braids-format.md`, `docs/board.md`, `docs/decisions.md` (D0085.2), CLI help.
- client communication: `braid clean` output changes (new `keep` lines and a count). Coordinators that read its output see more lines.

## Verified

- One line per kept worktree, the four t3 conditions, merged on origin while this checkout is behind, and another coordinator's braid left alone: `test/clean-sweep.test.ts` (3 tests pass, in the gate run).
- Squash merge by PR head: `test/start-clean.test.ts` "clean removes a squash-merged branch…" (passes, gate run).
- Before the change, 66 of 88 worktrees got no line here, and merged branches were compared with this checkout's HEAD: log, Found, 2026-12-09.
- After the change, every worktree here is named once (71 would go, 16 kept): log, Measured, 2026-12-09.
- Gate: `npm run verify -- -Tests <11 files>`: `ℹ tests 124 ℹ pass 124 ℹ fail 0`, exit 0, 548 s.

## Assumed or not checked

- inferred: a parent thread with a live subagent task counts as running (T3's `pendingBackgroundTasks`), so its children are read; the fake T3 in the tests is shaped after `src/board/t3.ts`, not checked against a live T3.
- assumed: Linux CI passes the new tests; they ran on Windows only here.
