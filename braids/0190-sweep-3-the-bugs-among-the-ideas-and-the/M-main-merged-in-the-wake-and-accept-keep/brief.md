---
id: '0190/M'
title: "Main merged in: the wake and accept keep both changes"
status: Planned
labels: ["kind:task", "tier:M"]
dependencies: []
order: 78
---

## Goal

The braid branch holds today's `main`, so 0190/E, F, G and L can go into `main` as an early PR, and a coordinator told to stay put is told so in every kind of answer wake, a changed or late answer included.

Expected size: about 120 lines of our own in 5 files, most of them a test; the merge itself brings in all of `main`.

## Start here

- `git merge origin/main` on your branch (`origin/main` was 4f0ca4e11 at planning). The conflicts seen in a trial merge: `src/board/wake.ts`, `src/commands/done.ts`, `docs/cli.md`. Look at both sides with `git log --merge -p <file>`.
- `src/board/wake.ts` on the braid branch (0190/L, #714): `stayFor`, and the `stay` argument of `wakeMessage`, `answerWakeMessage` and `followerMessage`; `tell` reads it for a wake a hold kept back (`heldBack`). On `main` (0194/B): `knownBefore`, `changedWakeMessage`, `messageFor`, and in `tell` the `busy` wait, `went` and the notice `check` whose `due` builds the message again and compares it.
- `src/board/released.ts`: `stayPut`, the one rule for go on, start nothing or back in the line.
- `src/commands/done.ts`: `mergePr` (0190/E, #705) and `answersHeard` (0194/B, on `main`).
- `test/board-wake-delivery.test.ts` and the tests 0190/L and 0194/B added for the wake (`rg -l "changedWakeMessage|stayPut|backInLine" test`).
- The briefs and reports of 0190/L, 0190/E and 0194/B.

## Change

- `src/board/wake.ts`: keep both changes. Every answer wake to a coordinator that must stay put carries the note: the plain, the changed and the late answer, and the one that goes to a follower. The `due` check builds the message by the same way as the send, the note included, or the wake never leaves; if the note changed while the send waited, the old text doesn't go and the next refresh sends the right one. `tell` calls itself again after `busy.over`: pass `read` on there too.
- `src/commands/done.ts`: `answersHeard` first, right before the merge, then `mergePr`, at every place that merges.
- `docs/cli.md`: the `braid accept` row says both.
- A test for the combined case, below.
- Anything else the merge makes untrue, also where git reports no conflict: callers of a changed signature, tests that compare whole messages, `docs/board.md` on both changes.
- Shared: `tell` and the message functions of `src/board/wake.ts`, used by every answer wake of the board; the merge path of `braid accept`.

## Already decided

- The PM approved this strand on 2026-12-23 (mighty-candle-8s5v), with the test for the combined case: a changed answer to a request of a braid that a release puts back in the line.
- Merge `main` as it is when you start, with a merge commit; don't merge it again later unless the coordinator says so. No rebase, no squash.
- #715 (0097) changes `src/board/wake.ts`, `src/board/notices.ts` and `docs/cli.md` too, and whichever of the two merges second takes `main` in once more. So keep the resolution narrow: no renames, no moves, no refactoring. The report names the lines (function and file) that hold both changes.
- The wording of both changes stays as it is. The note goes at the end of the message, as in 0190/L; a message says neither "go on" nor "act on it" in a way that contradicts the note. If keeping both texts can't avoid that, stop and propose the wording.
- For the merged code, `main`'s BRAID.md holds: no local test suites. This PC's rules until the PM lifts them are stricter and win: no local test runs at all, not one file; no heavy builds; one `npm run typecheck` at a time is fine; stop no process; run no script that lists or watches processes; no loops or bursts of commands. CI runs the tests: open the PR as a draft early.
- The test that must fail on the old code is shown in CI too: a throwaway branch `probe/0190-m-...` with a resolution that leaves the note out of the changed answer, as a draft PR titled "Do not merge", closed and its branch deleted after its log is read. Ubuntu answers in about 5 minutes.
- Everything is pushed at a clean point by 06:30 local time on 2026-12-24.

A third time, the same day (after the review of c4f8c73e, `main` moved again: #729 of 0195, #690 of 0135): merge exactly 37b8a4660 with a merge commit, keep both sides in `web/src/App.tsx` (`ProgrammeDetails`), read the files git merges by itself where both changed the same code, and record in report.md the probe's third Windows failure without fixing it.

## Out of scope

- Any fix not needed for the two changes to hold together: name it under "For later items".
- Skills, AGENTS.md, CLAUDE.md, BRAID.md and presets beyond what the merge brings from `main` unchanged.

## Completion

- [x] `main` is merged in and nothing of either side is lost
  Proof: `git merge-base --is-ancestor <the main commit> HEAD` succeeds; report.md lists every conflicted file with what was kept of each side, from `git show --remerge-diff <merge commit>`; the tests of 0190/E, 0190/L and 0194/B are all still there and pass in CI. A test of either side deleted or loosened fails it.
- [x] A changed or late answer that reaches a coordinator that must stay put carries the note, and it is sent
  Proof: a new test changes the answer to a request of a held braid, a release puts the braid back in its line, and the wake is sent once, through the notice check, with both the changed text and the note; the same for a late answer. It is red in the CI probe that leaves the note out.
- [x] A changed answer to a coordinator that may go on reads as on `main`, with no note
  Proof: 0194/B's own tests pass unchanged, or report.md names each changed line and why.
- [x] `braid accept --merge` checks that changed answers were heard before it merges, and still says what happened as 0190/E made it
  Proof: the tests of both strands for the merge path pass in CI.
- [x] Docs from BRAID.md `docs` that this change makes untrue are updated, or report.md says none are affected
  Proof: report.md lists each doc checked as updated or unchanged.
- [x] The type check passes here and CI's full suite is green on Windows and Ubuntu on the final code
  Proof: the output of `npm run typecheck`, and the CI run at the last commit that changes code, linked in report.md.
- [x] report.md written: what changed, why, validation, anything open, with the Impact, Verified and Assumed or not checked sections
  Proof: report.md in the PR.
