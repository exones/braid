---
id: '0084/I'
title: "Merge main into the braid again"
status: To Do
labels: ["kind:task", "tier:S"]
dependencies: []
order: 38
---

## Goal

Bring `main` into the braid branch before 0084/D writes the docs and before the final PR. `main` has gained, among others, 0084/F (PR #388) and 0084/H (PR #399, the asking-thread fill-in), which this braid also carries in its own form, and decisions numbered D122 and D123 that clash with this braid's.

Expected size: a merge commit; conflict resolution in about 5 to 10 files.

## Start here

- `git merge origin/main` on this strand's branch. Expected conflicts: `src/commands/requests.ts`, `src/cli.ts`, `docs/cli.md` (#399's thread fill-in and warning against 0084/G's fuller version), the board files #388 touched against 0084/C, and `docs/decisions.md` (numbers clash).
- `braids/0084-several-open-questions-per-item/G-requests-always-reach-their-reader/report.md` and the F, H and C reports: what each side did.

## Change

- Merge `origin/main` (a merge commit, no rebase). In each conflict keep the braid's version where it is the fuller form of the same change (0084/G's fill-in, warnings and `--to` kept in the suggested command; 0084/C's board), and anything else `main` added.
- `docs/decisions.md`: every decision from both sides kept, numbered uniquely and in order; update references to any renumbered decision in `docs/`, `braids/0084-*` and code comments.
- Check that 0084/A, C and G's tests still pass after the merge.

## Already decided

- Read the braid brief `braids/0084-several-open-questions-per-item/brief.md` "Already decided": it is binding.

## Out of scope

- Anything beyond the merge and its conflicts.

## Plan

- `git merge origin/main`; resolve conflict by conflict, comparing each side with the merge base so nothing `main` added is lost; port main`s changes (0080 among them) into the braid`s versions.
- Renumber the braid`s clashing decisions after main`s, and update their references.
- Gate, report, PR.

## Completion

- [x] `origin/main` is merged into the branch; no conflict markers remain
- [x] Decision numbers in `docs/decisions.md` are unique and in order, and every reference to a renumbered one is updated
- [x] The gate command from BRAID.md passes
- [x] report.md written: the conflicts and how each was resolved
