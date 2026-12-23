# 0190/A report: a release always gets every agent working again

## What changed

Both entries are fixed, in one commit (the two share `goAfter` in `src/board/steerer.ts`).

| Entry | Commit | What was wrong, and the fix |
| --- | --- | --- |
| 2026-12-21-1hjd | `fix(board): a release reaches every released agent, and unstarted ones stay put` | The board's checks around a hold send read the holds primed at the tick's start, so a `braid release` in another process was unseen and Hold texts went out after its Go. The checks now read the record again. The signed-in path also stopped threads without a check, so a release during the stops left them stopped: the board now checks before stopping, and sends a go again to a thread it stopped for a hold released meanwhile. |
| 2026-12-21-kkky(5) | same commit | Only a programme's release told a never started braid's coordinator to start nothing. Every release does now (`sendGo`), and so does the board's late go text (`goAfter`). A Done or Dropped braid is still left out only on a programme's release, as before. |

## Why

Releasing a hold must end with every released agent going on, and agents that had not started must stay put.

## Docs

- `docs/board.md`: updated (the Holding and "What a release says" lines).
- `docs/cli.md`: updated (the `braid release` row).
- `README.md`, `docs/getting-started.md`, `docs/autonomy.md`, the CLI help, `docs/development.md`, `docs/decisions.md`, `docs/braids-format.md`, `docs/roadmap.md`, `docs/npm-distribution.md`: unchanged; searched for the release wording, nothing there says otherwise.

## Validation

See Verified. The worker gate ran in two parts, because the PC was out of CPU and memory and the first run was stopped by the tool's time limit while its last reported file ran.

## Open

- A braid whose status is still Planned while its coordinator plans it counts as never started on every release now, so its coordinator is told to end its turn until a Start. A programme's release already did this (0182).

For later items:
- The new cross-process tests take about 40 s each on a loaded Windows machine, and `test/programme-switch.test.ts` 17 minutes: splitting the slow hold test files would keep a local gate under the tool's limit.

Needs the user: none

## Impact

- components: the running board's hold and release sending (`src/board/steerer.ts`); go texts of every release, from the board and `braid resume`/`braid release` (`sendGo`, `src/board/holding.ts`); `idleBraids` split with a new `idleOf` (`src/board/switch.ts`). Searched `rg -n "sendGo|idleBraids|loadPublicHolds|primeHolds"`: `sendGo` is called by `goAction`, `src/commands/pauses.ts` (three release commands) and `src/board/held-moves.ts` (backlog, which skips the never started check as before); `idleBraids` only by `sendGo`; `loadPublicHolds` is unchanged.
- docs: the release wording in `docs/board.md` and `docs/cli.md`.

## Verified

- Red on the old code (`src` at 1f3e5185, new tests): `node --test --test-name-pattern=1hjd --test-name-pattern=kkky test/board-hold-all.test.ts`: 4 failed, 0 passed; `node --test test/programme-switch.test.ts`: 33 passed, 1 failed (`kkky(5): releasing everything or one braid ...`).
- Green: `test/board-hold-all.test.ts` `1hjd: release --all in another process during the board's sending pass ...`, `1hjd: release 0061 in another process ...`, `1hjd: a release in another process while the board stops the threads ...`, `kkky(5): Go all during the sending pass ...`; `test/programme-switch.test.ts` `kkky(5): releasing everything or one braid ...`.
- Gate run 1, `npm run verify` (the picker's 47 files, none added or dropped): docs gate, typecheck and build passed; stopped by the tool's time limit. No failed test in its output; 38 files had reported, `test/programme-switch.test.ts` in part.
- `node --test test/programme-switch.test.ts`, alone: 34 tests, 34 passed, 0 failed (1047 s).
- Gate run 2, `npm run verify -- -Tests` with the 8 files run 1 had not reported (`readiness`, `request-gaps`, `requests-awaited`, `reviews`, `sprinters`, `stats`, `t3-signin`, `t3`): docs gate, typecheck, build passed; 123 tests, 123 passed, 0 failed.

## Assumed or not checked

- assumed: the full suite, the Ubuntu run and the Pester suites are left to CI.
- inferred: run 1's 38 reported files all passed, from no `✖` in its output; it has no summary line, so it gives no test count.
- not checked: against a real T3 (the tests use a fake one).
