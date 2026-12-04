---
id: '0132'
title: "Metrics: what the work costs and how it flows"
status: Outline
labels: ["kind:goal"]
dependencies: []
delivery: epic
---

## Goal

Programme pm/autonomous-dev-machine. The user, 2026-12-04: not better `braid usage` output, but low-level tracing: when a setting is present, braid writes statistics to a local database (SQLite), and analysis tools show how much actual usage is spent on what, taking caching into account; observe for a couple of days, see charts from the raw data, with fine granularity and a time dimension, and keep the metrics as a control for later changes.

A first look (2026-12-04, last 24 h, grouped by thread title): coordinators 32%, PMs and PM checks 28%, workers 22%, reviews 15%; one PM session at 888k context alone 19%. Orchestration costs more than the work: the kind of finding this should make routine and trustworthy.

What changes:

1. **Tracing, opt-in.** A setting (`trace:` in `BRAID.md` or the user's braid config: on/off, database path, default `~/.braid/trace.sqlite`, retention) turns it on. Off: braid behaves exactly as today.
2. **What braid writes (append-only tables):**
   - `events`: every braid command and board action that changes state, with time, project, programme, item, actor thread, duration, exit code: launch, PR opened, review started and ended, CI wait started and ended, merge, hand-off written, fresh session, ask, answer, forward, hold, resume, valve ask, compaction seen.
   - `threads`: each agent thread braid launches, tied at launch to project, programme, braid, strand and role (PM, coordinator, worker, reviewer, researcher, checker, fast lane), provider, model and settings.
   - `calls`: per model call, from the most exact source available (Claude Code transcripts, which carry per-call usage with cache reads and 5-minute and 1-hour cache writes; T3's database; Cursor and Codex where they expose usage): time, thread, model, uncached input, cache read, cache write by TTL, output, reasoning, context size, the gap since the previous call.
   - `limits`: snapshots of each provider window (% used, reset time) every few minutes.
   - `prices`: per-model weights, versioned (Opus 5.5 cache read 0.05 of input, 1-hour cache write 2x, output 5x, and so on).
   A collector (`braid trace collect`, also run by the board) ingests calls incrementally; older history is backfilled from what the sources still hold, marked as backfilled.
3. **Effective usage.** Per call, tokens weighted by the model's prices, and calibrated against the `limits` snapshots into "% of the weekly window", so every number answers "how much of the limit did this cost".
4. **Metrics** (each per programme, braid, strand, role, model and time bucket):
   - effective usage and its split by role; the coordination ratio (PM + coordinators per unit of worker usage);
   - cache hit rate; cold re-reads (a large context re-written after a gap past the TTL) and their share; the context tax (cost per call against context size);
   - cost per merged strand by tier; cost per review and review yield (blocking findings per review); fix rounds and live-check failures;
   - flow: launch to PR, PR to merge, time waiting on the user, CI wait, held time;
   - hand-off effectiveness: context and cost per call before and after a reset; the idle-wake cost;
   - burn rate against the weekly pace (feeds 0115 The board paces work to the weekly usage limit).
5. **Analysis tools.**
   - `braid stats` in the CLI: ready-made reports (by role, braid, thread; a time range; `--json`), and `braid stats sql` for an ad-hoc query.
   - A Metrics page on the board with four dashboards (mockups shown to the user 2026-12-04): Overview (tiles and usage per day by role, with change markers), By braid (split by role, per strand, fix rounds, cold re-reads), Thread trace (call by call: cost split into cache read, uncached, cache write and output; context size on its own chart; idle gaps past the TTL; hand-off, fresh session and compaction markers), Control (before and after, daily ranges, a verdict of better, worse or can't decide).
   - Baselines: save a period as a named baseline ("before the size valve") and compare any later period with it, with the noise stated (braid-experimenter rules: like for like, ranges, "can't decide").
6. **Privacy.** Only numbers, ids, titles and roles (programme, braid, strand, role and model per thread); no prompt or message text, no file contents. The database stays local.

First increment (a thin end-to-end path): the setting, the `threads` and `calls` tables filled from Claude Code transcripts and T3 with a backfill, effective usage with the price table, and one report plus one chart (effective usage per day by role for one programme), so observation can start at once and the last days are already in it.

## Working at the end

Tracing has been on for two weeks. The user opens the board's Metrics page for programme autonomous-dev-machine: the Overview says 23.4% of the weekly window in 7 days, on pace, coordination ratio 2.7x, cache hit 97.9%, cold re-reads 6.1%; the By braid table shows which braid cost most per merged strand; a click on the costliest coordinator opens its call-by-call trace, where two red idle gaps each re-wrote a 200k context. The Control page compares "7 days with the size valve" against the saved baseline "7 days before it": usage per day and cold re-reads better, coordination ratio "can't decide". `braid stats --by role --since 7d` prints the same split in the terminal.

## Open questions

- The exact call source per provider (Claude Code transcripts, T3's database, Cursor and Codex), and how their units compare.
- Where the setting lives (BRAID.md per project or the user's config), the database per user or per project, and retention.
- How to calibrate "% of the weekly window" when several braids and projects share one window.
- Strands: likely (A) setting, schema and collector with backfill; (B) effective usage, prices and calibration; (C) `braid stats` reports; (D) the board's Metrics page; (E) baselines and the control comparison; (F) docs.
