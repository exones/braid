# 0136 report

## What changed

`working()` in `src/board/t3.ts` no longer trusts a non-empty `pendingBackgroundTasks`. Each task counts by its kind:

- a `subagent` task with a `childThreadId`: while that child thread works by the same rule (depth 3, cycles end); the child comes from the threads read (the MCP read also passes the live list, which holds children);
- a `monitor` task "Watching pull request #<n>": while that PR's checks are pending. The PR checks come from the GitHub read (`prChecksOf` in `src/board/inputs.ts`), asked only when a thread has such a watch, so T3 and GitHub still read in parallel;
- any other task, or a child or PR the board can't read: while the thread's `updatedAt` is within `TASK_FRESH_MS` (60 minutes). A thread with no `updatedAt` is counted.

`running`/`waiting` and `blockedOnThreadWait` count as before. `docs/board.md` "What runs" has the new rule; `D0136.1` is in `docs/decisions.md` with its dated line in `docs/decisions-history.md`.

## Verified

- Unit tests on `working()` for child idle / completed / running, depth bound and cycle, PR checks pending vs finished, and 59 vs 61 minutes: `test/board-background-work.test.ts` (5 tests pass). The old rule would count each of these tasks, so the `false` cases fail on it (inferred from the old code, not run against it).
- Board level: a coordinator whose only sign is a stale pending task leaves `coordinators`, is in `idleCoordinators`, is nudged and its card reads stalled: the last test in the same file.
- Quick gate: `pwsh scripts/Verify.ps1 -Tests <12 files>` (the new file, board-no-false-stalls, board-t3-mcp, board-steer, t3, t3-signin, reviews, board-nudge, board-snapshot, board-sprinter, board, board-valve): docs gate passed, 182 tests, all pass (182 of 182).
- `board-t3-mcp` test fixed: its CLI read compared against the MCP read on the mock clock; it now gets the same clock (`now`), as the new time bound needs one.
- `braid check`: `braids OK: 129 braids, 238 strands`.

## Assumed or not checked

- inferred: a child T3 lists neither in `thread list` nor in the live list is not shown with one `thread show` (the brief allowed it); it counts by the 60-minute bound. The child of a remote delegate was never readable anyway.
- not checked: a live T3 with a real dead helper; only fixtures with the task shapes named in the brief.
- Item 5 (naming the stale task in the stall line) is left for later: the stall line is built from reasons without the thread's task list, so it needs a new field through `T3Thread`, more than "little code".
- The full suite was not run locally (CI does).

## Impact

- `working()`/`statusOf()` take an optional context; callers without one (steerer's pause reply, `showThread`) get the time bound only. `InputSources.t3`, `Sources.t3` and `HubProject.read` take an optional `prs`. Behaviour change: a pending task alone stops counting after an hour; existing fixtures without `updatedAt` are unchanged.

For later items: the braid skill's rule about when a coordinator watches a PR (leftover 69zu) needs the user's ask. Stall line naming the stale task (item 5).
Needs the user: none
