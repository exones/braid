# 0085/B report: clean without a number sweeps every finished item, and names each kept worktree

## What changed

- **Merged check** (`src/commands/clean.ts`, the item and plan loops): a merged item's branch counts as merged when its tip is in its base on origin (a strand: `origin/<braid branch>`, then `origin/<main>`; a braid or story: `origin/<main>`; a planning branch: any braid branch or main) or in the local base branch. It is never compared with this checkout's HEAD. A **squash merge** counts when the tip is the merged PR's head (`headRefOid`) or an ancestor of it. A patch-id check would call an unmerged item with the same changes merged, which is why the PR's head is used. A merged branch is deleted with `git branch -D`. Any other branch is kept with `merged on GitHub, but its commits are not in origin/… and its tip is not the merged PR's head: fetch first, or delete it by hand`.
- **Finding the folder T3 uses**: T3 doesn't say where it puts subagent checkouts. Clean takes the braid worktree folder, plus the parent folder of every `t3-*` checkout that a child record (`.braid/reviews.json`) holds or a running T3 thread uses. In this repository that adds `C:/worktrees/agento`. A merged item's worktree that is such a `t3-*` checkout is cleaned without naming its strand. Any other folder still needs the strand named, as before.
- **Unrecorded `t3-*` checkouts** (without a number): a `t3-*` worktree in one of those folders with no record is removed through 0085/A's `removeWorktree` only when all of these hold:
  - T3 was read.
  - No live thread uses it: a running listed or recorded thread, or any thread in T3's live list of every project, subagents at any depth included (by worktree path).
  - Its HEAD is on a remote branch (`git branch -r --contains`).
  - On a branch, its work is merged, by the item loops' test: in `origin/<main>`, in a braid branch of a braid with strands, or at or behind a merged PR's head (a branch pushed past the PR's head is not merged). A detached checkout counts once its commit is pushed.
  - It and its submodules hold no work (`removeWorktree`'s checks).

  Any failed condition keeps it, and the line names the reason. T3 unreadable keeps every such checkout.
- **Live threads, any depth** (`src/t3/live.ts`): `t3 thread list` leaves subagents out, so clean reads T3's own live list over the stored sign-in: `t3_thread_list` with `allProjects`, `includeSubagents` and the live statuses, each thread's worktree from the row or `t3_thread_read`, matched by path. It is read once, only when an unrecorded candidate exists. Signed out, `access: cli`, or any failure keeps every candidate with the reason. A thread that isn't running doesn't hold its checkout (the user's rule 4), so a resumed thread may find it gone once its work was pushed, merged and clean.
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
    - kept, each with its reason: HEAD on no remote, work not merged (an unmerged strand; a branch pushed past its merged PR's head), dirty submodule, a running listed thread, a live grandchild under an idle parent and child (T3's live list), the live list unreadable, T3 unreadable, outside every braid folder.
  - A T3 folder outside the braid folder is found from a running thread's checkout.
  - One line per worktree is asserted for the dry run and `--yes`, and the counts are checked.
- `test/start-clean.test.ts`: the squash test now proves the squash-merged branch is removed when its tip is the PR head, kept when GitHub gives no head or a commit follows the head, and removed after that commit is undone. Other expectations follow the new wording and the keep lines.
- `test/reviews.test.ts`: a recorded reviewer of an unmerged item is kept and named once.
- Gate, first round: `npm run verify -- -Tests` passed, 124 of 124 tests, 548 s, on 11 files. The fix round (live list, PR-head test) ran the clean tests again: 89 of 89, 262 s. The test picker suggested every test because `src/cli.ts` (shared) changed. BRAID.md says CI runs the full suite, so I ran a chosen set:
  - the clean tests: clean-sweep, start-clean, clean-submodules, reviews, start, trace-events;
  - first round only, the T3 snapshot readers: board-background-work, board-t3-mcp, board-cheaper-reads, board-no-false-stalls, board-sprinter. The fix round reverted the snapshot change, so they no longer apply.

  `liveThreads` has its own test with a fake MCP client: every project, subagents, a worktree read when the row lacks it, an unreadable thread.

## Docs

- `docs/cli.md`: the `braid clean` row.
- `docs/braids-format.md`: the clean paragraph's merged rule.
- `docs/board.md`: what clean reads from T3.
- `docs/decisions.md`: D0085.2.
- The CLI help line in `src/cli.ts`.

## Open

- An idle (not running) thread's `t3-*` checkout is removed when it meets the four conditions, as the user's rule says. A thread resumed later finds its checkout gone. The read-only dry run here would remove 63 such checkouts.
- Without the T3 sign-in (`access: cli` or signed out) every unrecorded `t3-*` checkout is kept: the `t3` command line lists no subagents.
- A local strand branch whose braid has no brief anywhere is not swept: loadLiveBraids already loads every braid that has a brief or a braid branch. Its worktree is named (`the branch of <id>, which no brief here describes`).

For later items: none.
Needs the user: none.

## Impact

- components: the `braid` CLI's `clean` (merged rule, T3 folders, unrecorded `t3-*` sweep, per-worktree lines and count); new `src/t3/live.ts`, read only by clean. The T3 snapshot is unchanged.
- data: worktrees and local branches in the user's repositories. Clean now removes unrecorded `t3-*` checkouts and force-deletes merged item branches (`-D`), always through `removeWorktree`'s no-loss checks; tracked files are never deleted outside `git worktree remove`.
- docs: `docs/cli.md`, `docs/braids-format.md`, `docs/board.md`, `docs/decisions.md` (D0085.2), CLI help.
- client communication: `braid clean` output changes (new `keep` lines and a count). Coordinators that read its output see more lines.

## Verified

- One line per kept worktree, the four t3 conditions, merged on origin while this checkout is behind, and another coordinator's braid left alone: `test/clean-sweep.test.ts` (3 tests pass, in the gate run).
- Squash merge by PR head: `test/start-clean.test.ts` "clean removes a squash-merged branch…" (passes, gate run).
- Before the change, 66 of 88 worktrees got no line here, and merged branches were compared with this checkout's HEAD: log, Found, 2026-12-09.
- After the change, every worktree here is named once (71 would go, 16 kept): log, Measured, 2026-12-09.
- Gate: `npm run verify -- -Tests <11 files>`: 124/124, exit 0, 548 s (first round); `npm run verify -- -Tests <6 clean files>`: `ℹ tests 89 ℹ pass 89 ℹ fail 0`, exit 0, 262 s (fix round).

## Assumed or not checked

- inferred: T3's `t3_thread_list` rows and `t3_thread_read` give `threadId` and `worktreePath` as `src/board/t3-mcp.ts` reads them; the fakes follow that, not a live T3.
- assumed: Linux CI passes the new tests; they ran on Windows only here.
