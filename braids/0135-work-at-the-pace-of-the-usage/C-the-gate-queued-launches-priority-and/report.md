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
| 390 px wide | [200](../../../docs/design/board-screenshots/200-pace-panel-phone.png) |

One difference from the mockups: in a real panel the forecast disappears for 4 hours after the first number and after each change of places ("Speed not known yet"), and the log line keeps the numbers the change was made on; the demo draws the moment of the change, as the mockups do.

## Docs

- Updated: `README.md`, `docs/board.md`, `docs/cli.md`, `docs/braids-format.md`, `docs/decisions.md` (D0135.4, D0135.5; D0135.2 and D0135.3 marked replaced), `docs/roadmap.md`, the CLI's help text.
- Searched for the pace and the slots, nothing untrue, unchanged: `docs/getting-started.md`, `docs/autonomy.md`, `docs/development.md`, `docs/npm-distribution.md`.

For later items: 0135/J can use `decide`'s number from `pace.json` (`places`, `taken`, `takenAt`) and `COUNT_STALE_MS` for a count too old to refuse a launch on. `shadow` and `on` do the same until then. Screenshots 190 to 197 stay because the reports of 0135/B and 0135/G link to them.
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
- The page shows no slot, gap, band or shadow wording in the demo: the panel's full text was read once in the browser.

## Assumed or not checked

- assumed: the tests pass. None was run here (the project's rule); CI's `verify` on Windows and Ubuntu is their proof and had not finished on this code when this was written. On the head before the review round `verify (ubuntu-latest)` failed 2 of 3,026 tests, both faults of the tests (a name that held the word "pace", a fixed schema number); both are corrected. The Completion boxes proved only by tests are therefore not ticked.
- not checked: asking the real T3. Its answers are faked in the tests; the real call is the PM's live check. That includes whether the short sign-ins (label `braid-pace`, 5 minutes, one per asking) leave expired entries in T3's list of sessions.
- not checked: the panel on a phone with a provider that has no cache file. The fix (long words break) is covered by a test of the markup, and the demo has no such provider.
- not checked: a real `pace.json` and trace database of this machine; the tests use an old file's content and databases of versions 1 to 3.
