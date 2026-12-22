---
id: '0186'
title: "braid accept waits for a slow T3 thread list"
status: Planned
labels: ["kind:story", "tier:S", "sprinter"]
dependencies: []
delivery: epic
---

# braid accept waits for a slow T3 thread list

## Goal

`braid accept <strand> --merge` (and `braid next`, `braid launch`'s "is a worker running" check) succeeds in a project with many T3 threads. Today it refuses with "T3 could not be read (T3 didn't answer within 30 s; 2 tries took 60 s, the thread list didn't finish), so a running worker can't be ruled out; nothing changed". On 2026-12-22 this blocked two strand merges in another project (both strands' workers and reviewers had completed; T3 was up and its MCP thread list answered at once). A hand-timed `t3 thread list --project <that project> --json` took 52 s.

## Cause (to confirm)

`readAgents` in `src/commands/coordinate.ts` reads T3 within `T3_LIMIT_MS` (60 s) per try, two tries; each T3 call is bounded at 30 s (`src/t3/live.ts`, `src/board/timeout.ts`). The read lists every thread of the project (CLI `thread list` or the signed-in `listEvery`), which is slow when the project has many threads, though the question is only about one item's agents (`Sources.agentsOf`).

## Change

Measure first which call is slow (the CLI list or the signed-in MCP list, and with which access setting), then pick the smallest fix that makes the read finish, in this order of preference:

- Ask only for the item's own threads where T3 allows it (for example a title filter or the recorded thread ids of the item's launches, `thread show` per id), instead of the whole project's list.
- Otherwise give this read a longer limit (for example 120 s per call and per try) for `accept`, `next` and `launch` only; the board's refresh keeps its limits.
- The refusal stays when T3 truly can't be read: a running worker must still never be merged over.

## Completion

- [ ] The "is an agent of this item running" read no longer depends on listing the whole project, or tolerates a list that takes up to 2 minutes.
  Proof: a unit test with a fake T3 whose full list is slow (beyond today's limit) and whose per-item answer is quick, or that takes 90 s, where accept goes on; and one where T3 never answers, where accept still refuses.
- [ ] A running worker still blocks accept.
  Proof: the existing tests pass unchanged, or a named test.
- [ ] Docs where the limit or the read is described are updated; `npm run verify` passes; `report.md` with `## Verified` and `## Assumed or not checked`, including the measured timings.
  Proof: the gate output in `report.md`'s `## Verified`.

## Autonomy

Fast lane under the PM (thread 9b3a8157-f696-45de-ac39-f35a4a90cf9b). The user asked for this fix (2026-12-22, calm-otter-ta7h A). The merge into main is the user's. Skills, AGENTS.md, BRAID.md are not changed.
