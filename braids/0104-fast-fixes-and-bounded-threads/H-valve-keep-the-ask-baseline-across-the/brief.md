---
id: '0104/H'
title: "Valve: keep the ask baseline across the notice gate"
status: To Do
labels: ["kind:task", "tier:S"]
dependencies: []
order: 80
---

## Goal

The size valve restarts a thread whose hand-off was written right after the board's ask also on the real board, where the ask goes through the notice gate. Today (the PM's live re-check of #480 at b89ca5f0) the gate first answers `queued` and the valve records nothing; the gate delivers at the end of that refresh; on a later refresh the gate answers "sent" from memory without sending, and only then the valve reads the baseline hand-off and `asked`, after the thread already wrote its hand-off. The card says "hand-off missing" and nothing restarts. 0104/G's test passed because its runner has no gate.

Expected size: about 60 lines in 2 to 3 files.

## Start here

- `src/board/valve.ts`: the `step.do === "ask"` branch (0104/G moved the baseline read and the `asked` time before the send; the `queued` answer `continue`s without keeping them).
- `src/board/notices.ts`: the notice gate (the 2-minute notice window, 0108): `queued`, delivery at the end of a refresh, "sent" from memory.
- `src/commands/board.ts`: how the board wires the gate and the valve.
- `test/board-valve.test.ts`: 0104/G's `duringSend` test, which runs without the gate.

## Change

- `src/board/valve.ts` (and the record or an in-memory map, whichever fits): take the baseline hand-off and the ask time when the ask is first queued or first attempted, and keep them across refreshes until the record is written; the record's `handoff` and `asked` are those first values.
- `test/board-valve.test.ts`: a test through the real notice gate: first refresh `queued`, delivery at the refresh end, a hand-off written between the delivery and the next refresh, next refresh "sent" from memory; the valve must record the earlier baseline and restart, not mark missing.

## Already decided

- A fix strand for the final PR (the skill's "Fixes"); the second and last fix round on the valve before a quality stop. The PM re-checks live.
- Shared: none outside the board.

## Out of scope

- The re-ask guard (leftover 2026-12-04-319k), `braid times` (2026-12-04-p1z6), anything else in the valve.

## Plan

Confirmed in the code: `valve` re-reads the baseline and `asked` on every ask attempt, including the one the gate answers `queued`. Keep the first reading per thread in an in-memory map (10 min, the gate's memory) until the record is written or the ask is no longer wanted; test through the real `noticeGate`.

## Completion

- [x] The baseline hand-off and the ask time are taken at the first queued or attempted ask and kept until the record is written, so a hand-off written after the delivery is newer and the thread restarts
  Proof: the new test runs through the real notice gate (`src/board/notices.ts`, not a fake that sends at once); it fails on b89ca5f0 (output in the log or report) and passes after; the existing board-valve and notices tests pass.
- [x] The worker gate from BRAID.md passes
  Proof: the gate's output in report.md's Verified section, with the test counts.
- [x] report.md written: what changed, why, validation, anything open, with the Impact, Verified and Assumed or not checked sections
  Proof: report.md in the PR.
