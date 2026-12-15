## 2026-12-13 03:00Z

Plan: Cover the gaps in order: squash-merged plan PRs, pm-* by programme state, detached plan-* worktrees. Expect a fixture test for each.

## 2026-12-13 03:00Z

Found: plans() kept a squash-merged plan/ branch forever: it passed no PR head to the merged test, so only a merge commit counted. rest() named pm-* and detached plan-* worktrees only as 'no record or branch ties it' and never removed them. Fixed with the PR head from the GitHub read and finishedWhy() in rest(). branchTipIn can't list a detached commit (it needs a local branch tip), so that case asks merge-base against origin/<base>.
