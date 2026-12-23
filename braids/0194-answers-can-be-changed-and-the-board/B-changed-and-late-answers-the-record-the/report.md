# 0194/B: Changed and late answers: the record, the CLI and the wake

## What changed

- **A closed request takes a new answer.** `braid answer <name> <answer> --change` adds one more `answered` event to the request's record; the newest counts, the earlier ones stay. It works on the user's, the PM's, an acknowledged and a dismissed answer, and on a withdrawn or met request. The user may change any answer, the PM (`--from pm --reason`) only its own. Waits, T3 approvals, open requests and the text the request already has are refused.
- **What braid knows comes first.** Without `--change` a closed request is refused as before, now followed by who closed it, whether the agent was told, whether its thread runs now or when T3 last changed it, whether the PR merged and the item is Done, and the command that changes it. With `--change` the same lines are printed with the result. What can't be read is called unknown. The record and the pull requests are read at that moment, on the board too. The board's `answer` action gives the same facts (`facts: true`) and takes a change with the time of the answer the page showed; an answer given since then refuses it.
- **The agent is told what changed.** A thread that had the old answer gets the new one, the old one and what to do; one that never had it gets only the new one; a late answer says the request was withdrawn or met. A changed PM answer is told to the PM too. A wake of the old answer still waiting in the notice gate is dropped; one being sent goes first and the change follows. An answer replayed from an offline machine behind a later withdrawal still reaches the agent, while the request stays withdrawn; the facts then name both, and whether the agent was told that answer.
- **`braid accept --merge` waits.** It refuses while a changed or late answer on the item (for a braid's final PR, on its strands too) hasn't reached the thread that asked, checked again right before the merge, or while the record can't be fetched.
- **A programme's close follows its newest answer**, so changing Close to Not yet reopens it.

Nothing on the board's page uses this yet (0194/C). The user hasn't seen the design of the change card (the parent's decisions 18 and 19); this strand holds none of the page.

## Why

One mechanism, no new state: the newest closing event already decided a request's state. What had to change is that the delivery marks counted anywhere in the history, so an old "sent" mark would have hidden the new answer's wake.

## Differences from the brief

- The facts live in a new source module, `src/board/answerfacts.ts`, shared by the CLI and the action; no new stored file, event kind, field or state.
- `mergeRecord` changed too: sorting by time alone would put the older answer's "sent" mark behind a newer answer when two offline changes are replayed.
- `src/board/notices.ts`: a notice may name what it is about (`NoticeCheck.key`), and the gate remembers an answer by that, not by its text. The gate's text memory drops percentages, and an answer toggled twice within a minute gives the same text again; either could have marked an answer as sent that wasn't. `test/board-wake-once.test.ts` (0190/B) passes the new argument through its wrapper of the gate; its assertions are unchanged.
- The size: about 700 added lines of product code and 650 of tests, against 450 in all expected. The notice gate's check before a send, which the first failure mode needs, is the part the brief didn't count.
- The brief's description of the code after 0190/B and 0097/C fits, with one addition: the handle is resolved without a fetch, so a change of a request that looks open locally fetches once more before it is refused as open.

## Readers of `closedBy`

`src/board/autonomywake.ts`, `src/board/pm.ts` (which programme runs a braid), `src/board/programme.ts` (the card and the live count) and `src/braids/close.ts` (`braid programme close` and the card's Close). All read the record anew and derive from it; none does something at a close it can't take back.

## Docs

- Updated: `docs/cli.md` (`answer`, `accept`), `docs/board.md` (Wakes, Answer from the board), `docs/braids-format.md` (several closing events, whose marks), `docs/decisions.md` (D0194.1; D118 and D120 amended), `docs/decisions-history.md`, `docs/getting-started.md`, the CLI's help in `src/cli.ts` and the usage line.
- Checked, unchanged: `README.md`, `docs/autonomy.md`, `docs/roadmap.md`, `docs/development.md`, `docs/npm-distribution.md` (a search for `braid answer`, "already answered" and "closed request" found nothing this makes untrue).

For later items:
- 0194/C: the page reads `facts: true` and sends `change`; the Questions panel's "no undo" sentence in `docs/board.md` becomes untrue then.
- 0194/D: the skills' clause on `--change`.

Needs the user: none

## Impact

- components: the `braid` CLI (`answer`, `accept --merge`), the board's `answer` action and its wakes, the notice gate. Searched `src/` for every reader of the marks (`owed`, `answerWoken`, `undelivered`, `retryable`): `src/board/wake.ts`, `src/board/questions.ts`, `src/board/record.ts`, `src/commands/board.ts`, `src/commands/done.ts`; and of `closedBy`, above. A request closed once reads the same in all of them.
- data: a record on `braid-requests` can hold several closing events; the kinds and fields are the known ones.
- upgrade: every kind of closed request written before reads the same (a test on fixtures in today's format); records closed twice before 2026-12-23 too, in `closedBy` as well, and a change is never stamped before that date.
- docs: the files above.
- client communication: running coordinators and PMs can use `--change` once this is installed; the skills say so with 0194/D.

## Verified

- Each kind of closed request takes a new answer with both on record; every refusal leaves the record's tip unchanged; facts; two changes at once; old records; accept; Close to Not yet; the points of the first review: `node --test test/requests-change.test.ts`, 15 of 15.
- One message per change with its text, and the failure modes (waiting in the gate, being sent, a restart, held, archived, gone, PM, an offline withdrawal, a changed percentage): `node --test test/board-wake-changed.test.ts`, 12 of 12.
- Red on the old code: `CHECKOUT=<checkout> node --test run/red.test.mjs`, the changed answer written into the record by hand where the old code can't. At 4ead6827: 0 of 11 pass (six kinds of closed request refused as "already …"; the told thread never hears of the change; the gate sends the old answer; the merge hides the newer one; `accept --merge` merges; Not yet stays closed). On this branch: 11 of 11.
- Git processes: `test/requests-record.test.ts`: the pinned test of 0097/C passes unchanged, and a change starts the same ten as an answer, with one fetch.
- The worker gate: `npm run verify -- -Tests <65 files>` at 5dfc6d82, exit 0 in about 30 minutes on a loaded machine: `docs-gate: passed`, typecheck and build passed, `tests 758, pass 758, fail 0, cancelled 0, skipped 0`. CI at 2e098025 was red on both systems with one test (below). The gate wasn't run again, as asked. What ran since, one file at a time:
  - On the way to 3eba688c, before its last change (a one-line change in `src/commands/requests.ts`: the facts read the lifecycle once): `board-wake-changed`, `board-wake-once`, `board-wake-delivery`, `board-notices`, `board-acknowledge-dismiss`, `board-actions`, `board-async`, `programme-close`, `programme-autonomy`, `done`, `done-merge`, `process-budget`, `github`, `github-cache`, `startup-modules`, `cli`, `requests-answer`, all passed.
  - At 3eba688c: `requests-record`, `requests-change`, `run/red.test.mjs` and the repeated runs of `board-answer` below. The other files above weren't run again there; CI ran every test.
  - At the commit that brings this text: `requests-change` (15 of 15) and `board-wake-changed` (12 of 12), and with the clock moved (below) those two, `board-wake-once` (10 of 10) and `requests-record` (18 of 18).
- The red test in CI: `readGithub` shares one result for 3 s within a process, so the test failed when it ran faster than that. A command is its own process, so the command line wasn't affected. The board was: its action took the pull requests of its last good refresh, normally up to 30 s old and without limit while the refreshes fail to read GitHub. Both now read GitHub at that moment, with one `gh pr list`. The test holds the clock still, so it doesn't depend on speed; at 2e098025 it fails every time, as do the tests for an agent told by another machine's board and for a record that can't be fetched.
- The set: the picker suggests every test, because `src/cli.ts` changed. Run: the tests of requests, wakes, the notice gate, questions, accept, the board's actions and T3 reads, programmes, snooze, the PM, and the CLI's help, git process budget and startup modules. Left to CI: about 115 files, most without a tie to this change, and some that import a changed module for another part of it (`board-tree`, `clean-*`, `github*`, `holds`, `launch`, `queue`, `stats`, `title`).

## Tests that depended on the machine's speed

Two tests of this PR did: the one that was red in CI (a result shared for 3 s), and "an answer replayed with a later withdrawal …" (a withdrawal stamped from the module's load, an answer from the real clock). Both are fixed. Every test this PR adds or changes was read for a fixed or load time compared with a real one, and for results that depend on a cache or on elapsed time:

- `test/board-wake-changed.test.ts` (12 tests): the replayed withdrawal and its wakes now count from the recorded answer's time. In the two "is being sent" tests the gate's direct send used the real clock and its flushes the test's; both use the test's now (no failing case was found). Everywhere else the wake and flush times are only compared with each other, or with the answer's time against limits of an hour and a day; more elapsed time only makes that distance smaller.
- `test/requests-change.test.ts` (15 tests): the pure tests use fixed times only. The tests on a repository use the real clock on both sides, or check order by the previous answer's time, which the write keeps. The GitHub clock is held still where an earlier read matters.
- `test/requests-record.test.ts` (the test of a change's processes) compares no times.
- `test/board-wake-once.test.ts` (one test, only an argument passed on): real clock on both sides. Its `until` gives up after a minute at the least, a guard from before this PR, left as it is.

Shown by running these four files with the clock moved 7 minutes on between the module's load and the first test, which is `START` moved back for a file that has one: all pass. The same run on 3eba688c's `board-wake-changed` fails in the replayed withdrawal with `answered` for `withdrawn`, so it catches the fault. The moved clock isn't committed.

## The "25-minute stall" of `test/board-answer.test.ts`

There was none; the first version of this report was wrong. That file was the sixth in one command with a 30-minute limit for all of them. By the file times and the session's own record, it started at 05:47:06 and the limit came at 05:47:41, 35 seconds later: the first test had passed in 24 s, and the second ("one line of free text is recorded as it is …") was running and waited for nothing unusual. The other 29 minutes went to the five files before it, on a loaded machine. The 30 minutes were misread as this file's.

The repeated runs asked for, one after another, branch and base (4ead6827) in turn, 5 minutes at most each:

| | runs | passed 7 of 7 | stopped at 5 minutes | seconds of the passed runs |
| --- | --- | --- | --- | --- |
| branch | 20 | 18 | 2 | 59 to 240 |
| base | 20 | 19 | 1 | 62 to 238 |

The three stopped runs came one after another, with the processor at 99%, and no test had failed. In two (one on each side) the unfinished test had run no longer than the ones before it. In the third (branch) the sixth test, "an answer reads no thread list …", had run about 114 s; alone, with a 10-minute limit, it passed 12 of 12 on each side, in 19 to 56 s on the branch and 19 to 62 s on the base. So a stall was not reproduced, and slowness explains all three runs, though for that third one it is inferred, not shown.

## Assumed or not checked

- assumed: `updatedAt` also moves for a rename, a settle or an incoming message (a rename's reply carried one of that moment, on a thread that was running too). So the fact says when T3 last changed the thread, and that it may be work, a rename or a message; "working now" rests on the thread's status. The time of the latest run would be better, but the reads made here give a run's start only while it is active. `updatedAt` under `thread` in the real `t3 thread show --json` was measured by the PM, not here.
- not checked: the real board, T3 and GitHub, by the item's limits.
