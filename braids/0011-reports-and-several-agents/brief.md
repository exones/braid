---
id: '0011'
title: "Parallel independent strands"
status: Outline
labels: ["kind:goal"]
dependencies: []
order: 110
delivery: epic
---

## Goal

Story 8 of the original braid plan (reports on the board, parallel strands, strands without a coordinator chat), reworked on 2026-12-03 into the parallel-strands outline. Reports on the board are now 0103 (reports that say where we are); a strand run through review and CI with no coordinator chat predates the PM and the fast lane and is dropped.

Programme pm/autonomous-dev-machine. The user, 2026-12-03, after the emergency work on usage: a braid's strands run strictly one at a time, so a braid of six strands takes six worker runs back to back, even when the strands don't depend on each other. Fast-lane fixes ran three at once the same day and finished in about 40 to 50 minutes each; strand 0104/A took about 70 minutes from worker launch to merge. Per item the times are close, so the braid's total time is mostly the strands waiting in line. The user: "I like independent workers", and parallel workers "should be well planned and thought through"; outline it and postpone it.

What changes:

1. **The plan marks dependencies between strands.** Each strand says which strands it needs first (a strand that changes the same files or builds on another's code waits for it). The plan review checks them.
2. **The coordinator runs independent strands at once,** up to a limit (2 or 3, a `BRAID.md` setting). Each keeps its own worker, review and CI, and merges into the braid branch as today. A strand whose dependency merged starts on a branch that has it.
3. **Merging into the braid branch stays one at a time,** with the next PR updated from the braid branch and its CI green before it merges (the same rule as merges into `main`).
4. **The docs strand starts while the last code strands run,** or small braids keep docs current in each strand (`docs.update: strand`, which exists); the plan chooses.
5. **Fresh coordinator sessions without a single strand border.** With strands overlapping there is no moment between strands. A coordinator writes its hand-off and gets a fresh session at a **wave border**: a moment when no worker or reviewer of the braid is running (after a merge, before launching the next wave). If no such moment comes for about a day, it does so at the first moment no child is mid-turn, with the running children listed in the hand-off so their results reach the fresh session. Which of these holds up is a question for planning (see Open questions).

## Working at the end

A braid with four strands, two of them independent, runs those two at once, each with its own review and CI, and merges them into the braid branch one after the other. Its coordinator's context is reset at a wave border, and it picks the running work back up from the hand-off.

## Open questions

- The default limit of parallel strands, and whether it counts against the PM's limit of braids in flight.
- Whether a child's result reaching a fresh session (T3 children wake their parent thread) is reliable enough to reset with children running, or resets only happen at wave borders.
- Conflicts between parallel strands that touch the same docs (decision lists, README): who merges them, and whether a decision number is reserved at planning.
- How the board shows several running strands of one braid.

Order: after the emergency usage work and #444 (fresh coordinator sessions at every strand border) are merged and seen working. This is an outline; its coordinator plans it when its turn comes.
