# 0190/A report: a release always gets every agent working again

## What changed

Both entries are fixed (they share `goAfter`, the board's own late go text in `src/board/steerer.ts`), then hardened after review round 1.

| Entry | What was wrong, and the fix |
| --- | --- |
| 2026-12-21-1hjd | The board's checks around a hold send read the holds primed at the tick's start, so a `braid release` in another process was unseen and Hold texts went out after its Go. The checks now read the record again, and once more when that read fails (a failed read counted as unknown, so no go followed). The signed-in path also stopped threads without a check, so a release during the stops left them stopped: the board now checks before stopping, and sends a go again to a thread it stopped for a hold released meanwhile. |
| 2026-12-21-kkky(5) | Only a programme's release told a never started braid's coordinator to start nothing. Every release does now (`sendGo` and `goAfter`). The text now also lets planning go on: "start none of its items until your PM's or the user's Start. Go on with any planning you were doing; otherwise end your turn." `goAfter` reads the statuses with the record and PRs over the stored words, so a braid started only on the record is not called never started. A Done or Dropped braid is still left out of the release only on a programme's release, as before. |

The late go also reads the braid's last move on the record: a braid moved to the backlog meanwhile gets the backlog text (the PM too), a dropped one gets nothing.

## Why

Releasing a hold must end with every released agent going on, and agents that had not started must stay put.

## Docs

- `docs/board.md`: updated (the Holding and "What a release says" lines).
- `docs/cli.md`: updated (the `braid release` row).
- `README.md`, `docs/getting-started.md`, `docs/autonomy.md`, the CLI help, `docs/development.md`, `docs/decisions.md`, `docs/braids-format.md`, `docs/roadmap.md`, `docs/npm-distribution.md`: unchanged; searched for the release wording, nothing there says otherwise.

## Validation

See Verified.

## Open

- nothing

For later items:
- The hold test files are slow on a loaded Windows machine (`test/programme-switch.test.ts` took 17 minutes once): splitting them would keep a local gate under the tool's limit.

Needs the user: none

## Impact

- components: the running board's hold and release sending (`src/board/steerer.ts`; new `prime` option, used by tests only); go texts of every release, from the board and `braid resume`/`braid release` (`sendGo`, `src/board/holding.ts`); `idleBraids` split with a new `idleOf` (`src/board/switch.ts`); the never started text (`goUnstartedText`, `src/board/steer.ts`). Searched `rg -n "sendGo|idleBraids|goUnstartedText|loadPublicHolds|primeHolds"`: `sendGo` is called by `goAction`, `src/commands/pauses.ts` (three release commands) and `src/board/held-moves.ts` (backlog, which skips the never started check as before); `idleBraids` only by `sendGo`; `goUnstartedText` by `sendGo` and `goAfter`; `loadPublicHolds` is unchanged.
- docs: the release and Holding wording in `docs/board.md`, the `braid release` row in `docs/cli.md`.

## Verified

- First round, red on the old code (`src` at 1f3e5185): `node --test --test-name-pattern=1hjd --test-name-pattern=kkky test/board-hold-all.test.ts`: 4 failed; `node --test test/programme-switch.test.ts`: 33 passed, 1 failed.
- Review round 1, red before the fixes (`test/board-hold-all.test.ts`): the two backlog tests (go texts after "Backlog"), the dropped test (a late go), the failed read test (last text was the Hold), the braid started only on the record test ("never started"), and the `kkky(5)` text. The two "new hold gets no go" tests passed before and after: they pin behaviour that was right.
- Review round 1, green: the same tests and the `1hjd` ones, 11 passed, 0 failed.
- `npm run verify -- -Tests` with 11 files (`board-hold-all`, `programme-switch`, `board-hold-go`, `board-steer`, `board-stop`, `board-acting`, `board-wake`, `holds`, `hold-record`, `board-line`, `board-lane-moves`): docs gate, typecheck, build passed; 230 tests, 225 passed, 5 failed (3 in `board-hold-go`: a test's partial board data has no `github`; 2 in `programme-switch`: an assertion matched the new "Go on with any planning"). Both fixed.
- `npm run verify -- -Tests test/board-hold-go.test.ts,test/programme-switch.test.ts,test/board-hold-all.test.ts`: docs gate, typecheck, build passed; 102 tests, 102 passed, 0 failed.

## Assumed or not checked

- assumed: the other test files the picker suggests (47 in round 1), the full suite, Ubuntu and the Pester suites are left to CI.
- inferred: the 8 files that passed in the 11-file run are unaffected by the two later changes (an optional chain for partial test data, one test assertion).
- not checked: against a real T3 (the tests use a fake one).
