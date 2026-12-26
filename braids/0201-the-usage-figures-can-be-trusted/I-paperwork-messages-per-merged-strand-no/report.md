# Report: Paperwork: messages per merged strand, no reacting share

## What changed

- New figure `paperwork`: messages between the PM and the coordinators sent through T3, per strand merged in the range, with both numbers, in all and by programme. It is a tile beside the coordination ratio and `braid stats --metric paperwork`, both saying in the same words what is counted and that it doesn't judge whether a message was needed. No merged strand reads "no data".
- The reacting share is gone from `braid stats`, its help and the figures' code; it was never on the page. `--metric reacting` answers like any unknown name. What only it read in `claims.ts` went with it.
- `communication` says that a board question and the message that carried it count as two when both are stored.
- A message counts for the programme and project of its coordinator, whose strands it is divided by, so each counts once. On the copy about one message in eight goes between a PM and a coordinator of different programmes.
- No schema change, nothing written: the new code only reads.

![The tile, on made-up data](pictures/tile.png)

## Why

The user wants to see whether passing messages around makes more paperwork than needed. The share of usage spent reacting also counted the useful work a message unblocks (D0201.7).

## Validation

Change 1, the check on a copy, came first: over 2026-12-18 00:00 to 12-25 13:30 UTC the copy held 1,456 messages from coordinators to PMs and 1,207 from PMs to coordinators (earlier: 1,466 and 1,223), with the stored roles equal to the threads' and a programme on both sides of every one. The count holds, so the figure was built.

On the same copy, 2026-12-19 23:00 to 12-26 23:00 UTC (the page's last 7 days):

| | messages | merged strands | per strand | page | `braid stats` | by hand |
| --- | --- | --- | --- | --- | --- | --- |
| programme Y (another project) | 140 | 7 | 20 | 20 | 20 | 140 over 7 |
| programme X | 1,043 | 140 | 7.45 | 7.45 | 7.45 | |
| all | 2,707 | 265 | 10.22 | 10.22 | 10.22 | |

The page's column is what `metricsView`, the function behind `/api/metrics`, gave for the copy. By hand: a plain query for programme Y gave one coordinator's 68 messages; the other 72 are of a coordinator whose stored row carries another programme while its title-tied row says Y, so it needs the one-programme-per-thread rule of 0201/B. The 7 strands were listed from the merged pull requests of the braids in the programme's plan and its change log.

Page speed: an uncached-answer view of 7 days with the range before, repeated on the copy, takes about 55 to 130 ms more with the figure than without (320 to 340 ms without for one programme, about 2,050 ms for all). Indicative: the machine was not quiet. The threads are kept until the database file changes, as the weekly allowance is.

Docs, from `docs` in BRAID.md: updated `docs/cli.md`, `docs/board.md`, `docs/getting-started.md`, `docs/decisions.md` (D0201.7 added; D0201.3 and D0132.7 marked) and the help in `src/cli.ts`. Unchanged: `README.md`, `docs/autonomy.md`, `docs/development.md`, `docs/braids-format.md`, `docs/roadmap.md`, `docs/npm-distribution.md`.

For later items:
- A coordinator thread can carry two programmes on its two rows (an inferred one beside a title-tied one); seen on one coordinator of another project. The figures pick the stronger tie, the stored row stays.

Needs the user: none

## Impact

- components: the `braid` CLI (`stats --metric paperwork` new, `reacting` gone; `--metrics` follows) and the board's Metrics page (a sixth tile). `mergedInRange` is now the one filter for merged strands (`cost-per-strand`, By braid, the new figure; `rg "mergedInRange"`); `claimsOf` no longer returns the calls only the reacting share read (`rg "claimsOf"`: `communication` alone). The comparison of baselines does not read `METRICS` entries changed here.
- docs: `docs/cli.md`, `docs/board.md`, `docs/getting-started.md`, `docs/decisions.md`, the `stats` help.
- client communication: the README needs nothing; a script that asks for `--metric reacting` now gets an error.

## Verified

- Type check passes: `npm run typecheck` (`tsc` on both projects), exit 0, no output, on the final code.
- `test/trace-figures.test.ts`: 9 tests, 9 pass (a message in each direction, between coordinators, to a worker, a question whose message is stored, another programme's, no merged strand, the tile and `braid stats` in the same words, `reacting` unknown).
- The counts above: log, 2026-12-26, the two `Measured:` entries.
- No `reacting` left in `src` or `web/src`: `rg -i reacting src web/src` finds nothing.
- No write to `messages` in the diff: the only new statements are `SELECT`s.

## Assumed or not checked

- assumed: the other test files pass, `test/trace-metrics.test.ts` with its reacting lines removed included: CI runs them.
- not checked: who the threads of unknown role are that PMs exchanged messages with (about 225 in the window). If some were coordinators, the figure is that much low.
- inferred: a message that carries a board question is stored as the question only, so it is not counted (the collector's rule).
- not checked: the live page on the real database; the installed braid is older.
