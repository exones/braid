## 2026-12-13 03:58Z

Decided: The everix dry runs may write braid's own git-ignored .braid/ caches and fetch braid-requests (one remote-tracking ref); no --yes, no request or record opened or changed, tracked files and git status unchanged (PM for the user, curly-kitten-hwi5). Cold or warm cache state goes in each readiness table.

## 2026-12-13 06:04Z

Found: Where a dry run of braid clean spends its time in the everix project (105 worktrees, warm caches, A = main's build, trace with BRAID_TRACE_TIMES): about 22 s of reading, then 21 never-lose-work checks one after the other (65 to 90 s of a 120 s run; one check takes 2 to 45 s with the large submodules), then about 7 s and a 2 s fetch of braid-requests. The floor after the checks are parallel is therefore the reading, not the checks.

## 2026-12-13 06:04Z

Decided: Pool of 6 worker threads running the same synchronous worktreeKept, not async git calls. A second, async copy of the checks (submodules, status, head) would be a second place for a never-lose-work rule to differ; the workers keep one source of truth, and worktreeKept stays synchronous for braid start and accept (no caller moved). The candidates are found by a first pass of the dry run that records which worktrees get asked about (they are decided inline, in six places), handing each to the pool as it is found; the second pass reuses that read, answers from the pool and prints the same lines in the same order. Rejected: checking every listed worktree up front (105 instead of 21) and deferring the decisions (a rewrite of the six call sites).

## 2026-12-13 06:04Z

Tried: Two full passes without sharing the read. The first pass read everything again (B 265 s against A 320 s, 113 s against 121 s warm): the second read and the per-thread T3 shows cost as much as the checks saved. Fixed by seeding the second pass with the first pass's read, memoising the T3 show per thread and mergedTip per tip for the dry run, and starting each worker check the moment the first pass finds the worktree (it overlaps the reading).

## 2026-12-13 06:04Z

Measured: Dry run of braid clean in the everix project, 5 interleaved runs each of A (main, e3af4ba6), A (again, A/A) and B (this branch, c278dd53), machine load 6 to 85 percent from other agents, caches warm. Wall time: A median 119.8 s (116.1 to 141.7), A again 124.6 s (122.3 to 136.6), B 85.1 s (82.0 to 95.2); B over A median ratio 0.71, ranges do not overlap, A/A spread 4 percent. Longest stretch without a stderr line: A 22.9 s, B 12.9 s (11.6 to 19.0). Output byte-identical in all 30 runs. The target of 10 to 20 s and of no stretch over 5 s is not met: B is faster, not fast.

## 2026-12-13 06:05Z

Found: The dry run in everix wrote only braid's own files: .braid/*-cache.json (ancestry, blob, github, t3, tree) and notified.json changed size, the braid-requests remote-tracking ref was fetched; git status and tracked files are unchanged, no request or record was opened (the output only says would). notified.json is not a clean cache: a running board or another agent probably wrote it; not proven.
