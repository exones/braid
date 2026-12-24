---
id: '0196/A'
title: "The board sees what waits in a thread and keeps one message of its own there"
status: Planned
labels: ["kind:story", "tier:M"]
dependencies: []
order: 10
---

## Goal

The board knows what waits in each PM's and coordinator's thread, and uses it to send less and in the right order: at most one waiting message of its own per thread, kept up to date, no reminder while the thread still has unread messages, and the user's messages first.

Expected size: about 350 lines in 8 files, half of them tests.

## Start here

- `../brief.md`, "Already decided": the query, its cost and what is assumed.
- `src/usage/t3db.ts`: how T3's database is read, and how a surprise becomes `unavailable`.
- `src/board/notices.ts`: the gate every notice goes through; `src/board/remind.ts`; `watched` in `src/board/valve.ts`; the wiring in `src/commands/board.ts` (`noticeGate`, `boardUsage`).

## Change

- `src/usage/t3queue.ts` (new): one query for every waiting message: thread, run id, position, time, by the user or an agent. Gives per thread the count, the oldest time and the rows in order; `unavailable` on any surprise. Busy timeout at most 100 ms, since it runs on the board's own thread. Read once per refresh for all projects.
- `src/board/notices.ts`: before a combined send, if the gate's last message to that thread still waits there, it is edited (`t3_queue` edit) to hold the old and new notices, instead of a second message. A newer notice about the same request replaces the older one. An edit that fails because the message has just left the queue: send as today. Signed out, refused or counts unknown: as today.
- `src/board/remind.ts`: no reminder while the thread has any waiting message; it stays due and goes at the first refresh with an empty queue. The same for the "missed its estimate" message to the PM.
- `src/board/userfirst.ts` (new), a step in the board's `wake` list: a waiting message of the user's, or the board's own message when it carries a user's answer or merge, is moved before the first agent's message (`t3_queue` reorder). The user's keep their own order. No call when they are in front.
- Shared: `noticeGate`, used by every step in the board's `wake` list, the page's answer and Retry; `direct` keeps its behaviour. The delivered marks (`sent`) are written after a successful edit as after a send.

## Already decided

- The request's own move to the user (after 20 or 60 minutes) doesn't depend on a reminder and stays as it is. Check it with a test, since a thread that is never empty now gets no reminder.
- Holds, Go and limit pauses (`deliver`) are not notices: unchanged.
- The run id of the gate's last message per thread is kept in `.braid/gate.json`, which only the gate writes, so a restart doesn't lead to a second message (not `broke.json`: the signals' commit rewrites it whole; review, 2026-12-23).
- A helper's report older than the message in front still goes first; T3 allows nothing else.
- Until the PM lifts them, on this PC: stop no process, no script that lists or watches all processes, no loops or bursts of commands, no local test suites or heavy builds, no demo board, no browser run. Suites run in CI.
- braid is public: no local paths, user names, client names or text of real messages in code, tests, docs or the PR. Tests use made-up messages.

## Out of scope

- Sweeping a queue (0196/B), `braid news` (0196/C), anything on the page.

## Plan

1. `src/usage/t3queue.ts`: the one query, the view and a 5 s shared read.
2. `notices.ts`: edit the waiting message (run id and notices in `broke.json`), else send with `--json` to learn the run id.
3. `remind.ts`: skip a thread with a waiting message; record at the gate's send.
4. `userfirst.ts`: reorder; wired in `commands/board.ts`, with the queues unknown while signed out.
5. Tests in `test/board-queue.test.ts`; docs/board.md and D0196.1.

## Completion

- [x] One query per refresh gives count, oldest and writer for every thread
  Proof: a test on a small made-up database with two threads, one user's message and a finished run; `EXPLAIN QUERY PLAN` in the test names the partial index, and the test fails with `status = 'queued'` alone; a missing table or a locked file gives `unavailable` within 200 ms.
- [x] Two notices to a busy thread, minutes apart, leave one waiting message with both; a newer one on the same request replaces the older
  Proof: gate tests with a mocked T3: the second flush calls `t3_queue` edit and no send; they fail on main. An edit T3 refuses becomes one send, and no notice is lost or marked twice.
- [x] No reminder goes to a thread with a waiting message, and it goes once the queue is empty
  Proof: a reminder test with the count at 1, then 0; it fails on main. With the count unknown it goes as today.
- [x] A user's message behind agents' messages is moved to the front, once, in the user's own order
  Proof: 5 agents' messages, then 2 of the user's: two calls to a mocked T3, in order; already in front: none.
- [x] Signed out of T3, the board behaves as on main
  Proof: the existing notice and reminder tests pass unchanged.
- [x] Docs from BRAID.md `docs` that this change makes untrue are updated, or report.md says none are affected
  Proof: report.md lists each doc checked as updated or unchanged (at least "Wakes" and the reminders in docs/board.md).
- [x] The worker gate from BRAID.md passes, as the PC's rules of the day allow
  Proof: the gate's output in report.md's Verified section; while suites run only in CI, the type check here and the PR's CI run with its test counts.
- [x] report.md written: what changed, why, validation, anything open, with the Impact, Verified and Assumed or not checked sections
  Proof: report.md in the PR.
