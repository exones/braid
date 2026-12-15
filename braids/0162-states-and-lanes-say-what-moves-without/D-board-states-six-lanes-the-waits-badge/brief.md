---
id: '0162/D'
title: "Board states: six lanes, the waits badge, plan rows"
status: To Do
labels: ["kind:story", "tier:M"]
dependencies: ['0162/A', '0162/B', '0162/C']
order: 40
---

## Goal

The board's model derives the user's states (braid 0162, "Already decided" 1 to 6, 18, 19): six lanes, Needs You, Working, Queued (numbered from the plan file's `queue:`), Held, Not started (Planned, Backlog), Done (Dropped marked in it); To Review folds into Needs You; today's Queued lane becomes the Working card's waits badge; plan rows read the new states. Everything that reads a lane follows (`braid status`, programme counts, pushes, the Needs You count), and the two programme stall leftovers are fixed. The page itself is 0162/E.

Expected size: about 800 lines in 15 files, much of it tests.

## Start here

- `braids/0162-…/brief.md`; the reports of 0162/A, B and C.
- `docs/board.md`, "Lanes" and "How an item's lane is chosen": the rules this strand rewrites.
- `src/board/model.ts`: `LANES`, `derive`, `queueOf`, `queuedLane`, `braidLane`, `startOf`, `URGENCY`.
- `src/braids/plan.ts`: `ROW_STATES`, `shownState`, the `braid check --plan` notes.
- `src/board/programme.ts` (the stall), `question-list.ts`, `marks.ts` (`LANE_LABEL`), `src/notify/message.ts`, `src/commands/coordinate.ts` (`braid status`).
- Leftovers 2026-11-26-n6ai and 2026-11-26-kmi7 (`braid inbox show <id>`).

## Change

- `src/board/model.ts`: the six lanes in order; Needs You takes today's To Review cases (the need says "Merge PR #n" or the question); Not started split into Planned and Backlog from the stored status and 0162/A's records; Queued from the plan file's list, with its place; Held from 0162/C's holds, for Queued and Working braids, and a Queued braid whose coordinator's provider is paused for a limit; Dropped in Done with its why, and a field the page filters on (merged or dropped). Lane names in code may stay where the meaning holds (`Waiting` for Needs You); a name whose meaning changes is renamed, and `docs/board.md`'s "In code" column says which.
- The 0145 reasons (`queueOf`) become a `waits` field on a Working card: the PM's go, the PM, another braid, a time. A started braid with nothing running and no waits reason still stalls.
- `src/braids/plan.ts`: `ROW_STATES` `backlog · planned · queued · running · held · done · dropped`; `shownState` from the new lanes; the old states parse and read as proposal 18 says; `braid check --plan` notes them.
- `src/board/programme.ts`: the stall words say "none of its braids is working now" (n6ai); the stall short-circuits on its braids' requests to the user (`theirs`), with a test (kmi7). `braid inbox take` both into 0162 in the PR.
- `braid status`, the programme card's counts, the push text and the Needs You count follow; `src/board/demo.ts` gets a card in every lane and section, a line of three, a waits badge, a held Queued braid and a dropped one.
- Shared: `Lane`, `LANES`, `shownState`, read across `src/board/` and `web/`; the page's types follow only as far as the build needs, its look is 0162/E.

## Already decided

- The braid's "Already decided" 1 to 6 are binding; 18 and 19 as approved.
- An unreadable brief stays a Needs You card (0150); the long-turn and broke alarms stay Needs You.

## Out of scope

- The page's layout, look and drag and drop (0162/E); the skills (0162/F).

## Completion

- [x] Each transition of the braid's "Already decided" 1 lands an item in the right lane: plan approved → Planned, backlog → Backlog, queue → Queued (numbered), unqueue → Planned, start → Working, a question or a handover → Needs You (the card says which), answer → Working, merge (the user's or under the preset) → Done, hold or limit on Queued or Working → Held and release → back where it was, drop → Done marked dropped
  Proof: one model test per transition, from records and plan file to the card's lane and need; each fails on today's code.
- [x] A started braid waiting on the PM's go, the PM, another braid or a time is Working with the waits badge; a started braid with nothing running and no reason still stalls
  Proof: today's 0145 tests rewritten to the badge; a test on an open queued record in today's format.
- [x] Plan rows show the new states; old rows read as decided; `braid check --plan` notes them
  Proof: plan tests with a fixture plan file in today's format.
- [x] The programme stall says "working now" and doesn't fire beside a braid's question to the user
  Proof: the n6ai and kmi7 tests; the kmi7 test fails before the change.
- [x] `braid status`, the programme counts, the push text and the Needs You count read the new lanes
  Proof: their tests updated, and one per reader on a held Queued braid.
- [x] Docs from BRAID.md `docs` that this change makes untrue are updated, or report.md says none are affected
  Proof: report.md lists each doc checked as updated or unchanged.
- [x] The worker gate from BRAID.md passes
  Proof: the gate's output in report.md's Verified section, with the test counts.
- [x] report.md written: what changed, why, validation, anything open, with the Impact, Verified and Assumed or not checked sections
  Proof: report.md in the PR.

## Plan

1. `src/board/model.ts`: `LANES` = Waiting (Needs You), In Progress (Working), Queued, Held, To Do (Not started), Done. `In Review` goes: a review need is a Waiting card (question before review, as the card's headline). `Queued` keeps its name but means "in the plan file's `queue:`" (the old started-and-waiting meaning becomes `waitsOn`, a `WaitsView`, on the Working card). New card fields: `queue` (place, of, programme), `heldFrom` (the lane a hold or limit will give back), `section` (Planned or Backlog, in Not started), `dropped` (why, at; in Done). A Queued braid whose coordinator provider is paused for a limit reads Held (heldFrom Queued).
2. `src/braids/plan.ts`: `ROW_STATES` = backlog, planned, queued, running, held, done, dropped; old rows parse (`waiting on user`, `ready to merge` → running, `stopped` → dropped) and `braid check --plan` notes them; `shownState` from lane, status and the dropped mark.
3. `src/board/programme.ts`: stall words "none of its braids is working now" (n6ai), the stall short-circuits on `theirs` (kmi7); counts follow the lanes.
4. Readers follow: marks (`LANE_LABEL`), pushes, `braid status`, question-list (`needsYouCount`), pause, combined; demo gets a card in every lane and section; the page compiles on the new types (its look is 0162/E).
5. Tests: one model test per transition; the 0145 tests rewritten to the badge, plus one on a record in today's format; plan, stall and reader tests; docs/board.md and decisions.
