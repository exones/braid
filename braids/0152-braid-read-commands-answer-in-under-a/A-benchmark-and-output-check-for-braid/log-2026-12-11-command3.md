## 2026-12-11 13:27Z

Plan: Trace switch BRAID_TRACE_PROCESSES in gitio.ts and github.ts (off by default). One node benchmark (scripts/measure-braid.mjs) with run/table/compare modes, interleaved seeded order, A/A as the same build twice, CPU and process readiness per round. scripts/compare-braid-output.mjs for the output check with named normalisation rules. scripts/make-braid-fixture.mjs: seeded git fast-import fixture (450 braids, 1500 inbox entries, ~1000 requests) cloned from a local bare origin. test/process-budget.test.ts on a scale 0.05 fixture. Expect: list/inbox about one git process per object, status 0150 about 370 on this repo. Not quiet: other agents load the machine to 50-85% CPU, so small differences will come out as can not decide.

## 2026-12-11 15:01Z

Measured: Before tables, this repo and the scale-1 fixture, A and A2 the same build, 10 runs for fast commands, 3 for slow ones. list starts 509 git processes here and 1506 on the fixture (about one per inbox file); status 368 and 2077; the machine was shared (17-31% CPU), A/A noise 13-34% for autonomy, status, inbox, requests, limits. Details in report.md and run/.

## 2026-12-11 15:01Z

Found: A copy of dist/ for the output check needs the package.json one folder above it (braid --version reads it) and a node_modules reachable up the tree, else the old build fails to start and both sides print the same error; the check now refuses to call that identical.

## 2026-12-11 15:23Z

Decided: Review round: ages in the output check now fold only when both outputs hold the same ages in the same places, same unit, at most 1 apart (a wrong age from a later strand now fails); the process budget is exact, a lower count fails and says to lower the budget. Because later strands (0152/D rewrites status history reads) rely on both.

## 2026-12-11 16:10Z

Fixed: CI counted 84 git processes for status 0150 on both platforms, this machine 85. Cause (traced with a stack on the fixture, and the same trace on WSL Ubuntu): this machine has t3 reachable on PATH, so status asks the running T3 (snapshotOf in board/t3.ts: git remote get-url origin, plus a t3 thread list call); CI has none. The test and the fixture runs now take every PATH folder holding a t3 command out and drop BRAID_* and GH_* settings; Windows and WSL then give identical trace lines. Budget stays exact at 84.
