# 0097/E: fixed before the run

Committed before the workflow is pushed and not changed after. The run is on a GitHub runner, not the user's computer, where a process start costs about 8 times as much.

## Sides

- A: `fe591352f`, the branch this strand was cut from plus the step timing lines only.
- B: this strand's final head, filled into `load.yml` as `SIDE_B` before the push.

Both have 0097/D's kept half. `board.mjs` sets `BRAID_BOARD_TIMINGS=1` and the same one-second loop monitor on both.

Both are signed in to a stand-in T3 (`standin.mjs`), a small MCP server in the job: no real T3, sign-in or token. Both read T3 over it. A wakes the asking thread with `t3 thread send` (the stub), B with `t3_thread_send` over the stand-in, as each build's code does. T3's own work takes 0.5 s for a send on both ways, the time 0097/S set for "other `t3`", so what differs is what the runner really measures: the process start and the command itself. A thread read and the project list take 0.5 s too. The thread list takes 1 s over MCP, against 2 s for the stub's command line: it was measured at about 1 s over MCP (background.md), and no answer waits for a list.

## Runs

One job. First the known bad case (A, a 2 s blocking step once a minute, 3 minutes), then 6 minutes each in the order A1 B1 B2 A2 B3 A3 A4 B4 (drawn once), beside three gates. Each run resets the data and its record branches from the saved copy, so each side writes its own scratch record branch, and starts a fresh board: four starts a side. `/`, `/api/projects` and `/api/all` are asked on a schedule of every 500 ms from the moment the board listens (when it prints its address, before any first read is waited for, on both sides), whether or not earlier requests are answered, and each is timed from its scheduled moment; a request with no answer is a miss. First minute: seconds 0 to 60. Steady: seconds 120 to 360. Per run: two accepted answers, two refused answers, two refused merges, and one queue move.

## Pass rule

- **Box 1** holds when, for each of the three paths and in both phases, B's p99 over its four starts is at most 1000 ms, every answer is 200, and no answer carries data older than 60 s.
- **Box 2** holds when every refused answer and refused merge of B (at least 5 of each) is refused within 1000 ms. A refusal counts only with its expected words: "Answer: … is already answered, withdrawn or met", "Merge: the PR isn't open". Any other answer to one, on either side, and box 2 can't be judged; no answer is a miss. The refused merge is of an item with an open coordinator review request whose PR is merged, so both sides refuse it for that reason.
- **Box 3** holds when B's median accepted answer is at most half of A's, with at least 5 on each side; with fewer it can't be judged. Only an answer whose reply says the thread was woken counts. It can't be judged either if A sent anything over the stand-in or B sent fewer wakes over it than its counted answers. The A/A spread is the highest less the lowest of A's four per-start medians, over A's median; box 3 can't be decided when B's ratio to A lies within that spread of 0.5. A miss is reported as a miss.
- The record step and the wake step are reported apart, for both sides, with how long a real `t3 thread send` would have to take for B to reach half: 2 × B's median − A's median + A's median wake step.
- **The start**, information beside box 1: for each start, the first answer on each path, and every answer over 1 s with its time since the start. A p99 over a first minute can hide four slow first answers.
- The queue move and the loop's delay around each action are information only.
- A run can't be judged with fewer than 500 answers on a path, or fewer than three gates beside it (the median of its samples). The bad case must show (a maximum over 1500 ms on a path), else the tools can't judge. Either way no box is judged.
- The first minute can't be judged unless every B start has answers that say a project is still on its first read: that is the sign the cold phase was measured. Their count is reported.
- If the first minute misses box 1, the run ends with the numbers and nothing more is built for it.

## Readiness, expected on both sides

| Fact | A | B | Must be equal |
| --- | --- | --- | --- |
| commit, built with `npm ci` and `npm run build` in the job | fe591352f | the final head | no, the sides |
| data | made up, seed 1 (0097/S's `data.mjs`), made once in the job; the prepare step (`standin.mjs seed`) names the record `braid-records`, adds the refused merge's review request and the asking threads | the same | yes |
| reset | the saved copy before each run, a fresh board process | the same | yes |
| machine | `windows-latest`, 4 cores, 16 GB, Node 26, one job | the same | yes |
| stub delays | `gh` 1.5 s, `t3 thread list` 2 s, other `t3` 0.5 s | the same | yes |
| T3 | signed in to the stand-in (list 1 s, send and read 0.5 s); `t3` stub | the same | yes |
| gates beside the board | 3 | 3 | yes |
| process starts | on the board's loop | on the board's loop | yes, except the actions B runs in a thread |

## Predicted, before the run (inferred, not measured)

- **Box 3 may well miss.** The record step is the same code on both sides and likely takes seconds beside three gates. The wake differs only by the start of one small process, so B's median is expected at roughly 0.8 to 1.0 of A's. It would reach half only if a real `t3 thread send` took far longer than the stub's, which this run doesn't imitate.
- **A is expected to miss the start:** its `/api/projects` and `/api/all` wait for each project's first read, so the first answers take as long as that read, many seconds, and so does every request asked until it ends. `/` may be slow too while the first reads start processes on the loop. That is what the strand fixes.
- B's first answers are expected within 1 s, unless a synchronous step of the first read holds the loop; the named list shows it if so.

## What this run can't show

The stub `t3` is a small program: the real command's own start and work, which is what made it slow on the user's computer, isn't in it. The stand-in isn't T3: it says how braid behaves against these delays, not how long T3 takes.
