---
id: '0199'
title: "The user's answer reaches the PM even when the braid is on hold"
status: Planned
labels: ["kind:story", "tier:S", "sprinter"]
dependencies: []
delivery: epic
---

## Goal

When the user answers a question the PM asked, the PM hears it at once, also when the braid it is about is on hold or paused.

## Start here

- `src/board/wake.ts`: `tellOwed` (answers from the page, and Retry) and `waker` (each refresh). Both work out `blocked` once per reader, and both give `REASONS.held` to every reader of a held or paused braid's request (`pausedNow` in the first, `live` in the second).
- `followerOf` and `followerNow` in the same file, `askerOf` and `overPm` in `src/braids/requests.ts`: who the readers are. The PM is the **asker** of its own request, and the **follower** of one it forwarded or whose answer the user changed. The follower of the PM's own request is the braid's **coordinator**.
- `retries`, `said`, `heldBack`, `keptBack`, `answerAge` in `wake.ts` and `requests.ts`: what a wake that was held back says later.
- Tests that hold today's rule: `test/board-wake-delivery.test.ts`, `test/board-hold-all.test.ts`, `test/board-hold-go.test.ts`, `test/board-wake-once.test.ts`, `test/board-answer.test.ts`.

The cause: a hold is meant to keep the held braid's own agents still. The board applies it to every reader of an answer, the PM too. Seen on 2026-12-25 in another project (leftover oi8d): the PM asked whether to go on with a held braid, the user answered at 10:35Z, and the record says "answer not delivered to the asking thread (reason: braid held)". The answer that would have ended the hold waited for the hold to end, for two hours; the user was asked again.

## Change

1. An answer or a dismissal owed to the PM's thread is sent whatever holds or pauses the braid or the programme: as the asker of its own request, and as the follower of one that went through it. In both places, by one shared rule.
2. Everybody else waits as today: the coordinator of a held braid, also as the follower of the PM's own request, its workers and reviewers, until the hold ends.
3. An archived thread, a failed send, the notice gate and "once only" stay as they are. When the PM's own thread is also the braid's coordinator thread, it counts as the PM's.
4. An answer that an older board recorded as held for the PM goes at the next refresh, once, with the words for a late answer.
5. The page says what happened: for an answer given on a held braid, that the PM was told and that the coordinator hears it when the braid resumes, if the texts of today don't already say so.
6. `docs/board.md` ("Wakes", holds) and the comment at the top of `wake.ts` say what now holds.

Not in this fix: condition wakes ("done when" a time, a PR or a braid) of a held braid's requests, and the idle nudge (leftover lwd1). If the same rule clearly fits a condition wake the PM asked for, note it for later.

Expected size: about 30 lines of code and 100 of tests.

## Already decided

- The user, 2026-12-25: "yes it's kinda grave, fix it soon".
- The PM, 2026-12-25: the PM always hears an answer, instead of only for questions about the hold itself, because the board can't tell what a question is about, and an answer starts nothing by itself: the PM still starts and merges nothing for a held braid.
- The PM, 2026-12-25: it starts after #809 (0097, The board never waits on git or t3) is in `main`, because that changes the same function. `main` with #809 is taken into the branch first.

## Completion

- [x] The user's answer or dismissal reaches the PM's thread at once while the braid, its programme or everything is on hold or paused, for the PM's own request and for one it forwarded, from the page and from a refresh
  Proof: tests for each, red without the change.
- [x] The held braid's coordinator, also as the follower of the PM's own request, still hears it only when the hold ends, once
  Proof: the tests of today, unchanged in what they demand of the coordinator, and one for the follower.
- [x] An answer recorded as held for the PM by an older board goes once at the next refresh
  Proof: a test on a record like the one of 2026-12-25.
- [x] Docs from BRAID.md `docs` that this change makes untrue are updated, or report.md says none are affected
  Proof: report.md lists each doc checked.
- [x] CI's full suite is green on Windows and Ubuntu at the final head; it stands in for the local gate
  Proof: the run's link. Green at `cfa8e5a3`, only `braids/` changed after it: https://github.com/exones/braid/actions/runs/51804539041
- [x] report.md written, with the Impact, Verified and Assumed or not checked sections
  Proof: report.md in the PR.

## Plan

1. Tests first, pushed alone to a draft PR so CI shows them red.
2. One rule for "is this reader the PM", used in `tellOwed` and `waker`.
3. Page texts if needed, `docs/board.md`, the comment.

## Autonomy

The project default. No local tests, builds or gates: CI stands in (the user, 2026-12-23: "Ci rule yes"). Don't install braid on this computer. Temporary rules for this computer: stop no process, no scripts that list or watch all processes, no bursts of commands.