---
id: '0135/M'
title: "What holds a place once launches wait"
status: Planned
labels: ["kind:story", "tier:M"]
dependencies: ['0135/J']
order: 42
---

## Goal

Before launches can wait for a place (0135/J), the count says who really holds one: an item that nobody has worked on for 2 hours lets its place go, takes it again at once when its answer comes, and the board says why it is paused and when the places are overbooked. Work by an agent this computer has no record of counts too.

Expected size: about 500 lines in 18 files, half of them tests.

## Start here

- `src/pace/taken.ts`: `takenIn` (what counts as started, the 24 hours), `workedLately` and `goingOn` (who goes on without a free place).
- `src/pace/gate.ts` (`judge`, `claimPlace`) and its callers `src/commands/launch.ts`, `src/commands/queue.ts`, `src/board/queuewake.ts`.
- `src/braids/requests.ts`: the requests and waits on the record, and how each was closed; the board's snapshot carries them (`src/board/record.ts` shows how it reads them).
- `src/pace/tick.ts` (`stepOf`) and `src/pace/log.ts`: the decision log.
- `src/board/pace-view.ts` (`placesNotes`), `src/board/limits-view.ts`, `src/commands/pace.ts`: the words of the panel and of `braid pace`.
- D0135.4, D0135.6 and D0135.7 in `docs/decisions.md`.

## Change

- **2 hours.** An item holds a place while an agent or a check runs for it, and for 2 hours after its last work, whatever it waits for. One constant of the pace's own; `STALE_MS` stays 24 hours for the board's stale mark and for "goes on without a free place".
- **An answer is work.** The answer to a request of the item or of its braid (the user's or the PM's), and the end of a recorded wait (met, or its time passed), count as work on the item from that moment, in `takenIn` and in `workedLately`. So it holds its place again before its agent wakes, and its relaunch goes ahead without a free place however long the answer took. For a request of the braid this holds for each of its started, unfinished items. A request withdrawn or dismissed is no answer. A braid put back in the line still waits there, and a hold still ends the place at once.
- **Work this computer can't see.** A story or strand whose start is on the record and that is Working counts as started, also without a launch record or a T3 thread here (a worker on another computer; a coordinator's own subagent nobody recorded). It keeps its place for 24 hours after its last sign, because its agent can't be seen. One without any sign in 24 hours, and never an agent or a PR known here, is left out (the live check found such items weeks old). `goingOn` takes the same view of what is started.
- **The board says why.** The quiet line of the panel and of `braid pace` says "paused" with the reason when one is on the record, for example "0050/G waits for your answer, 3 h", else that nobody has worked on it for that long. When more items are at work than there are places because one came back, it says so in the user's word, for example "5 at work, 4 places: overbooked by 1, because 0050/G came back. Nobody is stopped."
- **Overbooking is recorded while the pace only measures.** The decision log notes when returning items take the count over the number, by how many and for how long; `braid pace` says it in one line for the last 7 days. A returning item is one started earlier that held no place at the count before. In `shadow` new items start without waiting too, so what they add is told apart and never called overbooking by the rule. The log's existing columns are used, with a new `event` word: no migration.
- Small: just after a board's start the panel says "This board acts…" and "No board acts for it" together; it says one of them. The used percent reads the same in the panel and `braid pace` (88.66 read 88 and 89), rounded as T3's own usage panel does.
- Docs: beside the rule, one sentence that the programmes' own limits cap the started, unfinished work, so there is no second limit.
- Shared: `takenIn`, `workedLately`, `goingOn`: the board's tick, `braid launch`, `braid queue --take` and the queue wake. Files other braids may change too: `docs/board.md`, `docs/cli.md`, `docs/decisions.md`, `src/braids/requests.ts`; name in the log any more you change.

## Already decided

