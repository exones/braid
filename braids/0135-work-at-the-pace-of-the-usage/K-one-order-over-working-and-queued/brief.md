---
id: '0135/K'
title: "One order over Working and Queued"
status: Planned
labels: ["kind:story", "tier:M", "ui"]
dependencies: ['0135/C']
order: 45
---

## Goal

Each programme has one priority order over Working and Queued: a braid keeps its place when it is taken and gets it back when it returns to the line, and the user drags it in either lane. Beside Working the board says how many braids are really at work and how many wait.

Expected size: about 400 lines in 10 files.

## Start here

- `src/braids/plan.ts` (`QueueEntry`, `setQueue`) and `src/braids/planqueue.ts`: the line in the plan file. Today a take removes the entry, so the place is lost.
- `src/board/lane-moves.ts` (Queue, Order, Back to the queue), `src/board/model.ts` (the lanes), `src/commands/queue.ts`.
- 0135/J's report: what the take and a refused launch write.

## Change

Mockups first (`ui`): the Working lane with places and dragging, and "N at work, M waiting", desktop and phone, on realistic data. Then stop: the user approves them before anything is built.

- A taken braid stays in the programme's list, marked as taken, so one list holds the order of both lanes. The worker confirms the form after listing every reader of `queue`; each reader that means "the line" leaves taken braids out (the take, the wake, `lineOf`, `lineRefusal`, the counts, the board's places).
- Back to the queue (the board, `braid queue <n>`, `braid wait <n> --for pm`, a launch refused for want of a place) without `--at` clears the mark: the braid is Queued at the place it kept. A Done or Dropped braid leaves the list at the next write.
- A started braid not in the list (plans written before this change) shows after the listed ones, oldest start first; nothing is rewritten until someone moves it.
- Working is sorted by this order within a programme, with the place on the card, draggable as Queued is; `braid queue` lists both parts and `--order` takes both. A drag changes the order only: it never starts, stops or queues a braid.
- The count beside Working: "N at work, M waiting" against the programme's limit. At work: an agent or a run works on it now. Waiting: only CI, a recorded wait, or nothing going on. Small fixes are counted apart. A braid in the line is never also in Working.
- The count of places (`src/pace/taken.ts`, `tick.ts`): while T3 hasn't been asked about every recorded thread of a project (`T3.unasked`, 0097), its count isn't known, so the first number of places isn't set from it and the places stay. Otherwise a first count that is too low would stay in force.
- Shared: the plan file's `queue:` list, read by every programme's board and PM.

## Already decided

- The user, 2026-12-24 (brown-camel-rgqx A): one order for Working and Queued; the user or the PM can send a braid back to the queue by hand.
- The order is per programme, as the line is. The programme's `limit` stays the cap on braids at once.
- A started braid goes before a new one when a place is free (0135/J); inside each group this order decides.

## Out of scope

- Moving a braid back to the queue by itself. A ranked list of programmes, aging and a maximum wait. Any write to holds.

## Plan

1. Mockups (`mockups/`, this run): the page, screenshots and open choices; stop for the user's approval.
2. After approval: merge the braid branch with 0135/J in it, list every reader of `queue`, then confirm the taken mark's form.
3. Build the plan file's mark, the order in both lanes and the count; tests as the Completion boxes say.

## Completion

- [ ] A braid keeps its place when it is taken and gets it back when it returns to the queue; a drag in either lane changes only the order
  Proof: plan tests (take, back, `--order`, Done leaves), one test per reader of the line showing that a taken braid is not in it, and a plan file from before this change loading unchanged.
- [ ] "N at work, M waiting" counts as described, and no braid is in two lanes
  Proof: board tests: an agent at work, only CI, a timed wait, all work merged, a braid in the line, a small fix.
- [ ] The page matches the mockups the user approved
  Proof: the user's approval, screenshots on desktop and phone.
- [ ] Docs from BRAID.md `docs` that this change makes untrue are updated, or report.md says none are affected
  Proof: report.md lists each doc checked as updated or unchanged.
- [ ] The worker gate from BRAID.md passes
  Proof: the gate's output in report.md's Verified section; the CI runs on both systems for the tests.
- [ ] report.md written: what changed, why, validation, anything open, with the Impact, Verified and Assumed or not checked sections
  Proof: report.md in the PR.

Tests also cover: a taken braid counted as in the line, so its worker launches are refused (`lineRefusal`); two writers of the plan file at once (a drag during a take: neither change lost); a braid taken but never started; a snapshot with threads T3 wasn't asked about yet, which sets no first number of places.
