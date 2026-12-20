# Field lessons: experiments from another programme

The PM of programme pm/autonomous-dev-machine forwarded these on 2026-12-04, verbatim, from another programme's measurement work (its braid on aggregation memory), in neutral wording safe for this public repository. They are a source of the `braid-experimenter` skill alongside 0126/A's research; cite them as `[L<n>]` (lesson number).

## Setup, like for like

1. All variants on one base commit, built before the first measured run. Incident: comparing a fix against a moving main would have mixed in unrelated changes; the matrix (base, A, A+B, A+C, A+B+C) was cut from one head.
2. A readiness checklist logged per run: CPU idle, free disk, services restarted, fresh databases, same data set and date. Incident: one run started with a service that had restarted dozens of times; the log made it visible.
3. Interleave variants (A B C A B C), never all runs of one variant in a row. Incident: background drift over a 7-hour night would otherwise read as a build effect.
4. Run on a dedicated quiet machine, never on the developer machine that hosts parallel agents. Incident: a +291 s slowdown seen on a busy workstation (host CPU 26% vs ~7% in other runs) did not reproduce on a quiet machine; the same build there was 15% faster than the baseline.
5. Record host load and the exact config (memory limits, GC mode, thread counts) with every result. Incident: an 8 GiB hard memory limit turned a memory test into an out-of-memory failure, because the component under test reacted to host memory, not to its own limit.

## Noise and repeatability

6. Measure noise first: run the same build at least twice and report ranges, not single values. Incident: peak memory of the same build was 2.1-2.2 GB one night and 2.6-2.8 GB the next; a single run would have passed or failed a 2.4 GB bar by chance.
7. Sampling interval bounds what you can claim: a 5 s sampler can miss short peaks; say so.
8. Proxies are inferred, not measured: if you count database queries as a proxy for reads, say which other queries fall in the same window. Incident: "no extra reads" rested on a query count, labelled inferred.

## Output equality checks

9. An equality check must fail on empty input. Incident: an output digest hashed zero sets (a wrong command and a lookup in only one collection) and would have "passed" every comparison.
10. Take the digest only after writes have settled, and prove stability: a quiet period, then two digests minutes apart must match. Incident: digests taken while the store was still being written gave different counts for the same build.
11. Exclude per-run fields (ids, timestamps, run tags) and compare by content key, not by position or physical placement. Incident: two runs of the same build differed in every set's values (a per-run field) and in one set's size (store placement), so the method could not separate a real change from noise.
12. If noise between runs of the same build is as large as the difference between builds, say the check cannot decide, and compare at a higher level (result values rather than raw storage), or rely on an independent check (a nightly comparison against a reference).

## Running the experiment

13. A fix to the experiment script takes effect only after a deliberate restart; verify the running job uses the fixed version. Incident: a fix planned "between runs" never applied because the old job kept running for hours with the broken check.
14. Clean build state between variants, with one retry. Incident: the 4th of 5 builds failed on leftover frontend state while each variant had built cleanly on its own; the restart reused the 3 finished builds.
15. A job runner's exit 0 is not the job's verdict: read the job's own exit code and logs.
16. No maintenance on the measurement machine while a measured run holds it (cleanup, scans, pruning, builds): it skews timings. Free disk before the run, only rebuildable output, after a dry run.
17. Check the disk floor before starting: a long matrix writes tens of GB. Incident: 21.6 GB free against a 60 GB floor; ~40 GB of rebuildable caches and build output freed first.
18. Estimates are labelled as such and replaced by measurements when available (durations especially).

## Reporting

19. Report per variant: ranges, run count, the readiness facts, what's measured vs inferred, and what the method cannot decide. Incident: a decision to merge rested on memory/time (clear) while output equality stayed "not shown", stated explicitly with a fallback check.
