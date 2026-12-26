---
id: '0211'
title: "The six gates test names each run's record on its own"
status: Planned
labels: ["kind:story", "tier:S", "sprinter"]
dependencies: []
delivery: epic
---

## Goal

`main`'s tests don't turn red by chance on the test "six gates of two projects", so a red `main` means a real fault again.

## Start here

- `test/gate.test.ts`: `SLEEPER` (the stand-in for a test suite) and the test "six gates of two projects: at most two run at a time, the others name the holders, and all finish".
- The failure: run 51974808449, attempt 1, job `verify windows part 2 of 3`, on `main` at e68fa5e6: `5 !== 6` at `assert.equal(times.length, 6)`. The assertion just before it, that all six gates ended with 0, had passed.

## Cause

Inferred, not reproduced: each stand-in records its run in `ran-<process id>` in its project's folder, and three gates share one folder. Windows soon gives an ended process's id to a new one. A later stand-in with the same id writes over the earlier record, so six good runs leave five files. It is the only real failure of this test in the last 22 failed CI runs.

## Change

- Each stand-in records its run under a name no other run can get (for example `randomUUID()`), for `part-` and `ran-` alike. Only `test/gate.test.ts` changes.
- Look whether another helper in that file, or another test that starts several processes, names its record by process id alone, and fix only the same fault. Don't widen it: anything else goes under "For later items" in the report.

## Traps

- The test must still fail when a gate ends with 0 without running its command: keep the count of six and every other assertion as they are. No retry, no "5 or 6", no longer waiting time.
- `src/` stays as it is. If the evidence points at `braid gate` itself, stop and say "not small after all".

## Completion

- [x] Two stand-ins with the same process id leave two records
  Proof: a short run outside the suite, before and after the change, with the process id forced to one value: the old names leave one file, the new ones two. The commands and output are in report.md.
- [x] The test still catches a gate that didn't run
  Proof: with one of the six runs made to end with 0 without its record, the test fails at the count; the change is taken out again. Output in report.md.
- [ ] CI is green on Windows and Ubuntu, with this test run
  Proof: the PR's checks on the final code, and the test's name in the Windows log.
- [x] The worker gate from BRAID.md passes, and report.md is written with the Impact, Verified and Assumed or not checked sections; each doc in `BRAID.md` `docs` is listed as updated or unchanged
  Proof: report.md in the PR.

## Plan

1. Before changing anything, run the current `SLEEPER` twice with the process id forced to one value (a preload in `run/`) and count the records.
2. In `SLEEPER`, name `ran-` and `part-` with one `randomUUID()` per run; change nothing else.
3. Run the same forced-id script again, then the known bad case (one of six runs ends with 0 without its record), then the unchanged test file once.
4. Gate, report, PR; CI is the proof for Windows and Ubuntu.
