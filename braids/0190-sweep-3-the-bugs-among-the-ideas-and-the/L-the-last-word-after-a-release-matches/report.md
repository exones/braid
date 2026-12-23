# 0190/L report: the last word after a release matches the braid's place in the line

## What changed

One rule for "go on, start nothing, or back in the line" is in a new `src/board/released.ts`; `sendGo`, the board's late go and the wake read it. The four go texts are unchanged.

| Finding | What was wrong, and the fix |
| --- | --- |
| 1. Wrong queue text | A release cleared the hold and wrote the braid's place seconds later; the board's late go read in between and said "Go on". The release now writes the line (`placeForGo`, unchanged) while the braid is still held. `--only` leaves the line before it lets the braid run, for the same reason. |
| 2. A go lost with a killed process | Every thread the board sends a hold text is owed a go (`owed/<braid>/<thread>` in the local `.braid/hold-delivery.json`) until one reaches it. The running board sends an owed go at its next refresh, and so does a second release, which still says it had nothing to release. A claim with the process id stops the board from sending a second go while a command is releasing. |
| 3. A late go T3 refuses twice | It now writes the FYI `reportUnreached` already writes. No retry. |
| 4. 2026-12-23-28l5, the wake | The coordinator of a braid not started, or in its programme's line, is not told to go on. |

### Fix round 1 (review of e42798dae)

| Point | What changed |
| --- | --- |
| 1. A second release counted a failed send as sent | It counts only the threads T3 took, names the others (`not told: …`, with the FYI), and exits non-zero when none was reached. A braid that is sent nothing isn't counted. |
| 2. An untrue sentence in `docs/braids-format.md` | Fixed. |
| 3a. A failed plan read could make a programme-held braid look free | True for a failed listing of the `pm/*` branches. The late and owed go texts now read the plans strictly: when that fails, nothing is sent. A failed read of the plan files already counted as held. |
| 3b. A lock timeout lost a write of the owed entries | It could: a lock left by a killed process reads as stale after 30 s, and the write gave up after 10 s. It now waits 45 s. |
| 4. An owed go of a braid Done or Dropped by then | Not sent; the entry is cleared. |
| 5. `--only` whose release write fails | The error says the braid is still held, may be out of the line, and what to run. It is not put back automatically. |
| 6. A thread whose hold text failed lost its owed entry | The entry stays, so the board sends that thread the go. |
| 7. No test for a release on another machine | Added. It passes on the reviewed code too: it pins behaviour, it doesn't fix any. |

## Why

The last message each agent gets after a release has to be true.

## Validation

