---
id: '0174/D'
title: "Merge main into 0174"
status: Planned
labels: ["kind:task", "tier:S"]
dependencies: []
order: 30
---

## Goal

Bring `main` into 0174 (Done is Done) so its final PR can merge: `main` gained 0170 (Inbox sweep) and 0173 (Programme autonomy) after 0174 branched, and `git merge origin/main` on the braid branch conflicts in seven files.

## Start here

- The conflicting files: `src/braids/check.ts`, `src/cli.ts`, `src/commands/board.ts`, `src/commands/done.ts`, `docs/braids-format.md`, `docs/cli.md`, `docs/decisions.md`.
- 0174/A's and 0174/B's `report.md` (what 0174 changed and why), and the 0170 and 0173 braids' reports on `main` (what they changed).

## Change

- On this strand's branch (cut from the braid branch), `git merge origin/main` (a merge commit, no rebase) and resolve every conflict so both sides' behaviour holds: 0174's `done` event, `statusOf` order, offline `braid check`, edit-only-records rule, gone-branch and stale rules; and whatever 0170 and 0173 added to the same functions and docs.
- Decision rows in `docs/decisions.md`: keep both sides' rows, renumbered only if ids clash.
- Fix any test that the combination breaks, in the code where 0174's rule or main's rule is wrong for the other, and say which in report.md.

## Out of scope

- New behaviour. Anything found that needs more than resolving the two sides goes to report.md's `For later items:`.

## Completion

- [x] `origin/main` at the time of the merge is an ancestor of the PR's head, with no conflict markers left
  Proof: `git merge-base --is-ancestor origin/main HEAD` and `rg -n '^(<<<<<<<|>>>>>>>)'` empty, in report.md.
- [x] Each conflict resolved keeping both sides' behaviour
  Proof: report.md lists each conflicting file with how it was resolved; the tests of 0174/A, 0174/B, 0170 and 0173 that reach those files pass.
- [x] The worker gate from BRAID.md passes
  Proof: the gate's output in report.md's Verified section, with the test counts.
- [x] report.md written: what changed, why, validation, anything open, with the Impact, Verified and Assumed or not checked sections
  Proof: report.md in the PR.

## Plan

Merge `origin/main` into this branch, resolve the seven files by keeping both sides' lines (the docs line by line, word-level three-way merge against the merge base), build, run a named gate of the tests that reach either side (status, accept, clean, board, check, plan, programme, queue, requests, start and the offline guards), then report.
