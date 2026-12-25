---
id: '0135/M'
title: "What holds a place once launches wait"
status: Backlog
labels: ["kind:story", "tier:M", "ask:scope"]
dependencies: ['0135/J']
order: 42
---

## Goal

Before launches can wait for a place (0135/J), the count says who really holds one: every item being worked on, also by an agent this computer has no record of, and no item that nobody works on. Found by the PM's second live check of #808 (2026-12-25).

Expected size: about 250 lines in 12 files, half of them tests.

**Open, the user's answer decides:** how long an item keeps its place after its last work. Below, "the answered time" stands for it; this item stays Backlog until the answer. The user took back a first answer on 2026-12-25 (green-lantern-4ap7), so none counts yet.

## Start here

- `src/pace/taken.ts`: `takenIn` (what counts as started, the 24 hours), `workedLately` and `goingOn` (who goes on without a free place).
- `src/pace/gate.ts` (`judge`, `claimPlace`) and its callers `src/commands/launch.ts`, `src/commands/queue.ts`, `src/board/queuewake.ts`.
- `src/board/pace-view.ts`, `src/board/limits-view.ts`, `src/commands/pace.ts`: the words of the panel and of `braid pace`.
- D0135.4, D0135.6 and D0135.7 in `docs/decisions.md`.

## Change

- `src/pace/taken.ts`: an item holds a place while an agent or a check runs for it, and for the answered time after its last work. One constant of the pace's own; `STALE_MS` stays 24 hours for the board's stale mark.
- `src/pace/taken.ts`: a story or strand whose start is on the record and that is Working counts as started, also without a launch record or a T3 thread on this computer (a worker on another computer; a coordinator's own subagent nobody recorded). Because its agent can't be seen from here, it keeps its place for 24 hours after its last sign, whatever the answered time is. One without any sign in 24 hours is quiet, or left out when it never had an agent or a PR known here (the check found such items weeks old).
- `goingOn` takes the same view of what is started, so a take doesn't ask a place for a braid whose worker runs on another computer.
- Unchanged: an item worked on in the last 24 hours goes on (review, fix, relaunch) without a free place, even when it let its place go meanwhile. Finishing never waits.
- The words: the quiet line of the panel and `braid pace` name the new time.
- Small: just after a board's start the panel says "This board acts…" and "No board acts for it" together; it says one of them. The used percent reads the same in the panel and `braid pace` (88.66 read 88 and 89), rounded as T3's own usage panel does.
- Shared: `takenIn`, `workedLately`, `goingOn`: the board's tick, `braid launch`, `braid queue --take` and the queue wake.

## Already decided

- A place runs from the first worker's launch until the PR is merged, closed or waits only for the user; reviews, fixes and CI use the same place (the user, sleepy-tiger-qfi2 A).
- Measured 2026-12-25 on this machine's trace, 14 days, 390 items, Claude workers only (Cursor's reviews aren't in it): of 1,603 pauses over 10 minutes between two pieces of work on one item, half are under 23 minutes, 82% under 1 hour, 90% under 2 hours, 94% under 4 hours.
- On the live check 3 of the 4 items holding a place had no agent, their last work 3 to 5.5 hours old.
- Counting work on another computer (the coordinator): it uses the same rule an item with an open PR has today, whichever computer works on it. Which account it spends isn't known here; a place counted too many is the safer error, because the forecast corrects it.
- `shadow` and `off` hold nothing back.

## Out of scope

- Asking T3 on another computer; recording launches there (leftover 2026-12-13-cy2d).
- New keys in `pace.json`; the rule that changes the number of places; the order over Working and Queued (0135/K).

## Completion

- [ ] An item holds a place while an agent or a check runs for it and for the answered time after its last work, then it is quiet
  Proof: tests a minute before and a minute after the answered time, with a running agent and a pending check past it; when it is under 24 hours, the old code still keeps the place a minute after.
- [ ] A Working item whose agent this computer has no record of holds a place before its PR is open, for 24 hours after its last sign
  Proof: tests with the inputs of the live check (0052/I and 0050/N, no launch record and no PR): neither taken nor quiet before, taken after; an item with no sign for weeks takes none.
- [ ] Finishing never waits: with no place free, the relaunch of an item worked on in the last 24 hours that let its place go goes ahead, and a new item's launch is refused
  Proof: launch and take tests with the mode `on`.
- [ ] The panel never says that a board acts and that none does; the used percent reads the same in the panel and `braid pace`
  Proof: a view test of the first answer after a start, and one with 88.66%; both fail on the old code.
- [ ] Docs from BRAID.md `docs` that this change makes untrue are updated, or report.md says none are affected
  Proof: report.md lists each doc checked as updated or unchanged; D0135.7 has its successor.
- [ ] The worker gate from BRAID.md passes
  Proof: the gate's output in report.md's Verified section; CI on both systems for the tests.
- [ ] report.md written: what changed, why, validation, anything open, with the Impact, Verified and Assumed or not checked sections
  Proof: report.md in the PR.
