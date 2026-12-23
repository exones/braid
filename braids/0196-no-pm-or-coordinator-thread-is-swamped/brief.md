---
id: '0196'
title: "No PM or coordinator thread is swamped with messages"
status: Working
labels: ["kind:story", "tier:M"]
dependencies: []
related: ['0195', '0097', '0135', '0177', '0179', '0194']
delivery: epic
---

## Goal

Programme pm/autonomous-dev-machine (idea 2026-12-23-ak0f). A PM's or coordinator's thread gets fewer messages and the user's come first. When too many wait, the board itself, by code, moves the agents' messages to a worklist file on disk; the agent only reads and works through it. When the work piles up all the same, the user is told once.

Seen on 2026-12-23: one PM had 58 messages waiting, the oldest over 8 hours old, three of them the user's; while it worked, the queue grew to 76.

The user on the plan (2026-12-23, soft-otter-qz60): "timestamp should be noticed by the PM itself and should be more precise"; "this can produce never finishin loop"; "I didn't see where it dumps queued messages: not to lose them e.g. if provider fails during the queue sweep"; "the unswamp thershold should be a braid global setting"; "think through what can happen in dynamic system when during the unswamp new messages arrive quickly"; no second clean-up until the queue was short: "ok, we'll see how it works"; one push after an hour: "ok". Earlier: "I thought it would be kinda automatic".

## Start here

- `src/board/t3-mcp.ts`, `src/board/notices.ts`, `src/board/valve.ts` (`watched`: the PM and coordinator threads), `src/usage/t3db.ts`, `src/board/acting.ts` (one acting board per repository).

## Already decided

Read in T3's code and database on 2026-12-23, read-only, nothing sent or cancelled:

- **One query gives every waiting message**: thread, run id, time, writer, full text. 1 to 23 ms with 79 waiting, no process, no call per thread. It must name T3's partial index (`status IN ('queued', 'preparing', 'starting', 'running', 'waiting') AND status = 'queued'`); `status = 'queued'` alone scans every run: 0.4 to 1.0 s.
- **Who wrote it.** The user: `createdBy` is `user`. An agent: `senderThreadId` is set. The board's own messages (answers, Hold, Go, reminders) and scheduled ones have no `senderThreadId`; a helper's report has `delegatedCompletion`, a notification `notification`. In the newest 3,000 no agent's message had an attachment or more than 16,000 characters.
- **A message sent with mode `queue` lands last among the messages**, and the send gives its run id.
- **Order.** T3 keeps three lanes (helpers' reports, notifications, messages) and each time takes the oldest of the three first in line; only messages can be reordered. So a helper's report isn't always first, but one older than the message in front goes before it. The board can't change that.
- **Cancel** is refused once the message has started ("is not queued"), and so are edit and reorder. A cancelled message keeps its full text in T3's database: 201 of 201 cancelled before their start had it. That is a second copy.
- **May the board's T3 sign-in cancel in another thread? By T3's code, yes; not tried.** `t3_queue` passes the same check (`writesThreads`) as `t3_thread_organize`, which the board already uses on other threads with this sign-in. 0196/B tries it first, on a scratch thread.

The shape:

- **By code, bounded, never lost.** The user's order (2026-12-23): "queue sweep start message first, Check where it landed. Save all the messages before it in the queue and then remove those. Like this, it's safe". That message is the boundary: nothing behind it is touched, and it ends up in front by itself. Each message is on disk before it is cancelled. The details and the cases are in 0196/B.
- **At most two messages of the board wait in a thread**: one with its notices (0196/A, edited) and one that points to the worklist (0196/B). So a sweep never triggers a sweep, and needs no "not again until short" rule. "Short again" now only ends the alarm.
- **The user's messages stay in the queue, at its front**, and are never swept.
- **The agent** reads the file at the start of its turn, handles what it holds then, newest state per braid first, and ends the turn, so the user can get in between.
- **Early PR into main after 0196/A and 0196/B.**
- T3's database is private to T3 (D0110.1): when it can't be read, nothing is swept and the board behaves as today.

What gets smaller elsewhere:

- **0195 (A PM with a long message queue clears it in one turn)**: with 0196/B running, the PM no longer copies and cancels. Its rule becomes: at each wake run `braid worklist`, handle what it lists, mark it done. Only with no board running does it sweep by hand, noting its own start time to the second.
- **0196/C (braid news)** needs no file and no delivery of its own: news is one more entry in the worklist.

Skill lines for the PM to take to the user (this braid changes no skill):

1. braid-pm, with 0196/B: the rule above, in 0195's place. The same line in the braid skill for a coordinator.
2. braid SKILL.md, "Launched by a PM", the line "What autonomy says to tell the user …", with 0196/C: `braid news` instead of a message to the PM thread. The same for "tell the PM" in references/limits.md, "Check before launch", and references/handoff.md, "When the board asked for the hand-off".
3. Requests, handovers and "Done, dropped or stopped" stay messages: the PM has to act on them.

Related braids:

- Related to 0195 (A PM with a long message queue clears it in one turn, on `braid/0195-a-pm-with-a-long-message-queue-clears-it`): the skill rule; this braid never edits it. 0196/B makes most of it unnecessary (above); the PM changes 0195.
- Related to 0097 (The board never waits on git or t3): its early PR #715 changes `notices.ts`, `t3-mcp.ts` and `wake.ts`; its 0097/D (not in main yet) moves process starts off the board's thread. Here: no new process, one short query, a short busy timeout. Whichever merges second merges main in.
- Related to 0194 (Answers can be changed, and the board restarts sessions itself): 0194/C (#728) changes `wake.ts` and `commands/board.ts`. 0196/A changes the gate, not the wakes' texts. Whichever merges second merges main in.
- Related to 0135 (Work at the pace of the usage): #690 changes `commands/board.ts`, `valve.ts`, `programme.ts` and `model.ts`; here only one more step in the refresh and one more field. Its `~/.braid/limits.json` takes only its own two keys, so the threshold here has its own small file beside it.
- Related to 0177 (Context size on the board): it also puts a number on the PM's line of the card; 0196/D's mockup shows both.
- Related to 0179 (Spike: T3's new wake features against braid's own): it may later replace parts of this; nothing here waits for it.

## Out of scope

- Any change to a skill, `AGENTS.md` or `BRAID.md`.
- Worker, reviewer and researcher threads.
- Slowing or refusing agents' messages in T3.

## Completion

- [ ] The running board knows what waits in every PM's and coordinator's thread, with one query per refresh, and keeps at most one waiting message with its notices there; no reminder while messages are unread
  Proof: 0196/A's tests; the live check compares one thread's number with `t3_queue` list in the same minute.
- [ ] The user's messages wait behind no message that can be overtaken, and are never swept
  Proof: 0196/A's and 0196/B's tests; the live check on a scratch thread.
- [ ] Above the machine's threshold the agents' messages are in the worklist file and gone from the queue, none lost and none doubled, also after a stop halfway
  Proof: 0196/B's tests, one per failure mode; the live check on a scratch thread with made-up messages.
- [ ] Work that piles up is told to the user once
  Proof: 0196/B's test with a clock.
- [ ] News that needs no answer reaches the PM without waking it, one entry per braid
  Proof: 0196/C's tests.
- [ ] The programme card shows what waits and what is still to do, in the form the user approved
  Proof: 0196/D's report, with the approved mockup beside the built card.

## Autonomy

PM-run (thread 9b3a8157-f696-45de-ac39-f35a4a90cf9b): before merging a story or the final PR into main, send the PM the PR and its head, and merge only on the PM's go.
