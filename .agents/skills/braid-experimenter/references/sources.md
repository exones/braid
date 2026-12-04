# Sources of the braid-experimenter rules

The ids the rules cite. The research (`[S<n>]`, `[M1]`) is braid's strand 0126/A in the braid repository, accessed 2026-12-04, with what each source says and how much was read; the field lessons (`[L<n>]`) came from another programme's measurement work. Re-read a source before quoting it.

## The user's rules

- U1 Like for like: the same parameters, data size and state, machine and build settings.
- U2 A quiet machine: nobody else running, load checked before and during the run, and said in the result.
- U3 Noise first: run the same build twice to measure run-to-run variation before comparing two builds.
- U4 No empty comparisons: a check that compared nothing fails; wait for writes to settle; two reads must match before a result counts.
- U5 "Can't decide" is a valid result when the noise is as big as the difference.
- U6 Record what was run (commands, versions, environment) so someone else can repeat it.

## Research

- S1 Kalibera, Jones: Rigorous Benchmarking in Reasonable Time (ISMM 2013). https://kar.kent.ac.uk/id/document/3127886
- S2 Kalibera, Jones: Quantifying Performance Changes with Effect Size Confidence Intervals (2013; arXiv 2020). https://arxiv.org/abs/2007.10899
- S3 Georges, Buytaert, Eeckhout: Statistically Rigorous Java Performance Evaluation (OOPSLA 2007). https://dri.es/files/oopsla07-georges.pdf
- S4 Mytkowicz, Diwan, Hauswirth, Sweeney: Producing Wrong Data Without Doing Anything Obviously Wrong! (ASPLOS 2009). https://users.cs.northwestern.edu/~robby/courses/322-2013-spring/mytkowicz-wrong-data.pdf
- S5 Barrett et al.: Virtual Machine Warmup Blows Hot and Cold (OOPSLA 2017). https://arxiv.org/abs/1602.00602v6
- S6 Laaber, Scheuner, Leitner: Software Microbenchmarking in the Cloud. How Bad is it Really? (EMSE 2019). https://research.chalmers.se/publication/511491/file/511491_Fulltext.pdf
- S7 Duplyakin et al.: Avoiding the Ordering Trap in Systems Performance Measurement (USENIX ATC 2023). https://www.usenix.org/conference/atc23/presentation/duplyakin
- S8 Hoefler, Belli: Scientific Benchmarking of Parallel Computing Systems (SC '15). https://htor.inf.ethz.ch/publications/img/hoefler-scientific-benchmarking.pdf
- S9 pyperf: Tune the system for benchmarks. https://pyperf.readthedocs.io/en/latest/system.html
- S10 hyperfine README. https://github.com/sharkdp/hyperfine
- S11 Victor Stinner: My journey to stable benchmark, part 1 (system) (2016). https://vstinner.github.io/journey-to-stable-benchmark-system.html
- S12 BenchmarkDotNet: How it works; Diagnosers. https://benchmarkdotnet.org/articles/guides/how-it-works.html
- S13 Criterion.rs book: Analysis Process; Command-Line Output. https://bheisler.github.io/criterion.rs/book/analysis.html
- S14 JMH README and samples 11 and 12. https://github.com/openjdk/jmh
- S15 Brendan Gregg: Active Benchmarking. https://www.brendangregg.com/activebenchmarking.html
- S16 Laurence Tratt: Minimum Times Tend to Mislead When Benchmarking (2019). https://tratt.net/laurie/blog/2019/minimum_times_tend_to_mislead_when_benchmarking.html
- S17 Aleksey Shipilёv: Nanotrusting the Nanotime (2014). https://shipilev.net/blog/2014/nanotrusting-nanotime/
- S18 Andrey Akinshin: Statistical approaches for performance analysis (2020). https://aakinshin.net/posts/statistics-for-performance/
- S19 Linux kernel docs: The /proc Filesystem. https://docs.kernel.org/filesystems/proc.html
- S20 Microsoft Learn: Garbage collector config settings. https://learn.microsoft.com/en-us/dotnet/core/runtime-config/garbage-collector
- S21 Microsoft Learn: Process.PeakWorkingSet64; GC.GetTotalMemory. https://learn.microsoft.com/en-us/dotnet/api/system.diagnostics.process.peakworkingset64
- S22 Microsoft Learn: PROCESS_MEMORY_COUNTERS. https://learn.microsoft.com/en-us/windows/win32/api/psapi/ns-psapi-process_memory_counters
- S23 Python docs: tracemalloc. https://docs.python.org/3/library/tracemalloc.html
- S24 Lakens: Equivalence Tests: A Practical Primer (SPPS 2017). https://pmc.ncbi.nlm.nih.gov/articles/PMC5502906/
- S25 Python math.isclose; NumPy numpy.isclose. https://docs.python.org/3/library/math.html#math.isclose
- S26 MongoDB manual: Read Concern. https://www.mongodb.com/docs/manual/reference/read-concern/
- S27 Elasticsearch: Near real-time search. https://www.elastic.co/guide/en/elasticsearch/reference/current/near-real-time.html
- S28 dbt-audit-helper README. https://github.com/dbt-labs/dbt-audit-helper
- M1 A calculation: with n runs per side and no real difference, the chance the two sets don't overlap at all is 0.333 at n=2, 0.100 at n=3, 0.029 at n=4, 0.008 at n=5.

## Field lessons

- L1 All variants on one base commit, built before the first measured run.
- L2 A readiness checklist logged per run.
- L3 Interleave variants, never all runs of one variant in a row.
- L4 A dedicated quiet machine: a slowdown seen on a busy workstation didn't reproduce on a quiet one.
- L5 Record host load and the exact config; memory behaviour followed host memory, not the component's own limit.
- L6 Measure noise first, at least twice, and report ranges: the same build's peak memory moved by a quarter between nights.
- L7 A sampling interval bounds what you can claim.
- L8 Proxies are inferred, not measured.
- L9 An equality check must fail on empty input: a digest of zero sets would have passed every comparison.
- L10 Digest only after writes settle; two digests minutes apart must match.
- L11 Exclude per-run fields and compare by content key, not position or placement.
- L12 Noise as big as the difference: the check can't decide; compare at a higher level or use an independent check.
- L13 A fix to the experiment script applies only after a deliberate restart.
- L14 Clean build state between variants, with one retry.
- L15 A job runner's exit 0 is not the job's verdict.
- L16 No maintenance on the measurement machine during a measured run.
- L17 Check the disk floor before starting a long matrix.
- L18 Estimates stay labelled until measured.
- L19 Report ranges, run counts, readiness facts, measured against inferred, and what the method can't decide.
