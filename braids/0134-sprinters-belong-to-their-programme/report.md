## What changed

A fast-lane sprinter now belongs to its PM's programme with no manual steps. Its launch record (`.braid/reviews.json`, `role: sprinter`, `pm`) ties the braid to the running plan (neither done nor stopped) whose `thread` is that PM. Before, the PM added a `(sprinter)` plan row and a `PM-run` line by hand for each one (0133, 0142 to 0144).

- **One answer to "which programme runs this braid"** (`src/braids/sprinters.ts`). `tieSprinters` puts the sprinter braids on each running plan, and `readPlans`, `readPlansSync`, the trace's `programmeMap` and the demo read plans through it. `tiesBraid` and `planOfBraid` answer "a row first, then a sprinter". A row in any plan wins over a record, and the newest record wins over older ones. A record without `role` or `pm`, or whose PM thread no running plan names, ties to nothing. The readers that used `plan.rows` now use them: `pmThreadOf` (the stall nudge, reminders, the waits' addressee, T3 requests to the PM), `runByProgramme`/`throughPm` (forwards in the panel), `whoLine`, the card's 🧭 tag (`toDetail`), `openBraids` (the programme hold in the board's Hold, `braid pause --programme`, the plan's own hold and the wake's `programmeHeld`; a sprinter item that reads Done, its PR merged and its record still kept for the day, is not open there, as done rows aren't. Done is read as braid reads it (0075: the merged PR, whatever the brief says): the board marks it (`markDone`) from its braids' statuses over the PRs it read (`readInputs`) and its Hold from the cards; `braid pause --programme` from `live()`), the programme model's `braids` (N running, the stall, Only these, forwards, the resume) and `programmeOfBraid`.
- **`--to pm` without the brief line.** `braid ask` and `braid handover --to pm` fall back to the newest sprinter record's PM. With neither source, the refusal stays and names both.
- **`braid clean`** keeps a merged sprinter's record on the day of its merge (`keep the record of …: … merged today`) and drops it on a later clean. The fast-lane cap already freed a slot at the merge (`live`); that is unchanged.
- **`braid launch --role sprinter`** warns on stderr, and still prints the launch, when no running plan has the `--thread`. It refuses (exit 1, no record, no JSON) while a worktree has `braid/<id>-<slug>` checked out, naming the folder and how to free it.
- **The Sprinters section** (`SprinterItem` in `src/board/programme.ts`; `SprintersSection` in `web/src/App.tsx`), as the approved mockup, with 🏃 in place of ⚡. It sits on the programme's card, in its details and in its phone strip card. It is collapsed by default to "▸ 🏃 Sprinters n", with "1 waits for your merge" in amber when one does. Opened, it shows id, title, ↗ to the sprinter's thread (the item's coordinator) and the state: waits for your merge, running, or done today. An item Done before today drops out, and an item that also has a row shows as that row only. The open state is remembered per programme and shared by the card and the details. On the phone, a Working programme's line gains "🏃 n, k to merge".
- **The demo** has three sprinters of working-product (0028 running, 0029 handed over for your merge, 0030 merged today).
- **braid-pm "Fast lane"**: sprinters need no plan row and no `PM-run` line. The story's branch is pushed and left checked out nowhere. It also explains what the launch's warning means. `references/plan-format.md` says a sprinter's launch record ties a braid as the rows do. The fast-lane reference has no PM-side text about rows, so it is unchanged.

## Validation

- New `test/sprinters.test.ts` (11 tests) covers:
  - ties, row-wins, no-tie cases and older records;
  - per-behaviour reach (`pmThreadOf`/`addresseeOf`, `runByProgramme`/`throughPm`, `whoLine`, `openBraids`/`holdsOf`/`programmeHeld`, the programme's `braids` and `programmeOfBraid`);
  - the CLI's tied plans and trace map;
  - `--to pm` from the record, with the refusal kept;
  - a Done sprinter item is not open: the programme hold skips it and `programmeHeld` isn't fooled by it;
  - on the board, a sprinter whose PR merged while its brief still says To Do is marked done by `readInputs`, and the board's programme Hold leaves it out;
  - `braid pause|resume --programme` on a sprinter without a row, leaving one whose PR merged (brief To Do, GitHub stubbed) alone;
  - `mergedToday`;
  - the section's items and states.
- Run against the old `src` (fc2409b7), 6 of 9 fail (log, Measured).
- `test/launch.test.ts` gains the warning and the checked-out refusal. `test/reviews.test.ts` gains clean's same-day keep and next-day drop with a fixed clock.
- Updated: `test/pm-requests.test.ts` (the refusal's new words), `test/marks.test.ts` and `test/t3.test.ts` (the demo's three new braids).
- Screenshots of the built panel on the demo, desktop and phone, collapsed and opened, are in `run/`.

Docs updated:
- `docs/board.md` (Programmes: a new "Sprinters" paragraph and the `sprinters` field of `/api/board`'s programmes; Marks and Only these mention sprinters);
- the braid-pm skill's `references/plan-format.md` (a sprinter's record ties a braid too);
- `docs/cli.md` (`braid launch --role sprinter`'s refusal and warning, `--to pm`'s fallback, `braid clean`'s retention);
- `docs/decisions.md` (D0134.1) and `docs/decisions-history.md`;
- the CLI help line of `braid launch` (`src/cli.ts`);
- the mockup (`docs/design/board-mockups/sprinters.html` and `.png`, now with 🏃).

Checked and unchanged:
- `README.md`: its fast-lane line stays true.
- `docs/getting-started.md`, `docs/autonomy.md`, `docs/development.md`, `docs/braids-format.md` (the record's fields are unchanged), `docs/roadmap.md`, `docs/npm-distribution.md`.

Open: none.

## Verified

- Behaviour tests fail on the old code: log, Measured, 2026-12-06 (6 of 9 fail against fc2409b7's `src`).
- Gate: `npm run verify -- -Tests <64 files>` (`gate-tests` list: every test that loads a changed module, the demo or the skills, plus `cli.test.ts` and `start-clean.test.ts`). The picker suggested every test (`src/cli.ts` shared, `web/src/App.tsx` unclassified); per `BRAID.md` the full suite is left to CI. Added beyond imports: `cli.test.ts` (the help text) and `start-clean.test.ts` (clean). Dropped: the trace-metrics, stats and inbox families, which don't read plans, records or the demo.
- The first gate run: 819 tests, 815 pass, 4 fail. All 4 were demo expectations moved by the three new demo braids (request codes, lane list, Done count, braid count). All are fixed.
- Gate rerun (head before this report): 64 files, 819 tests, 818 pass, 1 fail, 1860 s, every other step green. The one failure is `test/board-async.test.ts` "/api/session answers within a second while a read's git calls take seconds" (13 s). That timing test ran on a loaded machine, where unrelated tests took 30 to 80 s. The branch doesn't change that file, it passed in the first run, and rerun alone it passes 5 of 5 (`node --test test/board-async.test.ts`).
- The review's fix (a merged sprinter is not open): its three regression tests (pure, the board path with a To Do brief and a merged PR, the CLI path the same) fail 3 of 12 on 32dfb475 and pass 12 of 12 after (log, Measured, 2026-12-07). Gate on the 16 test files the fix touches (`sprinters`, `holds`, `pauses`, `board-failure`, `board-hold-go`, `board-hold-all`, `board-steer`, `coordinate`, `pm-requests`, `held-lane`, `programmes`, `board-wake`, `board-sprinter`, `lanes`, `marks`, `t3`): docs gate, typecheck and build pass, 273 tests, 273 pass, 394 s. The round before (docs and the plan format) passed 259 of 259 on 17 files.
- Screenshots: `run/desktop-collapsed.png`, `run/desktop-opened.png`, `run/desktop-details.png`, `run/phone-strip.png`, `run/phone-details-collapsed.png`, `run/phone-details-opened.png` (`braid board --demo`, headless Chrome at 1700×1050 and 390×844).
- `braid check`: passes (see the gate's docs step).

## Assumed or not checked

- inferred: the limit-pause resume through the PM reaches a sprinter item. `resumeOf` reads the programme's open cards, which now include the sprinter braids (the `braids` test). No separate resume test.
- inferred: the board's own read of `.braid/reviews.json` at each refresh (`readPlans`) is cheap: one small local file, read as `fixCoordinators` already reads it. Not measured.
- inferred: an older plan's own `hold:` (the fallback before hold records, 0086/H) read outside the board's inputs (`holdsAt` in the CLI, the wake's `heldNow`) still lists a merged sprinter as held; nothing is written for it and such plans are no longer written. Not changed.
- inferred: `braid pause --programme` reads GitHub once (`gh pr list`) only when the programme has a tied sprinter; without GitHub a merged sprinter counts as open, as in `braid list`.

## Impact

- components: the `braid` CLI (`braid launch --role sprinter` warns and refuses; `--to pm` falls back to the record; `braid clean` keeps a merged sprinter's record for its day), the board (a programme runs its sprinter braids; the Sprinters section on the panel, details and phone strip; the demo's three sprinters), the braid-pm skill's Fast lane and its plan format reference.
- data: `.braid/reviews.json` is read by more readers (plans, trace) and its sprinter records live one day longer; its format is unchanged.
- upgrade: older records without `role` or `pm` tie to nothing; existing interim plan rows and `PM-run` lines keep working and win over a record.
- docs: `docs/board.md` (with the `sprinters` API field), `docs/cli.md`, `docs/decisions.md`, `docs/decisions-history.md`, the `braid launch` help line, the sprinters mockup.
- client communication: running PMs learn after the merge into `main` that they no longer add a `(sprinter)` row or a `PM-run` line, and that a sprinter's story branch must not stay checked out (the PM's news of a skill change).

For later items: the PM's interim `(sprinter)` rows in `pm/autonomous-dev-machine` can go once this merges (the PM's file).
Needs the user: none. The PR changes the braid-pm skill, so the user merges it.
