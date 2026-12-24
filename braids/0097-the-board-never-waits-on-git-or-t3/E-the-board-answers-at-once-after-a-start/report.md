# 0097/E: The board answers at once after a start and on a refused action

Status on 2026-12-24: **partly built, not measured, no test run.** The PR stays a draft. Steps 3 to 5 of the plan are built. Steps 1 and 2 (the page's "reading" state, and `/api/all` and `/api/projects` without the wait) wait for the PM's answer on the mockup (`mockups/`). The load run (step 6) needs the whole change and hasn't started; its tools and `run/before.md` aren't written.

## What changed

- **Refused at once.** An `answer` to a request the last read lists as decided, and a `merge` of a PR it shows merged or closed, are refused from that read. Anything else gets the full check as before.
- **The wake over the sign-in.** Signed in to T3, the sends a click makes at once (the wake of an `answer`, `retry`) go over MCP, queued. A call T3 refuses falls back to the command line; one with no answer isn't sent again. The `answer` reply still waits for the wake, because the page shows its result.
- **Actions in a thread.** `hold`, `go`, `resume`, `close`, `autonomy`, the lane moves and the line's order run in a worker thread, one per action (`src/board/action-thread.ts`). Their synchronous `git`, `gh` and lock waits block that thread and not the board.
- **Step timings.** With `BRAID_BOARD_TIMINGS=1` (always as a service) the board logs how long each step of `answer`, `merge` and a lane move takes. The commit `fe591352f` is the base plus these lines only, meant as side A of the load run.
- **`braid backlog`** of a held braid, and the board's held moves, read T3 over the sign-in.
- **The first signed-in read** after a start lists subagents too, so a completed child with a background task, or one blocked on a thread wait, counts as running.

## Why a thread for the actions

The plan was to await the board's own asynchronous writes before each synchronous one. That removes the hang, but leaves the synchronous `git` and `gh` calls on the board's thread and needs every later write to remember the rule. In a thread the code of the actions stays as it is. No gap: the thread takes the lock with one exclusive file create. The wait ends as between two processes: 60 s with the lock not changing hands (`locked`, `test/requests.test.ts`).

About 160 lines (thread, worker, pause marks, wiring). They serve both the lock waits and the synchronous calls, so the lock waits' share can't be given alone; the brief's limit for them was about 150.

## Validation

`npm run typecheck` passes. No test, gate, load run or measurement was run on the user's computer, by the task's limits. CI on the PR's head is the only test run.

No timing is shown yet. When it is, it is from a GitHub runner, not the user's computer, where a process start costs about 8 times as much; the check there stays an open point.

## Docs

- Updated: `docs/board.md` (actions in a thread, step timings, refusals from the last read, the wake over MCP, the first read's subagents).
- Unchanged: `README.md`, `docs/cli.md` (`braid backlog` reads the same way as other commands, nothing there says otherwise), `docs/getting-started.md`, `docs/autonomy.md`, `docs/development.md`, `docs/decisions.md` (D108's `thread send` is about pause texts, which still use it), `docs/braids-format.md`, `docs/roadmap.md`, `docs/npm-distribution.md`.
- Still to do with steps 1 and 2: the page's "reading" state in `docs/board.md`.

## Open

- Steps 1, 2 and 6.
- Limits of what is built: while a thread holds the pause records' lock, a synchronous wait for it on the board's thread blocks until it ends (no hang). A thread that dies keeps its pause claim busy for 10 minutes. Each moved action now also loads its modules in a new thread, a cost not measured.
- `merge`, `start`, `promote`, `open`, `answer`, `retry` and `snooze` stay on the board's thread.

For later items: `src/braids/worklist.ts` has a lock pair of the same kind (synchronous and asynchronous in one process), not reached by these actions.

Needs the user: none (the mockup is with the PM).

## Impact

- components: the board's action endpoints (`/api/action/*`): where the writing actions run, and when `answer` and `merge` refuse; `braid backlog` of a held braid; the board's signed-in T3 read.
- data: `.braid/pauses.json` marks gain an optional `tid`. A mark without it reads as before (`busy` in `src/braids/pauses.ts`).
- install: two new files in `dist/board/`, in the package with the rest.
- docs: `docs/board.md`.

## Verified

- The type check passes, with the new tests in it: `npm run typecheck`, exit 0.

## Assumed or not checked

- assumed: the new tests pass. None has ever run; CI will.
- assumed: they fail without the change. Not shown on any machine.
- assumed: a worker thread can receive the board's T3 snapshot and the real `gh` behaves in it as on the board's thread. Read from the code.
- inferred: no action is left with a synchronous `git` call on the board's thread; the test spies on `answer`, `merge`, `order`, `queue`, `start`, `hold` and `go`, several of them only as far as a refusal.
- not checked: that the wait's end of 60 s is reached by an action; only `locked` itself has that test.
- not measured: every time in the Completion boxes.
