# The board moves a swamped thread's messages to a worklist file

## What changed and why

When more agents' messages than the threshold (10) wait in a PM's or coordinator's thread, the running board moves them to `~/.braid/worklists/<thread>.jsonl`; one message in the queue tells the thread to run `braid worklist`. No message is lost: at any stop it is in the queue, with the agent, or in the file.

- `src/board/worklist.ts` (new): the file and its second one, the threshold, the worklist message, the open work and its mark.
- `src/board/sweep-queue.ts` (new): the sweep, a step after `userFirst`: boundary, save, remove, one message stays; restoring a lost file; the alarm. One board at a time sweeps a thread, under a lock taken without waiting; one left by a dead process is taken over after 30 s.
- `src/commands/worklist.ts` (new): `braid worklist`, `done`, `--all`, `threshold`.
- `src/board/notices.ts`: the gate ignores the worklist message when it looks for a board message behind its own.
- `src/usage/t3queue.ts`: a waiting message's sender, place and first field beyond plain text; `readT3Runs`, what became of single messages.
- `src/commands/board.ts`, `feed.ts`, `remind.ts`, `web/src/App.tsx`: the step, the mark on the card and the programme, reminders that wait while it is on.

Size: about 1,350 lines of product code and 850 of tests, against about 650 expected. The scope is the brief's; most of the excess is the restore, the follow-up messages, the alarm and their failure cases. The PM accepted it (fancy-panda-cend).

## With 0196/A

- The sweep reads the queue anew before it takes anything and refreshes the shared read after its cancels.
- The gate can't edit or replace the worklist message: it edits only the run it sent itself. `userFirst` doesn't take it for a message with the user's answer. One test runs gate, `userFirst` and sweep together.
- The sweep reorders nothing, so no board message passes another. At most two of the board's notices wait after a sweep: the gate's one with all its notices, and the worklist message. A pause, hold or Go behind the gate's message still leads to a new one, as before.

## What is moved

Never moved: the user's own messages (also if one ever names a sender), the board's (hold and release among them), helpers' reports, notifications, scheduled messages, and those with an attachment or a wanted output. An agent's own message can be, also when it says hold or Go. So the worklist message and `braid worklist` tell the reader to look for those first and to follow the newest.

## First install

A PM's thread with 30 agents' messages waiting when the new board first starts, signed in to T3 and holding the project's acting lease:

- The board sweeps at its first refresh, with no grace period: 25 are moved then and 5 at the next refresh, by default about 30 seconds later.
- The agent finishes the turn it is in. Then come the user's messages and anything else that is never moved, and one worklist message; `braid worklist` lists the 30 by braid, the newest first. An agent that looks between the two refreshes sees 25 and "5 more are on their way".
- If open work doesn't fall below what it was at the start for an hour, the user gets one push for that thread.
- To switch it off before the first start, `~/.braid/worklist.json` must hold `{"threshold": "off"}` before the installer runs, since `scripts/Install-Skills.ps1` starts the board again at its end when it stopped one. The braid installed before this change has no `worklist` command, so either write that file by hand or run `node dist/cli.js worklist threshold off` in a built checkout of this version. The command needs no board and makes `~/.braid` when it is missing (tested).
- An older braid never reads the file and leaves it alone; its board moves nothing.
- Later: `braid worklist threshold off`, from the next refresh on. A sweep under way is still finished, and what was moved stays in the worklist.

## Live check

With a scratch home and a fake T3, from the repository root after `npm ci` and `npm run build`. `<script>` is `run/try-sweep.mjs` in this item's folder, `<dir>` a folder that doesn't exist yet. The script starts no board; each `refresh` is one refresh of a freshly started one.

1. `node <script> new <dir>`: 32 waiting: the user's, a hold of the board's, 30 agents' (`agent-5` is an agent's own hold).
2. `node <script> refresh <dir>`: `25 cancelled in this refresh`, 8 waiting: the user's, the board's hold, 5 agents', the worklist message.
3. `node <script> agent <dir> worklist`: `25 open`, "5 more are on their way: run it once more", the line about a hold or a Go, then the entries. Older ones say "older"; `agent-5`'s hold is among them.
4. `node <script> refresh <dir>`: `5 cancelled`, 3 waiting: the user's, the board's hold, the worklist message.
5. `node <script> start <dir>`: the agent takes the worklist message; its text is printed.
6. `node <script> agent <dir> worklist`: `30 open`. `node <script> agent <dir> worklist done <an id shown>`: `1 entry marked done; 29 still open`.
7. Off before the first refresh: `node <script> new <dir2>`, `node <script> agent <dir2> worklist threshold off`, `node <script> refresh <dir2>`: `0 cancelled`, 32 still waiting.
8. Remove `<dir>` and `<dir2>`.

