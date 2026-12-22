# 0136 report

## What changed

`working()` in `src/board/t3.ts` no longer counts every non-empty `pendingBackgroundTasks`. Two kinds of task now count only while they live:

- a `subagent` task with a `childThreadId` (a worker, reviewer or researcher the thread launched): while that child thread works by the same rule (depth 3, cycles end). The child comes from the threads read; the MCP read also passes the live list, which holds children;
- a `monitor` task "Watching pull request #<n>": while that PR's checks are pending. The checks come from the GitHub read (`prChecksOf` in `src/board/inputs.ts`), asked only when a thread has such a watch, so T3 and GitHub still read in parallel.

Any other task, and a child or PR the board can't read, counts as before. `running`/`waiting` and `blockedOnThreadWait` count as before. The user dropped the 60-minute bound for other tasks and the stall-line naming (brief items 3 and 5) on 2026-12-05.

The cause, corrected: the coordinator's PR watch on a PR whose checks had all finished held the stall off; the earlier note about a remote delegate pending for 6 hours was an inference, not observed.

Docs: `docs/board.md` "What runs" has the narrowed rule; `D0136.1` is in `docs/decisions.md` with its dated line in `docs/decisions-history.md`.

## Verified

- Unit tests on `working()`: child idle, completed and running; depth bound and cycle; PR checks pending vs finished; other tasks and unreadable children still count: `test/board-background-work.test.ts` (5 tests pass).
- Board level: a coordinator whose only pending task is a PR watch on a PR whose checks finished leaves `coordinators`, is in `idleCoordinators`, is nudged and its card reads stalled (last test of that file); with the checks pending it runs and is not nudged.
- Quick gate: `pwsh scripts/Verify.ps1 -Tests <11 files>` (the new file, board-no-false-stalls, board-t3-mcp, board-steer, t3, t3-signin, reviews, board-nudge, board-snapshot, board-sprinter, board, board-valve): 182 tests, 182 pass, docs gate passed.
- `braid check`: `braids OK: 129 braids, 238 strands`.

## Assumed or not checked

- inferred: the `false` cases fail on the old rule, which counted every pending task (not run against the old code).
- not checked: a live T3 with a real finished PR watch; only fixtures with the task shapes in the brief.
- A child T3 doesn't list is not looked up with a `thread show`; it counts as before.
- The full suite was not run locally (CI does).

## Impact

- `working()`/`statusOf()` take an optional context; callers without one (steerer's pause reply, `showThread`) keep today's behaviour. `InputSources.t3`, `Sources.t3` and `HubProject.read` take an optional `prs`. A thread whose only pending task is a finished PR watch, or a subagent whose child is idle, no longer reads as running.

For later items: the braid skill's rule about when a coordinator watches a PR needs the user's ask.
Needs the user: none
