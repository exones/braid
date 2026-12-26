---
id: '0210'
title: "The Windows tests run on three machines at once"
status: Planned
labels: ["kind:story", "tier:S", "sprinter"]
dependencies: []
delivery: epic
---

## Goal

A pull request waits much less for its Windows check, because the Windows tests run on three GitHub machines at the same time. The same tests run as before; none is dropped.

## Start here

- `.github/workflows/ci.yml` (the `verify` job, its fast path and its comments); `scripts/Verify.ps1` (`-Full`: docs gate, typecheck, build, Pester, Node tests, package proof); `scripts/Test-Node.ps1` (it passes `--test-shard` through already).
- `docs/development.md`, the parts about CI.
- `src/commands/pr-wait.ts` (`START_MS`, `notReported`), and who else reads the check names: `checksProblem`, `braid ci`, `braid facts`, the board.
- Measured on run 51941228977 (PR #821, 2026-12-26), 71 minutes: the Node tests 63 (3190 tests), Pester 6.5 (its installer suite alone 4), all else under 2. The last five full Windows runs took 41, 65, 64, 65 and 71 minutes; Ubuntu takes about 10.

## Change

- On Windows with Node.js 26, the full suite is split over three jobs. The Node tests are split into three parts; Pester and the package proof run once, where they balance the parts best. Ubuntu, and Windows on Node.js 24 by hand, stay as they are.
- One check named exactly `verify (windows-latest)` stays the answer for Windows. `BRAID.md`, the repository's required checks and other tools read that name, and none of them changes.
- `docs/development.md` and the workflow's comments say how it works, and how to run one part by hand.

## Already decided

- Three machines: the user, 2026-12-26, lazy-guitar-ycug: "A. Yes, as a small job of its own (recommended)". The user merges.
- No setting of the repository changes, no new package, no paid runner.
- `BRAID.md` isn't edited here, though its "20 to 35 minutes" is out of date: only the user asks for that.

## Traps

- **A skipped check counts as passed on GitHub.** The check that sums up must run whatever happens to the parts, and be red when a part failed, was cancelled, timed out or was skipped without the fast path.
- **`braid pr wait` stops when a named check isn't reported within 5 minutes** (`START_MS`). A job that waits with `needs:` may appear only when the parts end: find out on the PR itself. If so, choose a shape where the name shows from the start, without a machine that only sits and waits. A change to `pr-wait.ts` is not part of this item: if no other way works, stop and say so.
- **The fast path** (only `braids/` or `epics/` changed) looks up the last head's check by name. It must still pass in about a minute, and never pass on a head where only some parts were green.
- Two jobs may not upload an artifact of the same name.
- The split must stay fair and complete when test files are added: no list of files kept by hand.

## Out of scope

- Making tests faster, or fewer; Ubuntu; the `first run` and `node floor` workflows.

## Plan

No job gets `needs:`. A matrix dimension `part` gives Windows on 26 three jobs: part 1 keeps the name `verify (windows-latest)`, runs the docs gate, typecheck, build, Pester, shard 1 and the package proof, then reads the other two parts' jobs of this run attempt and waits at most 15 minutes (`scripts/Wait-WindowsParts.ps1`). `Verify.ps1 -Full -Part i/n` is one machine's share; `Test-Node.ps1` does the `--test-shard` split itself, prints the files and fails on none. Round 1: split, draft PR, check the name is reported within 5 minutes. Round 2: red proof, fast-path proof, second full run, report.md.

## Completion

- [ ] Every test that ran on Windows before still runs, exactly once
  Proof: from the logs of the three parts on the PR: the test files together are all files under `test/` with none twice, the sum of the tests equals that of an unsplit run at the same code (Ubuntu's file list, with platform skips named), and Pester and the package proof ran once. A part that finds no test file fails.
- [ ] `verify (windows-latest)` is red when any part is
  Proof: a pushed commit with one test broken on purpose in one part, then taken out again: links to both runs. The cancelled and skipped cases are shown the same way, or by the condition itself with the reason.
- [ ] The Windows check is faster
  Proof: a table in report.md: the five runs above, against at least two full runs of the PR, with start and end of each part and the time from the push to the green check. The time a job waits for a free machine is listed apart. No promise beyond what was measured.
- [ ] The fast path and `braid pr wait` work as before
  Proof: the run of a commit that changes only `braids/` after a green head; `braid pr wait` on the PR ending with the right exit code.
- [ ] `docs/development.md` is true again, and report.md lists each doc in `BRAID.md` `docs` as updated or unchanged
  Proof: the list in report.md.
- [ ] The worker gate from BRAID.md passes, and report.md is written with the Impact, Verified and Assumed or not checked sections
  Proof: report.md in the PR.
