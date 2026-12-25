# 0097/S: The board under load, measured on a GitHub runner

**Result: the box in 0097's brief is not met.** On the runner, the board with 0097/D is **worse** for the loop's p99 and for the p99 of `/`, `/api/projects` and `/api/all`, and **can't decide** for `/api/metrics`. None of the five is better. **There are two runs a side:** this is an indication by the rule fixed before the run, not a proof.

## Verdict

[Run 51534798663](https://github.com/exones/braid/actions/runs/51534798663) (head 232d2a17b, 2026-12-24 07:19 to 08:50 UTC; its artifacts are kept until 2027-03-24), job `main`, which decides. p99 in ms; A is 8c34ba27 (without 0097/D), B is 326a163c (with it). Runs in the order A1, B1, A2, B2.

| Value | A1 | A2 | B1 | B2 | d = \|A1 − A2\| | Verdict of B |
| --- | --- | --- | --- | --- | --- | --- |
| loop delay | 41 | 45 | 77 | 77 | 4 | **worse** |
| `/` | 123 | 127 | 241 | 237 | 4 | **worse** |
| `/api/projects` | 124 | 134 | 182 | 165 | 10 | **worse** |
| `/api/all` | 135 | 141 | 201 | 207 | 6 | **worse** |
| `/api/metrics` | 188 | 156 | 196 | 192 | 32 | **can't decide** |

447 answers a path in each run, all 200. Full table: `run/results/main/summary.txt`. Spaces at the ends of lines were removed from the `summary.txt` and `startcost.txt` files of both jobs (the docs check refuses them); no number changed. `run/sum.mjs` and `run/load.yml` no longer write them.

Known bad case (a 2 s blocking step once a minute, 4 minutes, side A): the loop's maximum was 2099 ms, the pages' p99 1214 to 1254 ms and their maximum 1726 to 1760 ms, against 123 to 188 ms p99 without it. The tools show a bad board.

The bad case did **not** move the loop's p99 (40 ms, against 41 and 45 without the step), only its maximum and the pages' p99: one 2 s stall a minute is too rare for that percentile. So the loop's verdict covers delay that happens often, not rare long stalls. The loop's maximum of the four runs of `main`: without 0097/D 1489 and 1577 ms, with it 1295 and 1578 ms (`scan`: 2436 and 3178 without, 2409 and 3505 with). B still stalls over 1 s with no process start on its loop.

Job `scan` (informs only; Defender's scanning on):

| Value | A1 | A2 | B1 | B2 | d | Verdict of B |
| --- | --- | --- | --- | --- | --- | --- |
| loop delay | 143 | 190 | 433 | 419 | 47 | worse |
| `/` | 623 | 666 | 1061 | 1392 | 43 | worse |
| `/api/projects` | 625 | 692 | 874 | 1110 | 67 | worse |
| `/api/all` | 638 | 764 | 965 | 1046 | 126 | worse |
| `/api/metrics` | 637 | 949 | 958 | 1041 | 312 | can't decide |

Scanning on made an idle start of `git` take 3.34 ms instead of 2.1 ms (median, 1.59 times; the rule below needed 1.5).

## The verdict's rule (fixed before the first full run)

- Values: the p99 of the loop's delay over the measured window, and the p99 of `/`, `/api/projects`, `/api/all` and `/api/metrics`.
- Runs: A, B, A, B in one job, each 4 minutes of settling and 15 measured, beside three gates. A is 8c34ba27 (without 0097/D), B is 326a163c (with it).
- For each value, with d = |A1 − A2|: B is **better** when both of B's runs are below min(A1, A2) − d, **worse** when both are above max(A1, A2) + d, else **can't decide**. `run/sum.mjs` prints it.
- A run with fewer than 400 answers on a path, or more than 5 % of them not 200, can't be judged.
- The box holds only if none of the five is worse and at least one is better. Only the job `main` decides it.

## The second comparison, informing only

Decided by the coordinator after seeing the trial (the trial's numbers were known): the same A, B, A, B in a job of its own, `scan`, with Windows Defender's scanning of files switched on on that throwaway runner. The runner comes with real-time protection off and `C:\` and `D:\` excluded; the job switched it on and removed the exclusions. The assumption behind it: scanning is why a process start is dear on the user's computer. The job measured what a start costs without and with it (`run/startcost.mjs`: 200 starts of `git --version`, one at a time, the time `spawn` takes to return). Rule fixed before the run: compare only if scanning is on and the median start of `git` is at least 1.5 times as long.

The assumption is only partly borne out: under load a start on A's loop took 14 to 16 ms here, against 4.5 ms in `main` and about 38 ms in 0097/D's runs on the user's computer.

## Readiness, both sides

Job `main`:

| Fact | A1 | B1 | A2 | B2 | Must be equal |
| --- | --- | --- | --- | --- | --- |
| commit | 8c34ba27 | 326a163c | 8c34ba27 | 326a163c | no, the sides |
| data | made up, seed 1 | the same | the same | the same | yes |
| machine | `windows-latest`, 4 cores, 16 GB, Node 26.15.1, one job | the same | the same | the same | yes |
| stub delays | `gh` 1.5 s, `t3 thread list` 2 s, other `t3` 0.5 s | the same | the same | the same | yes |
| T3 | signed out, `t3` stub | the same | the same | the same | yes |
| gates running, median | 3 | 3 | 3 | 3 | yes |
| gates finished (seconds each) | 6 (492 to 543) | 6 (486 to 517) | 6 (505 to 523) | 6 (481 to 516) | load: close |
| CPU, median; processor queue, median | 100 %; 11 | 100 %; 11 | 100 %; 12 | 100 %; 11 | yes |
| free memory, median; free disk | 12.1 GB; 145 GB | 12.1; 145 | 12.0; 145 | 12.0; 145 | yes |
| refreshes (project reads, whole run) | 158 | 160 | 159 | 160 | result |
| stub calls (`gh`, `t3`); unknown | 4223 (166, 4057); 0 | 4240 (164, 4076); 0 | 4243 (167, 4076); 0 | 4240 (164, 4076); 0 | result |
| one process start on the loop, mean | 4.6 ms (424 a minute) | none on the loop | 4.5 ms (424 a minute) | none on the loop | result (0097/D's subject) |

One thing of the harness is in B only: `board.mjs` sets `BRAID_BOARD_TIMINGS=1`, which in B also starts 0097/D's own loop-delay monitor (a log line a minute; A has none). Its cost is inferred to be negligible.

Every row that must be equal is equal or close, so the sides give a verdict. (`sum.mjs` also prints "one start on the loop" for B, 8 and 9 ms; that is from about one start a minute and says nothing about B's starts, which the worker thread makes and no instrument times.)

Job `scan`:

| Fact | A1 | B1 | A2 | B2 |
| --- | --- | --- | --- | --- |
| machine, data, stubs, T3 | as `main`, on a second runner; scanning on | the same | the same | the same |
| CPU; queue, median | 100 %; 20 | 100 %; 20 | 100 %; 20 | 100 %; 18 |
| gates running; finished | 3; none | 3; none | 3; none | 3; none |
| refreshes | 158 | 154 | 156 | 152 |
| stub calls; unknown | 4189; 0 | 3994; 0 | 4111; 0 | 3871; 0 |
| one start on the loop, mean | 13.6 ms (403 a minute) | none | 16.3 ms (397 a minute) | none |

B made 5 to 7 % fewer stub calls and a few refreshes fewer: a result of its slower refreshes, not a difference in how the runs were set up.

Beside 0097/D's runs on the user's computer (`../D-the-board-s-event-loop-never-blocks/run/results.md`), the runner differs in: a start on the loop 4.5 ms instead of about 38; processor queue about 11 instead of 95 to 137; 4 cores; `t3` processes (signed out) instead of MCP reads; made-up data; `gh` answered by a stub.

## Where B's extra time may come from

From the rows of the run, without another run (`run/rows.mjs`, output in `run/results/*/rows.txt`). The rows can't name the cause of the loop's delay.

- **Measured:** no process starts on B's loop (A: about 424 a minute, taking about 1.9 s of each minute). So B's higher delay is not from starts on the loop.
- **Measured:** B's loop is later all the time, not only in bursts. The median of the per-minute p50 is 10 ms against 6 in `main`, 28 to 31 against 7 to 8 in `scan`. The per-minute p99 is 52 to 92 ms against 30 to 57 (`main`).
- **Measured, job `main`:** there the typical answer of the three `/api` paths isn't slower. The median of `/api/all` and `/api/metrics` is 13 to 14 ms in B against 17 to 18 in A, `/api/projects` 5 against 5. The tail is: 23 to 42 of 447 answers on a path took over 100 ms in B, 6 to 16 in A. `/` is slower also at the median (10 to 11 ms against 4).
- **Measured, job `scan`:** there B is far slower at the median on all four paths too: `/` 174 and 236 ms against 9 and 17, `/api/projects` 98 and 130 against 15 and 22, `/api/all` 111 and 141 against 30 and 39, `/api/metrics` 117 and 144 against 31 and 39. So with dearer starts and longer git work, B's extra time is not only in the tail: most answers are later.
- **Measured:** in a refresh of the largest project, reading the braids from git takes 2.0 to 2.2 s in B against 0.45 to 0.47 s in A (`scan`: 9.9 s against 0.9 to 1.1), and putting the board together 115 to 122 ms against 54 to 56 (`scan` 299 to 369 against 56 to 63). The other steps are alike. The T3 read (about 11 s in `main`) still ends last, so a refresh's end moves little (inferred: the steps run side by side and the log has no total).
- **Measured:** the gates took as long beside B as beside A, and B made as many refreshes and stub calls as A in `main`.
- **Inferred**, from the diff: B puts `git cat-file --batch` into the same queue of four as the other `git` calls (in A it isn't capped), and every start goes through one worker thread. That could explain the slower braid read.
- **Inferred**, from the diff: B reads static files asynchronously, so `/` now waits for Node's thread pool and another turn of a busy loop. That fits `/` being the one path slower at the median in `main`. It doesn't explain `scan`, where every path is slower at the median; that fits the loop being late all the time there (p50 28 to 31 ms against 7 to 8), whose cause the rows don't name. Whoever looks for the cause should look at the whole delay, not only at the tail.
- **Can't tell from the rows:** why the loop is late. Candidates, none measured: the main thread's work to hand each call to the worker (it copies the environment into every message and receives megabytes of output back); the worker thread as one more runnable thread beside three gates on 4 cores, so that the main thread waits for a core (the delay histogram counts that wait); the garbage collection of those copies. A CPU profile of B's main thread under this load would tell the first and third from the second.

## What the result does not show

- Not the user's computer. It has more cores, its process starts cost the loop about 8 times as much (38 ms against 4.5), and 0097/D's gain is the starts it takes off the loop. 0097/D's own runs there, one without the change and two with it, on unfinished and different code, had the loop p99 lower with it (117 and 139 ms against 163).
- Not a signed-in board. Signed in, the board reads T3 over MCP and starts far fewer processes, so B's worker thread has less to take off the loop, and also less to carry.
- Not the user's data, nor the first minute after a board's start (0097/E).
- Not the old limits. In `main` every p99 is far under 200 ms and 1 s on both sides; on the user's data and computer it may not be.
- Two runs a side: a verdict by the rule, not a statistical claim.

## The trial (counts for nothing)

Run 51530431602 (head 7062373ff): 1 minute settle, 4 measured, one run a side, three gates. Loop p99 A 29 ms, B 71; paths A 96 to 139, B 137 to 211; 119 answers a path. No verdict may be drawn from it. It showed two faults of the made-up data, fixed before the full run: `/api/metrics` showed a small programme (all four tied as the most recently active) and its calls ended on a fixed day; and the made-up `BRAID.md` lacked `ci` and `models`.

## How to repeat it for other commits (0097/E)

1. In `run/load.yml` set `SIDE_A` and `SIDE_B` (commits reachable from a pushed branch) and `MODE` (`trial` first, then `full`). The gate checkouts use side A's commit, and the data's trace database is made by side A's build.
2. On a throwaway branch named as in the file's `on: push: branches`, copy the file to `.github/workflows/`, commit and push. Check before the push that no other workflow starts on that branch. Delete the branch when done; never merge it.
3. The job summary and the artifacts `load-runs-main` and `load-runs-scan` hold the result; `node rows.mjs <artifact folder>` prints the rows' table.
4. `run/board.mjs` calls the build's `runBoard` with `signin: null` and a silent notifier, and runs the build's own `gh` and `t3` runners against `run/stub.cs`. A build that changes those calls, or asks `gh` or `t3` something new, shows as unknown stub calls in the summary.
5. For 0097/E's question, the first minute after a start: `load.mjs` and `sum.mjs` leave out the settling time, which holds it. They need a window of its own for that.

The data: 4 projects from seed 1 (`run/data.mjs`), the largest about this repository's size on 2026-12-24 (187 braids, 400 strands, 680 requests, 980 inbox entries, 130 recorded threads), the others 90, 45 and 20 braids. Nothing is read from a real project, `.braid` folder or T3. Each job makes it anew; the trace database's times end at the run's time.

## Raw results and what is private

`run/results/<job>/` holds `summary.txt` (`sum.mjs`'s whole output), `startcost.txt`, `rows.txt`, and per run the `load.jsonl` (machine samples) and `board.jsonl` (loop and process rows, the board's local token removed). The probe's rows, gate, board and stub logs are only in the artifacts `load-runs-main` and `load-runs-scan` of run 51534798663, kept until 2027-03-24.

Where each kind of data comes from: projects, requests, PRs, threads and the trace database from the seeded generator; `gh` and `t3` answers from those files through the stub; the machine's samples from the runner. The workflow (`run/load.yml`) has `contents: read`, no secret and no token in its runs; it uses the actions of `ci.yml` only.

The throwaway branch `tmp/0097-S-load` is kept until the coordinator says otherwise.

## Docs

None affected: no product code changed. `README.md`, `docs/getting-started.md`, `docs/cli.md`, `docs/board.md`, `docs/autonomy.md`, the CLI's help, `docs/development.md`, `docs/decisions.md`, `docs/braids-format.md`, `docs/roadmap.md` and `docs/npm-distribution.md` describe none of this.

Decisions: the user's, tiny-otter-i79b (measure on a GitHub runner with made-up data). Mine are in the log.

For later items:
- The old limits, holding nothing back (the PM, 2026-12-24): with three gates on the user's computer and a copy of the real data, the loop's delay under 200 ms and `/`, `/api/projects`, `/api/all` and `/api/metrics` within 1 s, each at p99 over 15 minutes, once heavy runs are allowed there again.
- Before 0097/D goes into `main`: a CPU profile of B's main thread on the runner, and a look at the cap of four that now also holds `git cat-file --batch` (the braid read, above).

Needs the user: none

## Impact

no impact outside its own code

## Verified

- A and B differ in 0097/D's files only: `git diff --numstat` of `src`, `web`, `test`, `docs`, `scripts` and the package files from 8c34ba27 to 326a163c equals that of 0097/D's merge (`32b2a5c1^1..32b2a5c1`); log, 2026-12-24.
- One run, job `main`, one runner, the same data, equal setup rows: run 51534798663; `run/results/main/` and the readiness table.
- The tools show a bad board: run `bad` in `run/results/main/summary.txt`.
- The verdicts: `run/results/main/summary.txt` and `run/results/scan/summary.txt`, the tables at their ends.
- Scanning was off as the runner comes and on in `scan`: `run/results/scan/startcost.txt`.
- The workflow has read rights and no secret: `run/load.yml`.
- `braid check` passes.

## Assumed or not checked

- inferred: the causes under "Where B's extra time may come from", as marked there.
- inferred: the board on the runner behaves as a signed-out board does elsewhere; no signed-in run was made.
- assumed: the made-up data loads the board as a real project of that size would; record sizes follow this repository's averages, not its distribution.
- The loop's delay histogram counts time the main thread waited for a core; no instrument separates it.
- The type check didn't run here: no product or TypeScript file changed, and this checkout has no installed dependencies.
