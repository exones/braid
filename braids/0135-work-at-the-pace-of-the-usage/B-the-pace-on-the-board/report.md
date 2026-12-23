# 0135/B: The pace on the board

## What changed

The board shows the pace of each provider window as approved in the mockups (`docs/design/board-mockups/pace-*.html`, "A. Approve as drawn", 2026-12-22):

- The header chips show the pace bar (usage left before the aim shrinking from the right, a marker for the time left, the cushion down to the threshold), the slots and the band.
- The limits panel adds, per window, a line that adds up; the slots; the launches waiting for a slot; the unslotted share; the recent decisions ("would" in shadow); the mode line; and the frozen, watching and unreadable-file notes.
- A launch waiting for a slot puts its idle braid in the Queued lane under "Waiting for a slot", apart from "Waiting for the PM". Held and paused braids show only as held.
- The page reads the same computation as `braid pace` (moved to `src/pace/view.ts`), is read-only, and uses the machine's thresholds on every project.
- The demo shows a provider on, under, over (two launches waiting), far over (one slot) and paused; `--demo-pace on|shadow|off` picks the mode. Braids 0041 and 0042 are new demo braids for the waiting launches.
- Trace schema 3 adds four number columns to `pace_decisions` (budget used, time elapsed, a reading drop's two readings), which the decision lines print.

## Why

The user sees the pace where they already look. No real launch waits until 0135/C, so waiting cards and the shadow badge show in the demo only.

## Screenshots (demo board)

| State | Built | Mockup |
|---|---|---|
| Chips: paused, on, under, over, far over, not measured | [191](../../../docs/design/board-screenshots/191-pace-chips.png) | [pace-bar](../../../docs/design/board-mockups/pace-bar.html) |
| Panel, mode on: all five paces, waiting launches, decisions | [190](../../../docs/design/board-screenshots/190-pace-panel.png) | [pace-walkthrough](../../../docs/design/board-mockups/pace-walkthrough.html), [pace-decisions](../../../docs/design/board-mockups/pace-decisions.html) |
| Queued lane, waiting for a slot | [192](../../../docs/design/board-screenshots/192-pace-waiting-for-a-slot.png) | [pace-two-waits](../../../docs/design/board-mockups/pace-two-waits.html) |
| Panel, shadow | [193](../../../docs/design/board-screenshots/193-pace-shadow-panel.png) | [pace-modes](../../../docs/design/board-mockups/pace-modes.html) |
| Panel, off | [194](../../../docs/design/board-screenshots/194-pace-off-panel.png) | [pace-modes](../../../docs/design/board-mockups/pace-modes.html) |

## Differences from the mockups

- The `on` mode line adds "(with 0135/C; until then no launch waits)", because `on` behaves as shadow today.
- The terminal line for "no board" is 0135/A's, not the mockup's example text.
- The demo's "after the reset" provider is the walk-through's step 6 (under pace later that day). Step 5's "resumed" chip is shown by a board for 15 minutes after a real resume and is covered by a test, not by the demo.
- With `off` the chips are today's, not the mockup's illustrative one.

## Docs

Updated: `docs/board.md` (the pace, the second wait, the programme counts, the demo), `docs/cli.md` (`--demo-pace`, trace schema 3), `docs/decisions.md` (D0135.3), `README.md`, the CLI help text. Checked and unchanged: `docs/getting-started.md`, `docs/autonomy.md`, `docs/development.md`, `docs/braids-format.md`, `docs/roadmap.md`, `docs/npm-distribution.md`.

## Gate

`npm run verify -- -Tests <17 files>` passed: docs gate, typecheck, build, 208 tests, 0 failures, 12 min 25 s of tests on a loaded machine. The picker suggested every test (web files are unclassified); as asked, only the tests the change reaches ran: board-pace, pace, trace, board-limits, programmes, programme-switch, programme-autonomy-board, board-projects, board-sprinter, held-lane, lanes, board-no-false-stalls, board-acting, board-snapshot, sprinters, cli, board-several-requests. CI runs the rest. One test for the "resumed" state was added after that run; `node --test test/board-pace.test.ts` then passed, 8 of 8.

The first run failed one test (`board-projects`: the folder board's lanes were compared without the limits, which now move a braid to Queued). The test now passes the limits.

For later items: none.

Needs the user: none.

## Impact

- components: the board (chips, limits panel, Queued lane, cards, programme counts now say "waiting for the PM" instead of "queued"; `/api/board` and `/api/all` carry `limits.pace`); `braid pace` prints as before (its computation moved to `src/pace/view.ts`); the demo (two braids, three providers, `--demo-pace`). Readers searched with `rg` for `readLimitsView|mergeLimits`, `pace_decisions|readPaceLog|PaceRow` and `.queued`: `commands/board.ts`, `board/combined.ts`, `pace/launch.ts`, `pace/tick.ts`, `commands/pace.ts`, `board/questions.ts`; `queued` keeps its meaning (the line), slot waits are counted apart.
- data: trace schema 3 (four nullable columns; a schema 2 database is migrated and keeps its rows, tested); `pace.json` providers gain `resumedAt` (optional, version unchanged).
- upgrade: a braid older than this PR refuses a trace database at schema 3, as it refuses any newer one.
- docs: as under Docs.
- client communication: none for skills; README for users.

## Verified

- The page's numbers equal `braid pace --json` for four providers: `test/board-pace.test.ts`, "the page's numbers are braid pace's".
- Each state (on pace, over with a waiting launch, far over at one slot, paused, under after a reset, resumed, shadow, off) and the decision lists for on and shadow: `test/board-pace.test.ts`.
- A held braid with a waiting launch shows as held only, an idle one goes to Queued, shadow moves nothing: the same file.
- Two projects with different `BRAID.md` limits show the same machine thresholds on the combined board: the same file.
- Schema 2 to 3 keeps rows and matches the allowed columns: `test/pace.test.ts`.
- The gate: above.
- The built demo page in on, shadow and off modes, no JavaScript errors: a headless Chrome run over `braid board --demo` with a temporary home; screenshots above.

## Assumed or not checked

- The built page on the user's board: not checked (the task forbade starting, stopping or reinstalling it).
- Real reads with tracing on filling the decision list: assumed from the unit tests of `readPaceLog` and the demo; no real log was read.
- The phone layout of the paced chips and panel: not screenshotted.
- Linux: not run locally; CI runs it.