- The user, 2026-12-25 (golden-donkey-gf5d): 2 hours after the last work, and an answer counts as work. "Okay, but when that's answered, it's still given a ticket to go. It's just it it's a bit overbooked, meaning that for some time there will be more than number of slots running."
- A place runs from the first worker's launch until the PR is merged, closed or waits only for the user; reviews, fixes and CI use the same place (the user, sleepy-tiger-qfi2 A).
- One time for every reason, and no second limit on started items. The PM's study, 2026-12-25: of 463 requests that reached the user in 14 days, 81% were answered within 2 hours; the median wait left after 2 hours was 3.5 hours; no CI run of this repository took over 2 hours. Simulated with 2 places, more than 2 items hold one 19% of the time, the longest spell 6.4 hours, and a usual week ends at 94%, against 91% with 24 hours.
- Counting work on another computer (the coordinator): an item with an open PR counts the same way today, whichever computer works on it. Which account it spends isn't known here; a place too many is the safer error, because the forecast corrects it.
- Finishing never waits: a review, a fix or a relaunch of an item worked on in the last 24 hours goes ahead without a free place.
- The page's texts are small: no mockups first, but pictures on desktop and phone in the PR.
- `shadow` and `off` hold nothing back.

## Out of scope

- Asking T3 on another computer; recording launches there (leftover 2026-12-13-cy2d). A check that hangs, or an agent that hangs but reads as running: they keep the place.
- New columns in the trace database, a new setting, keys in `pace.json` other than `since` and `why` on a quiet item and `back` on a taken one (the user, 2026-12-26, calm-muffin-1bk0: "A. Add the three fields"). If another turns out to be needed, stop and propose it.
- The rule that changes the number of places; the order over Working and Queued, and the cards of the lanes (0135/K). The skills: their text stays true.

## Plan

1. `taken.ts`: 2 hours (`QUIET_MS`, in `places.ts`, which the page can import); `answeredAt` over the record for answers and ended waits; an item with only a start on the record counts for 24 hours. `launch`, `queue --take` and the queue wake pass the answers to `workedLately`.
2. Small: `actingText` says nothing while a lease isn't taken; used percent as T3 rounds it (`100 - round(100 - used)`).
3. Why an item is paused, and overbooking: the three optional fields, then the words, the `overbooked` log rows, the 7-day line, pictures, report.

## Completion

- [x] An item holds a place while an agent or a check runs for it and for 2 hours after its last work, then it is quiet
  Proof: tests at 1:59 and 2:01 hours, and past it with a running agent and with a pending check; the old code keeps the place at 2:01.
- [x] The answer to a request of the item or its braid, and the end of a recorded wait, count as work from that moment
  Proof: tests with an answer after 3 hours and after 2 days: the item holds a place before any agent runs, and with the mode `on` and no place free its relaunch goes ahead; both fail on the old code for 2 days. A withdrawn request, a braid in the line and a held braid take none.
- [x] A Working item whose agent this computer has no record of holds a place before its PR is open, for 24 hours after its last sign
  Proof: tests with the inputs of the live check (no launch record, no PR): neither taken nor quiet before, taken after; an item with no sign for weeks is left out.
- [x] Finishing never waits, and a new item does
  Proof: with the mode `on` and no place free, launch and take tests: the relaunch of an item that let its place go 3 hours ago goes ahead, a new item's launch is refused, also while the places are overbooked.
- [x] The panel and `braid pace` say why an item is paused and since when, and when returning items overbook the places
  Proof: view tests for the user's answer, the PM's, a timed wait, another braid and no reason on the record; pictures in the PR.
- [x] While the pace only measures, the log holds how often, by how many and how long returning items went over the number, and `braid pace` sums up 7 days
  Proof: tick tests over a pause, a return and the end of the overbooking, one with a new item started meanwhile that isn't counted as overbooking; a database of version 4 opens unchanged.
- [x] The panel never says that a board acts and that none does; the used percent reads the same in the panel and `braid pace`
  Proof: a view test of the first answer after a start, and one with 88.66%; both fail on the old code.
- [x] Docs from BRAID.md `docs` that this change makes untrue are updated, or report.md says none are affected
  Proof: report.md lists each doc checked as updated or unchanged; D0135.7 has its successor, and the docs name the programmes' limits.
- [x] The worker gate from BRAID.md passes
  Proof: the gate's output in report.md's Verified section; CI on both systems for the tests.
- [x] report.md written: what changed, why, validation, anything open, with the Impact, Verified and Assumed or not checked sections
  Proof: report.md in the PR.
