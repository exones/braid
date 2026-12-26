---
id: '0135/K'
title: "One order over Working and Queued"
status: Planned
labels: ["kind:story", "tier:M", "ui"]
dependencies: ['0135/C']
order: 45
---

## Goal

Each programme has one priority order over Working and Queued: a braid keeps its position when it is taken and has it again when it returns to the line, and the user drags it in either lane. Beside Working the board says how many braids are really at work and how many wait.

Expected size: about 400 lines in 10 files.

## Start here

- `src/braids/plan.ts` (`QueueEntry`, `setQueue`) and `src/braids/planqueue.ts`: the line in the plan file. Today a take removes the entry, so the braid's position is lost.
- `src/board/lane-moves.ts` (Queue, Order, Back to the queue), `src/board/model.ts` (the lanes), `src/commands/queue.ts`.
- 0135/J's report: what the take and a refused launch write.

## Change

Mockups first (`ui`): the Working lane with positions and dragging, and "N at work, M waiting", desktop and phone, on realistic data. Then stop: the user approves them before anything is built.

- A taken braid stays in the programme's list, marked as taken, so one list holds the order of both lanes. The worker confirms the form after listing every reader of `queue`; each reader that means "the line" leaves taken braids out (the take, the wake, `lineOf`, `lineRefusal`, the counts, the board's Queued lane).
- Back to the queue (the board, `braid queue <n>`, `braid wait <n> --for pm`, a launch refused for want of a place) without `--at` clears the mark: the braid is Queued at the position it kept. A Done or Dropped braid leaves the list at the next write.
- A started braid not in the list (plans written before this change) shows after the listed ones, oldest start first; nothing is rewritten until someone moves it.
- Working is sorted by this order within a programme, with the position on the card, draggable as Queued is; `braid queue` lists both parts and `--order` takes both. A drag changes the order only: it never starts, stops or queues a braid.
- The count beside Working: "N at work, M waiting" against the programme's limit. At work: an agent or a run works on it now. Waiting: only CI, a recorded wait, or nothing going on. Small fixes are counted apart. A braid in the line is never also in Working.
- A held braid of the line stands dimmed at its own position in Queued, not in a fold on top; the programme's heading names them ("2 held braids in the line · 7th and 8th") with the hint "Held: skipped when a place frees, and back at the same spot after Release".
- A braid that stops for a hold keeps its position, and its card says the hold. Today it waits at the front of the line (D0180.2, `docs/board.md`): change both texts with the code.
- Rewrite D0180.8 in `docs/decisions.md`.
- Correct the comments on `quiet` that say "for a day" in `src/pace/state.ts` and `src/board/pace-view.ts`: the time is two hours now.
- Add one launch or take test for a timed wait whose time has passed while it is still open on the record.
- Before the build: take in `main` through the PM if PR #816 (0202) is merged by then; list every reader of `queue`, then propose the exact form of the taken mark. A new stored field or changed format is asked first, before it is written.
- Shared: the plan file's `queue:` list (`src/braids/plan.ts`, `src/braids/planqueue.ts`), read by every programme's board and PM.
- Files other running braids may change too: `src/board/model.ts`, `src/board/lane-moves.ts`, `web/src/App.tsx`, `docs/board.md`.

## Already decided

- The user, 2026-12-24 (brown-camel-rgqx A): one order for Working and Queued; the user or the PM can send a braid back to the queue by hand.
- The order is per programme, as the line is. The programme's `limit` stays the cap on braids at once.
- A started braid goes before a new one when a place is free (0135/J); inside each group this order decides.
- The user approved the first mockups (busy-bridge-fso6 A): one numbering over both lanes, Working grouped by programme, the "⇅ Order" button, the at-work or waiting line on each Working card, the count over the Working lane only.
- The user's notes of 2026-12-25: the word "place" is used only for the pace, and the order says "position" everywhere, the toast included. Held braids in the line are named like "2 held braids in the line · 7th and 8th", with the hint "Held: skipped when a place frees, and back at the same spot after Release".
- The user's notes of 2026-12-25: every card of the line carries its number in the same round badge; a held braid stays at its own spot in the line, dimmed, not in a group on top.
- The user's notes of 2026-12-25: a braid that stops for a hold keeps its position, and its card says the hold. The phone's button icons are centred.
- The user approved the updated pictures (tall-dolphin-mp67 A: build it as in the pictures). A held braid's full card stays in Held, with a dimmed card in Queued that isn't counted there. A braid that stops for a programme's hold keeps its position (D0180.2 changes). The hint says "place", not "slot".

