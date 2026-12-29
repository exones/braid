---
id: '0204/E'
title: "Docs: Board clicks are instant and never lost"
status: Planned
labels: ["kind:task", "tier:S"]
dependencies: ['0204/A', '0204/B', '0204/C', '0204/D']
order: 50
---

## Goal

The docs describe the board's clicks and the outgoing list as they now work, as a whole, for someone who reads them for the first time.

Expected size: about 200 lines in 7 files.

## Start here

- Everything the braid changed, from 0204/A on: the reports and the diff against `main`.
- `docs/board.md`: "Answer from the board", "While it sends", "Wakes", "Snooze", "Moving cards", "Hold and Go", "Notifications".

## Change

- Describe the page as it is after `main` was merged in: 0215 (On the phone one tap never sends an answer) replaces the 5 second wait and its Take back by a Send button.
- `docs/board.md`: one section on the outgoing list; the sections above say only what differs and link to it. The new screenshots.
- `docs/braids-format.md`: the files in `.braid/outgoing/`, the `Braid-Click:` line, what an update does.
- `docs/decisions.md`, D0204.3: "unless that hold is a click's that passed it" is too narrow. What a passing Hold holds stays on, also when the PM or a terminal held it anew since, as `docs/board.md` says (from the last review of 0204/C, Moves, Hold and Release go out the same way).
- `docs/decisions.md`: why the click is saved first, why the agent isn't told before the record has it, why one list.
- `README.md`, `docs/getting-started.md`, `docs/roadmap.md`, `docs/cli.md`, the help text: checked, changed where untrue.

## Plan

Read the four strands' reports and the code (`src/board/outgoing.ts`, `launch-clicks.ts`, `web/src/sends.ts`, `Outgoing.tsx`), make "Outgoing clicks" its own section of `docs/board.md` with the other sections saying only what differs, take new screenshots from the demo board, then check every other doc of `BRAID.md`.

## Completion

- [x] Each doc from BRAID.md `docs` is true after this braid
  Proof: report.md lists each one as updated or unchanged; the link check passes.
- [x] The worker gate from BRAID.md passes
  Proof: the type check's output in report.md's Verified section; the tests are proved by CI on the PR's final head.
- [x] report.md written: what changed, why, validation, anything open, with the Impact, Verified and Assumed or not checked sections
  Proof: report.md in the PR.
