---
id: '0132/G'
title: "Baselines and the Control view"
status: To Do
labels: ["kind:story", "tier:M", "ui", "experiment"]
dependencies: ['0132/F']
order: 70
---

## Goal

Named baselines and the Control dashboard: save a period ("7 days before the size valve") and compare any later period with it like for like, with the noise stated and a verdict of better, worse or can't decide, in `braid stats` and on the Metrics page.

Expected size: about 600 lines in 8 files.

## Start here

- The braid-experimenter skill (0126, merged before this braid starts) and its research report: like for like, noise first, "can't decide".
- The mockups, section 4 (Control).
- 0132/E's metrics and 0132/F's page.

## Change

- Baselines (name, scope, from, until, created), stored without a trace schema change if that fits (decided by the PM, 2026-12-06: prefer no schema change; if a table is really needed, it is a `baselines` table through trace migration 2, 0132/A's rule, and 0135 takes the next number; report.md says which and why), `braid stats baseline save <name> --since --until [--programme]`, `braid stats compare <name> [--since --until]`, and the Control view.
- The verdict per metric: daily ranges before and after with the median; "better" or "worse" only when the difference is beyond the baseline's own day-to-day spread; otherwise "can't decide"; unequal periods (day count, weekdays, programme scope) are named.
- From the PM's live check of #502 (2026-12-06): `braid stats --window` over 7 days totalled 100.5% because the current calibration factor is applied to the previous window; cut at the window boundary or say so. The spread can sit far from the point on a short stretch (unweighted quartiles over whole-percent steps, e.g. "43.0 (1944.9 to 5752.7)" on synthetic data): weight or drop short stretches before a baseline's noise is computed.

## Completion

- [x] A baseline is saved and compared with a later period, each metric with its ranges and a verdict
  Proof: a fixture with a clear change gives "better"; a baseline compared with itself gives "can't decide" on every metric (the known bad case); a comparison of 7 days against 3 says the periods differ.
- [x] The Control view shows the comparison on the user's data
  Proof: final screen in report.md, its verdicts equal to `braid stats compare`.
- [x] Existing trace data is untouched: with no schema change the trace schema version stays 1; with migration 2 every existing row is kept
  Proof: no schema change: `SCHEMA_VERSION` unchanged and a test reads a fixture database at version 1; migration 2: a test migrates a fixture database at version 1 and compares row counts per table.
- [x] Docs from BRAID.md `docs` that this change makes untrue are updated, or report.md says none are affected
  Proof: report.md lists each doc checked as updated or unchanged.
- [x] The worker gate from BRAID.md passes
  Proof: the gate's output in report.md's Verified section, with the test counts.
- [x] report.md written: what changed, why, validation, anything open, with the Impact, Verified and Assumed or not checked sections
  Proof: report.md in the PR.

## Plan

- Storage, no schema change: baselines live in `~/.braid/baselines.json` (name, scope programme/project, since, until, created), next to `trace.json`. The trace schema version stays 1; saving a baseline never touches the database. Retention (180 days) can prune a baseline's calls: `compare` says so when the baseline's days have no calls.
- `src/trace/compare.ts`: a daily series per metric (effective usage, coordination ratio, cold re-read share, cache hit rate, usage per merged strand) for a period, from the same calls the metrics read. Verdict per metric: the median and range of the daily values on each side; better/worse only when ranges don't overlap, the difference of medians exceeds the baseline's own day spread (max - min) and 5% of the baseline median; else can't decide. Fewer than 5 days with a value on a side, or periods that aren't like for like (day count, programme/project scope), give can't decide with the reason; weekday mix is named.
- `braid stats baseline save|list|delete`, `braid stats compare <name> [--since --until]` (default: the last N days, N = the baseline's day count), `--json`.
- Board: `/api/metrics/control`, a Control tab on the Metrics page following mockup section 4 (range rows per metric, medians, verdict).
- The PM's two notes: `--window` states when its range starts before the current window began; calibration quartiles are weighted by the usage of each stretch.
- Proof: tests with a fixture db (clear change = better; baseline against itself = can't decide on every metric; 7 vs 3 days = periods differ), trace version stays 1; real-data run on a VACUUM INTO copy of the user's database.
