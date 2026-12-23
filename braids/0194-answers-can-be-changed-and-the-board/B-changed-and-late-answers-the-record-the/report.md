# 0194/B: Changed and late answers: the record, the CLI and the wake

## What changed

- **A closed request takes a new answer.** `braid answer <name> <answer> --change` adds one more `answered` event to the request's record; the newest counts, the earlier ones stay. It works on the user's, the PM's, an acknowledged and a dismissed answer, and on a withdrawn or met request. The user may change any answer, the PM (`--from pm --reason`) only its own. Waits, T3 approvals, open requests and the text the request already has are refused.
- **What braid knows comes first.** Without `--change` a closed request is refused as before, now followed by who closed it, whether the agent was told and has worked since, whether the PR merged and the item is Done, and the command that changes it. With `--change` the same lines are printed with the result. What can't be read is called unknown. The board's `answer` action gives the same facts (`facts: true`) and takes a change with the time of the answer the page showed; an answer given since then refuses it.
- **The agent is told what changed.** A thread that had the old answer gets the new one, the old one and what to do; one that never had it gets only the new one; a late answer says the request was withdrawn or met. A changed PM answer is told to the PM too. A wake of the old answer still waiting in the notice gate is dropped; one being sent goes first and the change follows.
- **`braid accept --merge` waits.** It refuses while a changed or late answer on the item (for a braid's final PR, on its strands too) hasn't reached the thread that asked, checked again right before the merge.
- **A programme's close follows its newest answer**, so changing Close to Not yet reopens it.

Nothing on the board's page uses this yet (0194/C). The user hasn't seen the design of the change card (the parent's decisions 18 and 19); this strand holds none of the page.

## Why

One mechanism, no new state: the newest closing event already decided a request's state. What had to change is that the delivery marks counted anywhere in the history, so an old "sent" mark would have hidden the new answer's wake.

## Differences from the brief

- The facts live in a new source module, `src/board/answerfacts.ts`, shared by the CLI and the action; no new stored file, event kind, field or state.
- `mergeRecord` changed too: sorting by time alone would put the older answer's "sent" mark behind a newer answer when two offline changes are replayed.
- The size: about 600 added lines of product code and 500 of tests, against 450 in all expected. The notice gate's check before a send, which the first failure mode needs, is the part the brief didn't count.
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
- upgrade: every kind of closed request written before reads the same (a test on fixtures in today's format); records closed twice before 2026-12-23 too.
- docs: the files above.
- client communication: running coordinators and PMs can use `--change` once this is installed; the skills say so with 0194/D.

## Verified

- Each kind of closed request takes a new answer with both on record; every refusal leaves the record's tip unchanged; facts; two changes at once; old records; accept; Close to Not yet: `node --test test/requests-change.test.ts`, 10 tests.
- One message per change with its text, and the failure modes (waiting in the gate, being sent, a restart, held, archived, gone, PM): `node --test test/board-wake-changed.test.ts`, 10 tests.
- Red on the old code: `CHECKOUT=<checkout> node --test run/red.test.mjs`, the changed answer written into the record by hand where the old code can't. At 4ead6827: 0 of 11 pass (six kinds of closed request refused as "already …"; the told thread never hears of the change; the gate sends the old answer; the merge hides the newer one; `accept --merge` merges; Not yet stays closed). On this branch: 11 of 11.
- Git processes: `test/requests-record.test.ts`: the pinned test of 0097/C passes unchanged, and a change starts the same ten as an answer, with one fetch.
- The worker gate: `npm run verify -- -Tests <65 files>` at 5dfc6d82, exit 0 in about 30 minutes on a loaded machine: `docs-gate: passed`, typecheck and build passed, `tests 758, pass 758, fail 0, cancelled 0, skipped 0`. After it only the restart test in `test/board-wake-changed.test.ts` (that file run alone: 10 of 10), this report and the brief's boxes changed.
- The set: the picker suggests every test, because `src/cli.ts` changed. Run: the tests of requests, wakes, the notice gate, questions, accept, the board's actions and T3 reads, programmes, snooze, the PM, and the CLI's help, git process budget and startup modules. Left to CI: about 115 files, most without a tie to this change, and some that import a changed module for another part of it (`board-tree`, `clean-*`, `github*`, `holds`, `launch`, `queue`, `stats`, `title`).

## Assumed or not checked

- assumed: `t3 thread show --json` gives `updatedAt`, the time the "has worked since" fact rests on; checked only with a fake T3. Without it the fact reads "unknown". Any change of the thread counts as work, the wake of the old answer too.
- not checked: the real board, T3 and GitHub, by the item's limits.
- not explained: one run of `test/board-answer.test.ts` stood still for 25 minutes after its first test and was stopped. The file passed right after, and the test it stood in passed 6 of 6 times alone. The machine was loaded; whether this change has a part in it isn't known.
