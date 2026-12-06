# 0140 report: Metrics: whole days, the named until day, Control on a phone

## What changed

1. **Whole days.** The default period of `braid stats compare` and of the board's Control view ends at today's midnight (the last N whole days before today). I chose this over naming today as partial: no documented behaviour needed today in it. A baseline saved with no `--until` ends yesterday for the same reason.
2. **`--until <date>` includes the named day** in `baseline save`, `compare` and `braid stats` (a bare date as an end is the next local midnight; ISO times and `1d`-style values are unchanged). `baseline list` (column renamed `to`) and the `braid stats` header print the last included day, so the saved range, the list and the docs agree.
3. **Control at 390 px.** The range chart is drawn 480 units wide (a label row with the verdict at the right, then the two ranges full width) and fits the card; the scrollbar colour follows the theme.
4. **Factor inside its spread.** The weekly-window factor is the usage-weighted median of the stretches' own factors, the same weighting as the quartiles, so it lies inside them by construction (one stretch: the plain ratio, no spread).
5. **No id tail** on threads named by title (`braid stats --by thread` and the page).
6. **No data shows "-"**: the Overview's effective-usage tile (the one that read "before: 0.00%" for an empty range).

## Why

The PM's live check of braid 0132 found these six faults.

## Validation

See Verified. New tests that fail on the old code: the default period and `--until` tests (stats-compare), the factor test (trace-calibrate: the pooled ratio 0.00344 against an upper quartile 0.00141), the title-label assertion (trace-metrics). Existing stats-compare tests used an exclusive `--until`; their dates now name the last day.

## Docs

| Doc | State |
| --- | --- |
| `docs/cli.md` | updated: `--until` included, `baseline` default, `compare` default period, factor and spread, thread label |
| `docs/board.md` | updated: Control uses whole days and its chart fits a phone |
| `docs/getting-started.md` | updated: the Monday-to-Sunday example says seven days, the 29th included |
| CLI help (`src/cli.ts`, usage lines) | unchanged: still true |
| `README.md`, `docs/autonomy.md`, `docs/braids-format.md`, `docs/development.md`, `docs/npm-distribution.md`, `docs/roadmap.md`, `docs/decisions.md` | unchanged: nothing in them is made untrue |

## Impact

- `braid stats --until <bare date>` now includes that day (before it stopped at its midnight); scripts that passed the day after to include a day get one extra day. `--json` shapes are unchanged; `since`/`until` values are the exclusive ISO times as before.
- `baseline list` header `until` is now `to` and shows the last day; stored baselines (`baselines.json`) are unchanged.
- The weekly-window factor (`% of the weekly window` everywhere: stats, the Overview and Control) is now the weighted median, so it can differ from the pooled ratio.
- Thread labels lose their id tail: rows with equal titles are no longer told apart in the table (`--json` keeps the key).

## Verified

- Gate: `npm run verify -- -Tests test/stats-compare.test.ts,test/stats.test.ts,test/trace-calibrate.test.ts,test/metrics-page.test.ts,test/trace-metrics.test.ts,test/board-copy.test.ts` exits 0, 48 tests, 48 pass, 0 fail (output `~/.braid/artifacts/agento/0140/gate.txt`). The suggestion was every test (unclassified web files); per BRAID.md I ran the stats and trace tests this reaches, plus board-copy for the page text, and left the full suite to CI.
- Before, from the PM's check: `baseline save --since 2026-11-23 --until 2026-11-29` printed "2026-11-23 to 2026-11-28 (6 days)". After (isolated home): "Saved baseline "monsun": 2026-11-23 to 2026-11-29 (7 days, everything)"; `baseline list` shows `monsun  2026-11-23  2026-11-29  7`. Output in `~/.braid/artifacts/agento/0140/after.txt`.
- Default compare on 2026-12-06 (fixture): "Later period: 2026-11-29 to 2026-12-05, 7 days" (before the change it ended at the end of 12-06).
- Factor: the new test reproduces a case whose old output was 0.000524 <= 0.003435 <= 0.001409 (failing) and passes now. I did not run `braid stats --window` on real data (no real trace read).
- Control at 390 px: screenshots `~/.braid/artifacts/agento/0140/control-390-light.png` and `control-390-dark.png`; in the page the chart's scroller had scrollWidth equal to clientWidth (309) and the document's scrollWidth was 375 at an inner width of 390, in both themes. Fixture data, board on port 7811 in an isolated home, stopped by PID.
- Title labels: the trace-metrics assertion fails on the old code, passes now.

## Assumed or not checked

- assumed: the "-" for a range with no data covers the "before: 0.00%" tile (the empty-range case of the usage tile); I did not reproduce it live, and no test pins it.
- assumed: the scrollbar colour in dark theme (`scrollbar-color: var(--axis)`) looks right; the comparison table still scrolls sideways inside its card when it must, which isn't a page scroll. I checked the dark screenshot only where the chart is.
- not checked: Windows-only vs Linux differences; CI runs both.

For later items: none.
Needs the user: none
