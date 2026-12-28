---
id: '0097/H'
title: "An ordinary braid ask and handover start fewer git processes"
status: Planned
labels: ["kind:story", "tier:S", "experiment"]
dependencies: ["0097/C"]
order: 47
---

## Goal

A `braid ask` for a decision or question, and `braid handover`, start at most the git processes 0097/C aimed at, in a clone braid has already run in. If they already do there, this strand changes no code and says so.

Expected size: 0 to about 120 lines in 5 files.

## Start here

- 0097/C's report.md: the counts per command in fresh clones, and `run/measure.ps1`. There an ask of `--kind decision` went from 43 to 38 and handover from 46 to 42; `--kind fyi` reached 17.
- Of the 38, 17 are the write and 21 the "blocks …" line (`unblockLine` in `src/commands/requests.ts`): `loadRequests` 3, `prsOf` 2 (started by `gh`), `statused` 12 for braid branches and 4 for plan branches.
- `openRequest`'s `peek` (0097/C) hands out the record branch as the write fetched it.
- Handover's recap (`src/commands/facts.ts`, `src/board/done.ts`) reads `braid-requests` again, 3 processes.

## Change

- Measure first, in a used clone: one where the same commands ran before, so `.braid/` holds its caches of ancestry, trees and files. If the target holds there, stop: write the report, change no code.
- Otherwise take the requests and the lifecycle for the "blocks …" line and the recap from `peek`, then cut the reads of the braid and plan branches that repeat.

## Already decided

- The PM (2026-12-23, noisy-parrot-7p2l): measure a used clone first and do nothing if it meets the target; the "blocks …" line must stay right, so no cut that leaves out a braid living only on a branch.
- The target 0097/C didn't reach: `braid ask` at most 18 git processes, `answer`, `withdraw` and `handover` at most half of main (11, 12, 23). One record write alone takes 16 to 17 with a local remote, about 6 of them on the remote's side, so `answer` and `withdraw` aren't expected to get there; report them, don't chase them.

## Out of scope

- `braid next` and `braid wait --for pm` (101 and 31): name them under For later items.

## Completion

- [x] An ask of `--kind decision` and a handover are counted in a used clone, on main and on this branch, and either meet 18 and 23 or the report says what is left and why
  Proof: the earlier counts (`run/counts.csv`), plus the CI test `test/ask-handover-processes.test.ts` that pins the number of git processes of both commands on a generated project; the final counts in a real clone are expected, not measured.
- [x] The "blocks …" line prints the same text as before for a braid and a dependency that exist only on a branch
  Proof: a test with both, whose text equals main's; without a code change, report.md says so and this box is met by that.
- [x] Docs from BRAID.md `docs` that this change makes untrue are updated, or report.md says none are affected
  Proof: report.md lists each doc checked as updated or unchanged.
- [x] CI's full suite is green on Windows and Ubuntu on the final code (local tests stopped by the user on 2026-12-23)
  Proof: the PR's checks at its head; report.md says that the local gate didn't run.
- [x] report.md written: what changed, why, validation, anything open, with the Impact, Verified and Assumed or not checked sections
  Proof: report.md in the PR.

## Plan

1. Count in a used clone (run/measure.ps1): main, the braid branch as it was (8d89f3d7) and this branch.
2. Over 18 and 23: keep the record the write saw (`openRequest`'s `peek`) for the "blocks …" line and the recap, so neither reads `braid-requests` again. A write's view reads each blob once, so the peek costs no extra `git cat-file`.
3. Cut a repeated read of the braid or plan branches only where the trace shows one.
4. A test with a braid and a dependency that exist only on a branch pins the "blocks …" text on both builds.
