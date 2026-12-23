---
id: '0135/G'
title: "Early PR review fixes: true pace texts, a guarded board read, the seed"
status: Planned
labels: ["kind:task", "tier:S"]
dependencies: []
order: 25
---

## Goal

The early PR of 0135 (#690: the pace in shadow and on the board) says and does only what is true for a user who installs it today. Four small faults from its review are fixed: https://github.com/exones/braid/pull/690#issuecomment-7976511630, suggestions 1 to 4.

Expected size: about 90 lines in 8 files.

## Start here

- The review comment above, suggestions 1 to 4, with file and line for each.
- `src/board/pace-view.ts` and `web/src/Limits.tsx`: the mode line. `src/board/limits.ts`: `readLimitsView`. `src/pace/tick.ts`: `paceTick`. `src/braids/machine-limits.ts`: `ensureMachineLimits`.

## Change

- Shadow text: the panel's shadow line reads "braid shows what it would do. No launch waits." The words "`braid pace on` makes it real" go, because `on` behaves as shadow until 0135/C. `docs/cli.md`, "Pace", says in one sentence that for now `on` behaves as `shadow` and no launch waits. Update the tests and the one screenshot that shows the line (`docs/design/board-screenshots/193-pace-shadow-panel.png`).
- `readLimitsView`: a failure while computing the pace gives no pace (`pace: null`) and one warning, and never fails the board's refresh.
- `paceTick`: only a board that holds a provider's acting lease writes the seed, and never from an empty project list. Until then readers go on computing the seed, as today.
- `docs/decisions.md`, D0135.1: the reason says what is true. Seeding keeps the lowest "% left" a project set; a project that had another value or none moves to it on the day of the upgrade, and `braid limits` names the project the seed came from.
- Shared: `readLimitsView` (every project's board and the combined board).

## Already decided

- The seeding rule stays: the lowest "% left" among the projects that set the key (the user, 2026-12-22). Only who writes it, and when, is fixed.
- The two test files without the git pin are already fixed on the braid branch (f60ed7e4).
- 0135/C (The gate) puts "`braid pace on` makes it real" back when it is true.

## Out of scope

- Suggestion 5 of the review (a worktree path in two old hand-offs), and any other change to the page or the pace.

## Completion

- [x] No text on the board or in the docs says that `braid pace on` makes launches wait
  Proof: the view test of the shadow line; a search of `docs/`, `src/` and `web/` for "makes it real", listed in report.md; the new screenshot.
- [x] An unreadable `BRAID.md` of another listed project leaves this project's board refresh working, without a pace
  Proof: a test with a directory in place of that `BRAID.md`, failing before the change.
- [x] A board without a lease, or with no projects, never writes `limits.json`; the acting board still seeds it once
  Proof: tests of `paceTick` for each case on a temporary home, the first two failing before the change.
- [x] D0135.1 states the upgrade's effect correctly, and the docs from BRAID.md `docs` that this change makes untrue are updated
  Proof: report.md lists each doc checked as updated or unchanged.
- [x] The worker gate from BRAID.md passes
  Proof: the gate's output in report.md's Verified section, with the test counts.
- [x] report.md written: what changed, why, validation, anything open, with the Impact, Verified and Assumed or not checked sections
  Proof: report.md in the PR.

## Plan

1. Shadow text: `modeWords` returns the shortened line; `Limits.tsx` renders `modeWords` for every mode. `docs/cli.md` "Pace" gets the `on` sentence; the screenshot is retaken from the demo.
2. `readLimitsView`: guard the pace computation, and the machine-seed read before it (with no `limits.json` it reads every listed project's `BRAID.md` too).
3. `paceTick`: write the seed only with at least one project and an acting lease on one of their providers; else only read.
4. Correct D0135.1; tests for each; the gate.
