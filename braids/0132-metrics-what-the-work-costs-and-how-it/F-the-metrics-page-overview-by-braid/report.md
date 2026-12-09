# 0132/F report: The Metrics page: Overview, By braid, Thread trace

## What changed

- The board's Metrics page has three views under one set of filters (programme, range, compare with the previous range, provider), kept in the address: **Overview** (five tiles and usage per day by role with your own markers), **By braid** (one row per braid split by role, with strands merged, usage per merged strand, fix rounds and cold re-reads; a click opens its strands and threads) and **Thread trace** (one thread call by call: cost split into cache read, uncached input, cache write and output; the context size on its own chart, same time axis; red bands for idle gaps past the cache lifetime; hand-off, fresh-session, compaction and valve-ask markers).
- The tiles are the metrics of `braid stats --metric` themselves (`src/board/metrics-page.ts` runs the same functions and formats with the same `cell`), so a tile and the command print one number; a metric without data shows "no data: <reason>", never 0.
- `braid trace mark "<label>" [--programme <slug>] [--at <iso>]` writes a marker for the chart ("size valve on"): an `events` row of kind `mark:<label>`, so no schema change. The Overview also marks recorded pauses, resumes and holds.
- New endpoints `GET /api/metrics/drill` and `/api/metrics/trace` next to `/api/metrics` (extended with tiles, markers, braids, providers, compare). `readEffective` got `provider` and `thread` filters and, inside one request, shares identical reads (`sharingReads`); item facts (merged strands, from the briefs and GitHub) are read at most every 5 minutes and a page answer is kept 20 s.
- The page follows the system's light or dark setting (the mockups' tokens as CSS variables); on a phone the charts scroll sideways.
- From 0132/E's re-check: the `reacting` metric's line and its entry in `docs/cli.md` now say a run woken by several messages counts under each (an upper bound, about 1.2x the live figure).

## Why

Goal item 5 of braid 0132: the dashboards the user saw in the mockups, on real data, so the effective usage and the metrics of 0132/B and 0132/E can be read at a glance and drilled into.

## Validation

See Verified. The final screens are under `run/`:

![Overview, desktop, light](run/overview-light.png)
![By braid with 0104 opened, desktop, light](run/by-braid-light.png)
![Thread trace of an everix 0037 coordinator on 2026-11-29, light](run/thread-trace-light.png)
![Thread trace, dark](run/thread-trace-dark.png)
![Overview, 390 px wide, dark](run/overview-phone-dark.png)

Docs checked: `docs/board.md` (the Metrics section rewritten), `docs/cli.md` (`trace mark`, the `reacting` upper bound), `README.md` (the tracing bullet) and the CLI help in `src/cli.ts` updated; `docs/getting-started.md`, `docs/autonomy.md`, `docs/decisions.md`, `docs/development.md`, `docs/braids-format.md`, `docs/roadmap.md` and `docs/npm-distribution.md` unchanged (nothing in them describes the Metrics page or tracing commands this changes).

## Deviations from the mockups

- The Overview chart stays in effective units (as 0132/B's); the percentage of the weekly window is the first tile, because a per-day percentage would count non-Claude usage the calibration does not cover.
- "Per merged strand" shows the mean (usage over the strands merged) with the median by tier in its detail; the metric prints per tier, not one median.
- No "valve 190k / border reset 140k" lines on the context chart: the board's trace endpoint reads the trace database only, not `BRAID.md`. A proposal for a later item.
- The By braid "Per strand" column is the braid's whole usage over the strands it merged in the range (the mockup's arithmetic), which includes the coordinator's usage; stated under the table.
- The Control view (mockup 4) is 0132/G.

## Open

- A request after the 20 s answer cache expires takes about 4 s on the user's 106k-call database (log, Found 2026-12-06): the board's request handler reads synchronously. The first request after 5 minutes also reads the item facts from GitHub (up to about 10 s here).
- The board's frame (header, projects bar) has no dark theme, so in dark the page body is dark and the header stays light. The Metrics page follows the system setting only; there is no theme switch.
- The user's real `events` table holds few events, so the screens show one marker (a `mark` I wrote on the copy) and no hand-off marker; the hand-off marker is proved on the fixture (`test/metrics-page.test.ts`).
- By braid "Strands merged" and the per-strand tile read the checkout and GitHub the board runs in; where they can't, the column shows "–" and the tile says why.
- Gate: the picker suggested every test (shared `src/cli.ts`, unclassified `web/src/*`); I ran 12 explicit files (the new `test/metrics-page.test.ts`, `stats`, the seven `trace*` files, `board-route`, `board`, `cli`) and dropped the rest; CI runs the full suite.

Decisions: no schema change for markers (kind `mark:<label>`, label at most 60 characters, one line); the deviations above.
For later items: 0132/G can add a Control tab by extending `METRICS_TABS` in `src/board/route.ts` and `Metrics.tsx`; `sharingReads` in `src/trace/stats.ts` makes several reads of one range in one request cost one. A skill line about `braid trace mark` is for the final report. A leftover: the threshold lines (valve, border reset) on the context chart.
Needs the user: none.

## Impact

