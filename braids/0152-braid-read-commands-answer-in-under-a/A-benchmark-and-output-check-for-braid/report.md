# 0152/A Benchmark and output check for braid read commands

A kept way to say how fast braid's read commands are, how many `git` and `gh` processes each starts, and that a faster build prints the same thing. Every later strand of 0152 measures with it and proves its output with it.

What changed:

- `BRAID_TRACE_PROCESSES=<file>` (`src/braids/processtrace.ts`, called from `gitio.ts` and `github.ts`): one line per `git` or `gh` process started. Unset, nothing happens.
- `scripts/measure-braid.mjs`: `run` (timing in fresh processes, builds interleaved in a seeded random order, A/A as the same build twice, readiness recorded, JSON out), `table`, `compare before.json after.json`. Verdicts follow the experimenter rules: faster/slower only with ranges apart, beyond the A/A noise and the 10% threshold; same only inside 5%; else can't decide; under 5 runs "indicative".
- `scripts/compare-braid-output.mjs`: old build against new on one repository state: stdout, stderr, exit code per command; the old build is read twice and must match itself; ages fold into a named placeholder (`NORMALISE_RULES`) only when both outputs hold them in the same places, in the same unit and at most 1 apart (an age off by more, or in another unit, is a difference); no line is dropped.
- `scripts/make-braid-fixture.mjs`: seeded generator (one `git fast-import`, local bare `origin`, no GitHub remote): 450 braids with 826 strands, 1500 inbox entries, 1000 request records, braid 0150 with six strands and branch histories.
- `scripts/braid-commands.mjs`: the command list shared by all three. `log` and the other writers are not in it (they aren't reads; 0152/F's).
- `test/process-budget.test.ts` (CI): git and gh processes per command on a scale 0.05 fixture, exactly at today's count (a lower count fails too and says to lower the budget); `test/measure-verdict.test.ts`: the verdict and judge rules.
- `docs/development.md`: section "Measuring braid".

Measurement setup (all on this Windows machine, build `2b61645e`, node v26.13.0, git 2.55.0): this repository's worktree at `2b61645e`; the full fixture, scale 1, seed 1. Not a quiet machine: other agents kept it at 17–31% CPU during the runs (earlier 50–85%), so each run waited up to 3 minutes per round for under 30% (`--wait-quiet 30,3`) and ran anyway. Both columns are the same build, A and A2 (the A/A run); there is no "after" yet. Threshold 10%, same-bound 5%. Slow commands (median over 8 s on this repository, 15 s on the fixture) stopped at 3 counted runs, fixture `status`, `inbox`, `list` at 3 with no warm-up: indicative only. Raw per-run values, order and readiness are in `run/*.json`, the printed tables in `run/*.txt`.

## Before table: this repository

| Command | A median (min–max) | n | A2 median | A/A noise | git | gh |
|---|---|---|---|---|---|---|
| `--version` | 295 ms (265–625) | 10 | 298 ms | 1% | 0 | 0 |
| `help` | 309 ms (280–469) | 10 | 313 ms | 1% | 0 | 0 |
| `limits` | 336 ms (278–576) | 10 | 349 ms | 4% | 0 | 0 |
| `decisions 0150` | 1.07 s (0.86–1.95) | 10 | 1.03 s | 3% | 3 | 0 |
| `check` | 3.66 s (2.83–5.25) | 10 | 3.58 s | 2% | 27 | 0 |
| `view 0150` | 3.68 s (3.31–5.43) | 10 | 3.96 s | 7% | 5 | 1 |
| `autonomy 0150` | 1.30 s (1.12–2.02) | 10 | 1.73 s | 34% | 8 | 0 |
| `requests` | 15.2 s (14.8–18.0) | 3 | 15.4 s | 1% | 37 | 2 |
| `facts 456` | 34.7 s (32.4–49.9) | 3 | 36.7 s | 6% | 338 | 1 |
| `status 0150` | 31.7 s (28.6–44.6) | 3 | 38.9 s | 22% | 368 | 1 |
| `inbox --no-fetch` | 47.1 s (34.6–60.7) | 3 | 41.2 s | 13% | 506 | 0 |
| `list` | 45.2 s (42.3–59.2) | 3 | 42.3 s | 6% | 509 | 1 |

## Before table: the generated fixture (scale 1)

| Command | A median (min–max) | n | A2 median | A/A noise | git | gh |
|---|---|---|---|---|---|---|
| `--version` | 292 ms (256–761) | 10 | 309 ms | 6% | 0 | 0 |
| `help` | 292 ms (265–466) | 10 | 294 ms | 1% | 0 | 0 |
| `limits` | 292 ms (273–393) | 10 | 345 ms | 18% | 0 | 0 |
| `decisions 0150` | 1.77 s (1.69–2.00) | 10 | 1.77 s | 0% | 3 | 0 |
| `check` | 1.51 s (1.32–3.71) | 10 | 1.51 s | 0% | 0 | 0 |
| `view 0150` | 2.91 s (2.46–5.31) | 10 | 3.03 s | 4% | 15 | 1 |
| `autonomy 0150` | 2.89 s (2.62–4.12) | 10 | 2.79 s | 3% | 17 | 0 |
| `requests` | 5.19 s (3.93–9.04) | 10 | 4.02 s | 23% | 32 | 1 |
| `facts 456` | 341 ms (323–545) | 10 | 347 ms | 2% | 0 | 1 |
| `status 0150` | 140 s (113–212) | 3 | 110 s | 21% | 2076 | 1 |
| `inbox --no-fetch` | 105.1 s (97.0–109.3) | 3 | 107.0 s | 2% | 1503 | 0 |
| `list` | 85.7 s (85.7–103.8) | 3 | 93.5 s | 9% | 1506 | 1 |

