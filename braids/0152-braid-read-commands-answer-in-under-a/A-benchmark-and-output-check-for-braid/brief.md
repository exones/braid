---
id: '0152/A'
title: "Benchmark and output check for braid read commands"
status: To Do
labels: ["kind:task", "tier:M", "experiment"]
dependencies: []
order: 10
---

## Goal

Before anything gets faster, a kept, repeatable way to say how fast braid's read commands are and that their output didn't change. Every later strand of 0152 measures with it and proves its output with it; the final report's before and after tables come from it.

Expected size: about 600 lines in 6 files (two scripts, a fixture generator, a test, a doc section).

## Start here

- The braid's brief (0152): the measured table of 2026-12-11 and the command list; the benchmark covers exactly those commands.
- `src/braids/gitio.ts`: every `git` process the CLI starts goes through `gitSync`, `gitAsync` or `catBatch*`, and `spyOnGit` already observes them (tests use it). `src/board/github.ts`: every `gh` call.
- `scripts/Verify.ps1`, `scripts/Select-Tests.ps1`, `.github/workflows/ci.yml`: how a script becomes part of the gate and CI.
- `docs/development.md`: where the measuring how-to goes.

## Change

- A benchmark script (`scripts/Measure-Braid.ps1`, or a node script under `scripts/` if that is simpler cross-platform): runs each read command of the brief's list (a fixed argument set per command, e.g. `view 0150`, `status 0150`, `inbox --no-fetch`) N times after a warm-up, on a given repository and a given build of braid, and prints a table: median, min, max, and the number of `git` and `gh` processes per command. Its output is also written as JSON, so two runs (before, after) can be compared by a second mode of the same script.
- Counting processes: an environment switch (e.g. `BRAID_TRACE_PROCESSES=<file>`) that makes `gitio.ts` and `github.ts` append one line per process started, with its first arguments. Off by default; nothing changes when unset.
- An output check (`scripts/Compare-BraidOutput.ps1` or a mode of the benchmark): runs every command of the list with two builds (an old `dist/` copy or package, the new one) on the same repository state, and diffs standard output, standard error and exit code per command. Parts that legitimately differ between two runs (relative times such as "3m ago") are normalised by a named, listed rule, never by dropping the line.
- A large fixture: a script that generates a read-only test repository about three times this repository's size (about 450 braids with strands, logs and reports, 1500 inbox entries on `braid-inbox`, a `braid-requests` branch with records, several `braid/*` branches), deterministically from a seed, in a temporary folder. It has no GitHub remote (gh calls are measured on this repository only).
- A CI guard that can't be flaky: a node test (`test/process-budget.test.ts`) that runs each read command on a small generated fixture and asserts the number of `git` processes per command stays at or under a budget written in the test. A later strand that lowers the count lowers the budget in the same PR; a change that raises it fails CI. Timings are not asserted in CI (shared runners are too noisy); they are measured with the benchmark on the user's Windows machine.
- `docs/development.md`: how to run the benchmark and the output check, and what the budget test guards.

## Already decided

- Kept form: the timing benchmark is a script run by hand (and by every strand of 0152 in its report), the process-count budget is a CI test. Timing in CI was rejected: runner noise would make it flaky or toothless.
- "A read-only copy of a large project" is the generated fixture, not a copy of a real project: it can be rebuilt anywhere, holds no private data, and grows with the seed. If the user names a real project instead, the benchmark also takes any repository path.
- Measure with the braid-experimenter skill's discipline: quiet machine checked, an A/A run (same build twice) first to measure the noise, at least 10 runs per command, spread reported.
- This strand changes no command's behaviour or output; the trace switch is off by default.
- Starts on the braid branch as it is; it doesn't touch the strand-letter code 0151 changes.

## Out of scope

- Making anything faster.
- Timing assertions in CI.

## Completion

- [ ] The benchmark runs every command of 0152's list on this repository and on the generated fixture and writes the table and JSON
  Proof: the before table for both repositories (median, min, max, git and gh processes per command) under report.md's Verified, on this Windows machine at the strand's base commit.
  Readiness: quiet machine (CPU load and running node and git processes listed before the run), same build, same repository state (commit shas of the branches read), braid board stopped or noted; an A/A run of 10 per command first, its spread reported; the verdict says a command's change is real only beyond that spread.
  Known bad case: with the trace switch set, `list` on this repository counts about 500 `git` processes at the base commit; a count near zero there means the counting is broken.
- [ ] The output check finds a planted difference and passes on identical builds
  Proof: two runs in report.md: the same build twice (no differences for any command), and a build with one deliberate output change in one command (the check names that command and the line).
- [ ] The process-budget test runs in the gate and in CI and fails when a command starts more processes than its budget
  Proof: the test passes at the current counts; with one budget lowered below the current count it fails naming the command (the output of both runs in report.md).
- [ ] With the trace switch unset, every command's output and the gate's tests are unchanged
  Proof: the output check of the base build against this strand's build, on this repository, with no differences.
- [ ] Docs from BRAID.md `docs` that this change makes untrue are updated, or report.md says none are affected
  Proof: report.md lists each doc checked as updated or unchanged.
- [ ] The worker gate from BRAID.md passes
  Proof: the gate's output in report.md's Verified section, with the test counts.
- [ ] report.md written: what changed, why, validation, anything open, with the Impact, Verified and Assumed or not checked sections
  Proof: report.md in the PR.

## Plan

- `src/braids/processtrace.ts` and two call sites (`gitio.ts`, `github.ts`): `BRAID_TRACE_PROCESSES=<file>` appends one line per git or gh process; off when unset.
- `scripts/braid-commands.mjs` (the command list and the named normalisation rules), `scripts/measure-braid.mjs` (run, table, compare), `scripts/compare-braid-output.mjs`, `scripts/make-braid-fixture.mjs`.
- `test/process-budget.test.ts` on a scale 0.05 fixture; budgets equal today's counts.
- Measure: this strand's build twice (A, A') on this repository and on the full fixture, base build output-checked against the new build; `docs/development.md` section "Measuring braid".
