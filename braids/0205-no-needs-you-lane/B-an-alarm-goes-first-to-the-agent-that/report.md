When something breaks, the board now tells the coordinator, then the PM, and only then the user, and the card says who was told and when it comes to the user. Before, only a stall was nudged; failed checks and an unreadable brief told nobody.

- One function says how far a fault has come (`src/board/climb.ts`), and every alarm of the braid's table goes through it: failed checks, stall, overdue resume, broken wait, unreadable brief, long turn, failed pause, coordinator on another model, accepted PR with no request in a programme.
- The nudger sends each agent one message for all its due faults and marks each right after the send. A gone, archived or limit-failed thread, or a send that failed twice, moves on to the next step.
- A strand blocked by an open request on its braid is not idle. A braid taken out of the line has its idle message sent to the PM.
- The signals' commit merges into `.braid/broke.json` as it is at that moment, so a key written during a refresh stays. A PM's failed last turn stays failed while T3 can't be read.
- The card's line is plain text where today's need text is. The lanes, the panel and the pushes are unchanged.

Docs: updated `docs/board.md` (lanes rule 5, Nudges, a new "Alarms climb" section, Long turn), `docs/decisions.md` (who is told of an alarm) and `README.md` (wakes, reminders and nudges). Checked and unchanged: `docs/autonomy.md`, `docs/cli.md`, `docs/getting-started.md`, `docs/braids-format.md`, `docs/development.md`, `docs/roadmap.md`, `docs/npm-distribution.md` and the CLI help.

Decisions: the user's, from the plan: an agent first, times 10/20/40 minutes and 60 for a merge, new `broke.json` keys. Mine:
- A braid taken out of the line is read from the plan branch's queue commits, so nothing new is stored. A PM that lets it go on by message only keeps getting its idle message.
- A programme's own stall keeps today's timing: the PM is nudged at 10 minutes, the user gets it 10 minutes later.
- A PM told of a coordinator's stall gets `From the board:` with "The coordinator was told at …", so `braid-pm`'s reading of `From the board` still holds.
- Alarm messages go to `t3 thread send` on standard input.
- A failed pause's first message is the steerer's escalation, as today; the climb tells the agent itself only if that didn't go out.
- A long turn past its declared time is a fault from that time, told at once.
- A PM that can't be told is skipped when its turn comes.

For later items:
- 0205/C and /D can read `Climb` (`user`, `userAt`, `told`) and `Signals.climb`; a `Need` has the card's line in `told`.
- Proposal, needs the user's go: `braid-pm`'s "The board's messages" could name the alarm messages (`From the board: <item> …, since …`) beside the missed estimate and the stall.

Needs the user: none

## Impact

- components: the board. `Signals.alarm` takes an optional `fault`, `Signals.climb` is new, `Signals.nudges` is now `due()` alone (`escalate` is gone); `Need` and the coordinator and long-turn views gain `told`; `PlanRead` gains `unqueued`. Searched with `rg` for `.alarm(`, `nudges.`, `unqueued`, `.told`, `readBrokeNow`, `writeBroke`, `broke.json` in `src`, `web/src` and `test`: the readers are `model.ts`, `programme.ts`, `nudge.ts`, `web/src/App.tsx`; the other `told` and `unqueued` hits are unrelated fields.
- data: `.braid/broke.json` gets `<id> <reason>` first-seen keys for the new alarms, `<key> told coordinator|pm` and `<key> lost coordinator|pm`; stall keys are unchanged. Other users of the file: `src/board/valve.ts` (`valve <thread>` keys through `readBrokeNow`/`writeBroke`, unchanged) and `src/board/steerer.ts`, which now writes `<braid> pause told <role>`.
- upgrade: a file written by `main` loads; it reads as nobody told for the new alarms and keeps its stall marks.
- docs: `docs/board.md`, `docs/decisions.md`, `README.md`.
- client communication: agents get new message texts from the board; the user sees the card's new line. No skill changed.

## Verified

- Type check: `braid gate` (`npm run typecheck`, `tsc -p tsconfig.json --noEmit && tsc -p web/tsconfig.json --noEmit`) exit 0 on the committed code.
- New behaviour: `braid gate -- npm run test -- test/board-climb.test.ts`, 32 pass, 0 fail.
- The same file on the base branch (`1485a04e`, a temporary worktree): 3 pass, 29 fail. Failed checks and an unreadable brief told nobody (`[]` instead of `11 coordinator`), the blocked strand read `stalled`, the key written during a refresh was lost, and the taken-out test failed at its first assertion (`unqueued` is not read there).
- Neighbouring files, one at a time, on the first commit or later: `board-nudge` 27/0, `board-background-work` 5/0, `board-no-false-stalls` 10/0, `board-async` 5/0, `board-nudge-queue` 1/0, `board-valve` 32/0, `board-remind` 16/0.

## Assumed or not checked

- assumed: the rest of the suite passes; CI on the PR runs it.
- assumed: the card's line looks right on the page. The web part is type-checked and built, and was not looked at in a browser.
- inferred: on `main` the taken-out braid's idle message goes to the coordinator; its test stops before the message there.
