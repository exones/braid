## 2026-12-06 12:23Z

Found: In-process split of one `/api/metrics?days=7` (default programme, build 741ba9bf = main after #509, copy of the real trace database: 44.5 MB, 107,945 calls, 2,904 threads; machine shared, CPU 45-80% from other agents): total 1.6-3.1 s over three runs, of which `tilesOf` 1.4-2.6 s (each of its metrics reads the same calls again: `readEffectiveNow` self time 1.2 s of 8.7 s profiled, `grouped` 0.6 s, `cacheHitRate`/`coordinationRatio`/`coldRereads` 0.3-0.4 s each, GC 0.7 s), `calibrateAll` 0.37-0.54 s, `dailyByRole` 0.11-0.18 s, `braidRows` 0.04-0.13 s, JSON 0.1 ms (7 KB). Item facts (cold, `gh pr list --limit 1000` by `spawnSync` plus git) add 3.7-4.8 s and block the board event loop for that time (5 minute cache). SQL itself is not the cost; it is compute over the call rows, repeated per metric. Records: run/split.mjs, run/profsum.mjs.

## 2026-12-06 12:23Z

Found: Cost grows far faster than the range: in-process `metricsView`, same data and facts given, default programme 7 days 2.3-3.1 s, 14 days 13.8 s, `all` programmes 7 days 19.6 s, `all` 14 days 95 s, default 7 days with compare=1 8.0 s. Through the board at 741ba9bf: cold open of the 7-day Overview 6-9 s, the `all` switch 11-21 s, the 14-day switch 10-18 s (single runs while the A/A matrix was not yet run). The superlinear growth points at the quadratic grouping (`grouped` builds `[...old, c]`) and per-call work over every call of a group, not at SQL. Records: run/views.mjs.

## 2026-12-06 12:23Z

Found: Collect does not block the board on this machine. Isolated board (build 741ba9bf, copy of the real 44.5 MB trace database and a copy of the real 4.4 GB T3 database, BRAID_T3_DB at the copy): `braid trace collect` run alone took 205 s with nothing new (199 s in `collectMessages`, one synchronous SQL pass over the T3 messages), but the board starts it as a child process (src/trace/ticker.ts) 30 s after it starts. While it ran (about 2 min polled once a second), `/api/metrics/control` and `/api/all` answered in about 7 ms and the board event loop stalled at most 0.7 s (probe run/lagprobe.mjs); the board reading the T3 database itself (`readT3Usage`, every 60 s) takes 0.6-1.0 s. The 470 s trivial request the PM saw is not reproduced here; what blocks the board is its own synchronous work: the first feed read (a 13 s and a 4 s stall, then 32 s for the first `/api/all` right after start, run/lagprobe) and the metrics computations (stalls of 10-21 s equal to the request time). Not measured: collect while it has new rows to write to the trace database, and the installed board of the PM (not touched).

## 2026-12-06 13:26Z

Measured: Before, build 741ba9bf (main with #509 merged, no change of mine), headless Chromium against an isolated board (copy of the real trace database, 44.5 MB, 107,945 calls; copy of the 4.4 GB T3 database; 24-thread machine shared with other agents, CPU 20-76% before each run, 200+ GB free). Two matrices of the same build (A and A2 copies, run in one random order each, 5 + 5 runs, order in run/before-AA.jsonl). A/A: A and A2 medians differ by 17% (cold-open), 41% (switch-days), 29% (switch-prog), warm-open 5.5 s against 10.2 s, so spread is large on this machine; a 10x effect is far outside it. Pooled 10 runs, median and range: cold-open 8.2 s (6.5-12.3); warm-open 6.4 s (2.2-26.9); days switch 7 to 14 days 19.3 s (10.2-26.6); programme switch to all 23.3 s (17.2-32.5). Server time per request (fresh=1): metrics?days=7 3.2 s (2.1-20.2); with compare=1 10.7 s (8.3-18.8); drill 0.28 s; control 13 ms. 10x targets from these medians: cold-open 0.8 s, warm-open 0.6 s, days switch 1.9 s, programme switch 2.3 s. Method: run/measure.mjs, run/matrix.mjs; first runs of the matrix were lost to a POSIX path in the second variant (ECONNREFUSED) and redone, not counted.

## 2026-12-06 17:25Z

Measured: Final interleaved matrix (seed 146, 15 runs, A base b59feb19 and A2 = same build, B = c4304d08; 5 runs each, isolated board on a copy of the trace db, machine load 35-95% before runs; results run/final.jsonl, ratios run/ratios.mjs). Medians in ms, A / A2 / B: cold-open 9895 / 8456 / 722 (13.0x pooled), warm-open 3996 / 3214 / 378 (9.6x pooled; 10.6x vs A, 8.5x vs A2), switch-days 27810 / 19207 / 706 (30.6x), switch-prog 24094 / 18377 / 503 (40.3x). B's and the base's ranges never overlap. The A/A spread is 17-45%, so the machine is noisy. Verdict: faster in all four; at least 10x for cold and both switches; warm-open is just under 10x pooled, so can't decide if it is 10x.

## 2026-12-06 17:25Z

Found: The board's own feed refresh spawns many git and gh processes synchronously, which stalls the event loop for seconds on Windows, and a Metrics request waits behind it. Capping git at 4 at once cut the worst stall from about 15 s to about 1 s. The trace collect is a child process and does not block the page (stalls up to 0.7 s). mergedStrandSpend also read the whole call history to price a few strands; it now reads only those strands' braids. Follow-up proposal: fewer or off-thread spawns in the feed refresh (outside the metrics files).

## 2026-12-06 17:25Z

Decided: Item facts (gh pr list, git) are read in a worker thread with stale-while-revalidate and a pending state the page retries; git is capped at 4 at once; the calibration and the page's reads are kept in the process while the trace db fingerprint is unchanged; a 5 s timer redoes them after a collect writes. No schema change and no collect redesign, so no stop case.

## 2026-12-06 21:31Z

Measured: The warm open of the earlier build (9c60b12d) was 6.2x in a 10-run matrix on a loaded machine (3158 / 3106 vs 506 ms; load 14-98%, never quiet: other agents use this machine, a wait for under 40% CPU did not get there in 10 minutes). Its warm request took 200-520 ms server time though the view takes 40-70 ms in process; run/lagprobe.mjs showed the board's own feed refresh stalling the event loop 0.2-1.6 s, and a cached answer took 7 ms. So the biggest remaining part was waiting behind those stalls, not computing.

## 2026-12-06 21:31Z

Measured: Final matrix at 8fc3bbdd (warm timer now also keeps the answer to /api/metrics?days=7 ready; run/warm10-final.jsonl, 10 runs per side, A has 9; machine load 14-98%). Medians ms, A / A2 / B: cold-open 6789 / 8757 / 528 (15.3x pooled), warm-open 2516 / 2395 / 126 (20.0x), switch-days 17456 / 13682 / 660 (22.0x), switch-prog 18165 / 15275 / 383 (41.3x). Ranges of B and base do not overlap; A/A spread 5-29%. Verdict: 10x met in all four cases. Equality at this head: 26 answers, 0 differences; known bad case 94; tiles-vs-stats ok (run/equal-final.txt).

## 2026-12-06 21:45Z

Decided: The PM's answer thirsty-potato-7ij6 (option A): warm means 'reopened later, as the board serves it', so the answer the board keeps ready counts as warm (the brief's After box and Already decided said 'past the 20 s answer cache'). Conditions: cold is measured with the kept answer not yet filled and must reach 10x on its own, and the default answer is kept ready only while the page is in use (a request in the last 5 minutes). Applied to the brief; the code gates the warm timer on use.

## 2026-12-07 00:51Z

Measured: Cold with the kept answer not yet filled, and the final matrix at 1d2946c0 (run/final-gated.jsonl, 10 runs per side per case, interleaved, load 12-97%). The first try (1f2d07b6: no read at all before the first request) gave cold 1320 vs 9662/11977 ms, 8.6x pooled, so the first warm tick after the start still reads once. Final, medians ms A / A2 / B: cold 6680 / 8328 / 508 (14.8x pooled), warm 2360 / 2941 / 109 (24.8x), switch-days 13693 / 14088 / 725 (19.2x), switch-prog 14651 / 14303 / 380 (38.6x); B's ranges do not overlap the base's. Cold is the request that computes the answer: the board keeps it ready only after a page request. Equality 0 of 26 differences, known bad case 94, tiles-vs-stats ok. Gate 190 pass.

## 2026-12-07 01:07Z

Fixed: The warm timer kept itself going: it refreshed the default answer through kept(), which marks the page in use, so after one request the warming never stopped. The timer now calls an internal keep() that does not mark use; only a page request does. Two tests: the timer alone for 6 minutes after one request stops refreshing (fails on the old code), and the start-time read happens once (counted). No change on the request path, so no new speed matrix. Gate 192 pass.
