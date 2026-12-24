# 0097/E: The board answers at once after a start and on a refused action

Status on 2026-12-24: **built, not measured.** The PR stays a draft. Steps 1 to 5 of the plan are built. The review of `c8189a71a` found four blocking points; they and the suggestions taken are fixed in the commits after it. The load run hasn't started.

## What changed

- **No wait for a first read.** `/api/all` and `/api/projects` answer at once; a project on its first read has `readAt` and `failure` both null and no cards. `?fresh=1` waits only for projects whose reads have ended before. `/api/board` and `/api/item` wait as before.
- **The page** (the user left it to the coordinator, muddy-cloud-o4g8, confirmed by the PM; `mockups/first-read.png`): "Loading…" while no shown project is read, then one grey line under the Projects bar naming all those still being read. A failed first read keeps its warning.
- One thing beyond the mockup's words: with several projects and none read, the Projects bar stays hidden, as in the mockup, unless one failed.
- **Refused at once.** An `answer` to a request the last read lists as decided, and a `merge` of a PR it shows merged or closed, are refused from that read. A merge is refused so only from a read under 60 s old, since a closed PR can be reopened; the stored read a board starts from has no age and doesn't count. Anything else gets the full check as before.
- **The wake over the sign-in.** Signed in to T3, the sends a click makes at once (the wake of an `answer`, `retry`) go over MCP, queued. The command line sends instead only when T3 surely didn't take it (the sign-in refused, a JSON-RPC or tool failure, a 4xx). With no answer, or one that doesn't say, the wake is recorded as not delivered and tried again at the next refresh, so it may arrive twice, as after a timeout on `main`. The `answer` reply still waits for the wake, because the page shows its result.
- **Actions in a thread.** `hold`, `go`, `resume`, `close`, `autonomy`, the lane moves and the line's order run in a worker thread, one per action (`src/board/action-thread.ts`). Their synchronous `git`, `gh` and lock waits block that thread and not the board.
- **Step timings.** With `BRAID_BOARD_TIMINGS=1` (always as a service) the board logs how long each step of `answer`, `merge` and a lane move takes. The commit `fe591352f` is the base plus these lines only, meant as side A of the load run.
- **`braid backlog`** of a held braid, and the board's held moves, read T3 over the sign-in.
- **The first signed-in read** after a start lists subagents too, so a completed child with a background task, or one blocked on a thread wait, counts as running.

## Why a thread for the actions

The plan was to await the board's own asynchronous writes before each synchronous one. That removes the hang, but leaves the synchronous `git` and `gh` calls on the board's thread and needs every later write to remember the rule. In a thread the code of the actions stays as it is. No gap: the thread takes the lock with one exclusive file create. The wait ends as between two processes: 60 s with the lock not changing hands (`locked`, `test/requests.test.ts`).

About 160 lines (thread, worker, pause marks, wiring). They serve both the lock waits and the synchronous calls, so the lock waits' share can't be given alone; the brief's limit for them was about 150.

## The thread's state

A thread has its own copy of every module. What the actions touch, and whether the board then acts on an old copy or the two can collide:

| State | Finding |
| --- | --- |
| Holds the board keeps (`holdrecord.ts`, primed) | Was stale until the next refresh: now read again before the reply (`refreshHolds`, tested) |
| Temporary files named by process id | `.braid/pauses.json` and its neighbours, the `gh`, T3 and fetch caches, the kept maps: now also by thread (`src/braids/tmp.ts`, tested) |
| `askNext` | Carried back with the answer |
| Limit pause claims (`pauses.ts` marks) | The mark records the thread; another thread's mark counts as busy |
| Held locks (`state.ts` `held`) | Per thread, each thread checks its own; no change needed |
| Requests, lifecycle, plans, working tree caches | Keyed by the refs' tips or file stamps, read again when they move; no change needed |
| Snooze cache (primed) | No threaded action writes a snooze |
| Write counter memos (`gitWrites`) | Used only by read-only commands, never by the board |
| GitHub memory and 3 s share, accepted PRs and done dates | Caches; the thread starts empty, as a command does |
| Notices | Threaded actions send through the board's `t3` runner, as before; the notice gate stays on the board's thread |
| Hold write warnings | Collected for commands only; the board never printed them |

The T3 snapshot handed to a thread is plain data; a test copies one made by the signed-in read with `structuredClone` and compares it (`test/board-first-read-children.test.ts`). A snapshot of the command line's read has the same type and isn't tested apart.

