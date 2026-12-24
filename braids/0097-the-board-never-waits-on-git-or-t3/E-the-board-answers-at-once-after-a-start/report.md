# 0097/E: The board answers at once after a start and on a refused action

Status on 2026-12-24: **built; one load run done, a second one is to come.** The first run met boxes 1 and 2 and missed box 3 (ratio 0.99). The PM decided that the board replies once the answer is recorded and tells the agent right after, and that we measure again. That is built; **it has not been measured.** Boxes 1 and 2 are unticked until the second run judges all three by `run/before-2.md`. Everything timed was, and will be, shown on a GitHub runner with made-up data and a stand-in for T3, **not on the user's computer**; the check there stays an open point.

## Boxes

| Completion box | State | Proof |
| --- | --- | --- |
| First minute: `/`, `/api/projects`, `/api/all` within 1 s, reading shown | **to be measured again** | first run: B p99 384, 413 and 423 ms in the first minute; 93, 99 and 108 ms steady; oldest data on B 31.4 s (limit 60 s). The test fails without the change |
| Refused `answer` and `merge` within 1 s | **to be measured again** | first run: B at most 70 ms of 8 and 117 ms of 8 (A: 1.7 to 2.4 s and 2.6 to 2.8 s); test `board-action-refusals` |
| Accepted `answer` at most half | **open** | first run missed: median 5767 ms (B) against 5847 ms (A), ratio 0.99; the reply now comes before the send, not measured |
| `backlog` over the sign-in, no synchronous git or gh | met | tests `backlog-signed`, `board-action-threads`; fail without the change |
| Completed child with background work counts as running | met | test `board-first-read-children`; fails without the change |
| No action hangs on a lock the board holds | met | 13 waiters and repeated writes, `board-action-threads`; the 13 fail without the change |
| Docs, gate, report | met | below |

