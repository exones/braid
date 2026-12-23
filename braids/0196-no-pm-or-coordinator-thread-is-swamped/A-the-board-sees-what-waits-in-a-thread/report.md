# The board sees what waits in a thread and keeps one message of its own there

## What changed and why

A PM's thread had 58 messages waiting, the user's among them. A board signed in to T3 now reads what waits in every thread and uses it.

- `src/usage/t3queue.ts` (new): one query on T3's local database for every waiting message (thread, run id, time, writer, lane, text), by T3's partial index; 1 ms busy timeout; one read per refresh (cached 5 s) for all projects; any surprise is `unavailable`.
- `src/board/notices.ts`: a combined send whose thread still has the gate's last message waiting edits it (`t3_queue` edit) to hold the old and new notices; a newer notice about the same request replaces the older. A refused edit or a message already gone: a send, and so are notices that would get ahead of another message of the board's (no sender thread: pause, hold, Go, PM summary) waiting behind the gate's; the queue is read anew for that. An edit whose answer is lost sends the notices twice, never zero times. The run id and notices are kept in `.braid/gate.json`, which only the gate writes, the run id taken from `t3 thread send --json`.
- `src/board/remind.ts`: a thread with a waiting message gets no reminder and no missed-estimate message. With the queues known, the reminder is recorded right after the gate's send, so its own waiting message can't hide the record and repeat it.
- `src/board/userfirst.ts` (new): a waiting message of the user's, or the board's with the user's answer, dismissal or merge, is moved before the first agent's message, once, in the user's order.
- Signed out, the queues count as unknown and nothing changes.

Choices the brief didn't settle:

- The board's messages that carry the user's answer or merge are told by their text (the wake, follower and Merge texts), so the page's direct sends and a restarted board need no extra record. A test runs the patterns over the output of the functions that write those texts, so a changed text breaks it.
- A dismissal counts as the user's answer.
- The busy timeout is 1 ms, not 100: on Windows a timeout of 100 took 450 ms on a locked database (log).

## Docs

- `docs/board.md`: a new paragraph under "Wakes" and a bullet under "Reminders".
- `docs/decisions.md`: D0196.1.
- Unchanged: README.md (its "Wakes, reminders and nudges" line stays true), docs/getting-started.md, docs/cli.md, docs/autonomy.md, the CLI's help, docs/development.md, docs/braids-format.md, docs/roadmap.md, docs/npm-distribution.md.

For later items:

- Found while fixing the review, not changed: `userfirst.ts` can move a board message with the user's answer ahead of a pause or hold text that waits behind an agent's message. If that message is the gate's combined one and also holds a limit resume, the resume lands before its pause. A fix: don't move a board message past a pause or hold text (the user's own messages still move).
- 0196/B: `QueueSource` gives each waiting message's text and lane; check there that the board's sign-in may call `t3_queue` on another thread.

Needs the user: none

## Impact

- components: the running board only: the notice gate, the reminders, one new step that reorders queued messages in coordinator and PM threads.
- data: a new file `.braid/gate.json` in the main checkout; `broke.json` and its writers, `Signals.commit` among them, are unchanged. `T3CallOptions` gains an optional `about`; `rg "T3Runner"` callers ignore it.
- docs: docs/board.md "Wakes" and "Reminders", D0196.1.
- client communication: none until 0196/B's skill lines.

## Verified

- `npm run typecheck`: exit 0 on the final code.
- One test file at a time, after `npm run build`, through `braid gate -- npm run test -- test/<file>`: `board-queue.test.ts` 11 of 11 and `board-notices.test.ts` 9 of 9 (unchanged) after the review's fixes; `board-remind.test.ts` 16 of 16 (unchanged) before them.
- The query on the real T3 database, read-only, no content printed: log, `Measured:` 2026-12-23.
- The board's own T3 sign-in may `edit`, `reorder` and `cancel` in another thread; cancelling a running message was refused (`orchestration_error`, "is not queued"): measured by the PM on a scratch thread, the braid's log on the braid branch, `log-2026-12-23-d3dab1ad.md` (2026-12-23 22:03Z).
- The full suites: this PR's CI checks.

## Assumed or not checked

- not checked: an edit or a reorder of a message that has just started.
- assumed: the user's messages have `createdBy` `user` (0196's "Already decided"); none waited when measured.
- assumed: `t3 thread send --json` answers `{runId, delivery}` (read in T3's bundled CLI, not called).
- inferred: the new tests fail on main, since the modules and the gate's `queue` option don't exist there.
- not checked: a live board against T3 (the live check).
