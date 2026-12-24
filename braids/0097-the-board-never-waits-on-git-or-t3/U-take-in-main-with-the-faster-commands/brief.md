---
id: '0097/U'
title: "Take in main with the faster commands and the new record branch"
status: Planned
labels: ["kind:task", "tier:M"]
dependencies: ['0097/P', '0097/R', '0097/T']
order: 53
---

## Goal

The braid branch holds everything of `main` again, up to f2293af10: #778 (0097/R, The faster commands go into main without the board's part), #706 (0088, braid clean keeps what could still be needed), #785 (0191, the record branch is braid-records), #773 and #781 (0193, hand-offs, early parts), #766 and #779. What is left of 0097/D (The board's event loop never blocks) and 0097/P (braid status reads GitHub and T3 side by side) still works, together with what `main` brought. 0097/E is built and measured on this.

Expected size: about 200 lines changed beyond what the two sides bring, in 10 files.

## Start here

- 0097/R's `report.md` on `origin/main`, "Taking `main` back into the braid branch" and "How 0191/B's move and 0097/N's writer are combined": how to join most places. It was tried before 0097/P and 0097/T were on the braid branch, so read it as a guide, not as the result.
- 0097/T's `report.md`, the table of what stays of 0097/D and what is out.
- 0097/P's `report.md`; `git log -p` of the conflicting files on both sides.

## Change

- Two merges, in this order, each its own commit, on this item's branch:
  1. `git merge -s ours 8c34ba2735dc6a703bb3694afd6e5cffadc75b8b` (E0: the braid branch at 326a163ce without 0097/D, as one commit). It changes no file. Without it, the second merge conflicts far more and can take 0097/D out.
  2. `git merge f2293af10` (`main` with #778). A trial on objects at 50f00f56 conflicts in seven files: `docs/decisions.md`, `src/board/github.ts`, `src/board/t3.ts`, `src/board/valve.ts`, `src/commands/clean.ts`, `src/commands/handoff.ts`, `src/t3/read.ts`.
- Then commits for what must change so both sides' rules hold together. Rules that must all hold afterwards:
  - 0097/D as 0097/T left it: a refresh of the board starts no synchronous `git`, `gh` or `t3`; its other kept parts stay. What 0097/T took out stays out: no process-starting worker thread (`offthread`), `git cat-file --batch` not in the queue of four, static files read synchronously.
  - 0097/P: `braid status` reads GitHub and T3 side by side.
  - #706: `clean` removes nothing that could still be needed; a thread T3 contradicts itself about stays asked and counts as unsure. No guard against deleting gets weaker.
  - 0191 with 0097/N (rainy-lion-aztx): a clone that knows `braid-records` on origin pushes first and fetches only when refused.
  - 0193: the hand-off command and the size valve as `main` has them; the valve reads the newest hand-off without blocking the board.
- Look past the conflicts too: places that merged without one but where one side calls what the other changed (a function's new meaning, a test double, a count of git processes). `src/braids/gitio.ts` conflicted in 0097/R's trial and no longer does: check that #706's part and 0097/T's state are both there.
- When two rules can't both hold, stop and propose; don't pick one quietly.

## Already decided

- A strand of its own, by the coordinator (2026-12-24), as 0097/Q was: six of the seven conflicting files are product code, and one of them deletes folders.
- The PR goes into the braid branch with a merge commit, never a squash: both merges must stay in the history.

## Out of scope

- Anything new, 0097/E's and 0097/G's work included. A fault that `main` or the braid branch had before is a gap for "For later items".

## Plan

1. Merge E0 with `-s ours`, then `main` at f2293af10; resolve the seven conflicts from 0097/R's guide, keeping what keeps.
2. Look past the conflicts: the limit on `t3` processes against `clean`'s new reads, the board's new wake steps and warnings, `gitio.ts`, tests that need the T3 database `clean` now reads.
3. Commit the joins, type check, open the draft PR; CI runs the tests.

## Completion

- [x] E0 and `main` at f2293af10 are in the branch, and report.md says for each conflicting place which side's text stands, or how both were joined, and why
  Proof: `git merge-base --is-ancestor 8c34ba27 HEAD` and the same for f2293af10, and the list in report.md. The first merge commit has the same tree as its first parent.
- [x] Nothing of either side is lost
  Proof: report.md goes through 0097/T's table row by row and names where each kept part is at the head, and that `offthread` isn't there; the same for 0097/P's change; and `git diff f2293af10 HEAD` over `src`, `web` and `test` holds only 0097/D's kept parts, 0097/P's and this strand's own joins, listed by file.
- [ ] Every rule under Change holds
  Proof: per rule, the tests of both sides that show it, named in report.md, green in CI. No test of either side is dropped or loosened; each changed one is named with why.
- [x] Docs from BRAID.md `docs` that this change makes untrue are updated, or report.md says none are affected
  Proof: report.md lists each doc checked as updated or unchanged.
- [ ] The type check passes here, and CI's full suite is green on Windows and Ubuntu on the final code
  Proof: `npm run typecheck`'s output, and the CI runs of the PR's head.
- [x] report.md written: what changed, why, validation, anything open, with the Impact, Verified and Assumed or not checked sections
  Proof: report.md in the PR.
