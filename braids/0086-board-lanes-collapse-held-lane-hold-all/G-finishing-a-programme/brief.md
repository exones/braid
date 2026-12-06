---
id: '0086/G'
title: "Finishing a programme"
status: To Do
labels: ["kind:story", "tier:M", "ui"]
dependencies: ['0086/A', '0086/C', '0086/L']
order: 70
---

## Goal

Finishing a programme is the user's act (idea 2026-11-25-s5o8): when every row is done the board offers to close it, the user closes it from the programme card or by answering the PM's question, and the record says who closed it and when. The programmes panel gets a Held/Paused group and a Finished group, both collapsed by default (idea 2026-11-24-l3l3), and a programme's row states are read from its braids' lanes rather than hand-kept (idea 2026-11-24-4bwm). As 0086/A's approved mockups (frame 7) show.

Expected size: about 400 lines in 10 files, tests included.

## Start here

- First: if `origin/main` has commits touching the board (`src/board/`, `web/src/`) or `src/braids/plan.ts` that the braid branch lacks, merge `origin/main` into your branch before coding and resolve its conflicts in this PR.
- Ideas 2026-11-25-s5o8, 2026-11-24-l3l3 and 2026-11-24-4bwm on branch `braid-inbox` (`ideas/`).
- The parent brief `braids/0086-board-lanes-collapse-held-lane-hold-all/brief.md`, "Already decided", with the answer on how a close is recorded (the line beginning "Closing a programme").
- `braids/0086-board-lanes-collapse-held-lane-hold-all/A-mockups-lanes-holds-programmes-and-what/mockups.html` frame 7, its `report.md` and log.
- `src/braids/plan.ts` (`state`, rows and their states: `planned`, `running`, `waiting on user`, `ready to merge`, `done`, `stopped`, `dropped`), `.agents/skills/braid-pm/references/plan-format.md` (the format as the PM writes it), `src/braids/holds.ts` (0086/C's hold reader, `planHeldOf`), `src/board/programme.ts` (`section`: needs, working, or off the panel when done or stopped; `over`; the row and done counts), `src/board/plans.ts` (the `pm/<slug>` branches).
- `src/braids/requests.ts` and `src/commands/requests.ts` (the request record on `braid-requests`, `braid ask pm/<slug>`, `braid answer`), the board's answer action in `src/commands/board.ts`.
- `web/src/App.tsx`: `ProgrammesPanel`, `SectionHead`, `ProgrammeCard`, the phone strip.

## Change

- A programme is finished when the user closes it, recorded with who and when as the parent brief's "Closing a programme" line says (a request on `braid-requests`, no new store); the plan file's own `state: done` still reads as finished for older plans.
- `braid programme close <slug>` records the close (the user's, through the board's Close action or an answered close question; `--by` names who). When every counted row is done, the programme card shows "Finished? Close it" with a Close button.
- `section` gains `held` (every open braid held or paused, or the programme held through 0086/C's reader) and `finished`; the panel shows Needs you, Working, Held/Paused (collapsed by default) and Finished (collapsed by default), as the mockups show; a finished programme stops stalls, nudges and forwards as `done` does today.
- Row states derived: a row that names a braid takes its state from that braid's lane (Done: done; Held: held, shown as such; Needs You or To Review: waiting on user; Working: running; To Do or Outline: planned); a row with no braid reads planned. Only `dropped` and `stopped` are kept by hand; a hand-kept state that disagrees is ignored, and `braid check --plan` notes it. The programme's done and running counts come from the same derivation.
- Shared: `src/braids/plan.ts` (the plan reader), used by `braid check --plan`, the board's programme card and panel, and the PM's plan file; `src/board/programme.ts`, used by the board's stall, nudge and forward logic. In report.md's Impact, say what changes for each, and that an older plan still reads.

## Already decided

- From the 0086/C review (#415): a programme held only by records stops reading held once its last open row is done or dropped, and `braid pause --programme` can't hold a programme with no open braid. Settled in the replan (2026-12-06), with no new record kind: a programme with no open braid is held by the plan's `hold:` alone (the PM writes it; 0086/H says so), and the board reads it as held through 0086/C's reader; every other programme hold is the per-braid record.
- The PM asks once when every row is done (0086/H's skill change); this strand gives the board and the CLI their side.
- Holds come from 0086/C's reader, never from the plan file directly.

## Out of scope

- Settling (archiving) the PM's thread after the close.
- Hold and Go on the programme card (0086/E).

## Plan

- `src/braids/close.ts`: the close is a request on `pm/<slug>` (key `programme-close`, answered Close); `braid programme close`, the board's `close` action and an answered PM question all write the same record.
- `src/braids/plan.ts`: `shownState` (a row's state from its braid's lane) and `planNotes` for `braid check --plan`.
- `src/board/programme.ts`: sections held and finished, `closable` and `closed`, derived row states and counts; `livePm` for the places that meant "not done or stopped".
- Web: Held / paused and Finished groups (collapsed by default), "Finished? Close it" with Close.
- Tests, demo board data, docs.

## Completion

- [x] The user closes a finished programme from its card or by answering, through `braid programme close`, and the record says who and when
  Proof: tests: the card's Close and an answered close question each write one close request with who and when; a programme with every row done offers Close but stays Working until closed; an old plan with `state: done` reads finished.
- [x] The programmes panel shows Held/Paused and Finished groups, collapsed by default, as the approved mockups show
  Proof: tests of `section` for held (records, and a plan `hold:` with no open braid), paused and finished; a screenshot of the demo board (`braid board --demo`) next to frame 7 in the item's `run/` folder.
- [x] A row that names a braid takes its state from the braid's lane; only dropped and stopped are hand-kept
  Proof: a table test with one row per lane and one per hand-kept state; `braid check --plan` on a plan whose hand-kept state disagrees prints the note and still passes.
- [x] Docs from BRAID.md `docs` that this change makes untrue are updated, or report.md says none are affected
  Proof: report.md lists each doc checked as updated or unchanged.
- [x] The worker gate from BRAID.md passes
  Proof: the gate's output in report.md's Verified section, with the test counts.
- [x] report.md written: what changed, why, validation, anything open, with the Impact, Verified and Assumed or not checked sections
  Proof: report.md in the PR.
