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

- [x] Briefs with any of the eight words read, and writers write only the new five
  Proof: tests on fixture briefs in each old word; `braid new`, `strand new` and `edit --status` output checked; `braid check` on this repository's `braids/` passes.
- [x] `braid backlog` and `braid drop` record their event on `braid-requests`, the item reads Backlog or Dropped at once, and each refuses a move its state doesn't allow
  Proof: tests on a temporary repository with a record branch: `braid status` / `statusOf` after each, and each refusal's text.
- [x] `braid drop --undo` returns a dropped item to Backlog; `braid list --dropped` lists dropped items with their why, and `braid list` leaves them out
  Proof: tests on a temporary repository: the list output before and after the undo.
- [x] `braid check` names a brief whose stored status is behind its record
  Proof: a test with a dropped event and a stored `Planned`.
- [x] Docs from BRAID.md `docs` that this change makes untrue are updated, or report.md says none are affected
  Proof: report.md lists each doc checked as updated or unchanged.
- [ ] The worker gate from BRAID.md passes
  Proof: the gate's output in report.md's Verified section, with the test counts.
- [x] report.md written: what changed, why, validation, anything open, with the Impact, Verified and Assumed or not checked sections
  Proof: report.md in the PR.

## Plan

1. `Status` becomes `Backlog | Planned | Working | Done | Dropped`. `parseBrief` reads the three old words through one mapping (`statusWord`), so every reader downstream sees only the new five; writers (`braid new`, `strand new`, `edit --status`, `import-backlog`, the board's stand-ins) write only them. `edit --status` accepts an old word and writes its new one. The compiler finds every comparison with an old word; lanes (a separate type) stay as they are until 0162/D.
2. `lifecycle.ts`: new events `backlog`, `planned` and `dropped` (with `why`). `statusOf` takes the last of the move events and `started`: `dropped` reads Dropped (before a merged PR), `backlog` Backlog, `started` Working; `planned` only lifts a stored Backlog (it never takes a started item back). `statusOf` also maps an old word passed in directly (older callers and records).
3. `braid edit --status` keeps the record in step: when the record's move event reads otherwise, it records the event for the new status (`Backlog`, `Planned`), refuses `Dropped` (use `braid drop --why`) and refuses Working/Done over a Backlog or Dropped record, naming the command that moves it.
4. New `src/commands/moves.ts`: `braid backlog <id>` (Planned only), `braid drop <id> --why "<reason>"` (any but Done and Dropped; the why refused when it holds a local path or host, by the same `scrub` the cleanup requests use), `braid drop <id> --undo` (Dropped only, records `backlog`). Items are found on any branch (`loadKnownBraids`) and their status read with the record and PRs (`live`). Each prints the new state and a reminder that the brief catches up at its branch's next commit.
5. `braid list` leaves Dropped items out; `braid list --dropped` lists them with their why (from the last `dropped` event); `--open` also leaves them out.
6. `braid check` warns (doesn't fail) on a brief whose stored status is behind its record's move event.
7. Board: Dropped reads as Done (the Done lane, decision 19; the filter is 0162/E), with a Dropped badge. Plan rows keep reading a dropped braid from its lane (`done`); their words are 0162/D.
8. Docs: cli.md (new commands, words), braids-format.md (statuses, events), README/getting-started/board where they name stored statuses; decisions.md entry for the record-vs-edit rule.
9. Tests: parser on each old word, writers, statusOf with each event, each command and refusal on a temporary repository with a record branch, list --dropped, check's warning.
