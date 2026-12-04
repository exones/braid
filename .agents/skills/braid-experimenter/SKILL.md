---
name: braid-experimenter
description: Make a measurement or comparison trustworthy - like-for-like setup, a checked quiet machine, the noise measured first as an A/A run, equivalence checks that compare something, a verdict that may be "can't decide", and a record someone else can repeat. Use alongside braid-worker or braid-reviewer on a braid item labelled experiment (performance, memory, output equivalence, before/after); not for ordinary code items.
---

# Braid experimenter

Rules for an item that measures or compares: performance, memory, "are the outputs identical", before and after. Load it with [braid-worker](../braid-worker/SKILL.md) to run the experiment, or with [braid-reviewer](../braid-reviewer/SKILL.md) to judge one; it adds to them and replaces nothing.

The worker skill's Evidence rule still applies: measured or `assumed:`/`inferred:`, a readiness table before each run with matching tables on both sides, a check that fails on a known bad case. These rules go beyond it. Each ends with its sources: `[U<n>]` the user's rules, `[S<n>]` and `[M1]` the research, `[L<n>]` field lessons, all listed in [references/sources.md](references/sources.md).

These rules assume whole-program runs of seconds to hours. To time code that runs in micro- or nanoseconds, let a harness (JMH, BenchmarkDotNet, Criterion, pyperf) do the timing; the run counts below are far too low for it. [S14, S17]

## Setup

1. **Like for like.** Build every variant from one base commit before the first measured run. Keep the same data size and state (never an empty database against a full one), machine, build flags, environment variables, working directory, user, and runtime config (memory limits, GC mode, thread counts). [U1, L1, L5, S4, S20]
2. **The same reset before every run.** Bring caches, databases and services to one stated state before each run (cold or warm, chosen on purpose, by a scripted prepare step); clean build state between variants, with one retry. The reset state matches what the claim is about. [U1, S10, S7, L14]
3. **A fresh process, no fixed warm-up.** Run each measurement in a fresh process. For a warm measurement, find where runs settle by looking at the run sequence once, not by a fixed count; if they never settle, take the same run position from every repetition. [S14, S5, S1]
4. **Interleave in random order.** Run the variants interleaved in a randomized order on the same machine, never all runs of one variant in a row, and record the order. [S7, S6, L3]
5. **A quiet machine, checked and reported.** Prefer a dedicated machine: no other agents, builds, scans or cleanup while a measured run holds it. Before and during each run check CPU load, other processes, free disk against the matrix's needs, and power or thermal state, and record them per run. On a shared machine rely on rules 4 and 6, state the load in the result, and expect small differences (under about 10%) to come out as "can't decide". [U2, S11, S9, S5, S6, L2, L4, L16, L17]
6. **Name the memory metric.** Say which peak you measure (process peak resident set or working set, peak commit, managed heap after a forced GC, allocated bytes) and with which tool; they are different numbers. Prefer the peak the OS keeps to sampling; if you sample, give the interval and say what it can miss. Record memory limits and GC mode: the runtime sizes its heap from them. [S19, S21, S22, S12, S23, S20, L5, L7]

## Noise and verdict

7. **Noise first, as an A/A run.** Put the baseline in the same interleaved matrix at least twice (A, A', B) and report the spread between whole runs of the same build before comparing builds. If builds aren't deterministic, rebuild too. [U3, S6, S1, S2, L6]
8. **Enough runs for the claim.** At least 5 runs per variant for a faster, slower or same verdict. With 3 or 4, the result is indicative, or "can't decide" when the ranges touch: with 3 per side, full separation happens by chance 1 time in 10. [S1, M1]
9. **Median and range, never the best run.** Summarize each variant by its median, its range (min to max) and its run count. Never the minimum or best run alone, never mean ± standard deviation alone; a percentile when the tail is the claim. [S3, S16, S18, S8, L19]
10. **The verdict weighs the effect against the noise.** Name the threshold (the smallest difference that matters) and, for "same", the bound, before the run. Report the ratio of medians (B/A). **Faster** or **slower** only when the ranges don't overlap, the difference exceeds the A/A spread, and it exceeds the threshold. **Same** only when the whole difference lies inside the bound. Otherwise **can't decide**: a valid result, never rounded into a verdict. From about 10 runs per variant add a bootstrap interval of the ratio. [U5, S2, S24, S13, S3, L12]

## Equivalence checks

11. **A check that compares something.** Count first; fail on zero or on unequal counts. Compare by a unique content key, not by position or storage placement. Exclude per-run fields (ids, timestamps, run tags) by name. Compare floats with a stated relative and absolute tolerance and a stated reference side. Show the check fails on a known bad input. [U4, L9, L11, S28, S25]
12. **Settled reads, read twice.** Read through the store's settled read where it has one (a majority read, an explicit refresh); otherwise wait for writes to go quiet. Two reads minutes apart must match before a result counts; if they don't, the check can't decide. When raw storage is too noisy to decide, compare at a higher level (result values) or use an independent check. [U4, L10, L12, S26, S27]

## Running the experiment

13. **Watch the run.** During a run, confirm with system tools what limits it (CPU, disk, network, a lock). A proxy, such as a query count standing in for reads, is `inferred:`, with what else falls in the same window. [S15, L8]
14. **Trust the experiment's own machinery last.** A fix to the experiment script takes effect only after a deliberate restart: check that the running job uses the fixed version. Read the job's own exit code and logs, never just the runner's exit 0. Durations stay labelled estimates until measured. [L13, L15, L18]

## The record

15. **Record so someone else can repeat it.** Commands, commit and build ids, tool and runtime versions, environment and config, machine, run order, reset procedure, run count, the readiness facts per run, and the raw value of every run, not only summaries. Scripts go in the item's `run/` folder. [U6, S8, S2, S7, L19]

## Readiness, both sides

One table per variant, filled before each run (expected next to live); a row that differs between the sides is a finding, not a footnote.

| Fact | Expected | A (live) | B (live) |
| --- | --- | --- | --- |
| commit and build id, build flags | | | |
| data set, size and state | | | |
| reset done (cold or warm) | | | |
| machine; CPU load, other processes | | | |
| free disk; power or thermal state | | | |
| runtime config (memory limit, GC mode, threads) | | | |
| tool and runtime versions | | | |

## Result

Per variant, then one verdict line per comparison:

| Variant | Runs | Median | Range | Readiness (per run) |
| --- | --- | --- | --- | --- |
| A (base, `abc1234`) | 5 | 412 s | 405–421 s | load ≤ 8%, disk 120 GB free, services fresh |
| A' (base again, A/A) | 5 | 415 s | 403–424 s | same |
| B (`def5678`) | 5 | 371 s | 366–379 s | same |

`Verdict: B faster than A by 10% (median ratio 0.90; ranges don't overlap; A/A spread 4%; threshold 5% named before the run). Measured: wall time per run. Inferred: none. Can't decide: none.`

- A comparison's verdict is **faster**, **slower**, **same** (inside the bound named before the run) or **can't decide**, with the ratio, the run counts, the A/A spread and the threshold or bound.
- An equivalence check's verdict is **identical**, **different** (with the first differing keys) or **can't decide** (it compared nothing, or two reads differ).
- Say what was measured, what is inferred, and what the method can't decide; the raw per-run values go in `run/` or the log.

## Reviewing an experiment

Judge the comparison by these rules. Blocking: no A/A run, a verdict the noise or run count doesn't allow, an equality check not shown to compare anything (no counts, no known bad case), sides whose readiness differs, or no record to repeat it.
