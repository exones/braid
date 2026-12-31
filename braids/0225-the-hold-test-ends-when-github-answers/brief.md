---
id: '0225'
title: "The Hold test ends when GitHub answers slowly"
status: Planned
labels: ["kind:story", "tier:S", "sprinter"]
dependencies: []
delivery: epic
---

## Goal

The Windows check no longer hangs for 15 minutes on the test "Hold of a programme finishes while the board's own process holds the record's and the plan's lock, and the loop keeps running". It blocks two PRs today, #872 (0222) and #874 (0088/X), and hung on `main` on 30 December.

Expected size: about 20 lines in 1 file.

## Cause

Found by 0222's worker and read again by its sprinter:

- A programme Hold gives GitHub 5 s to answer (`src/commands/braids.ts:54`). When GitHub is slower, the Hold goes through with a note, and the board keeps the click on its list as `noted` until somebody reads it (`src/board/outgoing.ts`, about line 776). That is as designed.
- The waiting loop of the test's `run` (`test/board-action-threads.test.ts`, about lines 79 to 98) ends only when the click is gone, sent or refused. It never expects `noted`, so it waits until the runner's limit of 900 s.
- Measured: with a `gh` that fails at once the test still ran after 300 s; with the normal `gh` it passed in 26 s. In the four hung CI runs the Hold itself had finished after 6.8 to 8.3 s.
- Inferred: the first `gh` call on GitHub's Windows machine takes longer than 5 s.

## Change

- The loop counts `noted` as finished, like a click that is gone.
- The tests of this file use a `gh` of their own (a stand-in that answers at once), so that they don't depend on the machine's.
- The loop has an end of its own (about 60 s) and then fails naming the click's state, so that a next surprise shows at once and not after 15 minutes.

## Already decided

- By the PM: only the test changes, no product code. If a stand-in `gh` turns out to be more than a small change, leave it out and say so in the report; the other two are what counts.
- Nothing is skipped, and no check of the Hold is loosened: the test still proves that the Hold finishes while both locks are held and that the loop keeps running.

## Completion

- [x] A Hold that ends with a note ends the test's wait.
  Proof: a case with a `gh` that fails or is slow, which hangs on today's code and passes now.
- [x] The wait can't run into the runner's limit.
  Proof: the loop's own limit, with a message that names the state.
- [ ] Both `verify` checks are green on the PR's head.
  Proof: CI; the report names how long this test took on Windows.
- [x] No docs change: only a test changes.
  Proof: the PR's file list.

## Plan

Only `test/board-action-threads.test.ts` changes.

1. A stand-in `gh` on this file's `PATH` (`gh.exe` as a copy of node with a preload on Windows, as `test/beside-reads.test.ts` does; a shell script elsewhere): it answers "no GitHub" at once, or HTTP 502 when a case sets `FAKE_GH_DOWN`.
2. The click loop gets a 60 s limit that names the click's state, and a new case: a Hold of a programme while GitHub is down. Run it first without the `noted` condition: it must fail at the limit.
3. The loop counts `noted` as finished.