## Out of scope

- Moving a braid back to the queue by itself. A ranked list of programmes, aging and a maximum wait. Any write to holds.

## Plan

1. Done: the mockups, approved (tall-dolphin-mp67 A).
2. Now: the stored form below needs a yes before anything is written.
3. Then build, in two PRs if agreed: the stored order and the commands; then the page.

### The stored form (proposal)

An item of `queue:` gets an optional last word, `taken`: `<braid or P<row>> [<time it went into the line>] [taken]`. Without the word it waits in the line, as today. With it, it keeps its position and is not in the line.

```
before       - 0212 T1              - 0217 T2          - 0221 T3
take 0212    - 0212 T1 taken        - 0217 T2          - 0221 T3
drag 0221 up - 0221 T3              - 0212 T1 taken    - 0217 T2
0212 back    - 0221 T3              - 0212 T4          - 0217 T2
hold         every started braid loses `taken` (time = the hold's); no line moves
release      one still at work gets `taken` again; the others stay in the line
0212 Done    its line is left out at the next write of the list
```

(Shown side by side; in the file each item is its own line.)

- Back into the line (Queue, `wait --for pm`, a refused launch, Go, a hold) removes the word and writes a new time. A start and "Only <n>" add the word instead of removing the item. Unqueue, To backlog and Drop remove the item, as today.
- "Release <slug>, <n> first" still puts `<n>` first: the user asks for it.
- A started braid that isn't listed is added at the end when it goes into the line (today: at the front).
- Positions count open items only: a finished one left in the file has none.
- In code, `Plan.queue` is renamed (`Plan.order`) and the line is read through one function, so the type check names every reader and none keeps the old meaning by accident.

Rejected:

- A second key (`order:`) beside `queue:`: two lists that must agree, for every write and every hand edit.
- A `taken:` list of its own: a taken braid has no position unless the order is stored too.
- A sign before the number (`*0212`): easy to type or drop by mistake, and it says nothing to a reader.
- The position as a number on each item: every drag rewrites all of them, and two writers give the same number.

Cases:

