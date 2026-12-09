---
id: '0084/J'
title: "Merge main into the braid before the final PR"
status: To Do
labels: ["kind:task", "tier:S"]
dependencies: []
order: 50
---

## Goal

Bring `main` into the braid branch before the final PR. Since 0084/I, `main` has gained braid 0078 (Sweep: 0040 leftovers and a flaky test, PRs #403 to #405), and the merge conflicts in eight files.

Expected size: a merge commit; conflict resolution in 8 files.

## Start here

- `git merge origin/main` on this strand's branch conflicts in `docs/board.md`, `docs/braids-format.md`, `docs/cli.md`, `docs/decisions.md`, `src/board/model.ts`, `src/cli.ts`, `test/branches.test.ts` and `web/src/App.tsx`.
- `braids/0078-*/report.md` (on main) and this braid's strand reports: what each side did.

## Change

- Merge `origin/main` (a merge commit, no rebase) and resolve each conflict keeping both sides' intent; the braid's decisions D124 to D127 and main's new ones numbered uniquely and in order, references updated (main's published numbers stay; renumber the braid's if they clash, and add a mapping line to the braid log through your report).
- Check that the tests of 0084/A, C and G still pass after the merge.

## Already decided

- Read the braid brief `braids/0084-several-open-questions-per-item/brief.md` "Already decided": it is binding.

## Out of scope

- Anything beyond the merge and its conflicts.

## Plan

- `git merge origin/main`; resolve each conflict with both sides` changes against the merge base, and check nothing `main` added is lost.
- Follow `main`s new decisions layout (0078/H); renumber the braid`s decisions only on a clash.
- Gate, report, PR.

## Completion

- [x] `origin/main` is merged into the branch; no conflict markers remain
- [x] Decision numbers in `docs/decisions.md` are unique and in order, and every reference to a renumbered one is updated
- [x] The gate command from BRAID.md passes
- [x] report.md written: the conflicts and how each was resolved
