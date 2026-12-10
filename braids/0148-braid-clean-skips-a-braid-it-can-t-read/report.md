# Report 0148: braid clean skips a braid it can't read

## What changed

- `braid clean` (dry run and `--yes`) no longer stops when one braid or strand folder of the working tree can't be read. It prints `skip <folder>: can't read <file>: <reason>; its worktrees and branches are kept` and handles the rest as before.
- The smallest failing unit is left out: a strand with no or a bad `brief.md` leaves out that strand; a braid whose own brief fails leaves out that braid. Only `FormatError` is skipped; other errors still stop clean.
- "Every worktree and branch of that braid" in the Goal means the skipped item's: a readable sibling strand is still cleaned.
- An item skipped in the working tree is also not added back from its own branch copy (`loadLiveBraids` filters branch refs of a skipped braid or strand when given `skipped`); the branch copy is only read for the items that were read.
- Skipped items are absent from the cards, so clean never judges their worktrees and branches. The final sweep keeps them (`keep …: the branch of <id>, which no brief here describes`), and they are not added to the cleanup request.
- Shared code: `loadTree`, `loadBraid` (`src/braids/store.ts`), `loadLiveBraids` (`src/braids/branches.ts`) and `read` (`src/commands/coordinate.ts`) take an optional `skipped` list. Without it they behave as before; only `cleanCommand` passes one.

## Why

One strand folder with only `report.md` on `main` made `braid clean` throw `file is missing` and remove nothing for the whole repository.

## Docs

`docs/cli.md` (the `braid clean` row) says what clean does with an unreadable folder. No other doc is affected; `docs/decisions.md` needs no row (no user decision).

## Verified

- A strand folder with only report.md is skipped, other safe worktrees removed: `test/clean-unreadable.test.ts` tests 1 and 2; run on the old code they fail with `FormatError: file is missing` and `expected front matter starting with ---`, on the new code they pass (3 of 3).
- A non-FormatError still stops, and the smallest unit is skipped: third test in the same file (a `Tree` whose `read` throws a plain error).
- Round 2 (PM live check at dfb48729: a strand missing its brief in main's tree came back from its merged branch and was removed after its skip line): new test `a strand unreadable in the working tree is not added back…` fails at dfb48729 and passes after the fix; it also cleans a readable sibling (A).
- Gate: `npm run verify` suggested 115 of 130 test files and stalled after about 10 minutes with no output for 50 minutes (stopped; which test hung is not known); the targeted set `branches, clean-*, coordinate, start-clean, start, wait` ran with `node --test`: 115 tests, 0 fail after round 2 (see the log). `tsc -p tsconfig.build.json` clean. The rest is CI's full suite.

## Assumed or not checked

- not checked: the full suite locally (see the gate line); CI runs it.
- inferred: `list`, `status` and the board are unaffected, because they call the loaders without `skipped` (same code path as before).

## For later items

- `braid list`, `status` and the board still fail on an unreadable folder; they could opt in to the same lenient load and show the item as "unreadable".

## Needs the user

none

## Impact

- components: `braid clean` output gains `skip <folder>` lines; the shared loaders gain an optional parameter, with `rg` hits for `loadTree|loadBraid\(|loadLiveBraids|read\(` showing every other caller passes nothing.
- docs: the `braid clean` row in `docs/cli.md`.
