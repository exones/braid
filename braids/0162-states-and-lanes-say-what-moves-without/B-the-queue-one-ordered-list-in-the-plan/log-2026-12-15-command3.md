## 2026-12-15 19:29Z

Decided: (architecture) The PM keeps pm/<slug> checked out in its own worktree (braid-pm SKILL), and writeBranch refuses to move a checked-out branch. Options: commit in the PM's worktree (a second writer in its checkout), move the branch under it (leaves its worktree showing staged reversals), or write on origin/pm/<slug> only and leave the local branch alone. Chose the last: the queue writer commits on the remote tip, pushes, moves only the tracking ref; offline it refuses. The plan readers take the newer of pm/<slug> and origin/pm/<slug> by commit time, and the PM pulls before its next plan edit (proposed for 0162/F). Reversible: one option of writeBranch.

## 2026-12-15 20:22Z

Found: The first gate set, chosen by test text matching the changed names, missed test/clean-programmes.test.ts: braid clean reads plans through readPlansSync without the test naming it, and its keep reason lost "origin/pm/<slug> says" once the readers chose origin. CI caught it. A set for a change to a shared reader has to include the tests of the reader's callers (by the commands they import), not only tests that mention it; the widened set was 116 files and passed (1350 tests).
