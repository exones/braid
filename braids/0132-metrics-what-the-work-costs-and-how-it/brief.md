---
id: '0132'
title: "Metrics: what the work costs and how it flows"
status: Outline
labels: ["kind:goal"]
dependencies: []
delivery: epic
---

## Goal

Programme pm/autonomous-dev-machine. The user, 2026-12-04: compare usage not just in tokens but with caching taken into account; collect raw data, observe for a couple of days, see charts from it, see how much "effective usage" goes to what inside one programme with fine granularity and over time, and keep these as metrics to use later as a control for our changes.

A first look (2026-12-04, last 24 h, grouped by thread title): coordinators 32%, PMs and PM checks 28%, workers 22%, reviews 15%; one PM session at 888k context alone 19%. Orchestration costs more than the work itself, which is the kind of finding these metrics should make routine and trustworthy.

What changes:

1. **Raw data, kept.** Per model call (or per turn where only that exists): time, thread, provider and model, input split into uncached, cache read and cache write (with the cache TTL), output and reasoning, context size. Stored by braid in a local append-only file per project (not only read live from T3's database, which may change), so days and weeks can be compared. Backfilled from what T3 already holds.
2. **Who the usage belongs to.** Every thread is tied to its programme, braid, strand and role (PM, coordinator, worker, reviewer, researcher, checker, fast lane), recorded by braid when it launches the thread (not guessed from titles); older threads fall back to their titles, marked as guessed.
3. **Effective usage.** One weighted number that reflects what the provider actually counts: cache reads, cache writes (5-minute and 1-hour), uncached input and output weighted by each model's prices (Opus 5.5 cache read 0.05 of input, for example; today `braid usage` uses 0.1 for all and leaves out cache writes). The weights are a table per model, versioned, shown with every chart.
4. **Charts and tables.** For a chosen period and programme: effective usage by role, by braid and strand, by model, and over time (hourly and daily); cache hit rate; cold re-reads (a large context read uncached after an expired cache); peak context per thread; hand-offs and compactions as events on the time line. A board page or a generated report page.
5. **Flow metrics from braid's own records.** Launch to PR, PR to merge, time waiting on the user, time held, fix rounds and live-check failures per strand, size against the brief's estimate.
6. **Metrics as a control.** A saved baseline (for example "the week before the size valve") and a comparison of any later period against it, with the run-to-run noise stated (the braid-experimenter rules: like for like, ranges, "can't decide").

First increment: the raw data store with the backfill and the thread-to-braid link, plus one table and one chart (effective usage by role per day for one programme), so a few days of observation can start at once.

## Working at the end

After the size valve and the hand-off thresholds have run for a week, the user opens the metrics page for programme autonomous-dev-machine, picks "last 7 days against the 7 days before", and sees: effective usage per day; the split between PM, coordinators, workers and reviews; the cache hit rate; the cold re-reads, now rare; and which braids cost most per merged strand. The comparison states whether the change is larger than the day-to-day noise.

## Open questions

- Where the raw data lives (per project under .braid/, or per user) and how long it is kept.
- How Cursor and Codex usage enters (what their local data or APIs give), and how their units compare.
- A board page or a generated HTML report first.