**Fails without the change** (on a GitHub runner, [run 51662404641](https://github.com/exones/braid/actions/runs/51662404641), control 31 of 31): per box the test, what was taken out and the failing assertion are in [`run/results/fails-before.md`](run/results/fails-before.md). Where a test can't load on the base, the head with just that behaviour taken out stands for "main". One proof was changed: the child's test uses its own two states on the shared T3 mock, not `test/support/agent-states.ts`.

## The reply before the send

The `answer` action records the answer, checks what it can without sending (held, archived, no thread), starts the send and replies `telling: true` (`startPageWake`, `src/board/wake.ts`). The page reads "✓ <what> — recorded", "Telling the asking thread." (drawing on made-up data: `mockups/answer-telling.png`). A send that fails is on the record as before: "answer not delivered" with **Retry**, under Decided and in the Requests tab, also when the user has moved on. Its words no longer appear in the line under the buttons. An answer that can't be recorded is refused as before; nothing is sent. 73 lines added and 16 removed in product code; the record's format is unchanged.

**"The agent gets the answer exactly once": held in these cases.**

- A refresh while the send runs sends nothing: the guard is taken before the reply (test).
- A board stopped before the send was delivered: the answer is owed on the record, written in the same write as the answer, and the next board sends it (test).
- An answer changed while the first send still runs: it goes after it, once, as a change (test). The reply doesn't wait. Dismiss on an answered request is refused, so it can't cross.

**Not ruled out, the remaining cases (read from the code, not tested):**

1. A send with no reply, or no clear one (an MCP call that got no answer, a timed-out `t3 thread send`), is recorded as failed and tried again, so it **may arrive twice**. This is as on `main` after a timeout.
2. A board stopped after T3 took the send and before the "sent" mark was written sends it again at its next start.
3. A second board of the same project that reads the record in that same window sends it too.

Cases 2 and 3 exist on `main` as well; there the window is the same, and only the reply came later. Ruling them out would need T3 to refuse a second copy of a message, which braid can't do on its own.

**With `--no-pause`** nothing runs at a refresh, so an answer a stopped board left owed, or a failed one, waits for Retry or for a board with its pause on. As on `main`.

## First load run

[Run 51638775790](https://github.com/exones/braid/actions/runs/51638775790): A `fe591352f` (the base plus step timings), B `2190c94a5`, four starts each beside three gates, 6 minutes a run, pass rule `run/before.md` (unchanged). Every run had 720 answers per path, all 200, three gates and CPU at 97 to 100 %. The known bad case showed (2929 ms). Every B start had answers saying a project was still on its first read (180, 180, 168, 170), so the cold phase was measured. Readiness of both sides: `run/results/readiness.md`; all figures: `run/results/summary.txt` and `tables.txt`; every row: `rows.json.gz` there.

### First answers after each start (ms)

| Start | `/` A | `/` B | `/api/projects` A | `/api/projects` B | `/api/all` A | `/api/all` B |
| --- | --- | --- | --- | --- | --- | --- |
| 1 | 682 | 411 | 55 130 | 413 | 55 138 | 414 |
| 2 | 645 | 384 | 44 782 | 387 | 44 772 | 406 |
| 3 | 432 | 648 | 42 425 | 650 | 42 432 | 651 |
| 4 | 702 | 420 | 43 764 | 423 | 43 771 | 423 |

**What this doesn't say:** the first read is no faster. B's quick answers carry no cards of a project still being read; its last such answer was asked at 41.5 to 44.5 s, about when A's first answer arrived.

### Every answer over 1 s

B: none, on any path, in any of the four starts. A, by the time each request was asked (every request in a span took over 1 s):

| Start | `/` | `/api/projects` and `/api/all`, at the start | All paths, at the queue move |
| --- | --- | --- | --- |
| A1 | 5 at 54.5–56.5 s (1.3–3.2 s) | 114 each at 0–56.5 s (1.3–55.1 s) | 5 each at 225.5–227.5 s (1.2–3.2 s) |
| A2 | 5 at 44.5–46.5 s (1.3–3.2 s) | 94 each at 0–46.5 s (1.3–44.8 s) | 6 each at 225.5–228 s (1.2–3.6 s) |
| A3 | 6 at 42–44.5 s (1.1–3.4 s) | 90 each at 0–44.5 s (1.1–42.4 s) | 5 each at 225.5–227.5 s (1.2–3.1 s) |
| A4 | 5 at 43.5–45.5 s (1.2–2.9 s) | 92 each at 0–45.5 s (1.2–43.8 s) | 5 each at 225.5–227.5 s (1.3–3.2 s) |

### An accepted answer: record step and wake step apart

The 8 accepted answers of each side, all with the thread woken:

| Step (median, range) | A | B |
| --- | --- | --- |
| record | 2256 ms (1974–2646) | 2198 ms (1856–2862) |
| wake | 3576 ms (3529–4383) | 3586 ms (3204–4253) |
| whole answer | 5847 ms (5643–7224) | 5767 ms (5293–7138) |

A/A spread 0.10 (A's medians per start: 5643, 5847, 6243, 5725 ms), so ratio 0.99 is a clear miss. The wake over the sign-in saved nothing measurable against the stub's command line, as `before.md` predicted.

**How long a real `t3 thread send` would have to take for box 3 to hold (inferred, not measured):** `before.md`'s formula, 2 × B's median − A's median + A's median wake step, gives **9.3 s**. That figure is a whole wake step of side A, which is the send and the write of its "sent" mark (3.6 s here). So the send itself would have to take about 5.7 s longer than the stub's does (at least 0.5 s plus a process start), about 6.2 s or more, with B unchanged.

`summary.txt` needs two notes: its record step median for A (2184 ms of 16) also counts the refused answers, which reach the record step on A only (the accepted ones alone are above, from `tables.txt`); and it prints each B run's first-read count just above that run's header.

### Also seen, outside the boxes

- **A queue move is slower on B:** median 5167 ms (5084–5905) against 3629 ms (3596–4106). Inferred: the new thread and its module loading. In exchange the pages stay answered during it (A's stall up to 3.6 s, B's none over 1 s).

## What changed

- **No wait for a first read.** `/api/all` and `/api/projects` answer at once; a project on its first read has `readAt` and `failure` both null and no cards. `?fresh=1` waits only for projects whose reads have ended before. `/api/board` and `/api/item` wait as before.
- **The page** (the user left it to the coordinator, muddy-cloud-o4g8, confirmed by the PM; `mockups/first-read.png`): "Loading…" while no shown project is read, then one grey line under the Projects bar naming all those still being read. A failed first read keeps its warning.
- One thing beyond the mockup's words: with several projects and none read, the Projects bar stays hidden, as in the mockup, unless one failed.
- **Refused at once.** An `answer` to a request the last read lists as decided, and a `merge` of a PR it shows merged or closed, are refused from that read. A merge is refused so only from a read under 60 s old, since a closed PR can be reopened; the stored read a board starts from has no age and doesn't count. Anything else gets the full check as before.
- **The wake over the sign-in.** Signed in to T3, the sends a click makes at once (the wake of an `answer`, `retry`) go over MCP, queued. The command line sends instead only when T3 surely didn't take it (the sign-in refused, a JSON-RPC or tool failure, a 4xx). With no answer, or one that doesn't say, the wake is recorded as not delivered and tried again at the next refresh, so it may arrive twice, as after a timeout on `main`.
- **The reply before the send** (above).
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

`npm run typecheck` passes on the pushed head. No test, gate, load run or measurement was run on the user's computer, by the task's limits. The fails-without-the-change run and the first load run ran on a GitHub runner; CI on the pushed head runs the suites.

## Docs

- Updated: `docs/board.md` (actions in a thread, step timings, refusals from the last read, the wake over MCP, the first read and the page's reading state, the first read's subagents, the reply before the send and its duplicate cases).
- Unchanged: `README.md`, `docs/cli.md` (`braid backlog` reads the same way as other commands, nothing there says otherwise), `docs/getting-started.md`, `docs/autonomy.md`, `docs/development.md`, `docs/decisions.md` (D108's `thread send` is about pause texts, which still use it), `docs/braids-format.md`, `docs/roadmap.md`, `docs/npm-distribution.md`.

## Open

- **The second load run** (`run/before-2.md`, tools adapted, `run/load.yml` needs the final head in `SIDE_B`). There is no third.
- The same timings on the user's computer, where a process start costs about 8 times as much.
- A refused `merge` is answered from the read only while it is under 60 s old: where reads take longer than that, it takes the full check.
- A project still on its first read shows no readiness problems until that read ends.
- **The pause records' lock.** A thread's hold or go keeps it across the record's fetch and push. A write of the board's own thread that needs it then waits synchronously, so the board stands still, and gives up after 10 s with the same holder (45 s for the owed-go entries, `editOwed`). Who can meet it: the wake of an `answer` and `retry` and the refresh's wakes (`knownPauses`; unknown counts as held, so nobody is woken then), the steerer's limit pauses and hold texts (`claimPauses`, `patchPauses`, `clearPause`, `patchTold`; that step fails for this refresh), and the released gos (`claimOwed`, `settleOwed`, `oweGo`; an owed entry that can't be written is lost, which means a second go or no memory of one). Against `main` (read from the code, inferred): better, in that there the whole write ran on the board's thread and the board stood still for all of it, however long; worse, in that there these writes then ran after it and succeeded, while now one that waits past 10 s (45 s) fails.
- A thread that dies keeps its pause claim busy for 10 minutes. Each moved action now also loads its modules in a new thread, a cost not measured.
- `merge`, `start`, `promote`, `open`, `answer`, `retry` and `snooze` stay on the board's thread. `retry` still waits for its send before replying.

For later items: a queue move takes about 1.5 s longer in its thread (measured above); a board's first read takes about 42 s beside three gates on the runner, about 21 s of it reading done dates for one made-up project (from the board's read timings); and `src/braids/worklist.ts` has a lock pair of the same kind (synchronous and asynchronous in one process), not reached by these actions.

Needs the user: none.

## Impact

- components: `/api/all` and `/api/projects` during a first read, and the page then; the board's action endpoints (`/api/action/*`): where the writing actions run, and when `answer` and `merge` refuse; `braid backlog` of a held braid; the board's signed-in T3 read.
- the `answer` reply: it may now carry `telling: true`, with `woken: false` and `wake: null`. Its readers: `web/src/sends.ts` (the line under the buttons), `web/src/api.ts` (the type), `src/board/sends.ts` and `web/src/Close.tsx` (the word "recorded"). `Close.tsx`'s Retry reads `woken` and `wake` of the `retry` reply, which is unchanged. The demo board has no answer action; the CLI doesn't read the reply. Tests that expected `woken` now wait for the send (`pageWakes`) and read the record. A page loaded before the update shows a `telling` reply as "isn't woken yet: unknown" until reloaded.
- client communication: none needed beyond the pull request.
- data: `.braid/pauses.json` marks gain an optional `tid`. A mark without it reads as before (`busy` in `src/braids/pauses.ts`).
- install: new files in `dist/board/` and `dist/braids/`, in the package with the rest.
- docs: `docs/board.md`.

## Verified

- The type check passes: `npm run typecheck`, exit 0.
- Five of this strand's test files (31 tests) pass on Ubuntu, and the box tests and the reply's tests fail without their change: run 51662404641, `run/results/fails-before.md`. The existing tests changed for the early reply had not run when this was written.
- The first minute, the steady state and the refusals before the reply change (`2190c94a5`): run 51638775790, `run/results/summary.txt` and `tables.txt`.
- An accepted answer was not halved then: the same files.
- The sides were alike and the runs ran: `run/results/readiness.md`.

## Assumed or not checked

- not checked: any timing of the reply change; the second load run is to come.
- not checked: CI on Windows for the pushed head, and the whole suite on either system (the coordinator reads CI).
- not checked: the three remaining duplicate cases; they are read from the code.
- not checked: the page's wiring of the reading line (`App.tsx`) and of the new line in a browser; the picture is a drawing, not a screenshot.
- assumed: a worker thread's real `gh` behaves as on the board's thread; the load run used a stub `gh`.
- inferred: no action is left with a synchronous `git` call on the board's thread; the test spies on `answer`, `merge`, `order`, `queue`, `start`, `hold` and `go`, several of them only as far as a refusal.
- inferred: the cause of the slower queue move, and the send time box 3 would need.
- not checked: that the wait's end of 60 s is reached by an action; only `locked` itself has that test.
- not checked: the real T3 and the real `t3` command line; the load run had a stand-in and a stub.
- not checked: the user's computer.
