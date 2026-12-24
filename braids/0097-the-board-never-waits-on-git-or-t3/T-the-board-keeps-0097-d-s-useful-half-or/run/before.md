# 0097/T: fixed before the run

Committed before the workflow was pushed. A is `8c34ba2735dc6a703bb3694afd6e5cffadc75b8b` (without 0097/D, as in 0097/S). **B is R, `d5c0d8da1c47787d613049f9bd8befcd93f4ce90`** (0097/D without the worker thread, the capped `cat-file` and the asynchronous static read), not the `326a163c` that the rule's text below names. Everything else is 0097/S's: `load.yml` beside this file differs from 0097/S's only in side B, the names and the header comment.

## The rule, word for word from 0097/S's report

- Values: the p99 of the loop's delay over the measured window, and the p99 of `/`, `/api/projects`, `/api/all` and `/api/metrics`.
- Runs: A, B, A, B in one job, each 4 minutes of settling and 15 measured, beside three gates. A is 8c34ba27 (without 0097/D), B is 326a163c (with it).
- For each value, with d = |A1 − A2|: B is **better** when both of B's runs are below min(A1, A2) − d, **worse** when both are above max(A1, A2) + d, else **can't decide**. `run/sum.mjs` prints it.
- A run with fewer than 400 answers on a path, or more than 5 % of them not 200, can't be judged.
- The box holds only if none of the five is worse and at least one is better. Only the job `main` decides it.

If the box doesn't hold, for any reason, "can't decide" and "nothing worse, nothing better" included, 0097/D goes out completely (the brief).

## Readiness, expected on both sides (job `main`)

| Fact | A | B | Must be equal |
| --- | --- | --- | --- |
| commit, built with `npm ci` and `npm run build` in the job | 8c34ba27 | d5c0d8da1 | no, the sides |
| data | made up, seed 1 (`data.mjs`), made once in the job | the same | yes |
| reset | 4 minutes of settling, a fresh board process per run | the same | yes |
| machine | `windows-latest`, 4 cores, 16 GB, Node 26, one job, one runner | the same | yes |
| order | A1, B1, A2, B2, after the known bad case on A | | |
| stub delays | `gh` 1.5 s, `t3 thread list` 2 s, other `t3` 0.5 s | the same | yes |
| T3 | signed out, `t3` stub | the same | yes |
| gates beside the board | 3 | 3 | yes |
| CPU, processor queue, free memory and disk | as 0097/S: 100 %, about 11, 12 GB, 145 GB | the same | yes |
| refreshes, stub calls | about 160, about 4,200 | the same | result |
| process starts | on the board's loop | on the board's loop | yes |
| loop-delay log line (0097/D's own monitor, one line a minute) | none | **only B has it** (`board.mjs` sets `BRAID_BOARD_TIMINGS=1`) | no; cost inferred negligible |

The known bad case (a 2 s blocking step once a minute, side A) must show in the loop's maximum and the pages' p99; if it doesn't, the tools can't judge.
