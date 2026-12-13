## 2026-12-12 21:28Z

Measured: The three leftovers are still open on main (514992b1, src equal to origin/main). New tests in test/reviews.test.ts run against that build: wap4 (old record holding another record's folder, child forgotten) and 9ufl (old record holding an idle coordinator's checkout that T3's thread list names, child forgotten) both print "would remove 0001/B: review thread …: checkout …t3-aaa / …t3-par and branch …"; kw5d (braid review for a shared researcher from the coordinator's checkout) records instead of refusing. 5 of the 6 new tests fail on main; the sixth pins the branch-only kept record, unchanged.

## 2026-12-13 00:08Z

Measured: Worker gate on 13 files (clean-*, launch, t3, sprinters, thread-check, start-clean, unreadable-other-items, writing-reads): 125/127 in 58 min on a loaded machine (about 80 node/git processes, CPU about 70%). launch.test.ts failed because its fixture gave a worker and a reviewer the same folder, which is now refused: fixed with a folder per child, then 31/32 with start-clean. The one left, start-clean's "still in use" test, holds the folder with a process that lives 20 s, while clean took 196 s and 285 s to reach it here: the holder had exited. It covers item worktrees, a path this change doesn't touch; inferred load, left to CI on Windows.

## 2026-12-13 00:22Z

Fixed: CI (ubuntu) failed two tests in test/board-t3-mcp.test.ts that compare the signed-in snapshot with the CLI one: `checkouts` differed. Cause: it was built from `byId`, which in the signed-in read also holds `known` (every live thread, other projects and subagents too), and running threads were added a second time from `occupied`. Fix: one folder per thread from the project's listed threads (`named`), overridden by the running threads read, sorted by id. The t3cache path never builds it. board-t3-mcp 10/10, the six new reviews tests 6/6.

## 2026-12-13 01:34Z

Measured: start-clean re-run alone (gate, CPU load 76%): 13/14 in 49 min. The "still in use" test fails here as before (clean reached the folder after 238 s; the holder lives 20 s), and it passes in CI on Windows at 4324a101 (run 49045350828, both verify jobs green). Gate box left unticked, as the coordinator asked.