I ran steps 1 to 7, with `done agent-1` in step 6 (T3's own message id works too).

What a scratch home does not protect: the board service (a scheduled task of the user account), T3's sign-in store, the ports, and T3 itself, which the `t3` command and a signed-in board reach whatever the home is. So start no `braid board` and run no `braid board service` for this check. In step 3 and 6 pass no `--thread`: that id is looked up in the real T3; the script gives the thread by its environment instead.

Not run, since it needs the real board and T3: a sweep of a real thread, the mark on the card, the push, and the order in which T3 then gives the messages to the agent.

## Docs

- Updated: `docs/board.md` ("The worklist", "Reminders"), `docs/cli.md` (the command table, "The worklist", the thread ids), `docs/braids-format.md` ("The worklists"), `docs/decisions.md` (D0196.2), the CLI's help.
- Unchanged, still true: `README.md`, `docs/getting-started.md`, `docs/autonomy.md`, `docs/development.md`, `docs/roadmap.md`, `docs/npm-distribution.md`.

Decisions: in the log, `Decided:` and `Found:`. Also: `off` starts no new sweep but finishes one under way; "more than" the threshold counts only messages that may be swept; only the thread's own agent counts as having looked; the list prints at most 24,000 characters of text and names the rest by id.

For later items:

- 0195 (skill text): agents need a line on `braid worklist`; until then the worklist message itself says what to do.
- 0196/D: the mark is the plain warning line under the "Long thread" mark (`swamped` on `BraidCard` and `Programme`), for D to restyle.
- Entries still `taking` when the board restarts are settled only while their thread is watched (`src/board/sweep-queue.ts`, `unfinished` is in memory). If the braid ended meanwhile they stay "on their way"; `braid worklist --all --thread <id>` shows their text. The file would need the thread's id and project for a new board to go on.

Needs the user: `scope`: the item is about three times its expected size ("Size" above); the PM accepted it (fancy-panda-cend). `architecture` and `data` were approved in the brief.

## Impact

- components: the running board (one new step, reminders, the card's mark), the new command `braid worklist`. `Waker` steps and `QueueSource` are shared: `WaitingMessage` only gained fields; its readers (`notices.ts`, `userfirst.ts`, `remind.ts`) read the old ones as before; `notices.ts` now also looks at the text. `busy` in `valve.ts` is now exported.
- data: new local files `~/.braid/worklists/*.jsonl` (private text, never committed) and `~/.braid/worklist.json`. Messages are cancelled in T3 after they are saved.
- docs: listed above.
- client communication: running PMs and coordinators meet the worklist message after the merge into `main` and an install; the user may want to know of `braid worklist threshold off`.

## Verified

- The worker gate (`braid gate`, the type check of `src` and `web`): exit 0.
- `test/worklist.test.ts`, alone, after `npm run build`: 38 of 38, with a test for each failure mode in the brief.
- The new tests fail without their protection, each removed once from the built code: the sweep lock; its check before cancelling and judging; judging by the noted ids (two boards at once); the newline after a torn line; the note before the cancel; the save before the cancel; the gate ignoring the worklist message. 7 of 7 failed as they should (log, `Measured:`).
- `test/board-queue.test.ts` (0196/A's, unchanged), alone: 13 of 13.
- `braid check`: braids OK.
- The full suites with their counts: this PR's CI checks; not read as finished when this was written.
- T3's field names for plain messages, read-only: log, `Found:`.

## Assumed or not checked

- not checked: the sweep against a live T3 (the PM's live check), and the mark in a browser.
- not checked: two board processes at once; the tests run two sweepers in one process.
- assumed: agents' messages have `createdBy` other than `user`. If T3 wrote `user` there, nothing would be moved, and the board's log would say a message with `createdBy` stays.
- assumed: `t3_thread_send` answers with the run id as `runId` (T3's schema and the coordinator's scratch test).
- by design: a message its sender cancels just as the board is about to is listed as open, not `withdrawn`.