- `Query` in `src/trace/stats.ts` gained `provider` and `thread`, and `readEffective` shares identical reads while inside `sharingReads`: users (`computeStats`, `dailyByRole`, the metrics, `calibrateAll`) pass neither field and run outside `sharingReads`, so nothing changes for them (the existing stats, metrics and trace tests pass).
- `isCold` was extracted from `coldRereads` in `src/trace/metrics.ts` (same condition; `braid stats --metric cold` unchanged, tile and command agree); `cell` in `src/commands/stats-metrics.ts` is now exported.
- `metricsRoute` returns more fields and `metricsHash` takes optional ones; the only users are the Metrics page and `test/stats.test.ts` (updated). `useMetrics` in `web/src/api.ts` changed its signature; its only user is the Metrics page.
- `GET /api/metrics` answers more fields (tiles, markers, braids, providers, compare); existing fields are unchanged.
- `braid trace` gains `mark`; it writes one `events` row. `braid stats`' and the metrics' event-kind groupings now can see `mark:<label>` kinds (only `handoff` reads kinds, and it filters to its own).

## Verified

- Each tile equals the matching `braid stats` figure on the user's data (copy of `~/.braid/trace.sqlite`, programme autonomous-dev-machine, 2026-11-30 to 2026-12-06): coordination 2.67x, cache 97.7%, cold 12.0%, per merged strand mean 2.96M (34.69M + 36.97M + 17.10M over 30 strands), effective usage 21.3% as in `braid stats --window`: `run/tiles-vs-stats.txt` (the CLI's output and the page's tiles from one run).
- A thread with an idle gap past the TTL and a hand-off renders the band and the marker: `test/metrics-page.test.ts`, "the Thread trace shows an idle gap...": 10 calls, one idle (80 min gap, 120k re-written, `cold`), the hand-off event and the received hand-off message as markers at their times, the parts summing to `braid stats --by thread`'s figure for the thread. The same through `GET /api/metrics/trace`.
- On real data, a coordinator thread with its gaps named: the everix 0037 coordinator on 2026-11-29, 196 calls, 7 idle gaps past the cache lifetime, each followed by a large cache write (up to 1.35M effective) as a spike inside its red band: `run/thread-trace-light.png`. The By braid row of braid 0104 opened to strands and threads: `run/by-braid-light.png`.
- The page at phone width and in both themes: `run/overview-phone-dark.png` (390 px, dark, the chart scrolling sideways), `run/thread-trace-dark.png`, and the light screens above. (The resize to 390 px failed for the last trace shot, so the trace is shown dark at desktop width.)
- Tiles with no data say why (no strand merged; item records unreadable) and never show 0; the compare tiles carry the previous range's figures: `test/metrics-page.test.ts` "the tiles are the figures braid stats --metric prints".
- By braid rows (a PM is its programme's row), strands, threads and the provider filter: `test/metrics-page.test.ts` "By braid: ...".
- `braid trace mark`: written marker on the right day, a 61-character label, no label, a newline and a bad `--at` refused with no row written, tracing off refused: `test/metrics-page.test.ts` "braid trace mark ...".
- The address round trip: `test/metrics-page.test.ts` and `test/stats.test.ts` "the metrics hash is its own page".
- Gate: `npm run verify -- -Tests` over the 12 files above: exit 0, 95 tests, 95 pass, 0 fail, 47 s (output in `~/.braid/artifacts/braid/0132/F-gate.log`; includes the Markdown links check, typecheck of the root and web projects and the build).
- Request cost on the user's database (log, Found 2026-12-06): about 4 s per uncached request, measured with `curl` against the board running on the copy.

## Assumed or not checked

- assumed: the live board's Overview on the installed braid; I ran the board from this branch with `--demo` and a temporary home holding the copy of the database (the real database was only read by `VACUUM INTO`, never written), so the board's own collector, events from the board's actions and the GitHub reads there were not the user's live ones (GitHub read with the user's `gh` configuration, read-only).
- not checked: the phone width in light (only dark was shot at 390 px; light was shot at desktop width, and the page's colours come from the same variables at both widths).
- not checked: Linux (CI runs it); a hand-off marker or a valve ask on real data (the user's `events` table has too few rows); the page in Safari or on a real phone (390 px viewport emulation only).
- not checked: touch tooltips (a tap shows one, a tap on the empty chart hides it) on a real touch screen.
- inferred: "about 1.2x live" for the reacting metric is 0132/E's re-check figure, not re-measured here.

## Review round 1 (PR #505)

- Blocking: the 20 s page-answer cache keyed on the raw query, `fresh=1` included, so a refresh wrote its own entry and the next live tick served the old answer. The key is now the path and the data parameters only (`answerKey` in `src/board/metrics.ts`), so a refresh replaces the entry the live ticks read. Test: `test/metrics-page.test.ts` "the page-answer cache" (fresh is not in the key; a refresh followed by a plain request returns the fresh answer; an entry is read at 19.999 s and expired at 20 s). Gate: `npm run verify -- -Tests` over `metrics-page`, `stats`, `board`: exit 0, 29 tests, 29 pass, 0 fail.
