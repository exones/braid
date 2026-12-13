## 2026-12-13 06:35Z

Found: Cause of "T3 could not be read (T3 didn't answer within 60 s)" in `braid clean <id>`. `clean` calls `read()`, which calls `readT3` for the whole project: one `thread list` (1.8 s) plus one `thread show` for every running thread and for every recorded review/worker/researcher of every item that was not seen finished (the finished memo lives in the process only, so a CLI run asks for all). In the everix project that is 79 `thread show` calls, 6 at a time: 17 to 20 s on a quiet T3 (`node temp/t3time.mjs`, 4 runs: 15.9, 17.0, 19.9, 20.4 s; single calls 1.2 s mean, up to 3 s). The read is bounded by `T3_LIMIT_MS` = 60 s, so it times out when T3 answers about 3x slower, as when other agents load it (inferred: I could not make T3 slow on demand); two `clean <id>` in a row each pay it again (the 30 s t3-cache is per call and the next run starts after). More concurrency does not help: 16 at a time gave 14.9 and 15.6 s against 17.0 and 19.9 s at 6, with each call twice as slow (T3 serves them one after the other), so the whole-project floor is the number of calls (0088/B), not the width. For `clean <id>` only that item's records need a `show`: the other 70+ calls are not needed to decide its folders.

## 2026-12-13 06:35Z

Found: On this branch (0159/E merged) `braid clean <id>` fails: "no braid 0074 (braid clean takes a braid number)" after 47 s of work. The two-pass dry run reads `worldOf(first, number, live)` with `live = []` when a number is given, so pass 2 finds no braid. E tested only the whole-project run. The item path of this strand replaces that code path; a test pins it. Main (no pool) gives 60.7 s for `clean 0074` in everix (9 worktrees, 26.6 s longest silent stretch).

## 2026-12-13 08:25Z

Plan: Dry runs only, in the everix project (HEAD 2f9677f8, 109 worktrees listed, T3 running, no `--yes`), interleaved A / A' / B in a seeded random order per round, fresh process each. A and A' are main's build (55228284), B is this branch (35a3a49c + docs; `run/matrix.mjs`). `braid clean 0074` (9 worktrees, the item with most): 5 rounds. Whole-project: planned 5 rounds, stopped after 3 (an A run takes 4 to 5 minutes on this machine now). Caches: `.braid/` ancestry, blob and tree caches warm, github and t3 caches (30 s) expired between runs. Expected: item run well under main's 57 s; whole run not near 10 to 20 s (the checks are most of it).

## 2026-12-13 08:25Z

Measured: `braid clean 0074` dry run in everix, 5 interleaved rounds per variant. Wall time: A (main) median 57.1 s (45.8 to 66.4), A' (main again) 58.4 s (52.3 to 80.9), B (this branch) 26.6 s (20.8 to 30.0); B/A 0.47, B/A' 0.46, A/A spread 2.3 percent, ranges do not overlap, so B is faster. Longest stretch with no stderr line: A 21.3 s (12.3 to 25.9), B 4.7 s (4.68 to 4.72). The stdout of all 15 runs is byte-identical (one hash). No T3 timeout in the 5 B runs in a row. Load before each run 19 to 83 percent from other agents. Not "a few seconds": about 8 s of B is the read, the rest is the never-lose-work checks of 9 worktrees (2 to 13 s each, 6 at a time).

## 2026-12-13 08:25Z

Measured: Whole-project `braid clean` dry run in everix, 3 interleaved rounds per variant (the matrix was stopped after round 3). A (main) 298.9 s median (221.2 to 334.8), A' 226.0 s (216.2 to 260.0), B 114.5 s (110.6 to 143.8); B/A 0.38, B/A' 0.51; the A/A spread is 32 percent (load 9 to 96 percent), the ranges of B and A do not overlap (B max 143.8 < A min 216.2). Longest silent stretch: A 22.4 to 35.5 s, B 4.9 to 5.0 s. B is faster, and far from 10 to 20 s: in a B run (progress timestamps) the read ends at 23.5 s, 17 s more go to the first pass's synchronous `for-each-ref --merged` calls (12 of them, 0.6 to 2.2 s each), then the 58 checks of the pool take until 118 s. A, A' and B differ in their text only where 0159/A to D changed it; against the build of this branch before F (080f6637) the stdout of B is identical, line for line, twice (C1, C2 around B), so F changes no decision.

## 2026-12-13 08:25Z

Found: The pass-2 time E could not place (12 to 20 s of per-worktree work that is not a check) is `parentsCheckout`: it asked T3 `thread show <parent>` for every record, in each pass, unmemoized, 1 s each; for `clean 0074` pass 2 fell from 9 s to 0.2 s once the answers are kept. Found by timing the synchronous child processes of the main thread (`run/spytrace.mjs`: none in pass 2) and then reading `reviewThreads`. Also: the read's 79 `thread show` answers were not reused by the item loops (they ran `runT3` directly, one after the other, about 40 s in a whole run, 1 s each), and a third of the records ask about threads T3 does not know, whose error answer the 30 s cache never keeps, so each was asked again each time. The fix keeps every `thread list`/`thread show` answer, failures included, for one dry run.

## 2026-12-13 08:25Z

Found: `braid clean <number>` printed nothing until its first check because `readInputs` awaits GitHub and T3 before it reads the braids, and `readPrStates`/`loadLiveBraids` block the main thread in synchronous git calls, so a timer on the main thread could not speak. A worker thread now writes the heartbeat itself (`fs.writeSync(2)`), touched by every progress line; the longest silent stretch went from 21 to 29 s (main) to 4.7 s (item) and 5.0 s (whole). Tested in a child process: one line when the main thread is blocked for 5.5 s, none while it talks.

## 2026-12-13 08:25Z

Decided: The 10 to 20 s target for the whole-project dry run and the "few seconds" for `clean <id>` are not reachable inside this strand, and the boxes stay open: what is left is (1) T3: 79 `thread show` calls, about 20 s even with 16 at a time (T3 serves them one after the other): 0088/B; (2) about 13 s of synchronous `for-each-ref --merged` in the first pass (one listing per base commit, 1 to 2 s each): a later item could prefetch them in parallel or answer with `merge-base --is-ancestor`; (3) the checks themselves, 58 worktrees in everix now, 6 at a time, 78 s for the tail of a whole run and 13 s for the 9 of `clean 0074`: 0159/E's pool or a later one (fewer checks by skipping worktrees whose HEAD and index are unchanged since a past clean, or a larger pool where the disk allows it). Scope kept: nothing widened. (quality/scope, decided myself.)

## 2026-12-13 08:25Z

Decided: The item run does not see a recorded thread of another braid that runs in this braid's checkout and that T3's thread list does not show (a subagent): `holder` takes running threads from the shows of the running listed threads and of this braid's records only. `othersOf` still holds every record's folder from the local records, so a checkout another braid's recorded child owns stays kept. The whole-project run is unchanged. I chose it because the brief asks for T3 questions about the item's threads only and "T3 unreadable keeps" stays; logged in D0159.3. (architecture, decided myself.)

## 2026-12-13 08:47Z

Decided: Closed the item run's gap (review of PR #564): `readItem` also asks T3 about other braids' records that name no folder, so a running thread of an old record in this braid's checkout holds it as in the whole run; records with a folder stay held by `othersOf`. Test fails without it (checked by removing the condition in dist). Cached-error preview left as is (unchanged behaviour, in report.md). (architecture, decided myself.)
