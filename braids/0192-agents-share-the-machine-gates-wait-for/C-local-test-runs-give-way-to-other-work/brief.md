---
id: '0192/C'
title: "Local test runs give way to other work"
status: Planned
labels: ["kind:task", "tier:M", "ask:architecture"]
dependencies: ['0192/B']
order: 30
---

## Goal

A local test run in this repository gives way to everything else on the computer: it starts at low process priority on Windows and Linux, and runs at most 6 test files at once instead of half the cores (12 on this computer). The strand also gives the facts for deciding between one gate slot and two.

Expected size: about 40 lines in 1 or 2 scripts, 60 lines of tests, 2 or 3 docs.

## Start here

- `scripts/Test-Node.ps1`: `npm run test`; it caps `--test-concurrency` at half the cores unless `CI` is set, and starts `node`.
- `scripts/Verify.ps1`: how the gate starts the tests.
- `test/pester/`: how scripts are tested; new script tests are Pester 5 suites.
- `src/commands/gate.ts`, `docs/decisions.md` D-gate-slots and D0192.1: the two gate slots.
- `docs/development.md`, "The gates".

## Change

- `scripts/Test-Node.ps1`: outside CI, the test run and the processes it starts have a low priority (on Windows below normal or idle; on Linux a raised nice value), and `--test-concurrency` is the smaller of 6 and half the cores. With `CI` set, nothing changes.
- `scripts/Test-Node.ps1`: a test file named on the command line that doesn't exist stops the run with an error naming it, before any test starts. Today `npm run test -- <wrong name>` runs every suite. `BRAID.md` and `docs/development.md` warn about it; the warnings go.
- `docs/development.md` and a decision row: the priority, the number and why.
- The report compares one gate slot with two, for the coordinator's recommendation to the PM: what `braid gate` runs in this repository once its worker gate is the type check, what it runs in other projects, how long a run waits with one, and what a type check waiting behind another project's long gate means.
- Shared: `scripts/Test-Node.ps1`, used by `npm run test`, `npm run verify`, `npm run verify:full` and CI.

## Already decided

- The user, 2026-12-23: test suites run in CI; locally only the type check and the one test file being worked on, "one at a time and at low priority". The PM proposed at most 6 files at once.
- Starts after 0192/B (CI runs the test suites; this computer runs the type check).
- Bursts of short-lived processes are a harm of their own (the PM, 2026-12-23; the braid's brief, "Already decided"). So the low priority is set without starting extra helper processes, nothing kills a process, and nothing lists or watches all processes. The report also says how many processes one test file and a run of 6 start, read in the code or taken from CI, never measured here, and what fewer files at once changes about that. It names one more source for the recommendation: a waiting `braid gate` on Windows asks PowerShell for a killed gate's children, once and then every 30 seconds while that fails.
- Until the PM lifts it: no process is stopped, no process lists, no command loops and no parallel bursts on this computer.
- The number of gate slots doesn't change in this strand: it affects every project that uses `braid gate`, and the PM decides on the recommendation.
- The stop on local tests (the user, 2026-12-23) holds, the single test file included, until the PM says `Tests allowed again`. Until then CI on a draft PR is the only test run.

## Out of scope

- `src/commands/gate.ts`, the slot count, a memory cap, CI's own concurrency, `.agents/skills/`, `BRAID.md` beyond that one warning.

## Plan

1. `test/pester/Test-Node.Tests.ps1` first, pushed alone: its CI run is the "fails before the change" proof (Pester runs early in `verify:full`).
2. `scripts/Test-Node.ps1`, outside CI: on Windows the script's own priority class becomes below normal (never raised) and is restored at the end, so `node` and everything under it inherit it; on Linux `node` starts through `nice -n 10`, which replaces itself with `node` (no extra process stays). Concurrency is the smaller of 6 and half the cores. An argument that is neither an option nor an option's value must exist, else the run stops before `node`.
3. Docs (`docs/development.md`, decision D0192.3, the warning in `BRAID.md`), then report.md with the slot comparison.

## Completion

- [x] Outside CI a test run and the test processes under it have a low priority, on Windows and on Linux; in CI the priority is unchanged
  Proof: a new test starts the script on a small test file that records its own priority (`os.getPriority()`), once with `CI` unset and once with it set, and passes on both CI systems; with the priority line removed, it fails (shown by a CI run of a scratch commit, or by the code before the change).
- [x] Outside CI at most 6 test files run at once, fewer on a computer with under 12 cores; in CI nothing changes
  Proof: a new test reads the arguments the script gives `node` for a small and a large core count, and with `CI` set.
- [x] `npm run test -- <a file that doesn't exist>` fails, names the file and starts no test; options and existing files work as before
  Proof: a new test; it fails before the change and passes after, shown by CI.
- [x] A test run that fails, or is stopped, still gives its exit code and cleans its temp folder as before
  Proof: the existing tests of the script pass in CI; a new one covers the exit code through the low-priority start.
- [x] report.md compares one gate slot with two, each claim measured or marked assumed or inferred
  Proof: the comparison in report.md, with the source of each number.
- [x] Docs from BRAID.md `docs` that this change makes untrue are updated, or report.md says none are affected
  Proof: report.md lists each doc checked as updated or unchanged.
- [x] The worker gate from BRAID.md passes
  Proof: the type check's exit code in report.md's Verified section; CI's full suite on the PR's head is the test proof.
- [x] report.md written: what changed, why, validation, anything open, with the Impact, Verified and Assumed or not checked sections
  Proof: report.md in the PR.