- **Full suite in CI on the final code** (a645de6, the last commit that changes anything outside `braids/`): Windows and Ubuntu green, [run 51425332847](https://github.com/exones/braid/actions/runs/51425332847). Both ran `verify:full`, not the fast path: 2103 tests, 0 failed (skipped: 1 on Windows, 4 on Ubuntu), Pester 0 failed.
- **Local gate:** it ran on 660e016f9 with 22 chosen test files (342 tests, 342 passed). It was **not run** on the final code: the user stopped local tests on this machine on 2026-12-23. `npm run typecheck` passes locally on the final product code.
- **Only in CI, never locally:** the "board's Go, killed after it is recorded" test, all seven fix-round tests, and the live check's runs below.

### The live check in CI

`run/live-check.mjs` (a fake T3 with 4 to 10 s sends; the release starts within 2 s of the hold send), 20 runs per system, on throwaway branches.

| Code under `src/` | Windows: wrong last text | Ubuntu: wrong last text | Run |
| --- | --- | --- | --- |
| Before the change (7fbd9bfd) | **2 of 20** (`hold, go:queued, go:on`) | 0 of 20 | [51417173500](https://github.com/exones/braid/actions/runs/51417173500) |
| With the change (cdf3b39; the later commit changes only a test) | 0 of 20 | 0 of 20 | [51419527878](https://github.com/exones/braid/actions/runs/51419527878) |

The overlap needs a release that lands within a narrow window, so the old code fails only now and then: the test for finding 1 is the certain proof, the script shows it happens with real timings. The second run is red overall because of one new test whose setup was wrong (a thread id too short), fixed in a645de6.

## Docs

- `docs/board.md`: updated (What a release says, Wakes, the answer wake).
- `docs/cli.md`: updated (the `braid release` row).
- `docs/braids-format.md`: updated (what stays on the machine).
- `README.md`, `docs/getting-started.md`, `docs/autonomy.md`, the CLI help, `docs/development.md`, `docs/decisions.md`, `docs/roadmap.md`, `docs/npm-distribution.md`: unchanged; no behaviour they describe changes, and the user decided nothing new.

## Open

- The brief names `answerWakeMessage` and `followerMessage` for finding 4; only `wakeMessage` ends in "Go on where you left off". The other two now get the stay-put note when a hold or pause had held them back.
- The product code is about twice the brief's expected size.
- `docs/board.md`'s Wakes section is edited here, though the brief shares only the hold and release sections with 0190/G: check the merge.

For later items:
- A go owed for a thread that T3 shows archived is tried once and ends as an FYI; it could name the braid's coordinator, as `sendGo` does for a worker.
- A failed late go whose FYI can't be written clears its owed entry, so only the command output or the board's log says it.
- The wake and the release itself still read a failed listing of the `pm/*` branches as "no programme"; the owed and late go texts no longer do.
- `--only` that fails after leaving the line could put the braid back itself.

Needs the user: none

## Impact

- components: every release (`braid release`, `braid resume`, the board's Go, Queue and To backlog of a held card) writes the line before it clears the hold (`src/board/holding.ts`, `src/commands/pauses.ts`, `src/board/switch.ts` `letOnly`); the running board's refresh has a new step that sends owed go texts (`src/board/steerer.ts`); the wake's text for a coordinator that must stay put (`src/board/wake.ts`); `readPlans` has a strict mode, off for every other caller (`src/board/plans.ts`). Searched `rg -n "sendGo|limitReaches|reportUnreached|wakeMessage|answerWakeMessage|followerMessage|goBraid|letOnly|readPlans\(" src`: `sendGo` is called by `goAction`, the three release commands and `src/board/held-moves.ts` (which already wrote the line first); `limitReaches` and `reportUnreached` moved to `released.ts` and are still exported from `holding.ts`.
- data: new `owed/…` entries in `.braid/hold-delivery.json`. A file without them reads as before, and the writers keep them as they keep a switch's entries. Nothing new on `braid-requests`.
- docs: the three files above.

## Verified

- Full suite on the final code: the CI checks `verify (windows-latest)` and `verify (ubuntu-latest)` of [run 51425332847](https://github.com/exones/braid/actions/runs/51425332847), 2103 tests, 0 failed.
- Red on the code before the change (7fbd9bfd): all 9 tests of the first round failed in [run 51417173500](https://github.com/exones/braid/actions/runs/51417173500) on both systems.
- Red on the reviewed code (e42798dae's `src/`): the six fix-round tests that fix something failed, each on its own assertion, and nothing else did (2103 tests, 6 failed), Ubuntu job of [run 51425353711](https://github.com/exones/braid/actions/runs/51425353711).
- The live check: the table under Validation; the counts are the `LIVE part N` lines of those runs' job logs.
- An ordinary release sends one go per thread: the test "an ordinary release sends each agent one go" and the 0190/A tests in `board-hold-all` and `programme-switch`, in the full suite above.

## Assumed or not checked

- not checked: against a real T3 or a real board (the tests use a fake T3 in temporary folders).
- not checked: the Windows job of the red run on the reviewed code; the probe was closed once Ubuntu's result was read.
- inferred: a process id reused within 10 minutes could delay an owed go by up to that long; not tested.
