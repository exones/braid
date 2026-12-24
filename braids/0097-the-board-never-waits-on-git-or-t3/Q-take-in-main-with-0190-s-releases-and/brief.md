---
id: '0097/Q'
title: "Take in main with 0190's releases and accepts"
status: Planned
labels: ["kind:task", "tier:M"]
dependencies: ['0097/M', '0097/N']
order: 51
---

## Goal

The braid branch holds everything of `main` again, up to 428c2fc4 (#759, an early part of 0196, after #749, an early part of 0190), and what both sides changed works together: 0097/M's (Everyday reads stop waiting for what they don't need) and 0097/N's (A write to the record makes fewer trips to GitHub) rules, 0190's and 0196/A and B's.

Both sides changed how a hold is released, what a finished braid is told, and how `accept` goes on after a merge. A merge of `main` conflicts in 11 files (18 or so places in product code), so it is work with a review, not a line in the coordinator's log.

Expected size: about 200 lines changed beyond what the two sides bring, in 11 files.

## Start here

- `git merge origin/main` at ed6c47266, on this item's branch. Conflicts: `docs/cli.md`, `src/board/held-moves.ts`, `holding.ts`, `programme.ts`, `switch.ts`, `src/commands/coordinate.ts`, `done.ts`, `pauses.ts`, `queue.ts`, `test/board-line.test.ts`, `web/src/HoldAll.tsx`.
- This braid's side: the reports of 0097/M and 0097/N. `main`'s side: the reports of the strands of 0190 that #749 holds (0190/E to 0190/N as far as they are in it), and `git log -p` of the conflicting files.

## Change

- One merge commit that resolves the conflicts, then commits for what must change so both sides' rules hold together. Rules that must all hold afterwards:
  - 0097/M: a release refuses and lifts nothing when GitHub didn't answer for a braid it must decide about; a hold always works. A released braid that is finished has its hold cleared, gets no go and no place in the line, and the reply says so.
  - 0190/L: the line is written while the braid is still held; a go lost with a killed process is sent by the restarted board or a second release; the running board leaves the go texts of a release under way to that release.
  - 0190/N: a finished braid is told nothing, and the release says why nobody is told. One text for it, not two.
  - 0097/N: a strand's `accept --merge` makes one record write after the merge; stopped between, running it again records what is missing.
  - 0196/A and B (added by the coordinator, 2026-12-24): the board keeps one waiting message of its own per thread, sends no reminder over a waiting message, moves the user's messages first, and moves agents' messages to the worklist without losing one; holds, Go and limit pauses are never moved.
  - 0190/E and the fixes to `accept` in it: `accept` says what happened and what to do next, a rerun finishes the log entry as the first run would have, and a merged story only on `main` is found.
- Look past the conflicts too: places that merged without one but where one side calls what the other changed (a function's new meaning or order, a test double, a count of git processes).
- When two rules can't both hold, stop and propose; don't pick one quietly.

## Plan

1. Merge ed6c47266 as one commit, each conflicting place joined by reading both sides.
2. Fixes where the two sides meet, one commit each; then the tests that changed and the new ones.
3. Merge 428c2fc4 as a second merge commit and check its board steps against 0097's rules.

## Already decided

- A strand of its own, by the coordinator (2026-12-24): product code, both sides about releases and `accept`, and 0097/P changes `coordinate.ts` next.

## Out of scope

- Anything new. A fault that `main` or the braid branch had before is a gap for "For later items".

## Completion

- [x] `origin/main` at ed6c47266 and 428c2fc4 is in the branch, and report.md says for each conflicting place which side's text stands, or how both were joined, and why
  Proof: `git merge-base --is-ancestor ed6c47266 HEAD` and the same for 428c2fc4, and the list in report.md.
- [x] Every rule under Change holds, 0196/A and B's included
  Proof: per rule, the tests of both sides that show it, named in report.md, green in CI. No test of either side is dropped or loosened; each changed one is named with why. A new test where the two sides meet: a release that GitHub doesn't answer for leaves no claimed or owed go behind, and an `accept --merge` stopped after the merge finishes on a rerun with one record write and the log entry.
- [x] Docs from BRAID.md `docs` that this change makes untrue are updated, or report.md says none are affected
  Proof: report.md lists each doc checked as updated or unchanged.
- [x] CI's full suite is green on Windows and Ubuntu on the final code (local tests stopped by the user on 2026-12-23)
  Proof: the CI runs of the PR's head, linked in report.md.
- [x] report.md written: what changed, why, validation, anything open, with the Impact, Verified and Assumed or not checked sections
  Proof: report.md in the PR.
