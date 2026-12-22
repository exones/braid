# 0132/B report: Effective usage, braid stats and the first chart

## What changed

- `src/trace/stats.ts`: the price in force per call (exact model name over prefix, then the latest `since` not after the call's day), effective usage per call, grouping by role, braid, strand, thread, model or day with each row's share, and the daily-by-role view. It opens the database read-only and never creates it.
- Seed prices (inside schema version 1, no migration 2): a cross-model scale, Sonnet input = 1, Opus and Fable 5/3, Haiku 1/3, and in each family read 0.1, writes 1.25 and 2, output 5.
- `braid stats [--by ...] [--since] [--until] [--project] [--programme] [--json]` and `braid stats sql "<select>"` (read-only connection; a write is refused).
- Board: `GET /api/metrics`, the `#/metrics` page with the stacked per-day chart by role (legend, tooltip per bar, programme and range filters), a daily totals table, and a `Metrics` link in the header. With tracing off the page says to run `braid trace on`.
- `braid trace collect` ties threads that were only inferred to their programme from the `pm/*` plans of the checkout it runs in, so the programme filter works on backfilled data (without it the user's data had no programme at all).

## Why

The second half of 0132's first increment: from the calls 0132/A collects, show what the work costs by price-weighted usage, in the terminal and on the board.

## Validation

See Verified. The final screen, on the user's real transcripts (programme autonomous-dev-machine, last 7 days, read into a temporary trace database so `~/.braid` was untouched):

![Metrics page](run/metrics-page.png)

Its daily totals equal `braid stats --by day --programme autonomous-dev-machine --since 2026-11-29` (`run/stats-by-day.txt`): 94.25M, 100.99M, 11.97M, 7.40M, 44.25M, 49.85M, 13.80M; total 322.52M.

## Docs

- Updated: `README.md` (tracing bullet), `docs/cli.md` (`braid stats` rows, `prices` and programme tie in Tracing), `docs/board.md` (new Metrics section), `docs/decisions.md` (D0132.2), the CLI help in `src/cli.ts`.
- Checked and unchanged: `docs/getting-started.md`, `docs/autonomy.md`, `docs/development.md`, `docs/braids-format.md`, `docs/roadmap.md`, `docs/npm-distribution.md`.

## Open

- The family scale is an assumption (list-price ratios; Fable priced like Opus). A later `since` row corrects it.
- PM threads whose title names no programme slug stay untied, so their usage is not in a programme's chart (the coordinators and workers are).
- The tie uses the plans of the checkout `collect` runs in; the board's child collect runs in the board's working directory.
- The temporary braid home used for the live check is `%TEMP%\live-home` (a copy of calls; no text), to delete by hand.

For later items: 0132/D adds "% of the weekly window"; the chart's y axis is in raw effective usage until then.
Needs the user: none

## Impact

- `SEED_PRICES` (`src/trace/db.ts`): only the values; used when a database is created. A database already created by 0132/A keeps its equal-weight rows (nothing shipped to main yet).
- `src/trace/record.ts`: `programmeOf` now goes through the new `programmeMap` (same result); `launch --child` is unchanged.
- `parseHash` (`src/board/route.ts`): `#/metrics` is no longer read as an item id; no other hash changes. Pinned by a test.
- `braid trace collect`: now also runs `tieProgrammes` (reads Git refs of the cwd; any failure is counted like other trace failures).
- `src/cli.ts`: a new `stats` command and its help line; nothing existing changes.

## Verified

- Price in force and unpriced models: `test/stats.test.ts` "the price in force ..." and "a database with two price rows ...". Two price rows for one model, calls either side of the date give 750 + 1350, the unpriced model is listed and counted at the default.
- `braid stats` by every dimension, shares, `--json`, programme and project filters, tracing off: tests in `test/stats.test.ts`.
- `braid stats sql`: SELECT answered; `DELETE`, `UPDATE`, `DROP`, `WITH ... DELETE`, a second statement, `ATTACH` and `PRAGMA` are refused with a non-zero exit and the row count stays 6.
- Board API and page data: tests "the Metrics view ..." (every day present, daily totals equal `braid stats --by day`) and "GET /api/metrics ..." (HTTP, with tracing on and off).
- Live: 101,708 calls read from the real transcripts in 31 s into a temporary database; 369 threads tied to autonomous-dev-machine; page screenshot and totals above. The demo board served the page (`--demo` does not run the collector).
- Gate: `npm run verify -- -Tests test/stats.test.ts,test/trace.test.ts,test/board-route.test.ts,test/board.test.ts,test/cli.test.ts,test/usage.test.ts,test/launch.test.ts,test/title.test.ts,test/branch-only.test.ts,test/git-pin.test.ts`: exit 0, 84 tests, 84 passed, 0 failed, 55 s. The picker suggested every test (`src/cli.ts` is shared, `web/` unclassified); I ran the new tests plus those reaching the changed CLI, board, route, trace and launch/title code. CI runs the full suite.

## Assumed or not checked

- assumed: the family price scale (above).
- not checked: the running board's own ticker collecting (no live board with tracing was started; the demo board doesn't collect). The tick is covered by 0132/A's injected-starter test.
- not checked: the page on a phone width and in a dark theme; Linux (CI runs it).
