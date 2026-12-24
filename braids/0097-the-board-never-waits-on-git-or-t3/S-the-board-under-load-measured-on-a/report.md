# 0097/S: The board under load, measured on a GitHub runner

**Not finished.** The rules below were written before the first full run. No verdict yet.

## The verdict's rule (fixed before the first full run)

- Values: the p99 of the loop's delay over the measured window, and the p99 of `/`, `/api/projects`, `/api/all` and `/api/metrics`.
- Runs: A, B, A, B in one job, each 4 minutes of settling and 15 measured, beside three gates. A is 8c34ba27 (without 0097/D), B is 326a163c (with it).
- For each value, with d = |A1 − A2|: B is **better** when both of B's runs are below min(A1, A2) − d, **worse** when both are above max(A1, A2) + d, else **can't decide**. `run/sum.mjs` prints it.
- A run with fewer than 400 answers on a path, or more than 5 % of them not 200, can't be judged.
- The box holds only if none of the five is worse and at least one is better. Only the job `main` decides it.

## A second comparison, informing only

Decided by the coordinator after seeing the trial (the trial's numbers were known when this was added): the same A, B, A, B in a job of its own, `scan`, with Windows Defender's scanning of files switched on (real-time protection on, excluded folders and processes removed) on that throwaway runner. The assumption behind it, not measured: scanning is why a process start is dear on the user's computer.

- The job first measures what a start costs as the runner comes and with scanning on (`run/startcost.mjs`: 200 starts of `git --version`, one at a time, the time `spawn` takes to return).
- Rule, fixed before the run: the comparison runs only if scanning is on and the median start of `git` is at least 1.5 times as long as without. Else it is not run.
- Its result informs the PM. It decides nothing.

## Readiness, both sides

"D's runs" are 0097/D's A1 (side A) and B1, B2 (side B) on the user's computer, on a copy of the real data (`../D-the-board-s-event-loop-never-blocks/run/results.md`).

| Fact | D's runs | Trial A | Trial B |
| --- | --- | --- | --- |
| commit | f3b528d5 / 4bfd2ee2 and later | 8c34ba27 | 326a163c |
| data | copy of the real projects | made up, seed 1 | the same |
| machine | the user's computer | `windows-latest`, 4 cores, 16 GB, Node 26.15.1 | a later run in the same job |
| T3 | signed in: T3 reads over MCP, no `t3` process | signed out: `t3` processes against a stub | the same |
| stub delays | `gh` real | `gh` 1.5 s, `t3 thread list` 2 s, other `t3` calls 0.5 s | the same |
| gates | 3 | 3 | 3 |
| CPU, median | 97 to 100 % | 100 % | 100 % |
| processor queue, median | 137 (A1), 95, 99 | 8 (5 to 26) | 12 (3 to 25) |
| one process start on the loop, mean | about 38 ms (A1: 5541 ms for 147 a minute) | 3.5 ms (1419 ms for 400 a minute) | none on the loop |
| process starts on the loop, a minute | 147 (A1), 0 | 400 | 0 |
| refreshes (project reads, whole run) | 133 (A1), 144, 103 | 48 | 47 |
| stub calls; unknown | none | 1332 (`gh` 50, `t3` 1282); 0 | 1237 (`gh` 53, `t3` 1184); 0 |

What differs from the user's machine, the same on both sides:

- A process start costs the loop about a tenth of what it did in 0097/D's runs, and the processor queue is much shorter. 0097/D exists to take that cost off the loop, so here it has less to gain.
- The board is signed out of T3, so most of its process starts are `t3` calls, which a signed-in board doesn't make. That gives 0097/D's worker thread more starts to take off the loop than on a signed-in board: a "better" for B here would overstate the gain there.

## The trial (counts for nothing)

Run 51530431602 (head 7062373ff): 1 minute settle, 4 measured, one run a side, three gates. No verdict may be drawn from it.

| Value (p99, ms) | A | B |
| --- | --- | --- |
| loop (max) | 29 (227) | 71 (337) |
| `/` | 96 | 211 |
| `/api/projects` | 97 | 137 |
| `/api/all` | 135 | 163 |
| `/api/metrics` | 139 | 147 |

119 answers per path, all 200. What it showed about the tools, fixed before the full run:

- `/api/metrics` answered 4 kB: it showed the most recently active programme, and all four tied, so it could show the smallest one. Its calls also ended on a fixed day, which would leave the 7-day page empty later. Now the calls end at the run's time, the largest project's programme is the latest, and `run/data.mjs` fails if the page isn't filled.
- The made-up `BRAID.md` lacked `ci` and `models`, so each project read "not ready". Added.
- The gates hadn't finished once in 5 minutes; in their logs no test failed.

## Impact

no impact outside its own code

## Verified

- A and B differ in 0097/D's files only: `git diff --numstat` of `src`, `web`, `test`, `docs`, `scripts` and the package files from 8c34ba27 to 326a163c equals that of 0097/D's merge (`32b2a5c1^1..32b2a5c1`); the log, 2026-12-24.
- The trial's numbers: run 51530431602, artifact `load-runs`, `summary.txt`.

## Assumed or not checked

- The full comparison has not run.
