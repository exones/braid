---
id: '0187/K'
title: "The installer stops only the board's own processes"
status: Planned
labels: ["kind:task", "tier:S"]
dependencies: []
order: 100
---

## Goal

`scripts/Install-Skills.ps1` never stops a process that isn't the installed board's own. Found by the PM's second live check of the final PR (#678) on 2026-12-23, and noted before as leftover 2026-12-22-dt71: `Stop-LeftBoard` (added in 0187/E) finds the board's children by parent process id only and runs `Stop-Process -Force` on them. Windows reuses ids, so an older orphan whose dead parent once had the board's id counts as a child, and its own children with it. On a made-up process table it picked an unrelated older T3 server and the agent under it.

One PR into the braid branch `braid/0187-sweep-2-the-small-unowned-fixes`. #678 waits for it.

## Start here

- `scripts/Install-Skills.ps1`: `Get-ProcessTable`, `Get-BraidProcess`, `Stop-LeftBoard`; the seams `$ProcessListCommand` and `$ProcessStopCommand`.
- `test/pester/Install-Skills.Tests.ps1`: "stops the installed package's left board and its children …" and the test after it.
- `src/commands/board.ts`: which `braid board …` command lines serve a board, and which only print or do something and end.

## Change

- The process table carries each process's creation time, on Windows and elsewhere. A process counts as a child only if its creation time is known and not earlier than its parent's known one, at every level of the tree.
- Right before each stop, read the process again: stop it only if the id still belongs to the same process (same creation time). A board whose own creation time can't be read isn't stopped, and the output says so.
- The output says what happened: which processes were stopped, and which couldn't be, or were gone or no longer the same.
- Only a serving board counts as a board. A short `braid board --url` (with or without `--port`), `--help` and any other form that doesn't serve is another braid command: waited for, not stopped.
- The docs that describe the installer's stop, where this makes them untrue (`docs/board.md`, `docs/development.md`, `docs/getting-started.md`).

## Already decided

- When in doubt, don't stop: a process left running at worst makes `npm install -g` fail, which the script already reports with the processes in the way.
- See the parent brief (0187). Skills, AGENTS.md, CLAUDE.md and BRAID.md are not changed.

## Out of scope

- A board started by hand isn't started again after the install (a leftover).

## Completion

- [x] Only the board's own tree is stopped
  Proof: Pester tests on a made-up process table with the stop replaced by a logger: a reused id at the first level, at a deeper level, a creation time that can't be read, and a board's own tree still found whole. The reused-id tests fail on today's code.
- [x] A process that is no longer the same one right before the stop isn't stopped, and a failed stop isn't reported as stopped
  Proof: a Pester test for each, with the seams.
- [x] `braid board --url` isn't stopped as a board
  Proof: a Pester test; it fails on today's code.
- [x] The docs from BRAID.md `docs` that this makes untrue are updated
  Proof: the diff, or the report says they stay true.
- [x] The worker gate from BRAID.md passes
  Proof: the docs gate and the installer's Pester suite locally, through `braid gate`; CI runs the full suite, Pester on both systems included.
- [x] report.md written: what changed, why, validation, anything open, with the Impact, Verified and Assumed or not checked sections
  Proof: report.md in the PR.

## Plan

- `Get-ProcessTable` returns `Created` (UTC ticks, unknown = null) from `CreationDate` or `StartTime`, and can read one id again.
- `Stop-LeftBoard` walks the tree only over children created no earlier than their parent, re-reads each process before its stop and reports what it stopped and what it didn't.
- A serving board is `board` followed only by the serving run's options.
- Pester tests with made-up tables and the stubbed stop; `docs/board.md`.
