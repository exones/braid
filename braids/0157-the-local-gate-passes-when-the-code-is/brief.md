---
id: '0157'
title: "The local gate passes when the code is right, even on a busy machine"
status: To Do
labels: ["kind:story", "tier:S", "sprinter"]
dependencies: []
related: ['0074', '0080', '0084', '0078', '0086', '0089', '0148', '0087']
delivery: epic
---

## Goal

`npm run verify` on a loaded developer machine (other agents, builds and test runs at the same time) fails only when the code is wrong. Today workers lose 20–30 minutes rerunning the gate because a few tests depend on timing or on Windows file locks, and once the gate hung silently for about 50 minutes. This sweep closes the leftovers about that (read each in full with `braid inbox`):

- 2026-11-25-01yh: the requests multi-process lock test fails under machine load.
- 2026-11-25-kzbl: the multi-process stale-lock test fails under load.
- 2026-11-28-eobh: two tests fail on timing when the machine is loaded (one still asserts `0m`).
- 2026-11-28-fvfr: the Windows test "clean says a worktree is still in use" can fail under load (a 20 s hold).
- 2026-11-29-der5: test/reviews.test.ts can fail on Windows with EPERM renaming reviews.json.
- 2026-11-29-khxu: two tests fail now and then in `npm run verify` on Windows under load.
- 2026-12-10-cfru: the quick gate stalled with no output for about 50 minutes; which test hung is unknown.
- 2026-12-03-300z and 2026-12-03-yv5n (same thing): test/support/done-fixtures.ts holds a literal NUL in a Map key, so git treats it as binary; write it as the `\0` escape.

## Already decided

- Fix the cause, not the symptom: tests wait on a condition with a generous deadline instead of fixed sleeps or tight elapsed-time asserts; time-dependent asserts use an injected clock where the code allows it. Don't just raise timeouts across the board, and don't skip or delete tests.
- Where the product itself has the race (for example the EPERM on a rename of reviews.json on Windows), fix the product code with a short retry, the way other state writes already do, and keep the test.
- A test or gate step that hangs gets a per-test timeout so the gate fails with the test's name instead of going silent; the runner prints which file is running if it can do so cheaply.
- Don't change CI configuration or repository settings. Don't change the skills, AGENTS.md or BRAID.md.
- Re-check each leftover first; if one is already fixed on main, say so in the report and close it.

## Completion

- [x] Each listed leftover is fixed or shown already fixed, with the cause named in the report.
  Proof: report.md lists each handle · cause · fix (file and test).
- [x] The gate passes repeatedly under load.
  Proof: the listed tests run 10 times in a row while the machine is loaded (for example a parallel `node --test --test-concurrency=12` of the suite), with 0 failures; the full `npm run verify` passes twice under the same load. Numbers in report.md.
- [x] A hanging test fails the gate with its name within a bounded time instead of going silent.
  Proof: a deliberately hanging test (not committed) makes the gate fail naming it; shown in report.md.
- [x] done-fixtures.ts is text to git.
  Proof: `git diff` and `git grep` show its content.

## Plan

Re-check each leftover against main; fix the ones still open: a shared `renameRetry` (EPERM/EBUSY/EACCES) for reviews.json and the board's lease files, the inbox test matching any age, the Windows "still in use" test holding the folder until the test ends, `--test-timeout` and `--test-force-exit` in `scripts/Test-Node.ps1`, and the NUL in done-fixtures.ts as `\0`. Prove with 10 parallel runs of the listed files, a deliberately hanging test, and the full gate.
