---
id: '0196/B'
title: "The user goes first, and a swamped thread is told once to clear its queue"
status: Planned
labels: ["kind:story", "tier:M"]
dependencies: ['0196/A']
order: 20
---

## Goal

A user's message never waits behind agents' messages, a swamped thread is told once to clear its queue in one turn, and when it stays swamped all the same the user is told once, with the numbers.

Expected size: about 350 lines in 6 files, half of them tests.

## Start here

- 0196/A's report: the counts and their names.
- `src/board/valve.ts`: the model for this step (a pure decision per watched thread, memory in `broke.json`, a send over T3's MCP); `watched` and why a thread isn't safe to write to.
- `src/notify/notifier.ts`: how a push goes once.

## Change

- `src/board/swamp.ts` (new), one more step in the board's `wake` list, with three decisions:
  1. **User first.** A waiting message written by the user, or the board's own message that carries a user's answer or merge, is moved before the first agent's message (`t3_queue` reorder). The user's messages keep their order among themselves. No call when they are already in front.
  2. **Clear your queue.** More than 10 waiting: send the text below and move it to the front. The memory (`swamp <thread>` in `broke.json`) holds it back until the queue was at 3 or fewer. Several threads swamped at once, as after an outage: one per refresh, the longest first. Not for a thread held, paused or stopped on a usage limit.
  3. **Tell the user.** The message was read at least 60 minutes ago, the queue was never short since and has more than 10 again: one push and a mark on the card where the "Long thread" mark is, for example "Too much for one thread: 23 waiting, 14 new in the last hour, the oldest since 09:12". Once per swamping; the mark goes when the queue is short. Without a T3 sign-in the board can't put a message in front: it sends none, and tells the user after 60 minutes over 10.
- The numbers (10, 3, 60 minutes) are named constants in one place.

The text, to be kept about this short:

```text
From the board: <n> messages wait in this thread, the oldest since <time>. Clear them in this turn.
1. Note the time. List the whole queue (t3_queue list, every page) and read in full what is cut short.
2. Write each message you have read to one worklist file outside the repository (the user's messages first, in their exact words), then cancel it from the queue at once, before you work on it. What you couldn't read in full stays in the queue.
3. Work from the file: the user's messages, then the rest by braid, acting only on each braid's newest state after a look at what is still open. Decisions and merges keep their usual rules.
4. At the end list the queue once more and treat what came after the time you noted the same way, once. The rest waits for your next turn.
5. End with one summary: what was done, how many messages came in since the time you noted, and what in the file is still to do.
```

- Shared: `broke.json`'s keys (`src/board/signals.ts`), also read by the size valve and the nudge: a new prefix, no change to theirs.

## Already decided

- The text carries the whole instruction: a coordinator's skill doesn't have it. No loop in it: the user's worry is one sweep that triggers the next.
- The board cancels nobody's message. Its own unread "clear your queue" message is cancelled when the queue is short before it was read.
- Send, then move: if the move fails, the message at the end is cancelled again and the step tries at the next refresh; after three failures one log line, and it counts as signed out.
- Send first, record after, and read `broke.json` again right before the send, as the size valve does.
- Until the PM lifts them, on this PC: stop no process, no script that lists or watches all processes, no loops or bursts of commands, no local test suites or heavy builds, no demo board, no browser run. Suites run in CI.
- braid is public: no local paths, user names, client names or text of real messages in code, tests, docs or the PR. Tests use made-up messages.

## Out of scope

- A new look for the card (0196/D). Overtaking the reports of finished helpers. Skill text (0195).

## Completion

- [ ] A user's message behind agents' messages is moved to the front, once, in the user's own order
  Proof: tests of the decision and of the calls to a mocked T3: 5 agents' messages then 2 of the user's give two moves in order; already in front gives none.
- [ ] A thread with 11 waiting gets the text once at the front; none at 10, none while it stays over 3, one more after it was at 3 and is over 10 again
  Proof: a test that steps a clock through 11, 25, 12, 3, 11, also across a board restart; two swamped threads get theirs in two refreshes.
- [ ] The text covers the user's four points: the start time is noted, messages are copied to a worklist file and cancelled at once, what came after the start time is read too, and there is only one more look
  Proof: a test on the built text checks for each of the four, and for the count and the oldest time filled in.
- [ ] A thread that stays swamped is told to the user once, with the numbers
  Proof: the same clock test goes on 60 minutes after the message was read: one push, the mark, no second push; the mark goes at 3.
- [ ] A refused or failed move leaves no "clear your queue" message at the end of a queue
  Proof: a test with a T3 that refuses `reorder`: the message is cancelled and nothing is recorded as sent.
- [ ] Docs from BRAID.md `docs` that this change makes untrue are updated, or report.md says none are affected
  Proof: report.md lists each doc checked as updated or unchanged (at least docs/board.md, with the text and the three numbers).
- [ ] The worker gate from BRAID.md passes, as the PC's rules of the day allow
  Proof: the gate's output in report.md's Verified section; while suites run only in CI, the type check here and the PR's CI run with its test counts.
- [ ] report.md written: what changed, why, validation, anything open, with the Impact, Verified and Assumed or not checked sections
  Proof: report.md in the PR.
