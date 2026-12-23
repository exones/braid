# 0135/B: The pace on the board

## What changed

The board shows the pace of each provider window as approved in the mockups (`docs/design/board-mockups/pace-*.html`, "A. Approve as drawn", 2026-12-22):

- The header chips show the pace bar (usage left before the aim shrinking from the right, a marker for the time left, the cushion down to the threshold), the slots and the band. A limits state (paused, frozen, unknown, over or pausing, near) stays on the chip in place of the band.
- The limits panel is wider, with the words beside each bar, and adds the slots, the launches waiting, the unslotted share, the recent decisions ("would" in shadow), the mode line and pill, the other board's note and the unreadable-file notes. A slot count older than 2 minutes reads as unknown with its age, and a provider no board acts for says so, both by the rule `braid pace` uses. Its top line says the session and weekly thresholds are this machine's.
- A launch waiting for a slot puts its idle braid in the Queued lane under "Waiting for a slot", apart from "Waiting for the PM". Held and paused braids show only as held. A would-wait in shadow changes nothing on the board outside the limits panel but the card's shadow badge, which the walk-through draws.
- A card in the line shows its place once, "⏳ waiting for the PM #2 of 5", in place of the circle and "next in line" (also on real boards). A programme card shows its two waits as two pills.
- The page reads the same computation as `braid pace` (moved to `src/pace/view.ts`), is read-only, computes it once per refresh for all projects, and neither creates nor migrates the trace database.
- The demo shows a provider on, under, over (two launches waiting), far over (one slot), paused and resumed; `--demo-pace on|shadow|off` picks the mode. Braids 0041 and 0042 are new demo braids for the waiting launches.
- Trace schema 3 adds four number columns to `pace_decisions` (budget used, time elapsed, a reading drop's two readings), which the decision lines print.

## Why

The user sees the pace where they already look. No real launch waits until 0135/C, so waiting cards and the shadow badge show in the demo only.

## Screenshots (demo board)

| State | Built | Mockup |
|---|---|---|
| Chips: paused, on, under, over, far over, resumed, not measured | [191](../../../docs/design/board-screenshots/191-pace-chips.png) | [pace-bar](../../../docs/design/board-mockups/pace-bar.html) |
| Panel, mode on: every pace, waiting launches, decisions | [190](../../../docs/design/board-screenshots/190-pace-panel.png) | [pace-walkthrough](../../../docs/design/board-mockups/pace-walkthrough.html), [pace-decisions](../../../docs/design/board-mockups/pace-decisions.html) |
| Queued lane, waiting for a slot | [192](../../../docs/design/board-screenshots/192-pace-waiting-for-a-slot.png) | [pace-two-waits](../../../docs/design/board-mockups/pace-two-waits.html) |
| Panel, shadow | [193](../../../docs/design/board-screenshots/193-pace-shadow-panel.png) | [pace-modes](../../../docs/design/board-mockups/pace-modes.html) |
| Panel, off | [194](../../../docs/design/board-screenshots/194-pace-off-panel.png) | [pace-modes](../../../docs/design/board-mockups/pace-modes.html) |
| Frozen chip (the demo has no old reading: the page's data was changed for this shot) | [195](../../../docs/design/board-screenshots/195-pace-frozen-chip.png) | [pace-bar](../../../docs/design/board-mockups/pace-bar.html) |
| Queued lane, waiting for the PM (side panels collapsed) | [196](../../../docs/design/board-screenshots/196-pace-waiting-for-the-pm.png) | [pace-two-waits](../../../docs/design/board-mockups/pace-two-waits.html) |
| Phone width, limits panel | [197](../../../docs/design/board-screenshots/197-pace-phone-panel.png) | none drawn |

## Differences from the mockups

Numbers are the review's; the others it listed now match.

- 1: the header chips wrap onto more rows: that many providers don't fit one row.
- 4: the paused chip shows Session and Week: a real provider has both.
- 5: an over-pace chip adds "· 2 waiting": it is the only sign in the header that launches wait.
- 7: with `off` the chips are today's, which is what the walk-through's words say.
- 11: the `on` mode line adds "(with 0135/C; until then no launch waits)", because `on` behaves as shadow today.
- 12: with `off` the panel shows the "pace: off" pill alone, with no sentence on what is left out.
- 16: a provider with no decisions says so: the mockups draw no empty state.
- 19: today's "Paused", "Running on it" and pause-reply lines stand between the windows and the aim line.
- 20: the card's wait line starts with the strand, so a braid with several strands says which one waits.
- 24: the details panel has no "(priority 1)": ranking comes with 0135/C.
- 26: there is no programme priority list: it comes with 0135/C, which builds its action.
- 28: the terminal line for "no board" is 0135/A's, not the mockup's example.
- Not in the review: the "Waiting for the PM" heading is the board's programme group, with the words on their own line and the count at the right, not "(n)".
- Not in the review: the card keeps its "shadow: would have waited for a slot" badge, as walk-through step 7 draws it.

## Docs

Updated: `docs/board.md` (the pace, the second wait, the card's place, the programme pills, the demo), `docs/cli.md` (`--demo-pace`, trace schema 3), `docs/decisions.md` (D0135.3), `README.md`, the CLI help text. Checked and unchanged: `docs/getting-started.md`, `docs/autonomy.md`, `docs/development.md`, `docs/braids-format.md`, `docs/roadmap.md`, `docs/npm-distribution.md`.

## Gate

`npm run verify -- -Tests <14 files>` passed: docs gate, typecheck, build, 174 tests, 0 failures. The picker suggested every test; as asked, only the files touched or reached ran: board-pace, board-pace-ui, board-limits, board-projects, pace, trace, marks, t3, stats-compare, board-acting, held-lane, lanes, board-held-ui, programmes. CI runs the rest.

CI on the first push (07f5a16c) failed 3 tests outside that run's files (`marks`, `t3`, `stats-compare`), which count the demo's braids or read the schema version. Their expectations now name the two new braids and schema 3; the baseline test still checks that the database's bytes don't change.

The review's findings 2 to 5 are fixed and tested; finding 6 (the screenshot on the user's board) is for the PM's live check. Its suggestion to drop the second `windowPace` computation is not done: the page needs the windows when the verdict is unknown, while `braid pace` strips them, so it is not a simple removal.

Not changed, from the re-check of c7d2c3a1: the pace cached for all projects is cleared only by the timed refresh. After a refresh from a T3 event, a file change or `?fresh=1`, the pace on the page can be up to one refresh interval behind the rest of the board (suggestion 2). Its other two suggestions are fixed: `braid pace` again adds ": in use unknown" to an old count when the tick has none, and `docs/board.md` says a shadow wait shows no panel lines.

For later items: none.

Needs the user: none.

## Impact

- components: the board (chips, limits panel, Queued lane, cards, the line heading, programme pills saying "waiting for the PM" instead of "queued"; `/api/board` and `/api/all` carry `limits.pace`); `braid pace` prints as before (computation moved to `src/pace/view.ts`; the count rule is `src/pace/count.ts`, shared with `braid launch`); the demo (two braids, four providers, `--demo-pace`). Readers searched with `rg` for `readLimitsView|mergeLimits`, `pace_decisions|readPaceLog|PaceRow` and `.queued`: `commands/board.ts`, `board/combined.ts`, `pace/launch.ts`, `pace/tick.ts`, `commands/pace.ts`, `board/questions.ts`; `queued` keeps its meaning (the line), slot waits are counted apart. A paced provider's "watching" line moves from the acting text to a note in the panel. Tests that read the demo's braids or the schema version, now updated: `marks`, `t3`, `stats-compare`, `board-limits`, `board-projects`, `pace`.
- data: trace schema 3 (four nullable columns; a schema 2 database is migrated and keeps its rows, tested); `pace.json` providers gain `resumedAt` (optional, version unchanged). The board opens the trace database read-only.
- upgrade: a braid older than this PR refuses a trace database at schema 3, as it refuses any newer one.
- docs: as under Docs.
- client communication: none for skills; README for users.

## Verified

- The page's numbers equal `braid pace --json` for four providers: `test/board-pace.test.ts`, "the page's numbers are braid pace's".
- Each state (on pace, over with a waiting launch, far over at one slot, paused, under after a reset, resumed, shadow, off) and the decision lists for on and shadow: `test/board-pace.test.ts`.
- A held braid with a waiting launch shows as held only and an idle one goes to Queued: `test/board-pace.test.ts`.
- A shadow wait leaves a queued braid's lane, place, buttons and programme count unchanged: `test/board-pace.test.ts` and `test/board-pace-ui.test.ts`.
- The limits state on the paced chip (unknown, over, pausing, near) and the rendered chip, card, Queued lane and programme pills: `test/board-pace-ui.test.ts` and `test/board-pace.test.ts`.
- An old count reads as unknown, a provider nobody acts for says so, and reading the board creates no trace database: `test/board-pace.test.ts`.
- Two projects with different `BRAID.md` limits show the same machine thresholds on the combined board: `test/board-pace.test.ts`.
- Schema 2 to 3 keeps rows and matches the allowed columns: `test/pace.test.ts`.
- The worker gate: `npm run verify -- -Tests <the 14 files under Gate>` passed (docs gate, typecheck, build, 174 tests, 0 failures).
- The built demo page in on, shadow and off modes and at phone width, no JavaScript errors: a headless Chrome run over `braid board --demo` with a temporary home; screenshots above.

## Assumed or not checked

- The built page on the user's board: not checked (the task forbade starting, stopping or reinstalling it). The PM's live check takes that screenshot (Completion box 2).
- The frozen chip on a real old reading: assumed from the tests; its screenshot used changed page data.
- Real reads with tracing on filling the decision list: assumed from the unit tests of `readPaceLog` and the demo; no real log was read.
- Linux: not run locally; CI runs it.
