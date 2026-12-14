## 2026-12-14 17:47Z

Found: A base-build (b38c58a4) `clean 0074` dry run on everix, load 69 to 96, took 85 s and ended with "T3 could not be read (T3 didn't answer within 60 s)", so it removed nothing: 75 of the 75 records there have no folder, so since 0159/F's review fix `readItem` asks `thread show` for every other braid's old record (66) besides the 9 own ones (78 `t3 thread show` calls traced, 406 s summed). This, not the worktree checks, is what stood between `clean <id>` and "a few seconds".

## 2026-12-14 17:47Z

Decided: Ask T3 about another braid's folder-less record only when one signed-in `t3_thread_list` of every thread, any status, subagents included (about 3 to 4 s for 1900 threads; 2.7 s in the check) says it works (`working`, the same rule `thread show`'s answer is judged by) or does not list it; without the sign-in, `access: cli` or a failed call, ask all as before. Not the live-status list (0.7 s): a thread T3 shows completed with a pending task counts as working and that filter would miss it. Measured on everix: 65 of the 66 listed, 0 working, 1 unlisted and unknown to `thread show`. This changes how clean asks T3, which the brief allows because the target needs it. (architecture, decided myself.)

## 2026-12-14 17:47Z

Found: One worktree check in everix runs 33 `git` processes, 25 of them in its 5 submodules (5 each), about 20 s at load 96 (0.5 to 2 s per process). The submodule checks now walk HEAD, branches and tags once and read the stash from the ref files: 3 processes per submodule when nothing is lost, the old commands only when the walk finds something (to say which). A new test keeps a stash whose ref is packed, and fails without the packed-refs read.

## 2026-12-14 17:56Z

Plan: `braid clean 0074` dry runs only in everix (HEAD 1373f6aea1, read-only), 5 rounds of A / A' / B in seeded random order, a fresh process each, 31 s before each run so the 30 s GitHub and T3 caches expire. A and A' = build of b38c58a4 (braid branch with 0159/F), B = this branch. Readiness, both sides: 113 worktrees listed, 9 of braid 0074; T3 running, signed in; ancestry/blob/tree caches warm; OS disk cache warm; Node 26.13.0; load and free GB recorded before each run (other agents run tests on this machine). "Faster" needs non-overlapping ranges, a difference over the A/A spread and over 20 %; "a few seconds" is read as about 10 s or less. Expected: B well under A.

## 2026-12-14 20:07Z

Measured: `braid clean 0074` dry run on everix (9 worktrees), 5 interleaved rounds, load 38 to 79 % from other test runs and a game. Wall time: A (b38c58a4) median 104.4 s (79.0 to 209.0), A' 105.1 s (78.7 to 116.2), B 59.1 s (40.9 to 102.6); B/A 0.57, A/A spread of medians 0.7 %. The ranges overlap (B's two slowest rounds against A's fastest), so by the rule the verdict is "can't decide", and "a few seconds" is not met. A and A' each hit "T3 didn't answer within 60 s" in round 5 (they kept everything, so did less work); B never did. All 13 other outputs are byte-identical. Longest stretch without a line in B: 4.93 s.

## 2026-12-14 20:07Z

Measured: The nine checks of `clean 0074` alone, run through `CheckPool`, alternated: 6 workers 61.7, 63.9, 58.4, 63.5 s; 9 workers 40.8, 36.0, 33.9, 35.2 s, same answers. A one-item run now gets up to 12 workers; the whole-project run keeps 6.

## 2026-12-14 20:07Z

Measured: In one script with the T3 limit raised to 900 s, the whole-project dry run (412 s) and `clean 0074` (84 s) name braid 0074's items with the same 11 lines (diff empty apart from "(would ask you)"). With the normal 60 s limit the whole run timed out on T3 and kept all 113 worktrees (leftover 0088/B's cost). Everix untouched: `git status --porcelain` identical before and after, HEAD 1373f6aea1.
