# 0190/L report: the last word after a release matches the braid's place in the line

## What changed

One rule for "go on, start nothing, or back in the line" is in a new `src/board/released.ts`; `sendGo`, the board's late go and the wake read it. The four go texts are unchanged.

| Finding | What was wrong, and the fix |
| --- | --- |
| 1. Wrong queue text | A release cleared the hold and wrote the braid's place seconds later; the board's late go read in between and said "Go on". The release now writes the line (`placeForGo`, unchanged) while the braid is still held. `--only` leaves the line before it lets the braid run, for the same reason. |
| 2. A go lost with a killed process | Every thread the board sends a hold text is owed a go (`owed/<braid>/<thread>` in the local `.braid/hold-delivery.json`) until one reaches it. The running board sends an owed go at its next refresh, and so does a second release, which still says it had nothing to release. A claim with the process id stops the board from sending a second go while a command is releasing. |
| 3. A late go T3 refuses twice | It now writes the FYI `reportUnreached` already writes. No retry. |
| 4. 2026-12-23-28l5, the wake | The coordinator of a braid not started, or in its programme's line, is not told to go on. |

One commit per finding (1, 3, 2, 4), then one for the docs.

## Why

The last message each agent gets after a release has to be true.

## Validation

What ran where:

- **Locally, on the final product code:** the gate with 22 chosen test files (below), and the new test file (8 tests then) on the code before the change.
- **Only in CI, never locally:** the test added after that run, "the board's Go, killed after it is recorded" (only its syntax was checked here).
- **Only in CI:** every other test file, the full suite on Windows and Ubuntu.
- **Not at all:** a run of the live check that reproduces the fault. See "Open".

Test picker: `npm run verify -- -List` suggests every test ("several braid branches match braid/0190-*"). Run here: the new file and the hold, go, wake, queue, pause, programme, line and steering files. Dropped: the rest, for CI.

## Docs

- `docs/board.md`: updated (What a release says, Wakes, the answer wake).
- `docs/cli.md`: updated (the `braid release` row).
- `docs/braids-format.md`: updated (what stays on the machine).
- `README.md`, `docs/getting-started.md`, `docs/autonomy.md`, the CLI help, `docs/development.md`, `docs/decisions.md`, `docs/roadmap.md`, `docs/npm-distribution.md`: unchanged; no behaviour they describe changes, and the user decided nothing new.

## Open

- **The first Completion box is not ticked.** Its test passes and is red on the old code. Its 15 runs of the live check's setup are not proven: `run/live-check.mjs` ran 16 times on the change with no wrong last text, but it also found none in 15 runs on the old code, so it proves nothing. A revision that makes every T3 call slow ran once on the old code (15 runs, none wrong). The next revision (the release starts within 2 s of the hold send) was never run: heavy tests are paused on this machine. The script needs that run on the old code, where it has to fail, and then on the change.
- The brief names `answerWakeMessage` and `followerMessage` for finding 4; only `wakeMessage` ends in "Go on where you left off". The other two now get the stay-put note when a hold or pause had held them back.

For later items:
- A go owed for a thread that T3 shows archived is tried once and ends as an FYI; it could name the braid's coordinator, as `sendGo` does for a worker.
- A release on another machine clears no owed entry here; the board here then sends the go, which is the only one these threads can get. Worth a line in the multi-machine notes.

Needs the user: none

## Impact

- components: every release (`braid release`, `braid resume`, the board's Go, Queue and To backlog of a held card) writes the line before it clears the hold (`src/board/holding.ts`, `src/commands/pauses.ts`, `src/board/switch.ts` `letOnly`); the running board's refresh has a new step that sends owed go texts (`src/board/steerer.ts`); the wake's text for a coordinator that must stay put (`src/board/wake.ts`). Searched `rg -n "sendGo|limitReaches|reportUnreached|wakeMessage|answerWakeMessage|followerMessage|goBraid|letOnly" src`: `sendGo` is called by `goAction`, the three release commands and `src/board/held-moves.ts` (which already wrote the line first); `limitReaches` and `reportUnreached` moved to `released.ts` and are still exported from `holding.ts`.
- data: new `owed/…` entries in `.braid/hold-delivery.json`. A file without them reads as before, and the writers keep them as they keep a switch's entries. Nothing new on `braid-requests`.
- docs: the three files above.

## Verified

- Gate on the final product code (commit 660e016f9; only a test, the run script and these records changed since): `braid gate -- npm run verify -- -Tests <the 22 files>`: docs gate passed, typecheck and build passed, 342 tests, 342 passed, 0 failed. The files: `board-release-last-word`, `board-hold-all`, `board-hold-go`, `programme-switch`, `board-wake`, `board-wake-once`, `board-wake-delivery`, `holds`, `hold-record`, `request-words`, `queue-take-wake`, `held-lane`, `pauses`, `board-steer`, `board-stop`, `board-acting`, `board-lane-moves`, `board-line`, `queue`, `plan-queue`, `board-nudge-queue`, `board-limits`.
- Red on the old code (7fbd9bfd, the new test file in a detached checkout): 8 tests, 0 passed, 8 failed. Finding 1 got "Go on where you left off"; after a killed process no go went at all; finding 3 had no FYI. The ordinary-release test failed there only because `owedGoes` does not exist yet.
- An ordinary release sends one go per thread: the test "an ordinary release sends each agent one go" and the 0190/A tests in `board-hold-all` and `programme-switch`, in the gate run above.

## Assumed or not checked

- not checked: the 15-run live check, as under "Open".
- assumed: the test files not run here, Ubuntu and the Pester suites are left to CI.
- not checked: against a real T3 or a real board (the tests use a fake T3 in temporary folders).
- inferred: a process id reused within 10 minutes could delay an owed go by up to that long; not tested.
