---
id: '0086/M'
title: "Programme panel: a released plan hold leaves Held"
status: To Do
labels: ["kind:task", "tier:S"]
dependencies: []
order: 100
---

## Goal

Fix the blocking finding of braid 0086's final review (PR #515, https://github.com/exones/braid/pull/515#issuecomment-7457953560): after Go, a programme held only by its plan file (`hold:` or `state: held`, the 0086/H path for a programme with no open braid) stays in the programmes panel's Held/Paused group with no Go button. `toProgrammes` in `src/board/programme.ts` (about lines 245-246) reads `plan.hold` and `plan.state === "held"` directly, while the CLI (`src/commands/pauses.ts`), the wake (`src/board/wake.ts`) and holding (`src/board/holding.ts`) read the plan's hold through `planHoldReads` with `releasedIn(root)`, which says the hold is gone after Go.

Expected size: about 20 lines of product code and one test.

## Start here

- `src/braids/holds.ts`: `planHoldReads`, `releasedIn`, `markReleased`, `planSaysHeld`.
- `src/board/programme.ts` `toProgrammes`: `hold`, `held`, and how `Programme.held` (the Go button) is set.
- `src/board/holding.ts` around line 267 and `src/board/wake.ts` around line 125: the pattern to follow (a plan hold counts only when no record is tagged with the programme and `planHoldReads` is true).
- Existing tests of the programmes panel and of 0086/C's plan hold (`rg -l "planHoldReads|toProgrammes" test`).

## Change

- In `toProgrammes`, decide the plan's own hold through `planHoldReads(slug, plan, released)` (the same released reader the rest uses, passed in through the board's signals as the other readers get it), so a plan hold released by Go no longer shows held, and one still held shows with its Go button.
- Shared: `toProgrammes` (the board's programmes panel and the programme cards).
- A test: a programme held only by its plan, then Go (`markReleased`), then `toProgrammes` shows it out of Held/Paused; and before Go it shows held with a Go-able hold.

## Already decided

- No change to how holds are recorded or released; only the panel reads them through the one function.

## Out of scope

- Leftover 2026-12-06-drbj (threshold wording), anything else in the final review's suggestions.

## Completion

- [x] After Go, a programme held only by its plan file leaves the Held/Paused group; while held, it shows its Go
  Proof: the new test fails on the PR #515 head (98cee7c4) and passes on the fix; its name and both results in report.md's Verified section.
- [x] Docs from BRAID.md `docs` that this change makes untrue are updated, or report.md says none are affected
  Proof: report.md says which doc, or none.
- [x] The worker gate from BRAID.md passes
  Proof: the gate's output in report.md's Verified section, with the test counts.
- [x] report.md written: what changed, why, validation, anything open, with the Impact, Verified and Assumed or not checked sections
  Proof: report.md in the PR.
