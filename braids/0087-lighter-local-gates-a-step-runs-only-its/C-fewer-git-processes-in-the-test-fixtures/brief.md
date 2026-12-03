---
id: '0087/C'
title: "Fewer git processes in the test fixtures"
status: To Do
labels: ["kind:task", "tier:M"]
dependencies: ['0087/B']
order: 30
---

## Goal

The test suite starts fewer git processes. While `npm run verify` runs, about 600 git.exe, 160 conhost and 77 sh start every 10 s, about 43% CPU from process starts alone, each scanned by Defender (PM's investigation, 2026-11-28). Batch git calls in the fixtures where it is cheap.

Expected size: about 300 lines across test/support and the heaviest test files.

## Start here

- Count first: which test files and helpers start the most git processes (for example wrap git through a counting shim on PATH for a run of each test file one at a time, or count `execFile`/`spawn` of git per file). Work from the top of that list down.
- `test/support/start-fixtures.ts`, `test/support/done-fixtures.ts`, `test/fixtures/`: shared repo setup.
- Tests that run `git init`, `git config` and an initial commit per test.

## Change

- Where cheap: one repo per suite instead of one per test (a template repo made once and copied, or `git clone --local`), `git -c user.name=… -c user.email=…` or `GIT_CONFIG_*` instead of separate `git config` runs, one `git commit` instead of several setup commits.
- Shared: the fixtures in `test/support/` and `test/fixtures/`, used by most test files.
- At the end, on a quiet machine (no other gate running), time the quick gate (`npm run verify`) for one-file changes to a narrowly imported module (`src/commands/launch.ts`) and to a hub (`src/braids/store.ts`), with the fixed-steps and tests split, against 0087/A's numbers (PM's answer bumpy-mango-39z3, 2026-12-03). This is the measurement for the braid's "minutes" box; write the hub limit in the report.
- Stop when the next change would need a test rewritten around a new shape; list the rest in the report.

## Already decided

- Tests keep making real git repos and spawning the CLI; this strand trims setup, not what the tests prove. A test whose isolation needs its own repo keeps it.
- Targeted runs only, as if merging to main (the user, 2026-12-02): the fixed sample and the changed test files; CI runs the full suite. No local `verify:full`.
- Runs after 0087/B, which owns the temp-dir cleanup and the pinned git settings; build on its helper.
- Related to 0077 and 0078/E (see the braid brief): merge main first if 0077 has landed; keep edits in shared files small.

## Out of scope

- Product code (`src/`): making the CLI itself call git less.
- The test picker: 0087/A.

## Completion

- [ ] report.md gives the git process count on a fixed sample of the heaviest test files before and after, measured the same way, and the CI test job times before and after
  Proof: readiness tables for both sides (same files, same machine state, same counting method, number of runs and spread), the counts in Measured log entries; the CI times from this PR's checks against the braid branch's last run.
- [x] The count is lower; report.md names the files changed and the heavy spots left, with why each was left
  Proof: the before and after counts above; a check that the counter sees a known git call (it counts one `git status` as one).
- [x] report.md gives the quick gate's time on a quiet machine for a one-file change to `src/commands/launch.ts` and to `src/braids/store.ts`, split into fixed steps and tests, next to 0087/A's numbers, and states the hub limit
  Proof: a readiness table (no other gate or test run on the machine, CPU idle before the run, same branch state for both), then the two runs' times in Measured log entries.
- [x] Docs from BRAID.md `docs` that this change makes untrue are updated, or report.md says none are affected
  Proof: report.md lists the docs checked.
- [x] The gate command from BRAID.md passes
  Proof: the quick gate's output in report.md's Verified section, with the test counts; CI runs the full suite.
- [x] report.md written: what changed, why, validation, anything open, with the Impact, Verified and Assumed or not checked sections
  Proof: report.md in the PR.

## Plan

- Count: a `--import` preload (`NODE_OPTIONS`) wraps `child_process` spawn, spawnSync, execFile, execFileSync, exec and execSync and logs every `git` call; inherited by the CLI processes the tests spawn. Run per test file; the heaviest ten are the fixed sample.
- Change (fixtures only): `test/support/git-setup.ts` writes a repo's identity and `origin` into `.git/config` (no `git config`, `git remote add` process); `done-fixtures` `world()` and `start-fixtures` `repo()` build their repos once per shape and copy them; two pushes become one; the same identity helper in the other test files that repeat the pattern.
- Left: `git -c core.quotePath=false …` calls made by the product (`src/braids/gitio.ts`), out of scope.
- Measure: sample before/after with the same counter and `-P 3`; quick gate for `launch.ts` and `store.ts` in a clone on a quiet machine.
