# 0201/E report: docs, the usage figures can be trusted

## What changed and why

The strands updated the docs as they went; this strand closes what was left and puts how to read the figures in one place. No behaviour changes: docs, one help line and the repair's printed text.

- **One place:** [Reading the figures](../../../docs/cli.md#reading-the-figures) in `docs/cli.md`: the coordination ratio, the date it changed, that it also gets lower when workers waste more, to read it week by week beside usage by role and per merged strand, the figures per merged strand, points over several windows, weights, what is left out. The board, getting-started and README link it.
- **Repair** (`docs/cli.md`): going back also loses the limit snapshots and the pace's decision log; the backup is at the repairing braid's schema, so an older braid can't read it; a second run can find work in one rare case.
- **Repair's text** (`src/trace/repair.ts`): names the same losses.
- **Scratch homes** (`docs/cli.md`): `trace.json` holds the database's full path.
- **PM titles** (`docs/cli.md`): the title also outranks an already tied session where a plan lists the row's braid number.
- **Help** (`src/cli.ts`): unknown role is on neither side; what `cost-per-strand` counts.
- **Decisions:** D0132.6 points to D0201.5; one dated line in `docs/decisions-history.md`. No new decision row: D0201.1 to D0201.7 hold what the braid decided.

## Words: page, help, docs

| Figure | Page | Help | Docs |
| --- | --- | --- | --- |
| Coordination ratio | "PM + coordinators per unit of all other work", "of unknown role on neither side" | "PM + coordinators per unit of all other work, unknown role on neither side" | the PM and the coordinators divided by all other work; unknown roles on neither side |
| Messages per merged strand | "messages between the PM and the coordinators sent through T3 ... it doesn't judge whether a message was needed" | the same words | the same words |
| Usage per merged strand | "Per merged strand (own threads)", "without coordinator and PM" | "a merged strand's own threads, without coordinator and PM" | "the merged strand's own threads, without its coordinator and PM" |
| Weekly share | "points of the weekly allowance, over n windows" | "points of the Claude weekly allowance", "over n windows" | points, over several windows |
| Other computer | "Not included: N runs of agents on another computer" | "how many runs of agents on another computer are not included" | the page's words |

## Docs checked

- Updated: `README.md`, `docs/cli.md`, `docs/board.md`, `docs/getting-started.md`, `docs/decisions.md`, `docs/decisions-history.md`, the CLI's help text.
- Unchanged, nothing untrue in them: `docs/autonomy.md`, `docs/development.md`, `docs/braids-format.md`, `docs/roadmap.md`, `docs/npm-distribution.md`.
- The brief's "schema version 1" in `docs/cli.md`: already gone (0201/D); it names no number.

## Open

- The repair's printed text still calls the backup "The database as it was" and doesn't say that an older braid can't read it (leftover 2026-12-26-h0il); only the docs say it.

For later items: none

Needs the user: none

## Impact

- components: the `braid` CLI's help text and the text `braid trace repair --write` prints. `rg` over `test` finds no assertion on either changed sentence.
- docs: the files above.

## Verified

- Type check (the worker gate): `braid gate`, `tsc -p tsconfig.json --noEmit && tsc -p web/tsconfig.json --noEmit`, exit 0.
- The repair's tests: `braid gate -- npm run test -- test/trace-programmes.test.ts`, tests 18, pass 18, fail 0.
- Links: `node scripts/check-markdown-links.mjs . README.md docs/cli.md docs/board.md docs/getting-started.md docs/decisions.md docs/decisions-history.md` reports none broken.
- What the new sentences say, read from the code: `src/trace/repair.ts` (`openTrace` migrates before the backup is made), `src/trace/tie.ts` (`planTies`, the order of its passes), `src/trace/config.ts` and `src/commands/trace.ts` (the stored path is absolute).

## Assumed or not checked

- assumed: the full suite passes on Windows and Ubuntu; CI runs it.
- inferred: the second-run case follows from the order of `planTies`' passes (leftover 2026-12-26-bf2a); it was not reproduced.
- not checked: nothing was run against a trace database.
