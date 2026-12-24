---
id: '0097/R'
title: "The faster commands go into main without the board's part"
status: Planned
labels: ["kind:story", "tier:M"]
dependencies: ['0097/L', '0097/H', '0097/M', '0097/N', '0097/Q']
order: 52
---

## Goal

The user and the agents get the finished speed work on braid's commands now, before the board's part of 0097 may go into `main`. One early PR into `main` carries four finished strands:

- 0097/L (queue, release and hold look up only the PRs they need)
- 0097/H (an ordinary braid ask and handover start fewer processes)
- 0097/M (Everyday reads stop waiting for what they don't need)
- 0097/N (A write to the record makes fewer trips to GitHub), with the fix for a write that was lost when two clones made the same change in the same second

It carries nothing of 0097/D (The board's event loop never blocks), which waits for its load measurement by the user's word (humble-tiger-7wib).

Expected size: about 4000 lines in 80 files against `main`, nearly all of it reviewed in #725, #731, #740 and #760. New work: about 150 lines, where the four strands touch 0097/D.

## Start here

- 0097/D is merge 32b2a5c12 (#676) on the braid branch: `git diff 32b2a5c12^1 32b2a5c12` is all it changed. The files it added: `src/braids/offthread.ts`, `offthread-worker.ts`, `snooze-worker.ts`, `src/board/loop-delay.ts`, `test/board-loop.test.ts`, `test/board-offthread.test.ts`.
- A trial on 2026-12-24, before 0097/Q: taking it out of the braid branch conflicts in 9 places of 6 files: `src/board/holding.ts` (2), `programme.ts`, `switch.ts`, `src/braids/gitio.ts`, `src/commands/board.ts` (3) and `docs/board.md`.
- 0097/D's report.md says what each of its parts does; the reports of the four strands and of 0097/Q say what their rules are.

## Change

- Build the branch in this order. **T** is the braid branch's tip and **M0** the commit of `main` it holds (428c2fc4c, `git merge-base origin/main <braid branch>`). The item branch is cut from `main` of 2026-12-24 (0ddb92cc1, #773 in it) and holds 0097's folder on top.
  1. On a local scratch branch from M0 (never pushed by its name), `git merge --squash T`: the files are then those of the braid branch.
  2. Take 0097/D out: `git revert -m 1 --no-commit 32b2a5c12`. If git refuses with the squash uncommitted, commit it first and squash the two into one commit at the end. Resolve by what each side is for.
  3. The result is **one** commit with M0 as its only parent, **E0**. No pushed commit holds 0097/D's code.
  4. On the item branch, `git merge E0` (a merge commit, no squash). This joins the four strands with #773 (an early part of 0193, hand-offs on the record) and is where its conflicts are solved: `src/board/valve.ts`, `src/braids/gitbranch.ts`, `src/braids/lifecycle.ts`, `src/commands/handoff.ts` and `docs/decisions-history.md`. Both sides' rules hold; read 0193's brief and report first. In 0097's own folder keep the item branch's copy. The places that 0097/D also changed (`valve.ts`, `handoff.ts`) come up once more when `main` goes back into the braid branch: write in report.md how they are to be joined there.
  5. Everything after that, review fixes too, is its own commit on the item branch; E0 never changes. Write E0's sha into report.md.
  6. When `main` has moved on and conflicts (a PR that conflicts with `main` gets no CI run), or once 0191 is in it, merge `origin/main` into the item branch.
- What of 0097/D the four strands use is decided one by one: keep the strand's rule, with what `main` has in place of 0097/D's helper. If a rule can't hold without a part of 0097/D, stop with a proposal; bring no part of it in silently.
- **The record writer fits 0191/B** (The record branch moves to braid-records by itself), which is finished on `braid/0191-braid-numbers-never-clash-and-the-record` and goes into `main` first (planned). Read `src/braids/gitbranch.ts` there (`fetchOnceG`, `listedG`, `baseG`) and 0191/B's report.md, "For later items", before you touch the writer. E0 keeps 0097/N's writer as the braid branch has it; a change that makes the two fit is a commit after E0. Once 0191 is in `main`, merge `main` into the item branch and combine them there: every record commit, the merge commit that takes in the old branch too, has the `Braid-Write:` line; a write that pushes first still finds the old branch's missing commits; no write of two at the same moment is lost.
- Leave out 0097/D's docs, help lines and tests. A test that covers both keeps the half that is still true.
- **Taking `main` back** is prepared here and done by the coordinator after the merge: on the braid branch `git merge -s ours E0`, then `git merge origin/main`. The first records E0 as merged and keeps 0097/D; the second brings only what came after E0. E0 has M0 as its parent, not today's `main`, for this reason: recorded as merged, a commit on today's `main` would mark #773 as taken in while its code is missing from the braid branch. This needs E0 in the PR's history and unchanged: no amend, no squash, and the PR goes in with a merge commit. Both steps were tried on objects before 0097/Q: no conflict, against 6 files without the first step.
- The PR text says per command what the user will feel (`ask`, `answer`, `handover`, `queue`, `release`, `hold`, `new`, `list --open`, a reviewer's `launch`, `accept --merge`, and the board's Hold), and says plainly which speeds are not measured. A count from a test is given as a count, never as seconds.

## Already decided

- The PM, 2026-12-24: one early PR right after 0097/Q and before 0097/P, as a strand of its own with a review and full CI; built so that taking `main` back into the braid branch is easy; its text names what the user would feel per command and which speeds are not measured.
- A few single timings before and after, on a scratch project, belong to the PM's live check, not to this strand.
- The PR goes into `main`; the user merges it, after 07:00 on 2026-12-24, through the PM.
- The PM, 2026-12-24: 0191 goes into `main` first, probably in the morning; this strand builds the writer so that it fits 0191/B and combines them once 0191 is in `main`. If this PR is ready clearly before 0191's, the coordinator tells the PM.
- The safety of the record's writes was reviewed on its own for 0097/N. `gitio.ts` conflicts here, so the review looks at that file and at the write path again.

## Out of scope

- New speed work, also where the code invites it; name it in report.md under "For later items".
- 0097/P, 0097/E, 0097/G and 0097/K.

## Plan

1. Make E0 as the brief says (scratch branch from M0, squash T, revert 32b2a5c12, one commit), check it with the type check and the diff against 0097/D turned around.
2. Merge E0 into the item branch, keeping 0097/N's and 0193/A's rules where they meet; push, open a draft PR.
3. A small commit so the record writer fits 0191/B; 0191 isn't in `main`, so report what is left.
4. Trial the take-back on objects; report.md, PR text, ready.

## Completion

- [x] The PR holds the four strands and 0097/Q whole, and nothing of 0097/D
  Proof: report.md lists every file where `git diff T E0` is more or less than 0097/D's own diff turned around, with the reason; none of 0097/D's added files or names (`offthread`, `snooze-worker`, `loop-delay`) is left in `src`, `test` or the docs.
- [ ] The tests of the four strands and of 0097/Q pass without 0097/D
  Proof: CI's full suite on the PR; report.md names every test that differs from the braid branch, and why. No test of these strands is missing or weaker.
- [ ] With 0191 in `main`, a record write moves the old branch's commits over and loses nothing when two clones write at once; if 0191 isn't in `main` when this PR is ready, report.md says what is left to combine and where
  Proof: tests on local bare remotes: two clones make the same change in the same second, with and without commits left on the old branch; both writes are there afterwards. Red without the `Braid-Write:` line on either kind of commit (a throwaway draft PR, or the reason from reading the code).
- [x] After E0 is recorded as merged, `main` comes back into the braid branch without a conflict from this PR, and 0097/D stays whole there
  Proof: a trial with `git merge-tree` and `git commit-tree` on objects only: the tree after merging E0 is the same as T's, and the conflicts that are left come only from newer commits of `main` against 0097/D, listed by file; both in report.md.
- [ ] The PR text and report.md say per command what the user will feel and what isn't measured
  Proof: both texts; each count names the test it comes from.
- [x] Docs from BRAID.md `docs` that this change makes untrue are updated, or report.md says none are affected
  Proof: report.md lists each doc checked as updated or unchanged; none describes 0097/D's work as present.
- [ ] CI's full suite is green on Windows and Ubuntu on the final code (local tests stopped by the user on 2026-12-23)
  Proof: the CI runs of the PR's head, linked in report.md.
- [x] report.md written: what changed, why, validation, anything open, with the Impact, Verified and Assumed or not checked sections
  Proof: report.md in the PR.
