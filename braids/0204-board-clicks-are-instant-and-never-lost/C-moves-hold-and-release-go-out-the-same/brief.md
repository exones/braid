---
id: '0204/C'
title: "Moves, Hold and Release go out the same way"
status: Planned
labels: ["kind:story", "tier:L", "ui", "ask:quality"]
dependencies: ['0204/B']
order: 30
---

## Goal

Queue, Unqueue, Back to the queue, the order, To backlog, Undo drop, Hold and Release move the card at once and go out like the answers, in the order they were clicked.

Expected size: about 700 lines in 12 files.

## Start here

- 0135/K, 0135/J and 0135/N are in: `web/src/Working.tsx` and `src/board/working.ts` (positions and counts), `HeldInLine` in `web/src/Lanes.tsx` (a held braid stands dimmed in its line and can be dragged), `src/commands/queue.ts` (`--take` keeps a free place).
- [The approved mockups](../mockups/outgoing.png), frame 5, except Merge and Start.
- `src/board/lane-moves.ts`, `src/board/held-moves.ts`, `src/board/holding.ts` (`holdAction`, `goAction`, `sendGo`), `src/board/action-thread.ts`.
- `src/braids/planqueue.ts` (`mustPush`), `src/braids/pauses.ts` (`claimOwed`, `settleOwed`, `.braid/hold-delivery.json`).

## Change

- These actions save the click and reply; the runner of 0204/A runs the action's code of today, in its thread.
- **More than one write.** Hold, Release and a held card's moves write several times (the line, the hold, the plan). Each write carries the click's id, so a second try goes on after the last one that was made.
- **Order:** clicks on one programme or its braids go out one after the other. A Release waits for the Hold before it. A Hold, a programme's Hold and Hold all pass waiting moves that aren't recorded, of any programme. They stay in order with an earlier click that ends a hold they cover (a Release, Go all, a move that takes a card off Held) while it can go out; when it can't, the later Hold still wins: the agents are told without waiting for the network, the end state is held, and the older click doesn't release it afterwards. A passed move that goes out later leaves the braid held, at its new place in the line. A programme's Hold itself has to reach `origin` (0180), so without one it is tried first and waits.
- **The plan's branch** is only written where it can be pushed (`mustPush`): without a network a move stays "saved here" and the card says "going out".
- **On the page:** the moved card stands in its new lane with a dashed edge until the click is out. Hold shows "Holding: 1 of 3 agents told" until all are; the card isn't shown as held before. Refused: back where it was, with the reason and OK.
- A moved card has no position of its own in Working until the record has it; a held one keeps its position in the line. The counts ("N at work, M waiting") follow what really runs, not the click.
- What the page shows comes from one function over the last snapshot (0204/A's), so the counts and the lanes agree.
- **From 0204/A's review:** `endingsOf` in `test/board-outgoing-table.test.ts` returns an empty list when the request can't be read, so a cell that expects nothing on the record passes then too. Let it fail there when the moves join that table.
- Shared: `laneMoveActions`, `holdAction` and `goAction`; the commands behind them, which don't change.

## Already decided

- The refusals of today stay. What the last snapshot knows is refused before the save.
- **Isolation:** a test board or a demo runs with a home of its own (`~/.braid` is never used) and a `trace.json` of its own that names a copy of the database. A copied `trace.json` still names the real one. No `braid board service ...`, no real Scheduled Task, no clipboard.
- Drop and Close programme stay as they are: they ask about running work first.

## Failure modes

Each has a regression test:

- The board is killed between two writes of a Release, and of a programme's Hold.
- Hold, then Release, while both are outgoing: the agents end released and hear both in order.
- Queue at a position, then a drag, then Unqueue, offline.
- The PM changes the line or releases the hold meanwhile.
- An order that names a braid which was taken meanwhile, by the PM's `braid queue --take` or because a place got free.

## Out of scope

- Merge and Start (0204/D). What a hold or the line means.

## Plan

**How it works.** Each write of a click's action carries `Braid-Click: <id> <step>` (`line`, `hold`, `release`, `backlog`), set once per action thread, so the commands behind it don't change. A second try looks for its own steps on `pm/*` and `braid-records` and goes on after the last. The runner fetches the branches of the click first: a click that writes a plan's branch isn't begun while `origin` can't be asked. A failure of the moment (network, lock, GitHub or T3 silent) is told apart from a refusal (`NotNow`) and tried again. Clicks of one programme go in order (Hold all and Go all, and a click whose programme isn't known, go in order with everything); a Release also waits until the Hold before it was told, 30 s at most.

