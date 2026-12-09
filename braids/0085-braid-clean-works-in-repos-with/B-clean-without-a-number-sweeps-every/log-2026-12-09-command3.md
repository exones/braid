## 2026-12-09 09:31Z

Found: read-only `braid clean` (dry run, installed CLI) in this repository before the change: 88 worktrees, 22 lines; 66 worktrees got no line at all (38 detached and 22 `t3/*` T3 subagent checkouts in C:/worktrees/agento, the rest unfinished items and other branches). Merged branches were skipped as "not in this checkout's HEAD" because the HEAD compared was this checkout's (a strand branch), and item worktrees in `t3-*` checkouts as "not in the braid worktree folder" (BRAID_WORKTREES_DIR unset). loadLiveBraids itself misses no Done braid here: every item whose PR merged is loaded.

## 2026-12-09 09:31Z

Decided: (architecture) merged = tip in origin/<base> (strand: its braid branch, then main) or the local base branch, or the merged PR's head or an ancestor of it for a squash merge; not patch-id, which would call an unmerged item with the same changes merged. Merged branches go with `git branch -D`. The local base counts too: its commits are kept anyway, and the fixtures merge locally.

## 2026-12-09 09:31Z

Decided: (architecture) the folder T3 uses for subagent checkouts is found, not configured: the braid worktree folder plus the parent folder of every `t3-*` checkout a child record holds or a running T3 thread uses (here C:/worktrees/agento). With T3 unreadable only the records give folders, and every unrecorded t3-* checkout is kept anyway. A merged item's worktree in such a `t3-*` checkout is cleaned without naming its strand; other folders (coord-0132, plan-board-held) still need the strand named.

## 2026-12-09 09:31Z

Decided: (architecture) condition 4 needs subagent threads, which `t3 thread list` leaves out: the T3 snapshot now also carries the `childThreadId`s of running listed threads' subagent tasks (no extra calls on the board), and clean shows each only when an unrecorded t3-* candidate exists; one T3 can't show keeps every candidate. Grandchildren are not read. The sweep of unrecorded checkouts and the per-worktree listing run only without a number; with a number clean speaks of that item alone.

## 2026-12-09 09:31Z

Measured: the same dry run after the change (built CLI, read-only): 87 worktrees besides the main checkout, each on one line: 71 would be removed (63 unrecorded t3-* checkouts, the rest merged items'), 16 kept with reasons (4 Held items, uncommitted work, 3 outside any braid folder, this checkout, a planning PR open, one t3 checkout on an unmerged experiment branch). An idle (not running) thread's t3-* checkout counts as free under the user's rule 4.
