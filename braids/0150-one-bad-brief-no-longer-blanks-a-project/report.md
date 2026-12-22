# Report 0150: one bad brief no longer blanks a project

## What changed

- The board reads every braid and strand it can. An item whose brief.md can't be read (a status braid doesn't accept such as `In Review`, broken front matter, a strand folder with only `report.md`) is kept as a stand-in and shows as a Needs You card: "Brief can't be read: <file>: <reason>. Run braid check and fix it". The card takes its id from the folder and its title from the front matter when that gives one, else the folder name. A strand shows under its braid; a braid with an unreadable own brief still shows its readable strands.
- Loader: `loadTree`, `loadBraid`, `loadLiveBraids` and `loadLiveBraidsAsync` take a `keep` flag beside 0148's `skipped` list; only the board passes it (`src/commands/board.ts`). `braid check`, `list`, `status` and `clean` are unchanged. Only `FormatError` is kept; any other error still fails the read, so `readInputs` no longer swallows the loader's errors when `braid check` has a problem.
- Card: new reason `unreadable` (`src/board/model.ts`, `marks.ts`, push tag). It is an alarm of every read: no request is written, the need has no time, so no push is sent (`forUser`), and it counts in the Needs You count. It is never Done or To Do from a value braid couldn't read: `braidStatuses` and `withStatuses` leave a stand-in alone, and a branch copy doesn't replace it (also for a strand under a braid branch).
- Demo: the `api` sample project has one unreadable strand (`0003/A`) and its "not ready" note.
- Docs: `docs/board.md` (the lane rule after rule 9, and the Not ready list) and `docs/decisions.md` (D0150.1, with the user's words).

## Why

On 2026-12-10 nine strand briefs with `status: In Review` made the board mark a whole project "not ready" with every lane at 0. The user decided the lane: Needs You, best effort.

## Screenshots (demo data, the `api` sample project with one unreadable strand)

The banner still lists the error, and the other cards fill their lanes (3 in Needs You, 1 in To Review, 1 Done):

![banner and lanes](screenshots/banner-lanes-filled.png)

The braid card of 0003 (OpenAPI docs) in Needs You, with the unreadable strand's reason:

![braid card](screenshots/braid-card.png)

## Verified

- A project with an unreadable strand (unknown status; a folder with only report.md) and unreadable braids (no front matter; bad status) keeps every other item in its lane, each unreadable one a Needs You card with its reason, and the count is three more: `test/board-unreadable.test.ts`, test 1 (`readSnapshot` on a fixture repository). Failing on the old code is inferred, not run: the old `readInputs` returned no braids when `braid check` had a problem.
- Title from the front matter, else the folder name (`Bad strand`, `Named braid`, `D-bare`, `0004-nofront`): same test; `loadTree` with `keep` and without: test 3.
- The stand-in isn't replaced by its branch's good copy (the branch says Done) and isn't Done: test 2.
- The banner still lists the error: test 1 (`problems` has `check`); `test/board.test.ts` "a broken brief still serves the board" now expects the one Needs You card; `test/board-projects.test.ts` the demo's `api` project.
- Gate: `npm run verify -- -Tests <73 of the 116 suggested test files + the new one>`: tsc, lint and docs-gate passed, `node --test` 850 tests, 849 pass, 1 fail (`board.test.ts`, which expected zero cards: updated, see above), 22 minutes. After the later changes (`inputs.ts`, demo, tests): `npm run verify -- -Tests` on 15 files (board, readiness, lifecycle, marks, notify, clean-unreadable, coordinate, decisions): 149 tests, 149 pass.

## Assumed or not checked

- not checked: the full suite locally (CI runs it); the 43 suggested test files I dropped as clear misses (usage, trace, metrics, import, wait-only and similar) don't read the changed loader flag.
- inferred: a stand-in under a braid branch's copy of a strand stays (the new guard in `loadLiveBraids`); only covered through the working-tree case in test 2.
- not covered: a folder named wrongly (`<4 digits>-<slug>`), or a number or letter used twice, still has no card; the Not ready note lists it.

## For later items

- `braid list` and `braid status` stay strict; they could show the same stand-in.

## Needs the user

none

## Impact

- components: the board (card, Needs You count, `unreadable` mark), the loaders' optional `keep` flag (`rg "loadTree\(|loadBraid\(|loadLiveBraids"`: every caller but the board passes nothing and behaves as before), `braidStatuses`/`withStatuses` (a stand-in is left alone; items read normally are unchanged).
- data: none written; the card is derived at each read.
- upgrade: none; no format changes.
- docs: `docs/board.md`, `docs/decisions.md` (D0150.1).