Files: `gitbranch.ts` (the step line, `clickMade`), `planqueue.ts`, `queue.ts`, `lane-moves.ts`, `held-moves.ts`, `holding.ts`, `switch.ts` (go on after a step), `outgoing.ts` (order, branches, told), a new `move-clicks.ts` (the kinds: check, order, tell, overlay), `board.ts`, and the page (`sends.ts`, `Lanes.tsx`, `Hold.tsx`, `HoldAll.tsx`, `App.tsx`, `outgoing-view.ts`).

**States.** Tests: K = `board-moves-kill`, M = `board-moves-clicks`, V = `board-moves-view`.

| Action and its writes | Killed before the write | Killed after it | Offline | Push refused | Changed meanwhile by the PM | Second click behind it | Another tab or board |
|---|---|---|---|---|---|---|---|
| Queue, Back to the queue, Unqueue, order: W1 `pm/<slug>` | written once after the restart (K) | found by its step, not made again, click out (K) | nothing written, "saved here", goes when back (M) | same, with the reason, tried again (M) | on the new line, or refused with why: already in it, taken, left (M) | waits for the first, then goes on its result (M) | same id saved once; one board works the list (M) |
| To backlog, Undo drop: W1 `braid-records` | as above (K) | as above (K) | recorded here, pushed later (M) | as above (M) | refused with the item's status (M) | waits (M) | as above |
| Held card to Queue: W1 line, W2 release, then the texts | still held, both made after (K) | after W1: only W2 is made; after W2: only the texts (K) | nothing written (M) | still held (M) | hold released: the line write stands, click out (M) | waits (M) | as above |
| Held card to backlog: W1 backlog, W2 out of the line, W3 release, then the texts | still held (K) | goes on after the last step (K) | nothing written when it is in a line (M) | still held (M) | hold released: backlog and line made, click out (M) | waits (M) | as above |
| Hold of a braid, Hold all: W1 `braid-records`, then the texts | not shown held; held after (K) | held, texts by the board's step (K) | held here and told, pushed later (M) | as offline (M) | held by the PM first: refused with who (M) | a Release waits for the texts (M) | as above |
| Hold of a programme: W1 `pm/<slug>`, W2 old waits lifted on `braid-records`, then the texts | not held, then held once (K) | after W1: W2 made, no "already held" (K) | nothing written, not held (M) | as offline (M) | refused with "already held" (M) | as above (M) | as above |
| Release of a braid: W1 its place in the line, W2 the release, then the texts | still held (K) | after W1: only W2 (K); after W2: only the texts, no "not held" (K, the known bad case) | nothing written, still held (M) | still held (M) | released by the PM: refused with "not held", card free (M) | waits (M) | as above |
| Only this braid: W1 out of the line, W2 let run, texts | as a Release (K covers the shared path) | as a Release | nothing written | still held | hold gone: refused with why | waits | as above |
| Release of a programme: W1 `pm/<slug>`, W2 old records, W3 what it ended here, then the texts | still held (K) | W2 and W3 made after, texts sent (K) | nothing written (M) | still held (M) | held again by the PM: that hold stays (M) | waits (M) | as above |
| Go all: W1 each line, W2 the switch, then the texts | still held | goes on; places are made once per braid | nothing written | still held | off already: refused | everything waits | as above |

A Hold after a click that can't go out (P, `test/board-moves-passed.test.ts`, each offline and with a refused push): after a Queue, a Release, Go all, or a Queue or To backlog off Held, a Hold of the braid and Hold all are told at once and the end is held, the move at its place. A programme's Hold passes a Queue whose push is refused; offline it waits and goes first. A Release cut off between its line and its release stops there. A Hold taken back gives the release back. A hold and a release on their own offline (P).

**Pairs.** An earlier click that ends a hold and can't go out, against a later Hold that passes it. The end must be the one the same clicks give when each goes out before the next is made. T = `test/board-moves-pairs.test.ts`: it plays both, checks that no earlier click is made when the Hold goes and that the Hold's mark is on those it matters to, that the end is held in the Hold's words and that the agents heard the Hold last, and compares each braid's lane and holds with their words, what is left under its own hold, the line, and the last text its agents got. P = `test/board-moves-passed.test.ts`.