- A plan from before: no item has the word, so all are in the line as today, and nothing is written. Working braids that aren't listed show after the listed ones, oldest start first. The first move writes the order as shown, those with `taken`.
- Two writers: each change is made again on the newest tip of `pm/<slug>`. A take only adds a word, so a drag made meanwhile keeps both. Of two takes, the second finds the braid gone from the line and takes nothing.
- Taken, never started: it stays listed as taken, is not in the line and reads Planned. `braid queue <n>` puts it back at the same position (the take's message says `--at 1` today).
- A mistake by hand (`takn`, `Taken`, the word twice, before the number): the plan doesn't load and the error names the line, as for any bad item today. The board shows that programme as unreadable and writes nothing to it. A word removed or added by hand is taken as meant.
- An older braid can't read a marked plan. Not supported (no older versions); going back a version would mean removing the words by hand.

### What else changes

- Stored: nothing else. No new key, `pace.json`, pause record, request or commit subject.
- `braid queue` lists the whole order with a column saying in line, taken or held, and says "position" where it said "place", as do the other commands' messages, the wakes and the refusals.
- `--order` must name each item waiting in the line, as today, and may name taken ones and Working braids too; those left out keep their positions.
- `--at <n>` counts positions of the whole order. No option is added or removed.
- `braid unqueue` also removes a taken item. `braid queue --take <n>` of a taken one is refused as not in the line.
- `braid check --plan` lets a taken item be Done or Dropped until the next write.
- The "⇅ Order" list also shows what has a position but sits in neither lane: a braid in Needs you, or one taken and not started (the pictures show neither).

### Every reader and writer of `queue:`

Searched in `src/` for `queue:`, `.queue`, `setQueue`, `QueueEntry`, `parsePlan`, `editQueue`, `editHold`, `insertAt`, `entryId`, and for `lineOf`, `lineRefusal`, `inLine`, `outsideRecords`; in `web/src/` for `.queue`; in `.agents/skills/` and `docs/` for `queue:`, `braid queue`, "the line". L: means the line. O: means the order.

| File, function | Use | |
| --- | --- | --- |
| `src/braids/plan.ts` `parsePlan`/`parseQueue`, `setQueue` | reads and writes the form | O |
| `src/braids/planqueue.ts` `editQueue`, `editHold`, `insertAt` | the only writes; "unchanged" must also compare the word | O |
| `src/commands/queue.ts` `edit`, `liftInLine` | every command's write | O |
| same, `pmWaitCommand`, the add, `queueHeld` | "already in the line" (L), where to insert (O) | L, O |
| same, `lines` (`braid queue`) | lists | O |
| same, `reorder` (`--order`, drag) | reorders | O |
| same, `takeFirst`, the named take, `giveBack` | takes from the line, keeps the item | L |
| same, `unqueueCommand`, `dropFromLine` | removes | O |
| same, `placeForGo` | who is already in the line; adds the others | L |
| same, `lineOf`, `lineRefusal` | is it in the line (a worker's launch is refused) | L |
| same, `unqueueOnStart` | a start: marks instead of removing | L |
| `src/commands/launch.ts` | through `lineOf`, `lineRefusal`, `unqueueOnStart`, `pmWaitCommand` | L |
| `src/board/switch.ts` `holdProgramme`, the release, `letOnly` | hold: into the line; release: taken again | L, O |
| `src/board/released.ts` `lineOf` | the go text's position | L, O |
| `src/board/queuewake.ts` `queueWaker`, the free place, the back-to-the-line message | what waits, what was added or reordered | L |
| `src/board/model.ts` `queueSlotOf`, `queueRowsOf` | the card's lane (L) and its position (O) | L, O |
| `src/board/programme.ts` `rowSlot`, the counts | rows with no braid yet | L, O |
| `src/board/holding.ts` | Go, through `placeForGo` | L |
| `src/board/lane-moves.ts` Queue, Order, Back to the queue, Unqueue | call the commands | L, O |
| `src/cli.ts` `check --plan` | refuses finished braids in the list | O |
| `src/board/demo.ts` | a sample plan | O |
| `src/board/questions.ts`, `question-list.ts`, `src/commands/coordinate.ts` | read the card's slot: words and sorting | L |
| `web/src/Lanes.tsx`, `App.tsx`, `Hold.tsx`, `Groups.tsx` | the card's slot: numbers, drag, fold, "waiting for the PM" | L, O |
| `src/commands/clean.ts`, `done.ts`, `src/trace/record.ts`, `src/braids/sprinters.ts` | parse the plan for other fields; no use of `queue` | - |
| `.agents/skills/braid-pm` `SKILL.md`, `references/plan-format.md`, `assets/plan.md` | the PM's commands and the form | L, O |
| `.agents/skills/braid` `SKILL.md`, `references/workflow.md` | "back in the line" | L |
| the PM's own hand edits | rows and other keys; `queue:` is written by the CLI and the board only (plan format) | - |

The pace (`src/pace/`) reads wait records, not the plan's list.

### Size

About 900 changed lines of source, page and docs and 600 of tests, in about 25 files: more than twice the brief's 400 in 10. Proposed split into two PRs into the braid branch:

1. The stored order: the form, every reader and writer above, hold and release, the commands and their words, their docs (about 450 lines). The page looks as today, numbers may have gaps.
2. The page: Working grouped with positions and dragging, "⇅ Order", the counts, the dimmed held cards, D0180.8 (about 450 lines).

The skills' texts need the user's go (`AGENTS.md`) and aren't in either: the PM's "put it back with `--at 1`", `--order` as "the whole line", and the form in the plan format.

## Completion

- [ ] A braid keeps its position when it is taken and has it again when it returns to the queue; a drag in either lane changes only the order
  Proof: plan tests (take, back, `--order`, Done leaves), one test per reader of the line showing that a taken braid is not in it, and a plan file from before this change loading unchanged.
- [ ] "N at work, M waiting" counts as described, and no braid counts in two lanes
  Proof: board tests: an agent at work, only CI, a timed wait, all work merged, a braid in the line, a small fix.
- [ ] The page matches the mockups the user approved
  Proof: the user's approval, screenshots on desktop and phone.
- [ ] Docs from BRAID.md `docs` that this change makes untrue are updated, or report.md says none are affected
  Proof: report.md lists each doc checked as updated or unchanged.
- [ ] The worker gate from BRAID.md passes
  Proof: the gate's output in report.md's Verified section; the CI runs on both systems for the tests.
- [ ] report.md written: what changed, why, validation, anything open, with the Impact, Verified and Assumed or not checked sections
  Proof: report.md in the PR.

Tests also cover: a taken braid counted as in the line, so its worker launches are refused (`lineRefusal`); two writers of the plan file at once (a drag during a take: neither change lost); a braid taken but never started.
