# 0097/T: The board keeps 0097/D's useful half

**Result: 0097's load box holds. The rest of 0097/D stays.** On one GitHub runner, beside three gates and on the made-up data of 0097/S, the board with what is left of 0097/D (commit R) is **better** than without 0097/D in the p99 of the event loop's delay (32 and 30 ms against 40 and 40) and **can't decide** in the p99 of `/`, `/api/projects`, `/api/all` and `/api/metrics`. No value is worse. **There are two runs a side:** this is an indication by the rule fixed before the run, not a proof.

## The result

[Run 51559159008](https://github.com/exones/braid/actions/runs/51559159008) (head 2f3b900c9, 2026-12-24 09:49 to 11:19 UTC; its artifacts are kept until 2027-03-24), job `main`, which decides. A is 8c34ba27 (without 0097/D), B is R, d5c0d8da1. Runs in the order A1, B1, A2, B2. p99 in ms.

| Value | A1 | A2 | B1 | B2 | d = \|A1 − A2\| | Verdict of B |
| --- | --- | --- | --- | --- | --- | --- |
| loop delay | 40 | 40 | 32 | 30 | 0 | **better** |
| `/` | 76 | 118 | 82 | 133 | 42 | can't decide |
| `/api/projects` | 77 | 279 | 121 | 173 | 202 | can't decide |
| `/api/all` | 91 | 286 | 140 | 183 | 195 | can't decide |
| `/api/metrics` | 215 | 287 | 141 | 183 | 72 | can't decide |

447 answers a path in each run, all 200. The rule, word for word from 0097/S and committed before the run: `run/before.md`. `sum.mjs`'s whole output: `run/results/main/summary.txt`.

What the result doesn't say:

- **The answer times are not shown to be better, nor to be the same.** A's two runs differ by up to 202 ms (A2 has a slower tail), so a difference of that size on a path would not show.
- The loop's verdict rests on A's two runs giving the same whole millisecond (d = 0). B's runs are 8 to 10 ms below them; in 0097/S's run d was 4 ms.
- The median of `/api/all` and `/api/metrics` is 10 to 11 ms in B and 16 to 17 in A. The rule doesn't use it.
- It is not the user's computer, not a signed-in board, not the user's data and not the first minute after a start, as in 0097/S.

Known bad case (side A, a 2 s blocking step once a minute, 4 minutes measured): the loop's maximum was 2178 ms against 1203 to 1434 without the step, and the pages' p99 1221 to 1428 ms against 76 to 287. The tools show a bad board. As in 0097/S it did not move the loop's p99 (44 ms).

Job `scan` (informs only; Defender's scanning on, a start of `git` 2.78 ms against 1.74):

| Value | A1 | A2 | B1 | B2 | d | Verdict of B |
| --- | --- | --- | --- | --- | --- | --- |
| loop delay | 92 | 94 | 77 | 78 | 2 | better |
| `/` | 380 | 467 | 310 | 376 | 87 | can't decide |
| `/api/projects` | 380 | 469 | 311 | 372 | 89 | can't decide |
| `/api/all` | 480 | 594 | 330 | 376 | 114 | can't decide |
| `/api/metrics` | 509 | 595 | 330 | 421 | 86 | better |

## Readiness, both sides

Job `main`, as measured (expected: `run/before.md`):

| Fact | A1 | B1 | A2 | B2 | Must be equal |
| --- | --- | --- | --- | --- | --- |
| commit | 8c34ba27 | d5c0d8da | 8c34ba27 | d5c0d8da | no, the sides |
| data | made up, seed 1 | the same | the same | the same | yes |
| machine | `windows-latest`, 4 cores, 16 GB, Node 26.15.1, one job | the same | the same | the same | yes |
| stub delays | `gh` 1.5 s, `t3 thread list` 2 s, other `t3` 0.5 s | the same | the same | the same | yes |
| T3 | signed out, `t3` stub | the same | the same | the same | yes |
| gates running, median | 3 | 3 | 3 | 3 | yes |
| CPU, median; processor queue, median | 100 %; 10 | 100 %; 10 | 100 %; 12 | 100 %; 10 | yes |
| free memory, median; free disk | 12.0 GB; 218 GB | 12.0; 218 | 11.7; 218 | 11.6; 218 | yes |
| refreshes (project reads, whole run) | 159 | 160 | 160 | 160 | result |
| stub calls (`gh`, `t3`); unknown | 4243 (167, 4076); 0 | 4243 (164, 4079); 0 | 4289 (164, 4125); 0 | 4243 (164, 4079); 0 | result |
| processes the board's loop starts a minute | 424 | 419 | 444 | 439 | yes |
| one start on the loop, mean | 4.2 ms | 4.0 ms | 3.9 ms | 3.7 ms | yes |
| gates finished (seconds each) | 6 (451 to 507) | 6 (432 to 461) | 6 (442 to 454) | 6 (397 to 417) | load: see below |
| gate runs that failed a test | 0 | 1 of 6 | 0 | 1 of 6 | see below |
| 0097/D's loop-delay log line, one a minute | none | **on** | none | **on** | no, only B has it |

`board.mjs` sets `BRAID_BOARD_TIMINGS=1`, which in B also starts 0097/D's own loop-delay monitor. An effect of it on the measured value isn't excluded in either direction, also not in B's favour: the medians show none (per-minute p50 about 25.7 ms on both sides), but B's gain is in the tail, which the data can't split between B's code and this monitor (corrected after the [review](https://github.com/exones/braid/pull/797#issuecomment-8031408558)).

Two rows are not alike, and neither changes a setup row:

- **The gates ran shorter beside B,** most in B2 (397 to 417 s against 442 to 454 in A2). Over the job they mostly got shorter with time, in the order of the runs, and they run side A's code in every run. So part of it is the runner drifting; how much is B's board taking less from them can't be told. CPU and queue are alike.
- **One gate run of B1 and one of B2 failed** `braid board serves the built page and nothing outside it` (`ECONNRESET`), B2's also the favicon test beside it. These are side A's tests on side A's code, beside the board under test. In `scan`, gate runs beside A failed too (A1, A2), so it isn't B's doing (inferred: a flake under load).

## What stayed and what went

| Part of 0097/D | | Files |
| --- | --- | --- |
| Processes start in a worker thread | **out** | `src/braids/offthread.ts`, `offthread-worker.ts` (deleted); `processesOffThread` in `src/commands/board.ts`; `src/board/github.ts`, `t3.ts`, `tailnet.ts`, `src/braids/gitio.ts` |
| `git cat-file --batch` in the queue of four | **out** | `src/braids/gitio.ts` |
| Asynchronous read of static files | **out** | `src/commands/board.ts` |
| JSON written once per snapshot | kept | `src/commands/board.ts` |
| `.braid/resumed.json` read at most twice per programme | kept | `src/board/inputs.ts`, `programme.ts` |
| Metrics page without the table count, its view kept | kept | `src/board/metrics.ts`, `src/trace/fingerprint.ts`, `src/commands/board.ts` |
| Asynchronous last steps of a refresh, snooze record in its own worker | kept | `src/braids/snoozes.ts`, `snooze-worker.ts`, `src/commands/snooze.ts`, `handoff.ts`, `src/board/snoozetell.ts`, `valve.ts` |
| Log line on the loop's delay | kept | `src/board/loop-delay.ts`, `src/commands/board.ts` |
| Thread reads over the `t3` command line (12 at first, missing ones remembered) and what keeps Hold, pause, Go and Release safe | kept | `src/board/t3.ts`, `held-moves.ts`, `holdall.ts`, `holding.ts`, `model.ts`, `steerer.ts`, `switch.ts` |

R is one commit, d5c0d8da1, whose only parent is 326a163ce. 0097/P was merged with it and is whole; the one conflict, in `runGhAsync`, keeps R's `execFile` and 0097/P's `traceEnd`.

Tests:

- `test/board-offthread.test.ts` is deleted: four of its five tests were of the worker thread. The fifth, of the loop-delay log line, moved to `test/board-loop.test.ts`.
- `test/board-loop.test.ts`: the refresh test no longer asserts that no static file is read synchronously, and its name and the file's header say so.

Docs: `docs/board.md` updated (the worker thread's sentences are gone, a process start is named again among what blocks). Unchanged, as they describe none of the three parts: `README.md`, `docs/getting-started.md`, `docs/cli.md`, `docs/autonomy.md`, the CLI's help, `docs/development.md`, `docs/decisions.md` (the user decided nothing new here), `docs/braids-format.md`, `docs/roadmap.md`, `docs/npm-distribution.md`.

Decisions: the PM's, fuzzy-monkey-0dmz (remove or keep, one run); the coordinator's, that the asynchronous static read goes too. Mine: the log line's test moved to `board-loop.test.ts`.

0097/D's two runs on the user's computer, on unfinished code, one run each, are a hint only; they measured the worker thread, which is out.

For later items:
- `test/board.test.ts`, "serves the built page" and the favicon test beside it, failed with `ECONNRESET` on a loaded runner (above): find out whether the test or the board closes the connection.
- The old limits, holding nothing back: with three gates on the user's computer and a copy of the real data, the loop's delay under 200 ms and `/`, `/api/projects`, `/api/all` and `/api/metrics` within 1 s, each at p99 over 15 minutes, once heavy runs are allowed there again.
- A process start still holds the board's loop (about 4 ms each on the runner, about 38 ms measured by 0097/D on the user's computer). The worker thread that took it away made the board slower on the runner (0097/S); why was not found.

Needs the user: none

## Impact

- components: the board. It starts its processes on its own thread again and reads static files synchronously, as before 0097/D; the rest of 0097/D stays. The commands are unchanged against `main`; against the braid branch before this strand, `git cat-file --batch` runs outside the queue of four again in them too.
- docs: `docs/board.md`, "Refresh".

## Verified

- R's diff: its only parent is 326a163ce; `git diff 8c34ba27 d5c0d8da1 -- src/braids/gitio.ts src/board/github.ts src/board/tailnet.ts` is empty; `git grep -n "offthread\|runProcess\|processesOffThread" d5c0d8da1 -- src test docs web scripts` finds nothing; `git diff 8c34ba27 d5c0d8da1 -- src/commands/board.ts` changes no line with `readFileSync`, `statSync` or `existsSync`.
- 0097/P is whole: the added and removed lines of `git diff 326a163ce e6d0a884 -- src test web docs` and of `git diff d5c0d8da1 2ba0dd090 -- src test web docs` are the same.
- Type check and build: `npm run typecheck` and `npm run build`, both exit 0, at 2ba0dd090.
- CI's full suite at 1d622e30 (no file outside `braids/` changed since), run https://github.com/exones/braid/actions/runs/51553519396: Windows 2653 tests, 2652 passed, 0 failed, 1 skipped; Ubuntu 2653 tests, 2649 passed, 0 failed, 4 skipped.
- Readiness and rule fixed before the run: `run/before.md`, commit 767377739, before the workflow was pushed.
- The workflow differs from 0097/S's in side B, the names and the header comment: `diff` of `run/load.yml` against 0097/S's.
- The verdicts and the tables: `run/results/main/` and `run/results/scan/` (`summary.txt` from `sum.mjs`, `rows.txt` from 0097/S's `rows.mjs`, `startcost.txt`, the machine samples and gate results in `*.load.jsonl`). Spaces at the ends of lines are removed.
- The known bad case: run `bad` in `run/results/main/summary.txt`.
- The failed gate tests: their names and `ECONNRESET` in the gate logs of artifacts `load-runs-main` and `load-runs-scan`; their exit codes in `*.load.jsonl`.

## Assumed or not checked

- Not excluded: the loop-delay log line's own timer, which only B runs, moved B's loop value a little, in either direction (the review).
- inferred: the failed gate tests are a flake under load, not caused by either side.
- assumed: the made-up data loads the board as a real project of that size would (as in 0097/S).
- Not measured: the board on the user's computer, signed in, or in the first minute after a start.
- No test ran on the user's computer for this item; CI is the proof.
