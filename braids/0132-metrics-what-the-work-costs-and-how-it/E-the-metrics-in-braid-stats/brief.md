---
id: '0132/E'
title: "The metrics in braid stats"
status: To Do
labels: ["kind:story", "tier:M"]
dependencies: ['0132/B', '0132/C', '0132/D']
order: 50
---

## Goal

The metrics of the braid's Goal item 4, computed from the trace tables and printed by `braid stats`, per programme, braid, strand, role, model and time bucket.

Expected size: about 800 lines in 10 files.

## Start here

- The braid's brief: Goal item 4, every metric listed there.
- 0132/B, C and D's reports: the tables as filled, the units, the calibration.
- 0104/D's item times (launch, PR, merge) and `src/braids/lifecycle.ts`: the flow times' sources; the review records (`src/braids/reviews.ts`) for reviews and fix rounds.

## Change

- `src/trace/metrics`: coordination ratio (PM + coordinators per unit of worker usage), cache hit rate, cold re-reads (a call after a gap past its cache TTL that re-wrote a context over a threshold; their share of usage), context tax (cost per call against context size), cost per merged strand by tier, cost per review and review yield (blocking findings per review, where the review record says), fix rounds, live-check failures, communication between agents (messages and wake cost per role pair and per braid, the share of PM and coordinator usage spent reacting to messages, PM answers against forwards to the user), flow times (launch to PR, PR to merge, waiting on the user, CI wait, held), hand-off effect (context and cost per call before and after a reset), idle-wake cost, burn rate against the weekly pace.
- `braid stats --metric <name>|--metrics` with the same filters and `--json`.
- `src/commands/stats.ts`: `--by thread` pads its first column to about 124 characters (64-hex launch thread ids); show a short form (the thread's title, else a shortened id) so the table fits a terminal, with the full id in `--json` (from the PM's live check of #495).
- The board's own 5-minute `braid trace collect` is not yet checked live (0132/A, 0132/B): on the user's machine, with the board running the installed braid, show from `braid trace status` that the board's collects land about every 5 minutes, as an item under report.md's Verified (from the PM's live check of #495).

## Already decided

- A metric whose source is missing for a period prints "no data" with the reason, never zero.
- Review yield counts what the review record holds; where a review left no count, the review is counted as "unknown yield", not as zero findings.

## Plan

- No schema change (migration 2 stays with 0135). `src/trace/metrics.ts` holds pure functions over the read-only connection; each metric returns rows, or a note "no data: <reason>" when its source is missing (never a zero).
- Call metrics: coordination ratio (pm + coordinator over worker), cache hit rate (cache read over input + read + writes), cold re-reads (gap past the TTL: 5 min, or 1 h when the call wrote the 1 h tier; cache writes over 50k tokens; their share of usage), context tax (calls and cost per call by context-size bucket), idle-wake (calls after a gap past their TTL: count, cost, by role).
- Item metrics from an injected item-facts list (tier from the brief label; launch, PR open and merge from `braid times`'s sources; the CLI loads them, a test passes a list): cost per merged strand by tier (an unmerged strand is not counted), flow launch-to-PR and PR-to-merge. Reviews are an item's `reviewer` threads: cost per review; fix rounds = reviews - 1; yield: the review record holds no count, so each review is "unknown yield".
- Event metrics (`events`, `messages`): communication per role pair and per braid (messages, wake cost priced by the receiver thread's model), the reacting share of PM and coordinator usage, PM answers against forwards, waiting on the user (ask to answer), CI wait (ci-wait durations), held (hold to resume), hand-off effect (20 calls before and after a fresh-session or compaction event), burn rate (limit snapshots: % used against the share of the week gone). Live-check failures: nothing records a live check's result, so "no data" with that reason.
- `braid stats --metric <name>|--metrics` with the same filters and `--json`; `--by` groups the call metrics. `--by thread` shows the title (else a shortened id); `--json` keeps the full id.
- Proof: fixture tests (`test/trace-metrics.test.ts`) with hand-computed values and bad cases; live on `~/.braid/trace.sqlite` with the branch build; the board's collect cadence by sampling `braid trace status`.

## Completion

- [x] The communication metrics: messages and wake cost per role pair and per braid, the share of PM and coordinator usage spent reacting to messages, PM answers against forwards to the user
  Proof: fixture tests with hand-computed values; on the user's data for the last 7 days, the figures in report.md, and the PM's reacting share checked by hand with `braid stats sql`.
- [x] Each metric of Goal item 4 is computed and printed by `braid stats`, by the filters, with `--json`
  Proof: per metric, a fixture test with a hand-computed expected value; a known bad case per family (a gap just under the TTL is not a cold re-read; a strand not merged doesn't count in cost per merged strand).
- [x] On the user's data, the metrics for the last 7 days of programme autonomous-dev-machine are plausible against a manual check
  Proof: report.md lists each metric's value, and for coordination ratio and cache hit rate the same figure computed by `braid stats sql` by hand.
- [x] Docs from BRAID.md `docs` that this change makes untrue are updated, or report.md says none are affected
  Proof: report.md lists each doc checked as updated or unchanged.
- [x] The worker gate from BRAID.md passes
  Proof: the gate's output in report.md's Verified section, with the test counts.
- [x] report.md written: what changed, why, validation, anything open, with the Impact, Verified and Assumed or not checked sections
  Proof: report.md in the PR.
