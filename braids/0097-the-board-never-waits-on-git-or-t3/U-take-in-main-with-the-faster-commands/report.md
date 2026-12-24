# 0097/U: take in main with the faster commands and the new record branch

PR: https://github.com/exones/braid/pull/799. **Merge with a merge commit, never a squash:** both merges must stay in the history.

## What changed

- `95bd7a3a5` merges E0 (`8c34ba27`) with `-s ours`: the same tree as its first parent.
- `3d2188659` merges `main` at f2293af10: #778, #706, #785, #773, #781, #766 and #779.
- `77dace8ba` and `f45bccb80` join what merged without a conflict, or could only be joined after it, and fit the tests.

## Why

0097/E is built and measured on the braid branch, which has to hold `main` as it is now.

## The seven conflicts

| Place | What stands |
| --- | --- |
| `src/board/github.ts`, imports | both: `main`'s `noFsmonitorEnv` and the braid's `gitDirsByFiles`. `runGhAsync` merged by itself with `execFile`, the trace line and `env`. |
| `src/board/t3.ts`, fields of `T3` | both: 0097/P's `notAsked` and #706's `disputed`. |
| `src/board/t3.ts`, `readFresh` before the read | both: 0097/D's and 0097/P's `show` (the list row under a limit, the remembered "no such thread") with #706's `live` and `disputed`. |
| `src/board/t3.ts`, `readFresh` after an answer | both: 0097/D's `missing` memory and #706's `disputed.add`. A thread the list names is never skipped by the memory, so a disputed one is still asked. |
| `src/t3/read.ts`, imports | both: `listedLive` and `T3_PROCESSES`; `working` has no user left. |
| `src/commands/clean.ts`, run state | both: 0097/P's `unasked`, and #706's `disputed`, `stored` and `storeSaid`. |
| `src/commands/clean.ts`, reset at the start | both. |
| `src/commands/clean.ts`, end of the run | both: #706's `finish` as it is, then 0097/P's rule that the cleanup request is left as it is while a thread is unasked, with #706's arguments to `ask`. |
| `src/commands/handoff.ts` | `main`'s (0193/A's command). 0097/D's asynchronous `newestHandoff` there is gone; see below. |
| `src/board/valve.ts`, `repoHandoffs.coordinator` | a new `newestHandoffName` (`src/braids/handoffs.ts`): the record branch and the braid's own files, with `readHandoffs`'s names and order, read without blocking. It finds the braid with `loadLiveBraidsAsync`, which doesn't read `plan/` branches (under For later items). |
| `docs/decisions.md`, D0097.2 | both sides' sentences; no text of either is left out. |

## Joins past the conflicts

Both are places where keeping and a rule of the other side met; the side that keeps stands.

