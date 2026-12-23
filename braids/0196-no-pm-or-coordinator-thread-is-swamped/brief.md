---
id: '0196'
title: "No PM or coordinator thread is swamped with messages"
status: Planned
labels: ["kind:story", "tier:M"]
dependencies: []
related: ['0195', '0097', '0135', '0177', '0179', '0194']
delivery: epic
---

## Goal

Programme pm/autonomous-dev-machine (idea 2026-12-23-ak0f). A PM's or coordinator's thread gets fewer messages, the user's come first, and when a thread is swamped all the same, the board notices, has it clear its queue once, and tells the user when that isn't enough.

Seen on 2026-12-23: one PM had 58 messages waiting, the oldest over 8 hours old, three of them the user's; while it worked, the queue grew to 76. T3 gives a thread one message per turn, and reports of finished helpers go ahead of everything.

The user: "I think we should do it quickly because it's been like this for several times already"; "even if you unswamp and while unswamping you can receive messages and then you get another unswamping, etc. So I don't know what to do about it."; "when you start the sweep, the Q messages continue to accumulate, and you should still read those that arrived after you started the sweep".

## Start here

- `src/board/t3-mcp.ts`, `src/board/notices.ts` (one message per thread and 2 minutes), `src/board/valve.ts` (`watched`: the PM and coordinator threads; `broke.json` as memory), `src/usage/t3db.ts`.

## Already decided

Found at planning (2026-12-23; read-only, on the live T3 database, plus the tool's own description):

- **Count and age cost one query for all threads.** T3's local database has every waiting message as a run with status `queued`, its thread and time; the message row says who wrote it (`createdBy` `user` or `agent`). Measured with 79 waiting: 1 to 23 ms, no process, no call per thread. It must name T3's partial index (`status IN ('queued', 'preparing', 'starting', 'running', 'waiting') AND status = 'queued'`); with `status = 'queued'` alone SQLite scans every run: 0.4 to 1.0 s.
- **Acting is T3's tool `t3_queue`** (list, read, edit, cancel, reorder), on any thread by its id. `t3_thread_send` has no "front": a message is sent, then moved before the first one. The `t3` command line can only add at the end.
- `assumed:` the board's own T3 sign-in (Full access) may call `t3_queue` on another thread. Agents do; the board never has. Each strand that uses it handles a refusal (as signed out, one log line), and the live check of the early PR shows it.
- `assumed:` reports of finished helpers can't be overtaken (the PM's observation).

The shape, after the PM's change of the goal:

- **Sending less comes first**, then the safety net. Reading everything that waits in one turn is the PM's normal way at every wake (0195, a skill rule). The board's "clear your queue" message is only the safety net: once, and not again until that queue has been short. Never a chain, no repeated passes: one more look at the end, the rest at the next turn.
- **A message is taken off the queue as soon as it is read in full and written to a worklist file**; the work goes from the file. A thread that kept its messages until the work was done let its queue grow from 58 to 76; once it copied each message to the file and cancelled it at once, it went from 78 to 3 (the PM's report). The user, on that way of working: it "works very well".
- **A user's message is moved to the front by the board at once**, instead of the first guess "swamped when one waits over 15 minutes": no turn of the agent is needed for it. So swamped is only: more than 10 waiting.
- **Early PR into main after 0196/A and 0196/B**: together they notice, send less and act. 0196/C works only once the skill lines below are merged. The mockup of 0196/D holds up nothing.
- T3's database is read as before (D0110.1: temporary, may break with a T3 update): when it can't be read, the counts are unknown and the board behaves as today.

Skill lines for the PM to take to the user (this braid changes no skill), with 0196/C, all in the braid skill:

1. SKILL.md, "Launched by a PM", the line "What autonomy says to tell the user …": `braid news` instead of a message to the PM thread. The same for "tell the PM" in references/limits.md, "Check before launch", and references/handoff.md, "When the board asked for the hand-off".
2. The same section: before a message to the PM, an earlier one of yours that still waits there is replaced (`t3_queue` edit), not followed by a second.
3. Requests, handovers and "Done, dropped or stopped" stay messages: the PM has to act on them.

Related braids:

- Related to 0195 (A PM with a long message queue clears it in one turn, on `braid/0195-a-pm-with-a-long-message-queue-clears-it`): the skill rule; this braid never edits it. 0196/B's text says the same in short, for a coordinator, whose skill has no such rule.
- Related to 0097 (The board never waits on git or t3): its early PR #715 changes `notices.ts`, `t3-mcp.ts` and `wake.ts`; its 0097/D (not in main yet) moves process starts off the board's thread. Here: no new process, one short query, a short busy timeout. Whichever merges second merges main in.
- Related to 0194 (Answers can be changed, and the board restarts sessions itself): 0194/C (#728) changes `wake.ts` and `commands/board.ts`. 0196/A changes the gate, not the wakes' texts. Whichever merges second merges main in.
- Related to 0135 (Work at the pace of the usage): #690 changes `commands/board.ts`, `valve.ts`, `programme.ts` and `model.ts`; here only one more step in the refresh and one more field.
- Related to 0177 (Context size on the board): it also puts a number on the PM's line of the card; 0196/D's mockup shows both.
- Related to 0179 (Spike: T3's new wake features against braid's own): it may later replace parts of this; nothing here waits for it.

## Out of scope

- Any change to a skill, `AGENTS.md` or `BRAID.md`.
- Cancelling another agent's message by code: only the thread itself decides what is dealt with.
- Worker, reviewer and researcher threads.

## Completion

- [ ] The running board knows how many messages wait in every PM's and coordinator's thread and since when, with one query per refresh and no process or call per thread
  Proof: 0196/A's tests; the live check compares one thread's number with `t3_queue` list in the same minute.
- [ ] A thread never holds two waiting messages of the board from its notices, and gets no reminder while it has unread messages
  Proof: 0196/A's tests; the live check lists the queue of one busy PM thread.
- [ ] A user's message waits behind no agent's message that can be overtaken; a swamped thread gets one "clear your queue" message until its queue was short again; one that stays swamped is told to the user once
  Proof: 0196/B's tests with a clock; the live check, or the first real case, on the running board.
- [ ] News that needs no answer reaches the PM without waking it, one entry per braid
  Proof: 0196/C's tests; one real entry read on the running board.
- [ ] The programme card shows what waits unread, in the form the user approved
  Proof: 0196/D's report, with the approved mockup beside the built card.

## Autonomy

PM-run (thread 9b3a8157-f696-45de-ac39-f35a4a90cf9b): before merging a story or the final PR into main, send the PM the PR and its head, and merge only on the PM's go.
