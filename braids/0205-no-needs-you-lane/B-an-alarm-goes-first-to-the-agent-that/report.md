When something breaks, the board now tells the coordinator, then the PM, and only then the user, and the card says who was told and when it comes to the user. Before, only a stall was nudged; failed checks and an unreadable brief told nobody.

- One function says how far a fault has come (`src/board/climb.ts`), and every alarm of the braid's table goes through it: failed checks, stall, overdue resume, broken wait, unreadable brief, long turn, failed pause, coordinator on another model, accepted PR with no request in a programme.
- The nudger sends each agent one message for all its due faults and marks each right after the send. A gone, archived or limit-failed thread, or a send that failed twice, moves on to the next step.
- A strand blocked by an open request on its braid is not idle.
- A held, paused, snoozed, queued or not started braid sends no alarm message; its marks stay, and after a release the agent whose turn it is has its ten minutes again. A limit pause leaves the pause's own two alarms.
- A goal's wrap-up reads the agents and the running coordinator from the full T3 read. A long turn is one alarm per thread and turn.
- A pause that had failed before the update is not sent again.
- The signals' commit merges into `.braid/broke.json` as it is at that moment, so a key written during a refresh stays. A PM's failed last turn stays failed while T3 can't be read.
- The card's line is plain text where today's need text is. The lanes, the panel and the pushes are unchanged.

Docs: updated `docs/board.md` (lanes rule 5, Nudges, a new "Alarms climb" section, Long turn), `docs/decisions.md` (who is told of an alarm) and `README.md` (wakes, reminders and nudges). Checked and unchanged: `docs/autonomy.md`, `docs/cli.md`, `docs/getting-started.md`, `docs/braids-format.md`, `docs/development.md`, `docs/roadmap.md`, `docs/npm-distribution.md` and the CLI help.

Decisions: the user's, from the plan: an agent first, times 10/20/40 minutes and 60 for a merge, new `broke.json` keys. Mine:
- Left out, as the brief says for this case: the idle message of a braid taken out of the line. The documented go is a plain message with no queue commit, so the board can't tell it without storing something new.
- "Not active" for an alarm is queued or not started with nothing of the braid running; "snoozed" is a snoozed question of it or of its programme.
- A programme's own stall keeps today's timing: the PM is nudged at 10 minutes, the user gets it 10 minutes later.
- A PM told of a coordinator's stall gets `From the board:` with "The coordinator was told at …", so `braid-pm`'s reading of `From the board` still holds.
- Alarm messages go to `t3 thread send` on standard input.
- A failed pause's first message is the steerer's escalation, as today. Without a `<braid> pause owed` key (a pause from before the update) the alarm reads as told.
- Every alarm is raised through one function (`raiseTo`), which takes what is wrong apart from what keeps the alarm off, so a hush never reads as the fault's end. A long turn goes through it too.
- A queued or not started braid with a thread on its turn or running is active: its long turn is told (both), and a queued braid's coordinator on another model. An unreadable brief says no status, so it isn't "not started".

The review's two unverified points about the steerer, each tried with a test:
- A refresh between `<braid> pause owed` and the told mark did send the climb's message beside the escalation (read, and the key's presence alone allowed it). Fixed: `owed` holds the time the send started, and it counts as owed only after 10 minutes.
- A failed pause with no PM and no coordinator target did read as told. Fixed: the steerer writes `owed` as never sent, and the same for an escalation that failed.
- While the gate holds a message, a fault that joins waits for the next one, so a refused send is counted.
- A long turn past its declared time is a fault from that time, told at once.
- A PM that can't be told is skipped when its turn comes.

Fix round 3:
- The table's row for a wait whose addressee is gone never sent anything, since its PM counted as the addressee. Its PM thread is now gone, and every row first proves that its alarm is sent with no condition. With `src` from `4bbed233` the row fails under held and limit pause.
- A gone wait beside a live one no longer loses its clock while its addressee is paused.
- `test/board-release-last-word.test.ts:237` failed once on Windows at `6a59ab75` (leftover 2026-12-24-xfbj, seen before this PR). Read: nothing here can delay or drop that send. The test drives the steerer with its own fake T3, with no notice gate and no nudger; `src/board/notices.ts` differs from the braid branch only in a comment, and the steerer only in the escalation of a failed limit pause, which a hold never reaches.

For later items:
- 0205/C and /D can read `Climb` (`user`, `userAt`, `told`) and `Signals.climb`; a `Need` has the card's line in `told`.
- Proposal, needs the user's go: `braid-pm`'s "The board's messages" could name the alarm messages (`From the board: <item> …, since …`) beside the missed estimate and the stall.

Needs the user: none

## Impact

- components: the board and `braid status` / `braid view`. `Signals.alarm` takes an optional `fault`; `Signals.climb` and `Signals.hush` are new; `Signals.nudges` is now `due()` alone (`escalate` is gone); `Alarm` gains `quiet` and `live`; `Need` and the coordinator and long-turn views gain `told`. Searched with `rg` for `.alarm(`, `nudges.`, `.told`, `readBrokeNow`, `writeBroke`, `sig.commit` and `broke.json` in `src`, `web/src` and `test`.
- data: `.braid/broke.json` gets `<id> <reason>` first-seen keys for the new alarms and `<key> told|lost coordinator|pm`, `<key> held`, `<key> resumed`, `<key> owed`; long turns are under `<thread>@<run> long`, removed when the turn ends. Stall keys are unchanged. Writers: the board's refresh (`src/board/feed.ts`), **`braid status` and `braid view`** (`src/commands/coordinate.ts`, `sig.commit(alarms)`), the nudger, the steerer and `src/board/valve.ts`. `braid status` derives from its own read; a commit keeps a key another writer started since that read, and `braid status` now reads what a request blocks as the board does. A test runs one beside the other.
- upgrade: a file written by `main` loads; it reads as nobody told for the new alarms, keeps its stall marks, and a pause that had failed is not sent again.
- docs: `docs/board.md`, `docs/decisions.md`, `README.md`.
- client communication: agents get new message texts from the board; the user sees the card's new line. No skill changed.

## Verified

- Type check: `braid gate` (`npm run typecheck`, `tsc -p tsconfig.json --noEmit && tsc -p web/tsconfig.json --noEmit`) exit 0.
- Test files, one at a time under `braid gate`: `board-climb` 111/0 (with a table of every alarm against held, limit pause, snoozed question, snoozed programme, queued and not started), `board-steer` 52/0, `board-nudge` 27/0, `long-turn` 12/0, `lanes` 19/0, `board-remind` 16/0, `board-valve` 32/0.
- The first head on the base branch (`1485a04e`): 29 of the 32 tests of `board-climb` then failed. Not measured again for the tests added in the fix round.
- CI at `0965a9e0`: `verify (ubuntu-latest)` failed one test of `long-turn` that still looked for the removed `nudge` field; fixed.

## Assumed or not checked

- assumed: the rest of the suite passes with the fix round; CI on the PR runs it.
- assumed: the card's line looks right on the page. The web part is type-checked and built, and was not looked at in a browser.
