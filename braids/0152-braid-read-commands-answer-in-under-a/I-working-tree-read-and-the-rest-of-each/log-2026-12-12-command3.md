## 2026-12-12 04:18Z

Found: after 0152/E the profile on the base build (33484632), large fixture, shows where the read commands' time goes outside git and GitHub: check 1.23 s of 1.23 in stat 0.36, readFile 0.32, existsSync 0.32, readdir 0.07 (no process at all); view, autonomy and list 0.8 to 1.0 s of 2.4 to 2.7 s in stat+existsSync+readFile+readdir, the rest spawnSync (0.9 to 1.0 s); requests 1.5 s of 6.7 s the same, spawnSync 4.0 s. Cause: fsTree does exists+stat+read per file and a stat per directory entry. One git start costs 47 to 61 ms here now (20 runs, min and median), node start 59 ms, so 8 starts is about half a second.

## 2026-12-12 05:21Z

Plan: before each measured run: A = base build 33484632 and B = 6a6ae808, each built with tsc -p tsconfig.build.json in its own worktree (node_modules linked), A twice (A and A2) for the A/A run, rounds interleaved in a seeded random order. Readiness before the fixture run (expected, live): fixture seed 1 scale 1 (450 braids, local bare origin, no GitHub remote) built once, same for all variants, live yes; CPU expected under 25%, live 39% at start, 4 to 21% per round (other agents: 2 codex, 7 claude), disk 300 GB free; node v26.13.0, git 2.55.0.windows.3, expected same, live same; HOME isolated; cache state: no GitHub remote, so a failing gh start in every run of the gh-reading commands, both builds. Expect: check well under the base 1.1 s (fewer syscalls), the git-start commands 20 to 40% faster.

## 2026-12-12 05:21Z

Measured: fixture (450 braids), 7 runs per variant after 1 warm-up round, medians (min-max): check A 1.12 s (1.09-1.21), A/A 1.14 s, B 0.52 s (0.49-0.66), faster 0.47x; decisions 1.41 to 0.72 s faster 0.51x; view 2.00 to 1.34 s faster 0.67x; autonomy 2.05 to 1.25 s faster 0.61x; requests 3.60 to 2.11 s faster 0.58x; status 3.99 to 2.34 s faster 0.59x (A/A 20%); list 1.75 to 1.10 s faster 0.63x; inbox 0.42 to 0.41 s, limits 0.12 to 0.11 s, facts 0.22 to 0.24 s: no change beyond noise. All A/A spreads 0 to 8% except status. Raw runs and readiness: run/fixture-1.json.

## 2026-12-12 05:21Z

Decided: the first repository run (run/repo-fast, a copy of 0152/E's measure-e.mjs) is dropped and rerun with run/measure-warm.mjs, because that script compared a base without the GitHub cache with a new build with it; here both builds include 0152/E, so the base also read the cache the B-warm priming run had just written, and A, A2 and B-warm were not like for like. Every variant now gets the same treatment: warm (an untimed priming run of the same command before each timed run) or --fresh.

## 2026-12-12 05:21Z

Measured: this repository (a worktree of it, 7 runs per variant, A/A, warm GitHub cache primed before each timed run, T3 reachable), medians A / A2 / B in seconds: check 2.21 / 1.95 / 1.36 faster 0.62x (A/A 12%); decisions 0.85 / 0.85 / 0.62 can't decide 0.73x (ranges touch); view 0.99 / 0.93 / 1.04 can't decide (one B run 3.3 s); autonomy 1.17 / 1.16 / 0.72 can't decide 0.62x; requests 4.87 / 3.89 / 2.84 can't decide 0.58x (A/A 20%); status 7.13 / 7.90 / 8.10 can't decide (A/A 11%); inbox 0.66 / 0.77 / 0.58, list 1.35 / 1.26 / 1.30, limits 0.10 / 0.11 / 0.12 all can't decide. git processes per command A to B: check 13 to 10, view 5 to 4, autonomy 8 to 5, requests 23 to 15, status 24 to 14, list 7 to 7. The machine was not quiet: CPU 10 to 60% per round, median 29% (other agents), so differences under about 10% don't count and most ranges touch.

## 2026-12-12 05:21Z

Measured: with --fresh (GitHub read each run) on this repository, 7 runs: view 3.62 / 3.98 / 3.46 s, list 4.33 / 3.89 / 3.88 s, requests 8.63 / 8.37 / 6.81 s, status 10.43 / 10.99 / 9.36 s for A / A2 / B: all can't decide or same; gh pr list alone is 2.3 to 3.3 s of it (0152/C measured), so --fresh stays over 1 s by design.

## 2026-12-12 05:21Z

Found: status on this repository with a warm cache still takes 6 to 8 s, and 3.9 of 5.9 profiled seconds are idle waiting: wrapping child_process.execFile shows 7 cmd.exe /d /s /c calls (t3.cmd, thread show per thread), each 0.7 to 1.3 s, 3 to 4 at a time; the 9 synchronous git starts of the same run take 0.8 s. Not git, not GitHub: T3 thread reads, which 0152/E also named. A cache or one batched T3 read is a later item; this strand doesn't touch the T3 reader.

## 2026-12-12 05:22Z checkpoint

Done: code, tests, measurements, report. Box 1 (every read command under 1 s) is left open with a measured cause per command in report.md: git starts and the 450-braid read on the fixture, T3 reads in status, network in requests. Next: PR into the braid branch. Open: none.

## 2026-12-12 05:32Z

Fixed: review of 9e917912. readBlobs emptied its memo at the cap before reading wanted blobs back, so a blob already memoised and wanted again came back null (test crosses a cap of 3, fails on the old code). originUrlByFiles kept a trailing # comment and took the last of two url lines where git strips the comment and takes the first; it now answers only for exactly one plain url line, else Git. Also: file readers ask Git when GIT_DIR or GIT_COMMON_DIR is set; the worktreeconfig guard now matches a real config key.
