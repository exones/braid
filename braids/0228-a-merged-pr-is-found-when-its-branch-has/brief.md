---
id: '0228'
title: "A merged PR is found when its branch has another name"
status: Planned
labels: ["kind:story", "tier:S", "sprinter"]
dependencies: []
delivery: epic
---

## Goal

An item whose PR merged from a branch with the item's id but another slug reads Done, and its braid can close.

Expected size: about 80 lines in 3 files.

## Cause

Past GitHub's 500 newest PRs, braid looks a started item's merged PR up by the recorded branch name only (`src/board/accepted-prs.ts`, the `Ask` with a `branch`: `listArgs`, `aliasOf`). A PR from `braid/<number>/<letter>-<other slug>` isn't found, though it counted while it was in the list (`keyOfBranch` reads only the id).

Seen in another project: a strand's PR merged on 2026-11-28 from a branch with another slug, into another braid's branch. The strand, and so its braid, have read Working since, with all work merged. `braid accept` and `braid edit --status Done` use the same lookup, so nothing closes it.

## Change

- When the lookup by the recorded branch answers "no merged PR", ask GitHub once more by the start of the branch name: `braid/<number>/<letter>-` for a strand, `braid/<number>-` for a story or braid. `gh pr list --state merged --search "head:<start>"` finds it (tried on the case above: exactly one answer).
- Every rule on what counts stays: `keyOfBranch` must give the item's id, and the merge must be newer than the item's last start, and so on. An answer is kept in the same file as the branch lookups and a miss isn't asked again for ten minutes, as today. A kept PR of another branch is at present thrown away as damaged: it must stand when it has the item's id.
- No second question when the first one failed or wasn't answered, and the limit on a whole-project read holds for the second question too.

## Already decided

- By the PM: no new option to name a PR by hand, no new state.
- **`braid clean` must not take the item's own branch as merged because another branch's PR was** (leftover 2026-12-23-qk8s): in the case above the item's own branch holds the only copy of its report. Its merge check stays on the commits of the branch itself.
- Tests use made-up data, with no name of another project.
- Leftovers 2026-12-23-d6xx (A finished strand reads Working when its old merged PR came from another branch name) and 2026-12-23-qk8s (its condition) are done here.

## Plan

A second ask in `accepted-prs.ts` (single, batched and board paths) after an answered miss; `clean` passes a PR's head only to that PR's own branch; tests in `test/head-branch-lookup.test.ts`.

## Completion

- [x] A started item whose only merged PR came from a branch with its id and another slug reads Done past the 500 newest PRs, and stays so from the kept answer.
  Proof: a test that fails on today's code; counter-tests for another item's branch (`braid/0021/BA-…` or `braid/00210-…` for `0021/B`), for a merge older than the item's last start, and for a first lookup that failed.
- [x] `braid clean` keeps such an item's own branch and worktree when the branch has commits that aren't in the base.
  Proof: a test with an item Done through a PR from another head.
- [x] The docs say it where they describe the lookup.
  Proof: the line D0187.1 in `docs/decisions.md`, or a new one beside it.
