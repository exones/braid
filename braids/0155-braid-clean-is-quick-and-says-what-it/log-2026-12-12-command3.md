## 2026-12-12 15:36Z

Decided: Sizes only on request. The user, via the PM, 2026-12-12: "For the braid clean measuring size we can just have a special switch for that in CLI and don't run it by default when we just want to clean what we've just finished." So clean measures no sizes by default and --sizes measures each kept folder once per run (output and request). Also "If you can make it even faster, I'm all for." (target 10-20 s dry run) and "braid clean yes is like 'everything is bad, clean all' but it shouldn't happen each time" (skills now say braid clean <id> --yes).

## 2026-12-12 15:36Z

Found: On Node 26.13.0 loading node:sqlite prints no ExperimentalWarning here, so the user's warning could not be reproduced. The fix is a filter (src/quiet-warnings.ts, imported first by cli.ts) that drops only the SQLite one, tested with a synthetic emitWarning.

## 2026-12-12 15:36Z

Measured: synthetic fixture (8000-file submodule, 2 merged items, 90 unrelated worktrees, Windows, noisy; run/measure.ts). main: dry whole project 8.2 s, dry braid clean 0001/A 3.6 s, --yes one item 35.9 s, --yes whole 40.0 s. This branch: dry whole 15.8 s (cold first run; a later dry run 9.0 s), dry scoped 2.3 s, --yes one item 37.0 s, --yes whole 34.9 s. The --yes time is dominated by deleting the worktree (git worktree remove --force), not by the checks. The fixture does not reproduce the big project's 150 s size walk or 60 s of per-submodule status, so no claim of a 10-20 s dry run there.

## 2026-12-12 15:36Z

Decided: Not done in this PR: a bounded parallel pool for the per-worktree checks, and an item-scoped GitHub/T3 read for braid clean <id>. Both reach into read() and clean's read part, which braid 0152 is changing; doing them here would collide and grow the item past tier S. Proposed as follow-up.

## 2026-12-12 17:52Z

Measured: on top of main acd743f (0152), same synthetic fixture: dry whole 9.6 s -> 5.0 s, dry clean 0001/A 2.5 -> 1.4 s, --yes clean 0001/A 48.2 -> 25.0 s, --yes whole 44.2 -> 24.6 s (one run each, load differed, deletion dominates --yes). Decided: stop at merge plus re-measure; the parallel pool and the item-scoped read stay out as clearly past half a day (synchronous checks interleaved with decisions; read() builds all cards from one project read).

## 2026-12-12 18:53Z

Decided: Split the two half-done Completion boxes (the PM, q-wylo A): the done halves are ticked; the 10-20 s big-project dry run via parallel worktree checks and the item-only read for braid clean <id> moved to leftover 2026-12-12-ushq.
