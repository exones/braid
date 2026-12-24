# 0097/E: fixed before the run

Committed before the workflow is pushed and not changed after. The run is on a GitHub runner, not the user's computer, where a process start costs about 8 times as much.

## Sides

- A: `fe591352f`, the branch this strand was cut from plus the step timing lines only.
- B: this strand's final head, filled into `load.yml` as `SIDE_B` before the push.

Both have 0097/D's kept half. `board.mjs` sets `BRAID_BOARD_TIMINGS=1` and the same one-second loop monitor on both.

## Runs

One job. First the known bad case (A, a 2 s blocking step once a minute, 3 minutes), then 6 minutes each in the order A1 B1 B2 A2 B3 A3 A4 B4 (drawn once), beside three gates. Each run resets the data and its record branches from the saved copy, so each side writes its own scratch record branch, and starts a fresh board: four starts a side. `/`, `/api/projects` and `/api/all` are asked every 500 ms from the moment the board listens. First minute: seconds 0 to 60. Steady: seconds 120 to 360. Per run: two accepted answers, two refused answers, two refused merges, and one queue move.

## Pass rule

- **Box 1** holds when, for each of the three paths and in both phases, B's p99 over its four starts is at most 1000 ms, every answer is 200, and no answer carries data older than 60 s.
- **Box 2** holds when every refused answer and refused merge of B (at least 5 of each) is refused within 1000 ms.
- **Box 3** holds when B's median accepted answer is at most half of A's, with at least 5 on each side; with fewer it can't be judged. A's four runs are the A/A spread.
- The queue move and the loop's delay around each action are information only.
- A run can't be judged with fewer than 500 answers on a path, or fewer than three gates beside it. The bad case must show (a maximum over 1500 ms on a path), else the tools can't judge.
- If the first minute misses box 1, the run ends with the numbers and nothing more is built for it.

## Readiness, expected on both sides

| Fact | A | B | Must be equal |
| --- | --- | --- | --- |
| commit, built with `npm ci` and `npm run build` in the job | fe591352f | the final head | no, the sides |
| data | made up, seed 1 (0097/S's `data.mjs`), made once in the job | the same | yes |
| reset | the saved copy before each run, a fresh board process | the same | yes |
| machine | `windows-latest`, 4 cores, 16 GB, Node 26, one job | the same | yes |
| stub delays | `gh` 1.5 s, `t3 thread list` 2 s, other `t3` 0.5 s | the same | yes |
| T3 | signed out, `t3` stub | the same | yes |
| gates beside the board | 3 | 3 | yes |
| process starts | on the board's loop | on the board's loop | yes, except the actions B runs in a thread |

## What this run can't show

Signed out, the wake of an answer goes over the `t3` command line on both sides. That wake over the sign-in is the one change meant to shorten an accepted answer, so box 3 isn't expected to hold on these stubs. A stand-in for a signed-in T3 (a mock MCP server with a stated delay) would be needed; that is a change to this file, to be decided before the run.
