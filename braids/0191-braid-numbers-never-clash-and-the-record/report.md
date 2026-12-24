Two people or agents who plan at the same moment, on two machines or in two threads, now get two different braid numbers. The shared record branch has its lasting name, `braid-records`, and a project that has `braid-requests` moves to it by itself with its first record write.

- **0191/A (braid new reserves its number on origin, #698; in `main` since #724):** `braid new` reserves the number on `origin` with a `reserved` event before it creates the folder. Offline, or without a remote, it still works and says the number isn't reserved.
- **0191/B (The record branch moves to braid-records by itself, #757):** the new branch starts at the old one's tip. Late commits on the old branch are read after a fetch and taken in by the next write, with one warning. braid never writes or deletes the old branch. The next `braid new` names a folder whose number another clone reserved since.
- **0191/C (Docs: Braid numbers never clash, and the record branch is braid-records, #771):** the docs, the skills and `AGENTS.md` use the new name, and the docs say how to renumber one of two braids that share a number.
- **0191/D (The move carries the hand-offs, #780):** the move's tests cover the hand-offs that came to `main` with #773.

Validation: every strand had an independent review and green CI on Windows and Ubuntu. The review of 0191/B found an order of offline and online writes that lost an event; it is fixed, with a test that was red in CI without the fix.

Open: the PM's live check of the move, on a scratch copy, before the merge into `main`.

Decisions: how the branch moves (golden-wagon-eaxf, the PM in the user's free mode, 2026-12-23): by itself, the old branch kept, no mirror. 0191 goes into `main` before 0097/R (The faster commands go into main without the board's part), which joins the two changes of the record writer (the PM, 2026-12-24).
For later items: `braid status` and `braid hold` don't print what a hold waits for (leftover 2026-12-24-37xj). 0097/R must keep the step that takes in the old branch's commits a clone already has (`baseG` in `src/braids/gitbranch.ts`); without it a number reserved there could be given out twice.
Needs the user: process: the branch's new name in four skill files and `AGENTS.md`, no new rule; data: the merge and the next install move every project's record branch.

## Impact

- components: the `braid` CLI and the board, every reader and writer of requests, holds, snoozes, lifecycles and hand-offs (through the `REQUESTS` spec); the skills, the name only. Handled in 0191/B, C and D.
- data: each project's record gets a new branch that contains the old one; file formats are unchanged. Handled in 0191/B, with the move's tests.
- install: none; `scripts/Install-Skills.ps1` and the package are unchanged.
- upgrade: a project moves with its first record write after the install, the board's own writes included. A machine on an earlier version doesn't see `braid-records` until it is updated. Handled in 0191/B; the steps are in `docs/getting-started.md`.
- docs: handled in every strand, read as a whole in 0191/C.
- client communication: after the merge and the install, the PM tells the running coordinators and PMs the new name and to update every machine. Owner: the PM.

## Verified

- Two `braid new` runs at the same moment on two clones get two numbers; offline or without a remote it works and says so: `test/reserve.test.ts`, in CI run 51503813694 on both systems; the run on `main` before this braid gave one number twice (0188/B, case 1).
- A project moves by itself with nothing lost, also while the board, several commands and a second clone still write the old branch: `test/record-move.test.ts`, in the same run; the case with taking in switched off loses events.
- The docs and skills name `braid-records` and say what a reserved number promises: 0191/C's report lists each doc.
- `main` at 0ddb92cc merged in passes the full suite: the same run. What came after it is in the final PR's own CI run.

## Assumed or not checked

- The time of a read and a write on a large record: not measured; it is a step of the live check.
- The renumbering steps that need GitHub, T3 or a programme: read in the code, not run (0191/C's report lists them).
- With Git before 2.41 a read costs one more `git merge-base` per old tip: inferred.
