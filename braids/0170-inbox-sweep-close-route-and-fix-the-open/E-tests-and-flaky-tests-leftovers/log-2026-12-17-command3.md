## 2026-12-17 16:52Z

0khj (PM's leftover) is the same issue as E's row 56x9 (braids-repo fixture has no root of its own). Fixing 56x9 as assigned; the PM can close 0khj with it.

## 2026-12-17 18:52Z

Found: the older request-list tests needed an optional blocks group because readGithub shares a result per repository for 3 s (src/board/github.ts SHARE_MS): the line depended on how fast the test ran. The tests now call resetGithubMemory before the read.

## 2026-12-17 18:52Z

Decided: not built: a push for an escalated request on a Done item (half of 2026-11-26-x4s2). docs/board.md says nothing new is pushed for a Done item, so it changes decided behaviour; proposed to the PM. Options: propose (chosen), build it here.

## 2026-12-17 18:52Z

Found: the braids-repo fixture failure (56x9, 0khj) did not reproduce in this worktree (the old test file passed 4 of 4 runs); 0170/D measured it on a clean worktree of 3702ae34. The test now reads a copy in the temp folder, so no enclosing repository can answer.
