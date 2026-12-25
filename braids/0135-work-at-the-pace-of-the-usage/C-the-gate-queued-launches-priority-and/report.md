# 0135/C: Speed, forecast and places

## What changed

braid measures how fast a provider's usage is really spent, forecasts where it stands at the reset, and derives the number of places (stories or strands worked on at once) that fit. It only measures and shows: nothing waits (0135/J).

- **Speed and forecast** (`src/pace/speed.ts`): a range from the times the used percent stepped; kept in `pace.json` as runs of one whole percent, so it works with tracing off and after a restart.
- **The rule and the places** (`places.ts`, `taken.ts`, `tick.ts`): as the brief's table. The count reads the acting board's own snapshots of every served project; with one unread, the places stay and the panel says the count may be low. The first number counts as a change: the 4 hours and the measuring start with it, also when the first count came late.
- **A fresh reading** (`refresh.ts`): the acting board asks the T3 on this machine when a reading is older than 15 minutes; "Read again" asks at once (the board's action `pace-read`).
- **The panel, the chips, `braid pace` and its log** follow the approved mockups, with "95% reached …" and "Only measuring: nothing waits today".
- **Gone:** slots, gap, bands, reservations, verdicts at launch, "waiting for a slot" (cards, pill, demo data). `braid launch` neither prints nor writes anything about the pace.
- **Small fixes:** a provider's long file path no longer widens the phone's limits panel; the misplaced comment at `keyedWarn`; a test that the board passes its warning to the pace.

Size: about 1,750 lines added and 1,400 removed in 31 source files, and as much again in tests; the brief expected about 700 in 14. Most of it replaces 0135/A's and 0135/B's code; the brief's size counted too little for the page, the demo and the asking.

## Why

The user decided on 2026-12-24 and 2026-12-25 that the only question is whether the usage lasts until the reset at the present speed (D0135.4, D0135.5). My own choices are in the log: runs of whole percents; the speed measured anew after a change of places; migration 4 only adds columns; with several long windows one above the aim is enough for one place fewer.

## `braid pace --json`: the new fields

- Top: `mode`, `settings {aim, room, hours, min, max, staleMs, refresh}`, `thresholds {sessionLeft, weeklyLeft, source}`, `providers[]`. With the pace off: `{"mode": "off"}` alone.
- Provider: `instanceId`, `runsWorkers`, `measured`, `checkedAt`, `ageMinutes`, `fresh`, `acting`, `places`, `change {at, from, to, why}`, `taken [{project, id}]`, `takenAt`, `unread`, `asked {at, by, done, why}`, `decides` (the id of the window that decides), `windows[]`.
- Window: `id`, `label`, `kind`, `monthly`, `long`, `used`, `left`, `thresholdLeft`, `startsAt`, `resetsAt`, `aim`, `speed {low, high}` (percent an hour), `hours` (measured), `needs` (hours needed), `knownAt`, `lasts`, `forecast {low, high, reachedFrom, reachedTo}`.
- Gone: `pace`, `gap`, `band`, `slots`, `inUse`, `reserved`, `free`, `frozen`, `paused`, `unslottedShare`, `budgetUsed`, `elapsed`.

## Screenshots (demo board)

| State | Picture |
| --- | --- |
| Paused, it lasts, just after a reset | [198](../../../docs/design/board-screenshots/198-pace-panel-lasts-and-reset.png) |
| Too fast, no fresh reading, room left | [199](../../../docs/design/board-screenshots/199-pace-panel-too-fast-stale-and-room.png) |
| 390 px wide: just after a reset, too fast, no fresh reading, room left | [200](../../../docs/design/board-screenshots/200-pace-panel-phone.png) |
| 390 px wide: paused, it lasts | [the panel's top](phone-panel-top.png), taken just before the last weekday beside the reset was hidden on a phone |

One difference from the mockups: in a real panel the forecast disappears for 4 hours after the first number and after each change of places ("Speed not known yet"), and the log line keeps the numbers the change was made on; the demo draws the moment of the change, as the mockups do.

## Docs

- Updated: `README.md`, `docs/board.md`, `docs/cli.md`, `docs/braids-format.md`, `docs/decisions.md` (D0135.4, D0135.5; D0135.2 and D0135.3 marked replaced), `docs/roadmap.md`, the CLI's help text.
- Searched for the pace and the slots, nothing untrue, unchanged: `docs/getting-started.md`, `docs/autonomy.md`, `docs/development.md`, `docs/npm-distribution.md`.

For later items: 0135/J can use `decide`'s number from `pace.json` (`places`, `taken`, `takenAt`) and `COUNT_STALE_MS` for a count too old to refuse a launch on. `shadow` and `on` do the same until then. The test of a late first number would also pass if only the wait, and not the measuring, started with it; an assertion on the speed after the first number would pin both (`test/pace-tick.test.ts`, the reviewer's suggestion). Screenshots 190 to 197 stay because the reports of 0135/B and 0135/G link to them.
Needs the user: none

## Impact

- components: the `braid` CLI (`pace` rewritten, `launch` without the pace), the board (limits panel, chips, Queued lane without launch cards, the new action `pace-read`, the acting board's request to T3). The readers and writers of `pace.json` are `src/pace/tick.ts`, `refresh.ts`, `view.ts` and `src/commands/pace.ts` (`git grep` for `readPace(`, `updatePace(`); of `pace_decisions` `src/pace/log.ts`; no skill or script in the repository names either (`git grep` in `.agents` and `scripts`).
- data: `~/.braid/pace.json` keeps version 1 with new keys: an old file loads with its mode and `pace-stale`, and its slots and old `aim` are dropped at the next write. The trace database goes to schema 4 (six added columns, no row changed).
- upgrade: old rows of the log are still printed, marked "before the places". A script that reads `braid pace --json` must read the new fields above.
- docs: as listed above.
- client communication: the PM's script reads `braid pace --json`; coordinators no longer see `pace:` lines at launch.

## Verified

- The worker gate passes: `braid gate` (`tsc` for the CLI and the page), exit 0, no errors, on the final code. It has no test counts.
- The build passes: `npm run build`, exit 0.
- The panel shows the five states, on a demo board with a temporary home: the pictures above. No sideways scrolling at 390 px: the panel's `scrollWidth` equals its `clientWidth` (359).
- The page shows no slot, gap, band or shadow wording in the demo: the panel's full text was read once in the browser; tests check the same for the page and for `braid pace`.
- The tests pass at 26efc0a4, the final code: [CI run 51764364357](https://github.com/exones/braid/actions/runs/51764364357), 3,027 tests, 0 failed: `verify (ubuntu-latest)` 3,021 passed and 6 skipped, `verify (windows-latest)` 3,024 and 3, `verify node 24 (ubuntu-latest)` 3,021 and 6. Every test of `pace`, `pace-tick`, `pace-refresh`, `board-pace` and `board-pace-ui`, and the launch test with the mode `on` and no free place, is in all three logs as passed. They prove the ticked Completion boxes on the speed, the rule, the places, the asking (with a fake T3), the panel's words and the launches.

## Assumed or not checked

- open box, "A `pace.json` written by today's version loads with its mode": its proof asks for a real old file's content, and the test's file is written by hand in the old format, not copied from a real one; the comment above it in `test/pace-tick.test.ts` ("a real file") is wrong. What the tests do show: a file of that form loads with its mode and `pace-stale`, its `aim` of 5 isn't read as 5%, and an unreadable file is never rewritten. A real old file loaded in the PM's live check, or a copy of one in the test, closes it.
- not checked: asking the real T3. Its answers are faked in the tests; the real call is the PM's live check. That includes whether the short sign-ins (label `braid-pace`, 5 minutes, one per asking) leave expired entries in T3's list of sessions.
- not checked: the panel on a phone with a provider that has no cache file. The fix (long words break) is covered by a test of the markup, and the demo has no such provider.
- not checked: a real `pace.json` and trace database of this machine; the tests use a hand-written file in the old format and databases of versions 1 to 3.
- not checked: `first run (macos-latest)`, red at 26efc0a4 because GitHub had no free machine (the coordinator's reading of the run), so nothing ran there.
