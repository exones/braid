# 0132/G report: baselines and the Control view

## What changed

- **Baselines, with no trace schema change.** `braid stats baseline save <name> --since <date> [--until <date>] [--programme <slug>] [--project <name>]`, `baseline list` and `baseline delete` keep a name, a scope and a period of whole local days in `~/.braid/baselines.json` (next to `trace.json`). The trace database is not touched: `SCHEMA_VERSION` stays 1 and trace migration 2 stays free (for 0135). Why a file and not a table: a baseline is a definition, the numbers are read from the calls each time, so a price change or a late collect shows on both sides alike.
- **`braid stats compare <name> [--since --until --programme --project --json]`** (`src/trace/compare.ts`, `src/commands/stats-compare.ts`). Five metrics as daily series (effective usage per day, as a share of the weekly window when calibrated; coordination ratio; cold re-read share; cache hit rate; usage per merged strand), each side with median, range and day count, and a verdict. Better or worse only when the two ranges do not overlap, the median moves more than the baseline's own day-to-day spread (max minus min) and more than 5% of its median, with at least 5 days with a figure on each side; else can't decide, with the reason. Periods with another day count or scope get no verdict and are named; a different weekday mix, an overlap with the baseline and a baseline whose days have no calls are noted.
- **The Control view** on the Metrics page (`web/src/MetricsControl.tsx`, `GET /api/metrics/control`, `#/metrics?tab=control&baseline=<name>`), following mockup section 4: one row per metric, gray before and blue after ranges with the median dot, the verdict at the right, and a table with the numbers and the reasons. Its verdicts come from the same `compare()`; a test pins them equal to the CLI's.
- **From the PM's live check of #502:** `braid stats --window` now says when its range starts before the current window began (one factor, the current window's, is applied to the whole range, which is how 7 days could total 100.5%); the calibration's quartiles are now weighted by the usage each stretch saw, so a short stretch cannot set the spread far from the point.
- `mergedStrandSpend` is split out of `costPerMergedStrand` (same behaviour) so the daily series and the tier table count a strand's usage one way.

## Why

The user's goal for the braid: keep the metrics as a control for later changes. A saved period, compared like for like with the noise stated and "can't decide" possible, is the braid-experimenter method applied to the board's own numbers.

## Validation

See Verified. Real-data run on a VACUUM INTO copy of the user's trace database (never the real file), temporary USERPROFILE: baseline "week of Nov 23" against Nov 30 to Dec 6 gives can't decide on all five metrics (every pair of ranges overlaps). Final screen: `~/.braid/artifacts/agento/0132/control.png` (shown in the final message). Deviation from the mockup, named: each row's scale runs over the two ranges with a margin instead of from zero, because a rate at 97% to 99% was one dot on a zero-based scale; the mockup's data was illustrative, its layout is kept. The mockup's rows (usage, coordination, cold re-reads, per merged strand) gain the cache hit rate.

## Docs

Updated: `README.md`, `docs/cli.md` (baseline and compare), `docs/board.md` (Control view, endpoint, address), `docs/decisions.md` (D0132.6), the CLI help text in `src/cli.ts`. Unchanged: `docs/getting-started.md`, `docs/autonomy.md` (not about stats), `docs/development.md`, `docs/braids-format.md`, `docs/roadmap.md`, `docs/npm-distribution.md`.

## Impact

- `src/board/route.ts`: `MetricsRoute` gains `baseline` and the tab `control`; the only users are `web/src/Metrics*.tsx` and two route tests, updated.
- `src/trace/calibrate.ts`: the quartiles (`low`, `high`) are usage-weighted; the factor is unchanged. Users: `braid stats --window`, the Overview tile; the spread shown can move on data with short stretches.
- `src/trace/metrics-items.ts`: refactor, same output (its tests pass).
- `/api/metrics` answers are keyed by `baseline` too.

## Verified

- Clear change reads better, a baseline against itself reads can't decide on every metric (the known bad case, with 7 days with figures on the checked metrics), 7 days against 3 and another programme are named and give no verdict: `test/stats-compare.test.ts`, passing.
- Trace schema version stays 1 and the database file is byte-identical after a save and a compare: the same test file (`SCHEMA_VERSION`, `meta.schema_version`, no baseline table, file bytes and mtime).
- Control view equals `braid stats compare`: the same test file; screen from the real-data copy: `~/.braid/artifacts/agento/0132/control.png`; CLI output on the same copy in the log entry of 2026-12-06 (Measured).
- Calibration weighting and the `--window` note: tests in `test/stats-compare.test.ts`.
- Gate: `npm run verify -- -Tests test/stats-compare.test.ts,test/metrics-page.test.ts,test/stats.test.ts,test/trace-calibrate.test.ts,test/trace-metrics.test.ts,test/trace.test.ts,test/cli.test.ts,test/request-gaps.test.ts,test/programmes.test.ts`: docs-gate passed, 83 tests, 83 pass, 0 fail, 45 s (`~/.braid/artifacts/agento/0132/gate-G.log`). The suggestion was "every test" (shared `src/cli.ts`, unclassified `web/`); I ran the set above instead: the stats, metrics-page, calibration, trace and CLI tests that the change reaches, plus the two route-test files. CI runs the full suite. `npm run typecheck` and `npm run build` pass.

## Assumed or not checked

- assumed: a baseline's days still in the database; retention (180 days) can prune them, and `compare` then says the baseline has no calls rather than deciding.
- inferred: "usage per day as % of the weekly window" is large on the real data (22% per day, over 100% per week) because the current window's factor is applied to every day; verdicts do not depend on the factor (same factor both sides), and the output says so. The calibration itself was not changed beyond the weighting.
- not checked: the page's dark theme and phone width for the Control view (colours use the existing tokens).
- not checked: the real `~/.braid/baselines.json` flow on the user's own board; the proof used a temporary home.

## Open

No review bots have run yet. 

For later items: a skill line on `braid stats compare` (proposal, skills untouched here); an after-period picker in the Control view (it compares the last N days now; the CLI takes `--since --until`).

Needs the user: none.
