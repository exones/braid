**Research: what makes a comparative performance or equivalence measurement trustworthy, as of 2026, when an agent runs it on one developer machine or a shared test environment with few runs?** — answered

This spike adds this report, [sources.md](sources.md) (29 sources, 5 set aside) and one calculation ([run/small-n.py](run/small-n.py)). No code, skill or doc changes. It feeds the rule list of the `braid-experimenter` skill (0126/B).

**Answer:** A comparison is trustworthy when (1) both variants run under the same, recorded setup, interleaved in randomized order on the same machine, (2) the run-to-run noise of one build has been measured first, at the level where it varies (whole process runs, not loops inside one run), (3) the verdict compares the difference with that noise: a median ratio with its range or interval, and "can't decide" when they overlap, and (4) an equivalence check is shown to compare real, settled content. All six of the user's rules hold up in the literature. Four need sharper wording: like for like also covers environment, paths and run order; a quiet machine is preferred, but on a noisy one you interleave and measure the noise, accepting lower sensitivity; noise first means an A/A run in the same matrix; and "same" needs a bound set before the run. Seven rules are new: run count, warm-up, summaries, memory, settling reads, watching the run, and the experiment's own machinery. Confidence in the basis: **high** for the methodology (the peer-reviewed papers S1 to S8 agree independently, and harness docs from four ecosystems match them). **Medium** for the small-run-count thresholds: the papers dimension for 5 to 30 or more process runs, and the 3-to-10 run advice rests on M1 and inference.

## Frame (written before searching)

- **Decision fed:** the rule list of `braid-experimenter` (0126/B), and which of the user's six rules to keep as they are, sharpen or extend.
- **Sub-questions:** the six in the brief (methodology, small-sample statistics, noise control, equivalence checks, memory, reproducibility record).
- **Candidate answers:** (a) the user's six rules are enough as written, and the literature only adds detail; (b) the literature contradicts some of them, for example that a quiet machine is necessary, or that two runs are enough noise measurement; (c) trust needs formal statistics (hypothesis tests or bootstrap) that agents can't apply with 3 to 10 runs, so the skill should forbid verdicts below some run count.
- **Assumptions:** agents measure whole programs or jobs (seconds to hours per run), not nanosecond microbenchmarks; runs are expensive, so 3 to 10 per variant; the machine is a developer workstation or a shared test environment, not a tuned bare-metal lab.
- **What settles it:** peer-reviewed methodology papers with measured error rates, harness defaults that encode practice, and critical write-ups that show what goes wrong.

Outcome: mostly (a), with the sharpenings below. (b) holds only for the quiet machine, and only in part: S6 shows that on noisy cloud machines, same-machine randomized interleaving detects slowdowns of 10% or less in most cases (77–83% of benchmark-environment combinations at 20 instances). (c) was rejected as a ban. With few runs the method still works as long as the verdict is allowed to be "can't decide" [M1, S1].

## Findings by sub-question

### 1. Methodology: warm-up, interleaving, run count, what to hold equal

