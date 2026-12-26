# 0201/E report: docs, the usage figures can be trusted

## What changed and why

The strands updated the docs as they went; this strand closes what was left and puts how to read the figures in one place. One behaviour change, decided by the coordinator after the review: usage per merged strand now leaves out coordinator and PM usage for every story.

- **Fix** (`src/trace/metrics-items.ts`): a story without strands shares its braid number with its coordinator and PM threads, so their usage was in its figure, against what D0201.4, the page, the help and the docs said. `mergedStrandSpend` now skips calls of the coordination ratio's roles (`COORDINATION_ROLES`). Unknown roles stay counted. A story with only such usage is listed under "no calls". It holds for the page's tile, `--metric cost-per-strand` and `stats compare`; a saved baseline holds only its period, so it is computed anew.

- **One place:** [Reading the figures](../../../docs/cli.md#reading-the-figures) in `docs/cli.md`: the coordination ratio, the date it changed, that it also gets lower when workers waste more, to read it week by week beside usage by role and per merged strand, the figures per merged strand, points over several windows, weights, what is left out. The board, getting-started and README link it.
- **Repair** (`docs/cli.md`): going back also loses the limit snapshots and the pace's decision log; the backup is at the repairing braid's schema, so an older braid can't read it; a second run can find work in one rare case.
- **Repair's text** (`src/trace/repair.ts`): names the same losses, and says the backup is at this build's schema, so an older braid can't read it. When the backup is made is unchanged (leftover 2026-12-26-h0il).
- **Scratch homes** (`docs/cli.md`): `trace.json` holds the database's full path.
- **PM titles** (`docs/cli.md`): the title also outranks an already tied session where a plan lists the row's braid number.
- **Help** (`src/cli.ts`): unknown role is on neither side; what `cost-per-strand` counts.
- **Decisions:** D0132.6 points to D0201.5; one dated line in `docs/decisions-history.md`. No new decision row: D0201.1 to D0201.7 hold what the braid decided.

## Words: page, help, docs

| Figure | Page | Help | Docs |
| --- | --- | --- | --- |
| Coordination ratio | "PM + coordinators per unit of all other work", "of unknown role on neither side" | "PM + coordinators per unit of all other work, unknown role on neither side" | the PM and the coordinators divided by all other work; unknown roles on neither side |
| Messages per merged strand | "messages between the PM and the coordinators sent through T3 ... it doesn't judge whether a message was needed" | the same words | the same words |
| Usage per merged strand | "Per merged strand (own threads)", "without coordinator and PM" | "a merged strand's own threads, without coordinator and PM" | the same, and that unknown roles count |
| Weekly share | "points of the weekly allowance, over n windows" | "points of the Claude weekly allowance", "over n windows" | points, over several windows |
| Other computer | "Not included: N runs of agents on another computer" | "how many runs of agents on another computer are not included" | the page's words |

## Docs checked

- Updated: `README.md`, `docs/cli.md`, `docs/board.md`, `docs/getting-started.md`, `docs/decisions.md`, `docs/decisions-history.md`, the CLI's help text.
- Unchanged, nothing untrue in them: `docs/autonomy.md`, `docs/development.md`, `docs/braids-format.md`, `docs/roadmap.md`, `docs/npm-distribution.md`.
- The brief's "schema version 1" in `docs/cli.md`: already gone (0201/D); it names no number.

## Open

- The By braid table's "usage per merged strand" column is another figure, the row's whole usage (coordinator and PM included) over its merged strands. Unchanged; the docs now say so.

For later items: none

Needs the user: none

## Impact

- components: usage per merged strand is lower for stories without strands, or "no calls" where only a coordinator or PM was traced; strands keep their figure. Readers of `mergedStrandSpend` (`rg mergedStrandSpend src test`): `costPerMergedStrand` (the metric and, through it, the page's tile), `src/trace/compare.ts` (the comparison) and `test/metrics-speed.test.ts`, whose made-up story thread is now a worker. The help text and the text `braid trace repair --write` prints changed; `test/trace-programmes.test.ts` splits on "Corrected.", which stays.
- data: nothing stored changes.
- client communication: a figure per merged strand noted down before 2026-12-26 doesn't compare.
- docs: the files above.

## Verified

- Coordinator and PM usage is left out, unknown roles stay: the new test in `test/trace-metrics.test.ts` failed on the code before (`[["M", 3, 309200]]` for `[["M", 2, 8500], ["no calls", 1, null]]`); after the change the file is 10 tests, 10 pass.
- Type check (the worker gate): `npm run typecheck`, `tsc -p tsconfig.json --noEmit && tsc -p web/tsconfig.json --noEmit`, exit 0. Run without `braid gate`, which would have recorded an event in the trace database while the coordinator had it off limits.
- Before the fix round, on 777beb71: `test/trace-programmes.test.ts`, 18 of 18 pass (the repair's text changed once more since).
- Links: `node scripts/check-markdown-links.mjs . README.md docs/cli.md docs/board.md docs/getting-started.md docs/decisions.md docs/decisions-history.md` reports none broken.
- What the sentences say, read from the code: `src/trace/repair.ts`, `src/trace/tie.ts` (`planTies`), `src/trace/config.ts`, `src/trace/metrics-items.ts`.

## Assumed or not checked

- assumed: the full suite passes on Windows and Ubuntu; CI runs it.
- not checked here: `test/metrics-speed.test.ts` after its one-word change; CI runs it.
- inferred: the second-run case follows from the order of `planTies`' passes (leftover 2026-12-26-bf2a); it was not reproduced.
- not checked: no real data; the fix was tried on made-up data only.
