---
id: '0194/B'
title: "Changed and late answers: the record, the CLI and the wake"
status: Planned
labels: ["kind:story", "tier:L", "ask:data"]
dependencies: []
order: 20
---

## Goal

A closed request takes a new answer, from the CLI and through the board's action, and the agent that asked is told what changed. The page itself is 0194/C.

Expected size: about 450 lines in 9 files, half of them tests.

## Start here

- The parent brief `../brief.md`, "Already decided" 4 to 12.
- `src/braids/requests.ts`: `parseRecord` (the newest closing event sets the state), `endJob` (refuses a closed request), `closing`, `outcomeOf`, `marked`, `owed`, `answerWoken`, `owedEvents`, `markJob`, `mergeRecord`. The marks today count anywhere in the history, so an old "sent" mark would hide a new answer's wake.
- `src/commands/requests.ts`: `answerCommand`, `answerEnding`, `ended()` (today's refusal), `boardAnswer`.
- `src/board/wake.ts` and `notices.ts` as 0190/B left them (PR #668): `answerWakeMessage`, `followerMessage`, `followerOf`, `tell`, the notice gate's memory by text.
- `src/commands/board.ts`: `answerAction`; `src/commands/done.ts`: the merge path of `braid accept`; `src/braids/close.ts`: `closedBy`.
- `test/requests-answer.test.ts`, `test/board-answer.test.ts`, `test/board-wake-delivery.test.ts`.

## Change

- `src/braids/requests.ts`: ending a request may also append an `answered` event to a closed one, checked inside the write against the closing event the caller saw. The delivery marks count only from the newest closing event on.
- `src/commands/requests.ts`: `braid answer <handle> <answer> --change`. Without the flag a closed request is refused as today, and the refusal prints the facts of decision 7 and the command that changes it. With it, the facts are printed with the result.
- One function gives those facts, for the CLI and for the board's action (which 0194/C shows): from the record, the board's or CLI's T3 and GitHub reads. What can't be read is said to be unknown, never left out.
- `src/board/wake.ts`: the changed and the late message (decision 8). A changed PM answer is also told to the PM.
- `src/commands/board.ts`: the `answer` action takes a change, with the time of the answer the page showed.
- `src/commands/done.ts`: `braid accept --merge` refuses while a changed or late answer on the item is still owed to its asking thread, naming the request.
- `src/braids/close.ts`: `closedBy` reads each close request's newest answer.
- Shared: the delivery marks (`owed`, `answerWoken`, `undelivered`, `retryable`), read by the wake, the page's Decided and Retry; `closedBy`, read by the programme cards, `braid programme` and request routing.

## Already decided

- Starts after 0190/B (in PR #681) and 0097/C (in PR #693) are in `main`.
- What 0097/C leaves in the request code, from its coordinator, to check against `main` at the start: `openRequest` takes an optional `peek`, which shows the record branch as the write fetched it; `addEvent` also takes a function that makes the event from the request the write finds; a full handle is resolved from the local record without a fetch, except for waits. So a change reads the request's state inside the write, never from the handle's lookup: the local record can be behind.
- It goes into `main` as an early PR (the parent's decision 19). 0093/B and 0191/A keep their edits in `src/commands/requests.ts` and `src/braids/requests.ts` small and take this in afterwards, so in those two files change only what this needs: no refactoring, nothing moved or renamed.
- If it grows past about a day of work, or stalls on a decision, stop and tell the coordinator: the PM then turns the order around.
- A request written before this change reads exactly as today.
- No new event kind, field, state or file. If one turns out to be needed, stop and propose it.
- The wake wording is the worker's, within decision 8; short, one line, no quote or shell character (`safeText`).
- An answer changed back to what it was is a change like any other. The same text as the current answer is refused as nothing to change.

## Plan

1. `src/braids/requests.ts`: the delivery marks count from the newest closing event on; `endJob` takes the time of the closing event the caller saw; a mark says which answer it is about and is put behind that one; `mergeRecord` keeps each mark behind its own closing event.
2. `src/board/answerfacts.ts` (new module): the facts of decision 7 as data and lines, from readers the CLI and the board each give.
3. `src/commands/requests.ts`: `answerOrChange` (async, what the CLI calls) around today's `answerCommand`; `boardAnswer` takes the time of the answer the page showed.
4. `src/board/wake.ts`, `src/board/notices.ts`: the changed and the late message, written from the record at the moment of the send; the gate asks right before a send whether the notice still holds.
5. `src/commands/board.ts`, `src/commands/done.ts`, `src/braids/close.ts` as the brief says.
6. Tests per failure mode and box, the docs, the red run on the old code.

## Out of scope

- The page (0194/C), any skill (the clause on `--change` is 0194/D's), undoing anything, taking back a press of the Merge button, a time limit on changes.

## Failure modes

Each with a regression test:

- The old answer's wake is waiting in the notice gate, or being sent, when the change is recorded: the agent ends up with the new answer last, and is told it changed if the old one went out.
- The board stops between the change and its wake: the wake goes after the restart.
- The braid is held: the agent gets one message at the release, with the newest answer.
- Two changes at once, from the page and the CLI, or offline and replayed by `mergeRecord`: every event stays, the newest wins, and the one based on an answer it didn't see is refused.
- The asking thread is archived or gone: the change is on the record, and reads "not delivered" with its reason.
- Records written before this change load and read the same: every kind of closed request, with its marks, read from fixtures in today's format.

## Completion

- [x] `braid answer <handle> <answer> --change` changes the user's, the PM's, an acknowledged and a dismissed answer and answers a withdrawn or met request; both answers stay on the record
  Proof: a test per case reads the record back; on `main` each is refused.
- [x] The PM can't change the user's answer, and waits and T3 approvals are refused
  Proof: a test per refusal, with an unchanged record.
- [x] The facts of decision 7 are shown before a change, and unknown ones are named
  Proof: tests for: not told, told, worked since, PR merged, item Done, GitHub or T3 unreadable.
- [x] The asking thread gets one message with the new answer, the old one and what to do, and every failure mode above holds
  Proof: the wake tests with a fake T3 count the messages and check their text; the red run on the old code is in report.md.
- [x] `braid accept --merge` refuses while a changed answer on the item isn't delivered, and merges once it is
  Proof: a test of both, on a fake `gh`.
- [x] Changing Close to Not yet reopens the programme on the board and in `braid programme`
  Proof: a test through `closedBy`'s readers, which report.md lists. A reader that has already done something it can't take back is reported to the coordinator, not worked around.
- [x] The answer's git process count stays within what 0097/C pinned
  Proof: its count test passes unchanged, and one counts a change.
- [x] Docs from BRAID.md `docs` that this change makes untrue are updated, or report.md says none are affected
  Proof: report.md lists each doc checked as updated or unchanged.
- [x] The worker gate from BRAID.md passes
  Proof: the gate's output in report.md's Verified section, with the test counts.
- [x] report.md written: what changed, why, validation, anything open, with the Impact, Verified and Assumed or not checked sections
  Proof: report.md in the PR.