**Against 0097/D's thread for starting processes,** which stays out: that thread served every refresh, lived as long as the board and carried each process start of it. These threads live for one click, run that action's code and end.

## Validation

`npm run typecheck` passes on the latest commit. No test, gate, load run or measurement was run on the user's computer, by the task's limits. CI is the only test run.

No timing is shown yet. When it is, it is from a GitHub runner, not the user's computer, where a process start costs about 8 times as much; the check there stays an open point.

## Docs

- Updated: `docs/board.md` (actions in a thread, step timings, refusals from the last read, the wake over MCP, the first read and the page's reading state, the first read's subagents).
- Unchanged: `README.md`, `docs/cli.md` (`braid backlog` reads the same way as other commands, nothing there says otherwise), `docs/getting-started.md`, `docs/autonomy.md`, `docs/development.md`, `docs/decisions.md` (D108's `thread send` is about pause texts, which still use it), `docs/braids-format.md`, `docs/roadmap.md`, `docs/npm-distribution.md`.

## Open

- The load run (`run/`), after the review and green CI, on the head that passed both (`SIDE_B` in `run/load.yml`). Both sides are signed in to a stand-in T3 in the job (`run/standin.mjs`). `run/before.md` predicts that the box "at most half" may well miss there (B at roughly 0.8 to 1.0 of A, inferred): the record step is the same code on both sides, and the stub's command line is a small program, not the real `t3`.
- A refused `merge` is answered from the read only while it is under 60 s old: where reads take longer than that, it takes the full check.
- A project still on its first read shows no readiness problems until that read ends.
- **The pause records' lock.** A thread's hold or go keeps it across the record's fetch and push. A write of the board's own thread that needs it then waits synchronously, so the board stands still, and gives up after 10 s with the same holder (45 s for the owed-go entries, `editOwed`). Who can meet it: the wake of an `answer` and `retry` and the refresh's wakes (`knownPauses`; unknown counts as held, so nobody is woken then), the steerer's limit pauses and hold texts (`claimPauses`, `patchPauses`, `clearPause`, `patchTold`; that step fails for this refresh), and the released gos (`claimOwed`, `settleOwed`, `oweGo`; an owed entry that can't be written is lost, which means a second go or no memory of one). Against `main` (read from the code, inferred): better, in that there the whole write ran on the board's thread and the board stood still for all of it, however long; worse, in that there these writes then ran after it and succeeded, while now one that waits past 10 s (45 s) fails.
- A thread that dies keeps its pause claim busy for 10 minutes. Each moved action now also loads its modules in a new thread, a cost not measured.
- `merge`, `start`, `promote`, `open`, `answer`, `retry` and `snooze` stay on the board's thread.

For later items: `src/braids/worklist.ts` has a lock pair of the same kind (synchronous and asynchronous in one process), not reached by these actions.

Needs the user: none.

## Impact

- components: `/api/all` and `/api/projects` during a first read, and the page then; the board's action endpoints (`/api/action/*`): where the writing actions run, and when `answer` and `merge` refuse; `braid backlog` of a held braid; the board's signed-in T3 read.
- data: `.braid/pauses.json` marks gain an optional `tid`. A mark without it reads as before (`busy` in `src/braids/pauses.ts`).
- install: new files in `dist/board/` and `dist/braids/`, in the package with the rest.
- docs: `docs/board.md`.

## Verified

- The type check passes, with the new tests in it: `npm run typecheck`, exit 0.
- The load tools parse: `node --check` on each `run/*.mjs`; `run/load.yml` read with a YAML parser, one `jobs:`, no duplicate keys, trigger `tmp/0097-E-load`.

## Assumed or not checked

- assumed: the new tests pass. None has ever run; CI will.
- assumed: they fail without the change. Not shown on any machine.
- assumed: a worker thread can receive the board's T3 snapshot and the real `gh` behaves in it as on the board's thread. Read from the code.
- inferred: no action is left with a synchronous `git` call on the board's thread; the test spies on `answer`, `merge`, `order`, `queue`, `start`, `hold` and `go`, several of them only as far as a refusal.
- not checked: that the wait's end of 60 s is reached by an action; only `locked` itself has that test.
- not run: the load tools, at all; the workflow `run/load.yml` has never run.
- assumed: existing tests that read `/api/all` right after a start all now wait for the first reads; found by search.
- not measured: every time in the Completion boxes.