- **`clean`'s second ask** (`src/commands/clean.ts`, `again`). #706 asks a thread T3 didn't answer for once more, past 0097/P's limit: after a failed sign-in the whole-project run could start a `t3` process for each. It now counts against the same limit. A thread it then doesn't ask stays unanswered and its checkout stays. The new test in `beside-reads` covers it: by reading, not run, it fails without the join (the child is shown twice and the checkout goes) and with the wrappers swapped to `budgetedT3(noting(…))` (the refused ask isn't marked unanswered, so the checkout goes).
- **A queued or starting thread under the limit** (`src/board/t3.ts`, `readFresh`). 0097/P answered a listed thread that doesn't work by its row. #706 counts queued, preparing and starting as live, and T3 saying it has no such thread is then a contradiction, which the row can't show. Such a thread is now shown, as #706 did in the signed-in read; `docs/cli.md` says so.
- **Kept though a second read succeeds:** `clean` reads T3 a second time when it didn't answer (#706). Threads the first read left unasked keep holding their folders after a good second read, so less is removed than the second read alone would allow.

Checked and unchanged: `src/braids/gitio.ts` has #706's settings on every `git` (`noFsmonitorEnv`, `withGitLimit`) and 0097/T's state (`cat-file --batch` outside the queue of four); the board's new wake steps and warnings from `main` (`sweeper`, `diskWatch`) start no synchronous process on a refresh by reading.

## Nothing of either side is lost

0097/T's table, at the head:

| Part | Where it is |
| --- | --- |
| Processes start in a worker thread (out) | `git grep "offthread\|runProcess\|processesOffThread" -- src test docs web scripts` finds nothing |
| `cat-file --batch` in the queue of four (out) | `catBatchChecked` calls `catBatchRun` directly, `src/braids/gitio.ts` |
| Asynchronous static files (out) | `src/commands/board.ts`: no difference from `main` in how static files are read |
| JSON written once per snapshot | `bytesOf`, `infosJson`, `src/commands/board.ts` |
| `.braid/resumed.json` read once per read | `readOnce`, `src/board/inputs.ts`; `programme.ts` |
| Metrics view kept | `src/board/metrics.ts`, `src/trace/fingerprint.ts`, `src/commands/board.ts` |
| Asynchronous last steps, snooze worker | `src/braids/snoozes.ts`, `snooze-worker.ts`, `src/commands/snooze.ts`, `src/board/snoozetell.ts`, `valve.ts`; the hand-off read moved from `commands/handoff.ts` to `braids/handoffs.ts` |
| Loop delay log line | `src/board/loop-delay.ts`, `logLoopDelay` in `src/commands/board.ts` |
| Thread reads and what keeps Hold, pause, Go and Release safe | `src/board/t3.ts`, `held-moves.ts`, `holdall.ts`, `holding.ts`, `model.ts`, `steerer.ts`, `switch.ts` |

0097/P: `readGithubBeside` and the shared cache (`src/board/github.ts`, `ghcache.ts`), the limit (`src/board/t3.ts`, `src/t3/read.ts`), and its callers (`src/commands/coordinate.ts`, `braids.ts`, `done.ts`, `moves.ts`, `clean.ts`).

`git diff f2293af10 HEAD` over `src`, `web` and `test`, all of it:

- 0097/D's kept parts and 0097/P: the files in the two lists above, with their tests (`beside-reads`, `board-hold-all`, `board-line`, `board-loop`, `board-no-false-stalls`, `board-steer`, `board-valve`, `metrics-speed`, `programme-switch`, `programmes`, `reviews`, `t3-memory-clean`). Nothing under `web`.
- This strand's joins: `src/braids/handoffs.ts` and `valve.ts` (`newestHandoffName`), `src/board/t3.ts` and `src/commands/clean.ts` (above), `test/beside-reads.test.ts` and `test/board-loop.test.ts` (below).

## Every rule, and the tests that show it

| Rule | Tests (green in CI is the proof) |
| --- | --- |
| A refresh starts no synchronous `git`, `gh` or `t3` (0097/D) | `board-loop`, its hand-off reads included |
| `status` reads GitHub and T3 side by side (0097/P) | `beside-reads` |
| `clean` removes nothing that could still be needed; a disputed thread stays unsure (#706) | `main`'s `clean-*` tests, `lookup-bound`, `t3-memory-clean`; under the limit: `beside-reads` (the `clean` tests, the second-ask one among them, and the queued-thread one) |
| Push first, fetch when refused (0191, 0097/N) | `record-move`, `record-trips`, `requests-record` (`main`'s, unchanged) |
| Hand-off command and valve as on `main`, valve without blocking (0193) | `handoffs`, `board-valve`, `board-loop` |

No test of either side is dropped, and no assertion is changed. Changed:

- `beside-reads`, "removes a child's checkout when its unasked parent is recorded elsewhere" and its "keeps" twin: the child and the parent are now in the test's T3 database. #706 keeps a folder for a recorded child the database lacks; 0097/R did the same in `lookup-bound`.
- `beside-reads`, "leaves the open cleanup request as it is": every recorded thread is in the database, and the thread of the working checkout has stopped in this test, under an id of this project (`stopped-…`) instead of `working`. A running child keeps the item's branch without asking the user (#706), so the first run would open no request.
- `beside-reads`, new: a queued listed thread is shown under the limit; `clean --yes` asks a thread a second time only within the limit.
- `board-loop`, added to the refresh test: a hand-off on the record branch, read without blocking.

## Docs

- Updated: `docs/cli.md` (a queued or starting thread under the limit), `docs/decisions.md` (D0097.2).
- Merged by themselves and unchanged here: `docs/board.md` (0097/D's refresh text with `main`'s).
- Unchanged: `README.md`, `docs/getting-started.md`, `docs/autonomy.md`, the CLI's help text, `docs/development.md`, `docs/braids-format.md`, `docs/roadmap.md`, `docs/npm-distribution.md`.

## For later items

- The strands' own lists stand. 2026-12-24-gpmi is not touched.
- `clean`'s reads that `main` added to a whole-project run (the second T3 read, the live list, T3's database) are not measured together with 0097/P's limit.
- The board's size valve can miss a hand-off that `braid handoff` finds: `newestHandoffName` (`src/braids/handoffs.ts`) loads the braid with `loadLiveBraidsAsync`, while `readHandoffs` uses `loadKnownBraids`, which also reads `plan/` branches. For a braid that exists only on an unmerged `plan/` branch, the hand-off files in its own `handoffs/` folder are not seen; hand-offs on the record branch are. No asynchronous loader with that reach exists.

Needs the user: none

## Impact

- components: `braid clean` (its second ask counts against the limit), every command reading T3 under that limit (a queued or starting listed thread costs a `thread show`), the board's size valve (reads the newest hand-off through `newestHandoffName`). Everything else is what the two sides bring.
- data: no format change of this strand's own; `main` brings `braid-records`.
- upgrade: what 0191/B and #706 bring, nothing of this strand's own.
- docs: `docs/cli.md`, D0097.2.
- client communication: none before the braid's final PR.

## Verified

- Both are ancestors: `git merge-base --is-ancestor 8c34ba27 HEAD` and the same for f2293af10, exit 0.
- The first merge has its first parent's tree: `git rev-parse 95bd7a3a5^{tree} 95bd7a3a5^1^{tree}` prints `d7d0013f86a5b23d585fa2fce936b6eb12e81d30` twice.
- Type check and build: `npm run typecheck` exit 0 with the fix round's test added, `npm run build` exit 0 at `77dace8ba`'s source (only tests changed since).

## Assumed or not checked

- not checked: any test. None ran on this computer.
- CI was red on Ubuntu at `51fa9a5e` and `2dc9ac5e` ([job](https://github.com/exones/braid/actions/runs/51614787515/job/159535689066)): one test of 2992, `beside-reads` "a listed thread that doesn't work needs no show under the limit, and signed out there is no limit" (220 `t3` calls, 221 expected). The cause was this strand's own test setup: the cleanup-request test answered `working` as finished, a read in the same process remembers a finished thread by id (`toShow`, `src/board/t3.ts`, as on `main`: asked again after a while or when its record's time changes), and every project of that file used the id `working`, so the later signed-out read didn't ask about it. No product code changed for it, and no expected count. By reading, not run.
- not checked: CI was pending when the boxes "Every rule under Change holds" and "CI's full suite is green" were ticked, so that no commit follows a green run. Their proof is the PR's checks at its final head, and `braid accept` refuses the merge unless both are green.
- by reading: that the second-ask test fails without the `again` join and with the wrappers swapped. No existing test reaches that line: in the "at most 20" test the read leaves threads unasked, and every record is skipped before the second ask.
- by reading: that the board's new wake steps block nothing.
