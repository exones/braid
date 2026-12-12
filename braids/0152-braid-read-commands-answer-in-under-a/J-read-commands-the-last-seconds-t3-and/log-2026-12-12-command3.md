## 2026-12-12 06:12Z

Measured: causes 0152/I left inferred, this repository, base build 36431675, a spy over child processes (run/spy.mjs, run/spy-base-*.jsonl; machine loud, so single runs). `check`: 10 synchronous git starts take 0.66 to 1.07 s of 0.98 to 1.42 s total, so git starts are the cause (measured, not inferred). `requests`: `ls-remote` 0.5 to 1.4 s and `fetch` 0.6 to 1.05 s per run (also alone in five repeats, run/net.mjs-style loop: ls-remote 0.49 to 0.63 s, fetch 0.61 to 1.05 s) of 2.6 to 7.3 s total: the network split is about 1.4 to 2.1 s for the two, over 1 s alone. `status` warm GitHub: `t3 thread list` alone is 0.8 to 1.1 s and each `thread show` 0.45 to 0.65 s; a batched list cannot work (the list has no worktreePath, branch, pendingRequestCount or activeRunId, and itself costs 1 s), so a 30 s cache is the only way under 1 s for the T3 part.

## 2026-12-12 06:12Z

Tried: `%(ahead-behind:HEAD)` in the branch listing to drop the per-target `for-each-ref --merged` processes. It computes counts, not just reachability: on this repository (38 braid refs) the listing goes from 73 ms to 240 ms, which costs more than the one `--merged` start (60 to 90 ms) it would replace. Kept `--merged`; instead answers are kept between runs (a commit pair's ancestry never changes), see the ancestry cache.
