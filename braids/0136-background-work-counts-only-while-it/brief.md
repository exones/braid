---
id: '0136'
title: "Background work counts only while it lives"
status: To Do
labels: ["kind:story", "tier:S", "sprinter"]
dependencies: []
delivery: epic
---

## Goal

The board's "what runs" rule stops trusting T3's pending background tasks blindly. A thread whose only sign of work is a subagent task or a PR watch counts as working only while that child works or that PR's checks are pending. A finished child or a PR watch whose checks finished can no longer hold off the stall, the nudge and the alarm for hours. Other pending tasks count as before.

## Cause

Seen 2026-12-05 in another project (corrected by the user the same day):

- The coordinator's `pendingBackgroundTasks` held a T3 PR watch (`kind: monitor`, "Watching pull request #<n>") on a PR whose checks had all finished hours earlier. It could fire only on a new head that would never come. The worker it had launched had finished and settled; an earlier note that a remote delegate stayed pending for about 6 hours was an inference, not observed.
- `working()` in `src/board/t3.ts` counts any non-empty `pendingBackgroundTasks` as running. So the coordinator counted as working, the stall clock never started, no nudge was sent and nothing reached the user for hours.

## Start here

- `src/board/t3.ts`: `working()` and `statusOf()` (around line 285), and where thread lists and `thread show` results are read.
- `src/board/t3-mcp.ts` (around lines 290 to 330): the signed-in read that calls `working()`.
- `src/board/steerer.ts:217` and `src/board/model.ts:612`: other callers.
- `docs/board.md`, "What runs" (the 0075/G paragraph): the documented rule to update.
- The existing tests of `working`, the stall and nudges (`rg -l "pendingBackgroundTasks" test`).

## Change

1. **A subagent task with a `childThreadId`** (a worker, reviewer or researcher the thread launched) counts only while that child thread is itself working, by the same rule (recursion bounded at depth 3). The child's state comes from the threads already read. A child the board can't read counts as today (working).
2. **A `monitor` task that watches a PR** ("Watching pull request #<n>") counts only while that PR has checks pending, as the board already reads for the braid's PRs. A watched PR the board doesn't read counts as today (working).
3. Any other pending task (a background command, a task without a `childThreadId`) counts as today: working. (The user dropped the earlier 60-minute bound on 2026-12-05.)
4. `status` `running`/`waiting` and `blockedOnThreadWait` keep counting as today.
5. Update `docs/board.md` "What runs" to the new rule, and add a decision `D0136.1` in `docs/decisions.md` with its line in `docs/decisions-history.md`. Decider: the user, 2026-12-05. Reason: the cause above.

## Already decided

- The fix is on the board's side only. The braid skill's rule about when a coordinator watches a PR (leftover 69zu, second half) is a skill change, which needs the user's ask, and is not in this PR.
- One PR into `main`; the user merges it. Nothing personal in any commit: no user, machine or private project names, no local paths. The example task description in tests and docs is generic.
- Run the tests the change reaches and the docs gate, never the full suite locally; CI runs it.

## Out of scope

- Reading threads on other environments (linked machines).
- A time bound for other pending tasks, and naming a stale task in the stall line: both were dropped by the user on 2026-12-05.
- Changes to the nudge text, and to `AGENTS.md`, `CLAUDE.md`, `BRAID.md` or the skills.

## Completion

- [x] A thread whose only pending task is a subagent whose child is idle or completed does not count as working; one whose child runs does
  Proof: unit tests on `working()` (or its new helper) for both cases, failing on the old rule.
- [x] A PR watch counts only while the PR's checks are pending
  Proof: unit tests with checks pending vs all finished, failing on the old rule.
- [x] Other pending tasks, and a child or PR the board can't read, keep counting as before
  Proof: unit tests; a board-level test where a coordinator's only pending task is a PR watch on a PR whose checks finished is nudged and then reads stalled.
- [x] Docs and decision updated
  Proof: the "What runs" paragraph and `D0136.1` quoted or named in report.md.
- [x] The chosen tests and the docs gate pass; `braid check` prints `braids OK`
  Proof: the commands and their summary lines in report.md.

## Autonomy

PM-run (thread 9b3a8157-f696-45de-ac39-f35a4a90cf9b): a sprinter (fast lane), launched during the programme hold as the user's exception. Security, data and outward: always ask. Merging into main stays the user's.

## Plan

Change `working()` (or split it into a helper that takes the threads read and the PR checks), thread the needed inputs through its callers, add the tests, update docs/board.md and the decision, then run the tests the change reaches, the docs gate and braid check.
