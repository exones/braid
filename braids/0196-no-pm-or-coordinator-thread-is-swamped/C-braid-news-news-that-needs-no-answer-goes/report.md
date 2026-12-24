# braid news: news that needs no answer goes to the worklist

## What changed and why

Every message to a PM is a turn of its own, and much of what it gets asks for nothing. That is now left in its worklist and wakes nobody.

- `braid news <braid> <text>|--file` (new command, `src/commands/news.ts`): an open entry of the sort news in the worklist of the braid's PM; a newer one of the braid marks the older done. Refused without a PM. It prints that nobody is woken and how much open work the PM has.
- News is one more entry in 0196/B's file (`news: {about, since}`, a `named` line), never open work: no alarm, mark, threshold or "on their way" count, and it is never in a queue or cancelled. A worklist without news reads as before.
- `braid worklist` lists news last, under `News (needs no answer)`.
- The board's next message to the thread ends with `and N news: braid worklist`. News not named or looked at for 2 hours gets one message, when the thread is idle and no worklist message waits. It counts as the worklist message, so at most two of the board's messages wait.
- The board's own notices that only inform a PM are left as news (`src/board/news.ts`): see the list below. Only while signed in to T3, with its database read, and for a PM thread the sweep watches; otherwise they are sent as before.
- From the review of PR #759: a board message with the user's answer, dismissal or merge now passes a waiting worklist message (`src/board/userfirst.ts`).

The skill lines that make coordinators use the command are the user's to merge; until then only the board writes news.

## Only an agent's plain message is moved

The live check of 0196/A and B found that only field names were checked, not values: a message with a sender thread was moved although who wrote it was missing or unknown, or T3 held it in the queue. Now each of these must hold a value known for an agent's plain message (`src/usage/t3queue.ts`): `createdBy` `agent`, `creationSource` `mcp`, `role` `user`, `streaming` false, `queueHeld` absent or false, `explicitQueue` absent or true. Anything else stays in the queue, and the log line says so in plain words.

## Also from the reviews

- With several projects on the board, the watched PMs are kept per project, so the page's answer for any of them is news.
- A notice the board only queues is no longer counted as on its way when the thread takes no news.
- The message for news now says only that something waits in the worklist, so it stays true if a sweep moves messages while it waits. There is never more than one worklist message.
- One send's notices about the same request all stay through a later edit of the waiting message.
- `braid news` says when no running programme names the PM's thread. `braid worklist done` counts news apart, and a list of only news says that the thread is held.

## The board's messages to a PM

| Message | News | Why |
| --- | --- | --- |
| The user's answer or dismissal of a request the PM forwarded | yes | the asking thread gets it and acts |
| The same for a handover (`review`), or when the record already says the asking thread's wake failed (archived, no thread) or it names none | no | it may be the merge, or nobody else has it |
| "A thread waits in T3" | yes | says itself there is nothing to answer |
| A changed `autonomy:` line, or a passed until-time | no | the PM has to act on it (the PM's decision) |
| The user changed the PM's own answer | no | the PM has to redo |
| Snooze of a question or a programme | no | tells the PM not to act or ask again |
| The line changed with a free slot (queue wake) | no | the PM starts a braid |
| Reminders, the missed estimate | no | asks for an answer |
| Nudge and the escalation of a stopped coordinator | no | the PM has to go on or look |
| Hold, Go, backlog, limit pause and resume | no | the PM acts or stops |
| Context hand-off and resume | no | asks for an action |
| Merge from the board | no | asks for an action |
| The worklist message | no | it is the pointer itself |

#749's go and "stay put" texts go to coordinators, or are go texts to a PM: neither carries the news flag, and news is left only for PM threads.

## Docs

- Updated: `docs/board.md` ("The worklist", "Wakes"), `docs/cli.md` (command table, "The worklist", "News"), `docs/braids-format.md` ("The worklists"), `docs/decisions.md` (D0196.3), the CLI's help (`src/cli.ts`).
- Unchanged, still true: `README.md`, `docs/getting-started.md`, `docs/autonomy.md`, `docs/development.md`, `docs/roadmap.md`, `docs/npm-distribution.md`.

## Size

About twice the expected 150 lines in `src` alone, plus the tests. The PM accepted it (purple-cloud-tnvm).

## The older flaky test

A test child started with `--input-type=module` passes it on to the lock's helper thread, which then can't start, and the child fails when it lives long enough for that to show. My new two-writer test failed that way. It and the older "marks entries done while the board writes" test now start their children as plain scripts.

For later items:

- Skill lines (the parent brief): coordinators use `braid news` for what needs no answer.
- After an edit of the gate's waiting message, the old "and N news" line can stay in the middle with a stale count.
- A forwarded request whose option asks the PM to do something ("the PM merges") reaches the PM as news only; the asking coordinator has to pass it on.

Needs the user: `scope`: the size is past twice the expected ("Size" above); the PM accepted it (purple-cloud-tnvm). `architecture` (a new command) was approved in the brief.

## Impact

- components: the new command `braid news`; `braid worklist`'s list; the running board (notice gate, sweep, "your messages first", two senders). `T3CallOptions` got an optional `news`, read only by the notice gate. `isWorklistText` now also matches the news message; its readers are the gate, "your messages first" and the sweep.
- data: the local worklist files get news entries and `named` lines. An older braid lists a news entry as a plain open one.
- docs: listed above.
- client communication: running PMs meet news and the news message after the merge into `main` and an install.

## Verified

- The type check (`npm run typecheck`): exit 0.
- `test/worklist.test.ts`, alone, after `npm run build`: 55 of 55.
- `test/board-queue.test.ts`, alone: 13 of 13 (after the change to "your messages first").
- The new tests fail without their protection, each removed once from the built code: passing the worklist message, the news flag of "a thread waits in T3", of the forwarded answer and of the autonomy line (a news sender then), the handover exception, the PM-thread limit, no second message while one waits, naming after the gate's send, and the wait carried over to newer news.
- Fix round: each of these was removed or reverted in the built code and its test failed: the check of the field values; keeping one send's notices in an edit; the watched PMs per project; the failed-asker guard; the user-changed-the-PM's-answer guard; no news message to a held or limit-stopped PM; asking whether the thread takes news before the notice's check; the PM's name for a list of only news; `done` counting news apart. The answer passed on behind 10 agents' messages passes since the userfirst change, whose removal was tested before.
- The values T3 writes: its schema in the installed app (`createdBy` user, agent, system; `creationSource` web, mobile, mcp, provider, server; `role` user, assistant, system; `queueHeld` optional boolean), and one read-only query of the newest 5000 messages, field values and counts only: of those naming a sender thread, 1127 are `agent`/`mcp`/`user` and 19 `agent`/`provider`/`user`.
- The same with their runs, field values and counts only (3000 messages naming a sender thread, a slower query that finished later): `queueHeld` absent or false and `explicitQueue` absent or true in all; 2906 are `agent`/`mcp`/`user`, 94 `agent`/`provider`/`user`; none was streaming.
- `braid check`: braids OK.

## Assumed or not checked

- not checked: the full suites; this PR's CI runs them.
- not checked: against a live T3 and a real board (the PM's live check).
- assumed: an agent's message sent another way than `t3_thread_send` (a `creationSource` other than `mcp`) stays in the queue; none was seen.
- assumed: the `provider` ones are T3's own notices for an agent, not an agent's plain message, so they stay.
- assumed: the failed-asker exception holds only when the failure is already on the record. After an ordinary send failure the asking thread's wake may still be queued when the PM's news is written, so the news says it "has it too"; the board's retry brings it.
