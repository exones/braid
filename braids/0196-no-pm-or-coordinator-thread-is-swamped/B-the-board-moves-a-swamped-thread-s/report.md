# The board moves a swamped thread's messages to a worklist file

## What changed and why

When more agents' messages than the threshold (10) wait in a PM's or coordinator's thread, the running board moves them to `~/.braid/worklists/<thread>.jsonl`; one message in the queue tells the thread to run `braid worklist`. No message is lost: at any stop it is in the queue, with the agent, or in the file.

- `src/board/worklist.ts` (new): the file and its second one, the threshold, the worklist message, the open work and its mark.
- `src/board/sweep-queue.ts` (new): the sweep, a step after `userFirst`: boundary, save, remove, one message stays; restoring a lost file; the alarm.
- `src/commands/worklist.ts` (new): `braid worklist`, `done`, `--all`, `threshold`.
- `src/usage/t3queue.ts`: a waiting message's sender, place and first field beyond plain text; `readT3Runs`, what became of single messages.
- `src/commands/board.ts`, `feed.ts`, `remind.ts`, `web/src/App.tsx`: the step, the mark on the card and the programme, reminders that wait while it is on.

Size: about 1,250 lines of product code and 730 of tests, against about 650 expected. That is over twice the brief, and I should have asked before going on. The scope is the brief's; most of the excess is the restore, the follow-up messages, the alarm and their failure cases.

## With 0196/A

- The sweep reads the queue anew before it takes anything and refreshes the shared read after its cancels.
- The gate can't edit or replace the worklist message: it edits only the run it sent itself. `userFirst` doesn't take it for a message with the user's answer. One test runs gate, `userFirst` and sweep together.
- The sweep reorders nothing, so no board message passes another. Because of that rule up to three can wait after a sweep: the gate's older notices, the worklist message, newer notices. The number doesn't grow, since the newest is edited.

## Docs

- Updated: `docs/board.md` ("The worklist", "Reminders"), `docs/cli.md` (the command table, "The worklist", the thread ids), `docs/braids-format.md` ("The worklists"), `docs/decisions.md` (D0196.2), the CLI's help.
- Unchanged, still true: `README.md`, `docs/getting-started.md`, `docs/autonomy.md`, `docs/development.md`, `docs/roadmap.md`, `docs/npm-distribution.md`.

Decisions: in the log, `Decided:` and `Found:`. Also: `off` starts no new sweep but finishes one under way; "more than" the threshold counts only messages that may be swept; only the thread's own agent counts as having looked; the list prints at most 24,000 characters of text and names the rest by id.

For later items:

- 0195 (skill text): agents need a line on `braid worklist`; until then the worklist message itself says what to do.
- 0196/D: the mark is the plain warning line under the "Long thread" mark (`swamped` on `BraidCard` and `Programme`), for D to restyle.
- A hold that an agent types into `t3_thread_send` itself is an agent's message, so it is swept like any other; the board's own Hold and Go never are. `braid worklist` says a thread is held only when the hold is on record.

Needs the user: none beyond the `architecture` and `data` choices already approved in the brief

## Impact

- components: the running board (one new step, reminders, the card's mark), the new command `braid worklist`. `Waker` steps and `QueueSource` are shared: `WaitingMessage` only gained fields; its readers (`notices.ts`, `userfirst.ts`, `remind.ts`) are unchanged in what they read. `busy` in `valve.ts` is now exported.
- data: new local files `~/.braid/worklists/*.jsonl` (private text, never committed) and `~/.braid/worklist.json`. Messages are cancelled in T3 after they are saved.
- docs: listed above.
- client communication: running PMs and coordinators meet the worklist message after the merge into `main` and an install; the user may want to know of `braid worklist threshold off`.

## Verified

- The worker gate (`braid gate`, the type check of `src` and `web`): exit 0.
- `test/worklist.test.ts`, alone, after `npm run build`: 30 of 30, one test or more per failure mode in the brief, each checking that every id is in exactly one place.
- `test/board-queue.test.ts` (0196/A's, unchanged), alone: 13 of 13.
- `braid check`: braids OK.
- The full suites with their counts: this PR's CI checks; not read as finished when this was written.
- T3's field names for plain messages, read-only: log, `Found:`.

## Assumed or not checked

- not checked: the sweep against a live T3 (the PM's live check), and the mark in a browser.
- not checked: the sweep between two boards of one project; the lease and the file's lock are tested apart.
- assumed: `t3_thread_send` answers with the run id as `runId` (T3's schema and the coordinator's scratch test).
- assumed: T3's refusal keeps the words "is not queued"; with other words an entry whose sender cancelled it is listed as open instead.
