---
id: '0086/L'
title: "Merge main into the braid"
status: To Do
labels: ["kind:task", "tier:M"]
dependencies: []
order: 62
---

## Goal

Bring `main` into braid 0086's branch, so 0086/K, G, H and I start from today's board, skills and CLI. The braid was held from 2026-11-30 to after 0132 (Metrics); its branch last took `main` before 0086/D, and `main` has since gained about 40 merged PRs (0080's T3 sign-in and stop, 0132's metrics and Metrics page, 0138's worktree folder, the self-contained skills, the size valve, the fast lane and others). A trial merge on 2026-12-06 conflicted in 20 files, about 43 hunks, among them the hold and pause code (`src/board/steerer.ts`, `src/board/resume.ts`), `src/board/model.ts`, `src/board/t3.ts`, `src/braids/limits.ts`, `src/cli.ts`, `web/src/App.tsx` and the docs.

Expected size: one merge commit; the resolutions themselves about 300 lines in 20 files, plus any test fixes.

## Start here

- The braid's log (`braids/0086-board-lanes-collapse-held-lane-hold-all/log-*.md`) and the report.md of 0086/B, C, D, E, F and J: what each side's code is for, so a resolution keeps both.
- 0080's report on `main` (`braids/0080-the-board-talks-to-t3-directly/report.md`): the stop through T3's MCP (0080/E) and the signed-in read (0080/F). 0086 already holds 0080/E; the hold path is 0086/E's delivery seam (`src/board/deliver.ts`) with 0080/E's stop before the words (`src/board/stop.ts`).
- `git log --first-parent <braid branch tip>..origin/main` for what came in.

## Change

- On your strand branch, `git merge origin/main` (no rebase), resolve every conflict keeping both sides' behaviour, and commit the merge. Then fix what the merge breaks without a textual conflict (types, tests, fixtures, help text).
- Shared: everything the conflicts touch is shared with `main`'s other users: the hold and pause steps (`src/board/steerer.ts`, `src/board/resume.ts`), the card model (`src/board/model.ts`), the T3 read (`src/board/t3.ts`), the limits reader (`src/braids/limits.ts`), the CLI entry (`src/cli.ts`), the board page (`web/src/App.tsx`).
- Docs conflicts (README.md, docs/*.md): keep both sides' text; 0086/I rewrites them as a whole later.
- In report.md, list each conflicted file and how it was resolved in one line (which side, or both and how), and check leftover 2026-11-30-wemj (0080/E's interrupt on 0086/E's delivery seam): say whether it is already true after the merge.

## Already decided

- A merge, not a rebase: the braid branch is shared.
- No new behaviour here. A resolution that needs a choice between the two sides' behaviour (not only both kept) stops for the coordinator.
- Never touch the F: drive; temp and gate folders stay on C:.

## Out of scope

- Anything the merge doesn't need; the leftovers of 0086/B to F.

## Completion

- [ ] `origin/main` is merged into the strand branch with every conflict resolved, keeping both sides' behaviour
  Proof: `git merge-base --is-ancestor origin/main HEAD` at the PR's head; no conflict markers (`rg '^(<<<<<<<|>>>>>>>)'` finds none); report.md lists each conflicted file with its resolution; `git show --remerge-diff <merge>` is what the reviewer reads.
- [ ] Both sides' tests pass: 0086's hold, Held lane, Hold all and limits tests and main's 0080, 0132 and 0136 tests
  Proof: the worker gate's test counts in report.md's Verified section, with the test files of each side named; a failing one is fixed in this PR, not skipped.
- [ ] Docs from BRAID.md `docs` that this change makes untrue are updated, or report.md says none are affected
  Proof: report.md lists each conflicted doc as merged (both sides kept) and names 0086/I for the rewrite.
- [ ] The worker gate from BRAID.md passes
  Proof: the gate's output in report.md's Verified section, with the test counts.
- [ ] report.md written: what changed, why, validation, anything open, with the Impact, Verified and Assumed or not checked sections
  Proof: report.md in the PR.

## Plan

Merge origin/main (b59feb19) into this branch, resolve every conflict keeping both sides, fix what breaks without a conflict, run the gate, report each conflicted file and wemj.
