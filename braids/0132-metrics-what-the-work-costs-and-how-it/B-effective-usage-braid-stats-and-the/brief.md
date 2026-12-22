---
id: '0132/B'
title: "Effective usage, braid stats and the first chart"
status: To Do
labels: ["kind:story", "tier:M", "ui"]
dependencies: ['0132/A']
order: 20
---

## Goal

The second half of the first increment: from the calls 0132/A collects, braid computes effective usage with a versioned price table and shows it: `braid stats` in the terminal and a Metrics page on the board with one chart, effective usage per day by role for one programme. After this strand merges into the braid branch the coordinator proposes an early PR into `main`, so the user's braid starts tracing.

Expected size: about 700 lines in 10 files.

## Start here

- The braid's brief: Goal items 3 and 5, "Already decided" (prices, calls as the unit).
- 0132/A's report and `src/trace/`: the schema and the seeded `prices` rows.
- `src/usage/transcripts.ts` (`WEIGHTS`, `weigh`) and `src/commands/usage.ts`: today's fixed weights and how `braid usage` prints; `braid stats` is separate and doesn't change `braid usage`.
- The mockups the user saw (the PM's artifact `metrics-mockups.html` for 0132; ask the coordinator for a copy): section 1's chart "stacked by role, per day".
- `web/src/App.tsx`, `src/board/route.ts`: how the board routes to a page; `web/src/Limits.tsx` for a page reading its own API.

## Change

- `src/trace/`: prices per model and token kind with a `since` date (seeded for the models `BRAID.md` and the transcripts name; an unknown model is counted at a default and listed as unpriced), effective usage per call.
- New command `braid stats [--by role|braid|strand|thread|model|day] [--since <when>] [--until <when>] [--project <p>] [--programme <p>] [--json]` and `braid stats sql "<query>"` (read-only connection; a write is refused). Units: effective usage, and its share of the total in the range; "% of the weekly window" arrives with 0132/D.
- The board: a Metrics page (route and a link in the header), its API reading the trace database, and the first chart: effective usage per day stacked by role, for one programme, with the programme and range filters of the mockup. With tracing off the page says how to turn it on.

## Already decided

- The chart follows the mockup's section 1 (stacked bars by role, the legend, the tooltip per bar); the user saw it on 2026-12-04, so no new mockup round: the worker shows the chart on the user's real data in its report.
- Effective usage weights are price ratios per model, versioned; changing a price adds a row.

## Out of scope

- The other dashboards and the metrics (0132/E, 0132/F); calibration to the weekly window (0132/D).

## Completion

- [x] Effective usage per call uses the price in force at the call's time, for each token kind
  Proof: a test with two price rows for one model (before and after a date) and calls on both sides gives the expected sums; a test with an unpriced model lists it.
- [x] `braid stats --by role` (and by braid, strand, thread, model, day) prints effective usage and its share for a range, `--json` the same data; `braid stats sql` answers a SELECT and refuses a write
  Proof: tests on a fixture database with known totals; `braid stats sql "DELETE FROM calls"` exits non-zero and the row count is unchanged.
- [x] The board's Metrics page shows effective usage per day by role for one programme
  Proof: a board API test on the fixture database; the final screen on the user's real data (programme autonomous-dev-machine, last 7 days) in report.md, its daily totals equal to `braid stats --by day --programme autonomous-dev-machine`.
- [x] Docs from BRAID.md `docs` that this change makes untrue are updated, or report.md says none are affected
  Proof: report.md lists each doc checked as updated or unchanged.
- [x] The worker gate from BRAID.md passes
  Proof: the gate's output in report.md's Verified section, with the test counts.
- [x] report.md written: what changed, why, validation, anything open, with the Impact, Verified and Assumed or not checked sections
  Proof: report.md in the PR.

## Plan

- `src/trace/stats.ts`: prices in force per call, effective usage, grouping, the daily-by-role view; read-only connection. Seed prices get a cross-model scale (inside migration 1).
- `src/commands/stats.ts` + `braid stats` / `braid stats sql` in `src/cli.ts`.
- `src/board/metrics.ts`, `GET /api/metrics`, the `#/metrics` route, `web/src/Metrics.tsx` and a header link.
- `trace collect` ties inferred threads to their programme from the plans, so the programme filter works on backfilled data.
- Tests in `test/stats.test.ts`; docs: README, cli, board, decisions.
