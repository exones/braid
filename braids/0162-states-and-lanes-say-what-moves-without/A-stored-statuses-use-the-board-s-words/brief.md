---
id: '0162/A'
title: "Stored statuses use the board's words; backlog and drop"
status: To Do
labels: ["kind:task", "tier:L"]
dependencies: []
order: 10
---

## Goal

Stored statuses use the board's words (braid 0162, "Already decided" 8 and 15): `Backlog`, `Planned`, `Working`, `Done`, `Dropped`, with `Outline`, `To Do` and `In Progress` still read; and the two moves that change a stored state from anywhere, `braid backlog <n>` (Planned → Backlog) `braid drop <n> --why` (any → Dropped) and `braid drop <n> --undo` (Dropped → Backlog), recorded at once on `braid-requests`; `braid list --dropped` lists the dropped items with their why.

Expected size: about 600 lines in 15 files, much of it tests and the places that compare status strings.

## Start here

- `braids/0162-…/brief.md`: the user's decisions and the plan's proposals as approved.
- `src/braids/brief.ts`: `STATUSES`, the parser and its error text.
- `src/braids/lifecycle.ts`: the per-item events on `braid-requests` (`started`, `accepted`) and `statusOf`, where a recorded event already wins over a stored status.
- `rg -n '"To Do"|"Outline"|"In Progress"' src`: every reader of a stored status (the board, `braid next`, `start`, `launch`, `check`, `import-backlog`, `list`, `status`).

## Change

- `src/braids/brief.ts`: `STATUSES` in the new words; a reader that maps the old ones (Outline → Backlog, To Do → Planned, In Progress → Working); writers (`braid new`, `strand new`, `edit --status`, `import-backlog`) write the new words; `braid new` writes `Planned` by default.
- `src/braids/lifecycle.ts`: events `backlog`, `planned` (undoing a backlog) and `dropped` (with the why), which win over an older stored status; `braid check` names a brief whose stored status is behind its record.
- New commands `braid backlog <n>`, `braid drop <n> --why "<reason>"` and `braid drop <n> --undo`, and `braid list --dropped`, refusing what the state doesn't allow (a backlog on a Working braid) with a reason. The why is public (the record branch): the command refuses a local path in it, as requests do.
- Shared: `Status` and `statusOf`, read across `src/board/`, `src/commands/` and the plan rows; the record format on `braid-requests`.

## Already decided

- The stored words and the old-word mapping are the user's (answer fancy-otter-4xu5, 2). Records win over an older stored status, the brief catches up at its branch's next commit (proposal 15).
- Existing briefs in this repository are not rewritten in this strand; they read through the mapping. The docs strand may write them down.

## Out of scope

- The queue (0162/B), holds (0162/C), the board's lanes (0162/D).

## Completion

- [ ] Briefs with any of the eight words read, and writers write only the new five
  Proof: tests on fixture briefs in each old word; `braid new`, `strand new` and `edit --status` output checked; `braid check` on this repository's `braids/` passes.
- [ ] `braid backlog` and `braid drop` record their event on `braid-requests`, the item reads Backlog or Dropped at once, and each refuses a move its state doesn't allow
  Proof: tests on a temporary repository with a record branch: `braid status` / `statusOf` after each, and each refusal's text.
- [ ] `braid drop --undo` returns a dropped item to Backlog; `braid list --dropped` lists dropped items with their why, and `braid list` leaves them out
  Proof: tests on a temporary repository: the list output before and after the undo.
- [ ] `braid check` names a brief whose stored status is behind its record
  Proof: a test with a dropped event and a stored `Planned`.
- [ ] Docs from BRAID.md `docs` that this change makes untrue are updated, or report.md says none are affected
  Proof: report.md lists each doc checked as updated or unchanged.
- [ ] The worker gate from BRAID.md passes
  Proof: the gate's output in report.md's Verified section, with the test counts.
- [ ] report.md written: what changed, why, validation, anything open, with the Impact, Verified and Assumed or not checked sections
  Proof: report.md in the PR.