| Earlier click | Hold of the braid | Its programme's Hold | Hold all |
|---|---|---|---|
| Release of a braid | new hold with its own words, told; the Release still gives the braid its place (T, P) | both; the Release then lifts the braid's own hold, the programme's stays (T) | as beside (T, P) |
| Release of its programme | the programme is released, the braid gets its place and stays held; also when it was to go first (T) | new hold, later than every "Only", own words, all told; the line as the Release leaves it, with its `first` (T, P) | the programme is released under Hold all (T) |
| Go all | the others go; the braid gets its place and stays held (T) | Go all goes, the programme stays held (T) | new hold, later than every "Only", own words, all told; the places Go all gives are made (T, P) |
| Only this braid | held on its own, and under that let run despite the older switch; out of the line (T) | under Hold all: let run despite that only, held by the programme (T) | under its programme's hold: let run despite that only, held by Hold all (T) |
| Queue off Held | new hold, told; the move is made (T, P) | the move is made, after the working braids the Hold put first; own hold lifted (T) | the move is made, own hold lifted (T, P) |
| To backlog off Held | as Queue (T, P) | as Queue (T) | as Queue (T) |

- A hold already on underneath: Release and Hold of a braid under its programme's hold (T); Hold all over a braid's own hold (T). A second Hold of a programme, or a second Hold all, after only an "Only" is refused as "already held", as when all goes out at once: the switch never went off.
- How T keeps the earlier clicks back: no network before a Hold of a braid and Hold all; pushes with their commits refused before a programme's Hold, which has to reach `origin`. Every row is in that state.
- One end differs, in the line only: "Only" and Go all, then Hold all. The passed "Only" leaves no mark that the braid ran despite the older Hold all, so Go all gives the braid, still held, a place. T checks exactly that difference; it isn't counted as the same end.
- With an earlier "Only": under the programme's Release (T), under Go all (T; P, offline too), under a braid's Release (T); an "Only" that waits too, before a programme's Release and before Go all (T).
- The Hold taken back: the earlier click does all of its work again. T: a programme's Release, Go all, "Only"; P: a programme's Release. The other rows use the same mark and are not tested.
- What may differ, and is left so: agents that a hold held all along don't get a Go and a Hold in between; they hear a Hold made anew, not one that joins or outlives the hold they know. Among braids that work, the order at the front of the line can differ where a braid's Release or its "Only" is passed by its programme's Hold (one with a place keeps it). After Go all and Hold all, a braid once let run despite an earlier Hold all gets its place at the next Go. Only the last is tested, in the row above.
- A click older than the Hold that reaches the board after it (kept in a browser): refused, "0412 was held again after this click" (P, V). Every hold on the record counts by its own time, one that a known Hold click made by its press; checked on arrival and when it goes out (P). An "Only" counts its own programme's hold, not another's (P).
- The same for a click that waits on the board while the PM or a terminal holds: refused. One that a Hold passed isn't: it leaves on what that Hold holds, also when that was held anew since, and does the rest. `test/board-moves-late.test.ts` has every click against every kind of hold, from a click and from outside, passed and not, pressed now and kept, each with its end stated (148 cases).

An agent that can't be told: the hold's click stays, "Holding: 1 of 3 agents told", tried on; one told late ends it (M). A go the agent can't get ends as today: an FYI names it. With `--no-pause` no board sends hold texts, so a recorded Hold is out at once. Offline order: Queue at a place, a drag, Unqueue leave one line on origin (M). An order that names a taken braid: refused with why, the card back (M).

## Completion

- [x] Each of these actions replies without `git`, `gh` or `t3`, and the page's data shows the card where it goes
  Proof: a test per action with runners that never answer; they fail on `main`.
- [x] Every case under Failure modes ends in the state the clicks asked for, once, or comes back with its reason
  Proof: one test per case with a real local git repository. Known bad case: without the click's id on the second write, the kill test of the Release must fail.
- [x] "Held" shows only once the hold is on the record, and "Holding" until every agent was told
  Proof: tests with an agent that can't be reached and with one that is told late.
- [x] The page matches frame 5 for these cards, on a desktop and on a phone
  Proof: screenshots from the demo beside the mockups.
- [x] Docs from BRAID.md `docs` that this change makes untrue are updated, or report.md says none are affected
  Proof: report.md lists each doc checked as updated or unchanged.
- [x] The worker gate from BRAID.md passes
  Proof: the type check's output in report.md's Verified section; the tests are proved by CI on the PR's final head.
- [x] report.md written: what changed, why, validation, anything open, with the Impact, Verified and Assumed or not checked sections
  Proof: report.md in the PR.