Reading the A/A column: the noise is under 10% for most commands but 13–34% for `autonomy`, `status`, `inbox`, `requests` and `limits` on this loaded machine, so a later strand's change on those counts as real only beyond that. The process counts are exact and show the cause: `list` and `inbox` start about one `git` per inbox file (509 and 506 here, 1506 and 1503 on the fixture), `status` about one per history item. The fixture's `status` row was measured again without T3 on the PATH (`run/fixture-status-no-t3.txt`): the first measurement (64.6 s, 2077 git, `run/fixture-slow1.txt`) had run with this machine's T3 reachable, which adds one `git remote get-url origin` and a `t3 thread list` call; the re-run came on a busier machine (21% A/A), so only its process count (2076) is comparable. The fixture's `facts` is fast because it has no GitHub remote, so only the repository's own `facts` figure says anything.

## Docs

- `docs/development.md`: updated ("Measuring braid").
- `README.md`, `docs/getting-started.md`, `docs/cli.md`, `docs/board.md`, `docs/autonomy.md`, CLI help text: unchanged; no command, flag or output changed (`BRAID_TRACE_PROCESSES` is a developer switch, documented in development.md only).
- `docs/decisions.md`, `docs/braids-format.md`, `docs/roadmap.md`, `docs/npm-distribution.md`: unchanged.

## Verified

- Known bad case, counting works: with the trace switch `list` on this repository starts 509 `git` processes (about 500 expected): `run/this-slow2.txt`.
- Output check, same build twice: 12 identical, 0 different, 0 can't decide, scale 0.1 fixture, re-run after the age rule became tolerance 1 (`dist/` against a copy of itself): `run/output-check-same-build-twice.txt`.
- Output check finds a planted difference: a copy of `dist/` with `Preset: ` changed to `Preset : ` in `autonomy`: `DIFFERENT autonomy (autonomy 0150): stdout line 1: "Preset: steady" | "Preset : steady"`, 11 identical, exit 1: `run/output-check-planted.txt`.
- Trace switch unset changes nothing: base build (`7d2824e7`, built in a separate worktree) against this strand's build on this repository: 12 identical, 0 different (re-run after the age rule became tolerance 1, `facts 456` included): `run/output-check-base-vs-new-thisrepo.txt`. Normalisation rules that changed something: `age`, `ago`.
- Age rule catches a wrong age: `test/measure-verdict.test.ts` (4 pass): an age one day older is identical, two days off or another unit is different, the old build's two reads two days apart can't decide.
- Process budget: `test/process-budget.test.ts` 14 tests pass at the current counts; with the `inbox` budget lowered to 77 it fails (`inbox started 78 git processes, the budget is 77`, `run/budget-lowered.txt`), and raised to 79 it fails too (`inbox started only 78 git processes, the budget is 79: lower its git budget to 78 in BUDGET`, `run/budget-raised.txt`). Budget restored to 78.
- Gate: `npm run verify -- -Tests <9 files>` exit 0, docs gate passed, 96 tests pass, 0 fail, about 3.5 minutes (`run/gate.txt`). Picker said every test (shared `scripts/` files); I ran `process-budget`, `measure-verdict`, `git-cached-per-root`, `github`, `board-cheaper-reads`, `cli`, `inbox`, `requests` and `board-requests`: the new tests plus the tests that touch `gitio.ts` and `github.ts`, the CLI as built, and the inbox and request readers; CI runs the rest.

## Assumed or not checked

- Budgets are the counts of an isolated run (empty home, no `BRAID_*` or `GH_*` settings, no `t3` on the PATH): Windows and WSL Ubuntu give the same 12 counts and the same set of trace lines (`run/status-trace-windows-with-t3.txt` against `run/status-trace-linux.txt` shows the only real difference, the T3 call, which a machine with T3 on its PATH adds to `status`).
- assumed: timings are not a quiet-machine result; the machine was shared with other agents (17–31% CPU during runs). The slow commands have 3 runs each and are indicative only; the fixture's `status`, `inbox` and `list` ran without a warm-up round.
- not checked: the output check on the full-size fixture (the proofs ran on scale 0.05 to 0.1, this repository for the base build); the gh-dependent outputs (`requests`, `view`) depend on live GitHub and matched on this repository.
- not checked: `limits` reads T3's usage caches; it matched here, but its output can change with usage.

For later items: the per-command `gh` figure on this repository is 1–2 processes, so the 0.7 s per `gh` call dominates `view` and `requests` (0152/E). `check` starts 27 `git` on this repository but 0 on the fixture: the fixture has no branches that the check reads (`braid/*` branches under `origin/`), which 0152/C may want added to measure `check`.

Needs the user: none

## Impact

- components: `src/braids/gitio.ts` and `src/board/github.ts` gain one call each to `traceProcess` (no-op when `BRAID_TRACE_PROCESSES` is unset): `rg "spawnSync|execFile|spawn\(" src` shows these two files are the only `git` and `gh` starts, so no other reader is affected.
- docs: `docs/development.md` gets "Measuring braid".
- install: `scripts/*.mjs` ship nowhere (not in `package.json` `files`); the npm package gains `dist/braids/processtrace.js`.