- read [S5]: a fixed number of discarded warm-up iterations gives "no guarantee that warmup has completed". At most 43.5% of VM and benchmark pairs consistently reached a steady state of peak performance, even on a tightly controlled machine.
- read [S1]: inspect the run sequence once to find when runs become independent. If they never do, "take the same iteration from each run". The choice of iterations moves the result "by tens of percent" (§6.2). On-line warm-up heuristics that pick different iterations in different runs "distinguish performance differences of only a few percent, but the algorithm incorporates noise many times larger" (§6.2). The conclusion repeats this as "an error of tens of percent".
- read [S14], [S12]: established harnesses run each variant in fresh processes (JMH forks by default; BenchmarkDotNet `LaunchCount`), because state left in one process changes the next.
- read [S7]: run order changed the conclusion in 72% of configurations (81% of memory benchmarks). Only 7% of surveyed systems papers state their run order. Remedy: several randomized orders.
- read [S6]: running test and control on the same instances in randomized interleaved order (RMIT) detected slowdowns of 10% or less in the cloud. Measured detection rates: with A and B on different instances (20 each), only 78–83% of benchmark-environment combinations reliably detected slowdowns at all. On the same instances, all combinations did with 10 instances or more. A slowdown below 10% was reliably detectable in 77–83% of cases with same-instance sampling and 20 instances. Same-instance interleaving raises detection, but it doesn't make every small slowdown visible.
- read [S4]: environment-variable size and link order alone moved a measured speedup between 0.92 and 1.10, flipping the conclusion. "Same setup" must include things that look irrelevant: environment, paths, user and build order.
- read [S1], [S2]: repeat "at the highest level that has random variation" (process runs; also builds, if the build isn't deterministic). Repeating inside one process doesn't capture between-run noise.
- read [S10]: hyperfine's `--prepare` sets cache state before each run, for example by dropping the page cache. Cold or warm is a choice to make and record, not something to leave to chance.

### 2. Statistics for small run counts

- read [S3]: reporting the best run misled in up to 16% of comparisons and reversed the conclusion in more than 3%. "Mean and median are consistently better than best."
- read [S16]: the minimum assumes "noise can only slow a program down", which is false. Report the distribution.
- read [S18], [S8]: performance data is skewed, heavy-tailed or multimodal. Use the median and quantiles, not the mean and standard deviation, and don't assume normality (Hoefler Rule 6).
- read [S1], [S2]: report an effect size with its uncertainty, for example "faster by 5.5% ± 2.5%", not a bare significance verdict. If the interval of the ratio includes 1, the systems "may have the same performance". S1 shows no repetition counts below 5 executions, "as they could hardly be used to get the variance estimate right".
- read [S24]: "It is not possible to conclude there is no effect when p > α". A "same" verdict needs an equivalence bound, the smallest difference that matters, set before the run.
- read [S13]: Criterion separates "No change in performance detected" from "Change within noise threshold" (default ±2%). These are two different verdicts.
- read [S6]: A/A tests (the same code on both sides) with small samples reported false changes often, about 40% for one benchmark even on bare metal with a single instance. Small samples overstate differences.
- measured [M1]: with n runs per side and no real difference, the chance that the two sets don't overlap at all is 0.333 at n=2, 0.100 at n=3, 0.029 at n=4 and 0.008 at n=5. With 3 runs per side, even clean separation is weak evidence. From 5 runs per side, it means something.
- inferred (from S1, S2 and M1): a bootstrap interval from 3 runs is no better than the range. With 3 to 4 runs, compare ranges (min to max) against the A/A noise. From about 10 runs per variant, a bootstrap interval of the median ratio [S2, S13] is worth computing.

### 3. Noise control: a quiet machine

- read [S11]: the same loop was 56% slower under system load (372 ms against 229 ms) and recovered on isolated CPUs. That is larger than most code effects.
- read [S9]: pyperf's list of noise sources covers other "noisy" applications, CPU frequency scaling and Turbo Boost, hyper-threading, NUMA, IRQs and isolated CPUs. It warns when the spread is a large share of the mean.
- read [S5]: the stricter practice (Krun) reboots before each process run, stops daemons and network, waits for a stable temperature, and fixes the CPU governor.
- read [S15]: "active benchmarking" means watching the system during the run to confirm what limits it. Otherwise "you benchmark A, but actually measure B, and conclude you've measured C". Statistics can make a wrong setup "worse".
- read [S10]: hyperfine flags outliers "to detect interference from other programs and caching effects". Outliers are a signal about the machine, not just data to drop.
- read [S6]: where a quiet machine isn't available, same-machine randomized interleaving plus enough repetitions raises detection from 78–83% to all benchmark-environment combinations, though small slowdowns below 10% stay reliably detectable in only 77–83% of them. This sharpens L4: prefer a quiet machine, and on a shared one interleave, measure the noise and report the load.
- inferred: an agent's developer machine differs from cloud noise because its load is bursty and correlated in time (other agents start builds). Interleaving spreads that load over both variants, but it widens the noise, and the load must be recorded per run [L4].

### 4. Equivalence checks

- read [S28]: compare by a unique key that is never null, compare row counts first, and exclude per-run columns explicitly. This agrees with L11.
- read [S25]: float tolerance needs both a relative and an absolute part. Comparing with zero fails without `abs_tol`. `numpy.isclose` isn't symmetric (b is the reference), and NaN never equals NaN. State the tolerances and the reference side.
- read [S26], [S27]: stores acknowledge writes before reads see them. MongoDB "local" reads may not reflect the latest write, and Elasticsearch documents become searchable only after a refresh. Read through the store's settled read where it has one ("majority", an explicit refresh). Otherwise wait for a quiet period and read twice [L10].
- read [S15]: a check can measure something other than what it claims. That supports proving the check on a known-bad case, as the worker skill already requires.
- No source found on empty-input digests specifically. L9 stands on its incident and the worker skill's "A check can be wrong too" rule.

### 5. Memory

- read [S19]: Linux keeps a peak (VmHWM, "peak resident set size"). RSS includes shared file and shmem pages, PSS divides them among the processes that share them, and RSS values "may not be very precise". The peak can be reset (`clear_refs` 5).
- read [S21], [S22]: Windows keeps two different peaks, working set (`PeakWorkingSet64`, "since it started") and commit (`PeakPagefileUsage`). The managed heap (`GC.GetTotalMemory`) is a third number, optionally read after a forced GC.
- read [S12], [S23]: BenchmarkDotNet's `MemoryDiagnoser` counts allocated bytes and GC collections, not peak memory. Python's `tracemalloc` sees only Python allocations. Neither is process memory.
- read [S20]: the .NET GC sizes its heap from the container limit or the host memory (hard limit 75% of the container limit, more aggressive at 90% memory load), and server GC uses larger segments. Peak memory therefore depends on host memory, limits and GC mode. This agrees with L5.
- read [S10]: hyperfine's peak memory isn't supported on Windows, so the measuring tool must be named per platform.
- inferred (from S19, S21, S22 and L7): an OS-kept peak doesn't miss short spikes the way a sampler does. Prefer it, and give the sampling interval whenever a sampler is used.

### 6. Reproducibility record

- read [S8]: Rule 9, "Document all varying factors and their levels as well as the complete experimental setup". Rule 5: say whether values are deterministic.
- read [S2]: not reporting repetition counts "makes repeatability harder".
- read [S7]: record the run order and the reset procedure between runs. Few papers do (7% and 7–18%).
- read [S29]: SIGPLAN's checklist categories ("Clearly Stated Claims", "Adequate Data Analysis") show the same practice. Only the category names were read.

## Field lessons against the literature

| Lesson | Verdict | Sources |
| --- | --- | --- |
| L1 one base commit, all built first | agrees; sharpened: if builds aren't deterministic, the build is a level to repeat | S4, S1, S2 |
| L2 readiness checklist per run | agrees | S5, S9, S8 |
| L3 interleave A B C | agrees; sharpened: randomize the order (RMIT), don't use a fixed cycle | S7, S6 |
| L4 dedicated quiet machine | agrees as the preference; sharpened: a noisy machine is usable, with lower sensitivity, when variants interleave in randomized order on it and the A/A noise is measured | S11, S9, S5, S6 |
| L5 record load and config; memory reacts to the host | agrees | S20, S8 |
| L6 noise first, at least twice, ranges | agrees; sharpened: the noise is between whole runs (nights or process runs), and at least 5 runs are needed for a variance estimate | S6, S1, M1 |
| L7 sampling interval bounds claims | agrees; sharpened: prefer OS-kept peaks | S19, S21, S22, S17 |
| L8 proxies are inferred | agrees | S15 |
| L9 equality check fails on empty input | no direct source; consistent with counting rows first | S28 |
| L10 settled writes, two digests match | agrees; sharpened: use the store's settled read where it exists | S26, S27 |
| L11 exclude per-run fields, compare by key | agrees | S28, S25 |
| L12 noise as big as the difference: can't decide | agrees; sharpened: "same" needs a bound set before the run | S3, S2, S24, S13 |
| L13 a script fix needs a deliberate restart | no source; field practice | none |
| L14 clean build state between variants | agrees (reset procedures) | S7, S10 |
| L15 runner exit 0 is not the verdict | no source; field practice | none |
| L16 no maintenance during a measured run | agrees | S5, S11 |
| L17 disk floor before starting | no source; field practice | none |
| L18 estimates labelled until measured | already in the worker skill's Evidence rule | none |
| L19 report ranges, counts, readiness, measured vs inferred | agrees | S8, S16, S2 |

None of the lessons is contradicted.

## Proposed rules

The user's rules are U1 like for like, U2 quiet machine, U3 noise first, U4 no empty comparisons, U5 can't decide, U6 record. The worker skill's Evidence rule already covers readiness tables, matching tables on both sides, a check failing on a known-bad case, and measured against inferred labels. The rules below go beyond it.

1. **Like for like** (U1, sharpened): build every variant from one base commit before the first measured run, and keep the data size and state, the machine, build flags, environment variables, working directory, user and runtime config (memory limits, GC mode, thread counts) the same. [L1, L5, S4, S20]
2. **Same reset before every run** (U1, sharpened): bring caches, databases and services to the same stated state before each run (cold or warm, by a scripted prepare step), clean build state between variants, and record the procedure. [S10, S7, L14]
3. **Fresh process, no fixed warm-up** (new): run each measurement in a fresh process. Choose cold or warm on purpose. For warm, find the warm-up by looking at the run sequence once, not by a fixed count. If runs never settle, use the same run position from every repetition. [S14, S5, S1]
4. **Interleave in random order** (new; L3 sharpened): run the variants interleaved in a randomized order on the same machine, never all runs of one variant in a row, and record the order. [S7, S6, L3]
5. **Quiet machine, checked and reported** (U2, sharpened): prefer a dedicated machine with no other agents, builds or maintenance. Check CPU load, other processes, free disk and power or thermal state before and during each run, and record them per run. On a shared machine, rely on rule 4 and rule 6, say the load in the result, and expect lower sensitivity: small differences (under about 10%) may come out as "can't decide". [S11, S9, S5, S6, L2, L4, L16, L17]
6. **Noise first, as an A/A run** (U3, sharpened): include the baseline at least twice in the same interleaved matrix (A A' B), and report the spread between whole runs of the same build before comparing builds. [S6, S1, L6]
7. **Enough runs for the claim** (new): at least 5 runs per variant for a faster, slower or same verdict. With 3 or 4, report the result as indicative, or as "can't decide" when the ranges touch. With 3 per side, even full separation happens by chance 1 time in 10. [S1, M1]
8. **Median and range, never the best run** (new): summarize each variant by its median, its range (min to max) and its run count. Never use the minimum or best run alone, and never the mean ± standard deviation alone. Use a percentile when the tail is the claim. [S3, S16, S18, S8]
9. **Verdict from effect against noise** (U5, sharpened): report the ratio of medians (B/A). Call it faster or slower only when the ranges don't overlap, the difference exceeds the A/A spread, and it exceeds the threshold named before the run. Call it same only when the whole difference lies inside a bound named before the run. Otherwise the verdict is "can't decide". From about 10 runs per variant, add a bootstrap interval of the ratio. [S2, S24, S13, S3, L12]
10. **An equivalence check that compares something** (U4, sharpened): count first, and fail on zero or on unequal counts. Compare by content key, not by position. Exclude per-run fields by name. Compare floats with stated relative and absolute tolerances. Show the check fails on a known-bad input. [L9, L11, S28, S25]
11. **Settled reads, read twice** (U4, sharpened): read through the store's settled read where it has one (majority read concern, explicit refresh). Otherwise wait for a quiet period. Two reads minutes apart must match before the result counts. [L10, S26, S27]
12. **Name the memory metric** (new): say which peak is measured (process peak resident or working set, peak commit, managed heap after a forced GC, allocated bytes) and with what tool. Prefer the OS-kept peak to sampling. If you sample, give the interval. Record memory limits and GC mode, because the runtime sizes its heap from them. [S19, S21, S22, S12, S23, S20, L5, L7]
13. **Watch the run** (new): during a run, confirm with system tools what limits it (CPU, disk, network, lock). Label proxies, such as query counts standing in for reads, as inferred. [S15, L8]
14. **Trust the experiment's own machinery last** (new): after fixing the experiment script, restart the job deliberately and check that the running job uses the fixed version. Read the job's own exit code and logs, not the runner's exit code. [L13, L15]
15. **Record so someone can repeat it** (U6, sharpened): record commands, commit and build ids, tool and runtime versions, environment and config, machine, run order, reset procedure, run count, per-run readiness facts and the raw per-run values, not only the summaries. [S8, S2, S7, L19]

### Proposed result shape

Report per variant, then one verdict line per comparison:

| Variant | Runs | Median | Range | Readiness (per run) |
| --- | --- | --- | --- | --- |
| A (base, `abc1234`) | 5 | 412 s | 405–421 s | load ≤ 8%, disk 120 GB free, services fresh |
| A' (base again, A/A) | 5 | 415 s | 403–424 s | same |
| B (`def5678`) | 5 | 371 s | 366–379 s | same |

`Verdict: B faster than A by 10% (median ratio 0.90; ranges don't overlap; A/A spread 4%; threshold 5% named before the run). Measured: wall time per run. Inferred: none. Can't decide: none.`

The verdict is one of **faster**, **slower**, **same** (inside a bound named before the run) or **can't decide**. Each verdict carries the ratio, the run counts, the A/A spread and the threshold or bound. An equivalence check reports **identical**, **different** (with the first differing keys) or **can't decide** (the check is unstable between two reads, or compared nothing).

## Against

- **Candidate (b), the quiet machine isn't needed:** partly true, about even (45–55%) for whole-program measurements. S6 shows that noisy machines are usable with interleaving (most, not all, slowdowns under 10% detected), but S6 covers microbenchmarks on cloud instances, while an agent's developer machine has bursty, time-correlated load [L4, S11]. The rule therefore keeps "prefer quiet" and makes "measure and report" mandatory.
- **Candidate (c), forbid verdicts below N runs:** unlikely to be the better rule (20–45%). A hard ban would block cheap, large effects (a 2x change with 3 runs each). "Can't decide" plus "indicative" handles small samples without a ban [M1, S1].
- **Strongest evidence against the answer:** S15 warns that statistics on a wrong setup make matters worse. Rules 7 to 9 are worthless without rules 1 to 5 and 13. S7 also notes that a clean environment may not be the realistic one, so rule 2's reset state must match what the claim is about.
- **Assumptions it hangs on:** whole-program runs of seconds to hours; if an item measures nanosecond code, a harness (JMH, BenchmarkDotNet, Criterion, pyperf) must do the timing [S14, S17], and rule 7's counts are far too low. Independent runs: if runs drift over a night, interleaving spreads the drift but the spread grows, so report it.

## Unknowns

- No source gives a validated minimum run count for 3-to-10-run whole-program comparisons. M1 bounds what rank-based reasoning can show. Settling it needs an A/A study on the team's own machines (for later items).
- Thresholds for "quiet" (what CPU load is too much) aren't in any source. The field incident had 26% host CPU against about 7% normally [L4]. Settling it needs logging load next to noise over several runs.
- Abedi and Brecht's RMIT paper (ICPE 2017) wasn't read directly. It is described consistently by S6 and S7.

## Searched

- Web search: "Kalibera Jones Rigorous benchmarking in reasonable time"; "Mytkowicz Producing wrong data"; "Laaber Software microbenchmarking in the cloud RMIT"; "pyperf system tune CPU isolation"; "Barrett Virtual machine warmup blows hot and cold"; "Georges Statistically rigorous Java performance evaluation".
- Fetched and read: the 29 sources in sources.md. Papers came back as PDF bytes and were read through `pdftotext` (log: `Fixed:`).
- Set aside: ACM badging (403), BenchmarkDotNet statistical-test page (404), Abedi and Brecht (no copy found), Oracle JVM and cgroup v2 memory text (summary only), datafold data-diff (no usage text). Details are in sources.md and the log (`Tried:`).

## Validation

- Every Proposed rule cites at least one source id, field lesson or user rule; every source id S1 to S28 is cited in this report (S29 is cited as context).
- Docs checked: none of the `docs` in BRAID.md describe this research, and the brief rules out doc edits in this strand. README.md, docs/getting-started.md, docs/cli.md, docs/board.md, docs/autonomy.md, the CLI help, docs/development.md, docs/decisions.md, docs/braids-format.md, docs/roadmap.md and docs/npm-distribution.md: unchanged.

Decisions: none from the user. Mine: no experiment beyond the run-count calculation, because the question is answerable from sources and the brief asks for no code. The quiet-machine rule was sharpened rather than kept as written, which the free preset and the brief ("may sharpen") allow; it is logged as `Found:`.
For later items: 0126/B: the 15 Proposed rules and the result shape are the skill's draft rule list; the rules the worker skill's Evidence rule already covers (readiness tables, a known-bad case) should stay pointers, not copies. Later idea (out of scope here): a small `braid` measurement helper that runs a randomized interleaved matrix with an A/A baseline and prints median, range and ratio per variant.
Needs the user: none

## Impact

none

## Verified

- What 3 to 10 runs can show: `python -I run/small-n.py`, output in [run/small-n.out.txt](run/small-n.out.txt) (log `Measured:` 2026-12-04).
- Quotes from S1 to S8 match their text: checked against the `pdftotext` output by search (log `Fixed:` 2026-12-04).
- Worker gate: `npm run verify -- -List` reported "no tests, typecheck or build: only docs changed"; `npm run verify` exit 0: "docs-gate: passed suppressed=0 exclusions=0 frozen=1 text=1725", then the same select-tests line (0 tests run, as expected for a docs-only change; CI runs the full suite).
- `braid check`: braids OK.

## Assumed or not checked

- assumed: the quotes from web pages S9 to S29 are verbatim as the fetch subagent returned them; I did not re-open those pages myself.
- inferred: a bootstrap interval from 3 runs adds nothing over the range (from S1's 5-execution floor and M1; not simulated).
- inferred: OS-kept peaks catch spikes a sampler misses (from how S19, S21 and S22 define the counters; not tested here).
