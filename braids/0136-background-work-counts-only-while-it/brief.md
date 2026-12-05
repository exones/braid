---
id: '0136'
title: "Background work counts only while it lives"
status: To Do
labels: ["kind:story", "tier:S", "sprinter"]
dependencies: []
delivery: epic
---

## Goal

The board's "what runs" rule stops trusting T3's pending background tasks blindly. A thread whose only sign of work is a pending background task counts as working only while that task shows life. A dead helper or a pointless PR watch can no longer hold off the stall, the nudge and the alarm for hours.

## Cause

Seen 2026-12-05 in another project (leftovers 2026-12-05-3al5 and 2026-12-05-69zu):

- A worker ran its gate as a `delegate_task` on a linked environment. The helper ended its turn at 10:03, relying on a background waiter that died. T3 never woke the worker and kept the remote delegate in the worker's `pendingBackgroundTasks` for about 6 hours (reported to T3).
- The coordinator's `pendingBackgroundTasks` held that worker (`kind: subagent`, with `childThreadId`) and a T3 PR watch on its green final PR (`kind: monitor`, "Watching pull request #1851"), which could fire only on a new head that would never come.
- `working()` in `src/board/t3.ts` counts any non-empty `pendingBackgroundTasks` as running. So the worker and the coordinator counted as working, the stall clock never started, no nudge was sent and nothing reached the user for about 6 hours.

## Start here

- `src/board/t3.ts`: `working()` and `statusOf()` (around line 285), and where thread lists and `thread show` results are read.
- `src/board/t3-mcp.ts` (around lines 290 to 330): the signed-in read that calls `working()`.
- `src/board/steerer.ts:217` and `src/board/model.ts:612`: other callers.
- `docs/board.md`, "What runs" (the 0075/G paragraph): the documented rule to update.
- The existing tests of `working`, the stall and nudges (`rg -l "pendingBackgroundTasks" test`).

## Change

1. **A subagent task with a `childThreadId`** counts only while that child thread is itself working, by the same rule (recursion bounded at, say, depth 3). The child's state comes from the threads already read, or from one `thread show` when not in the list. A child T3 can't show counts by rule 3.
2. **A `monitor` task that watches a PR** ("Watching pull request #<n>") counts only while that PR has checks pending, as the board already reads for the braid's PRs. A watched PR the board doesn't read counts by rule 3.
3. **Any other pending task** (a background command, a remote delegate without a `childThreadId`, an unreadable child) counts for a bounded time: while the thread's `updatedAt` is within 60 minutes (one named constant). After that the task alone no longer makes the thread working, so the usual stall clock, nudge and alarm run.
4. `status` `running`/`waiting` and `blockedOnThreadWait` keep counting as today.
5. Where the board shows a stall whose thread still lists background tasks, the line names the stale task, for example "background task 'gate 2 on solandsh' shows no activity since 10:03", if this fits the existing stall line with little code. Otherwise leave it for later and say so in report.md.
6. Update `docs/board.md` "What runs" to the new rule, and add a decision `D0136.1` in `docs/decisions.md` with its line in `docs/decisions-history.md`. Decider: the user, 2026-12-05. Reason: the cause above.

## Already decided

- The fix is on the board's side only. The braid skill's rule about when a coordinator watches a PR (leftover 69zu, second half) is a skill change, which needs the user's ask, and is not in this PR.
- One PR into `main`; the user merges it. Nothing personal in any commit: no user, machine or private project names, no local paths. The example task description in tests and docs is generic.
- Run the tests the change reaches and the docs gate, never the full suite locally; CI runs it.

## Out of scope

- Reading threads on other environments (linked machines): the bound in rule 3 covers them.
- Changes to the nudge text beyond item 5, and to `AGENTS.md`, `CLAUDE.md`, `BRAID.md` or the skills.

## Completion

- [x] A thread whose only pending task is a subagent whose child is idle or completed does not count as working; one whose child runs does
  Proof: unit tests on `working()` (or its new helper) for both cases, failing on the old rule.
- [x] A PR watch counts only while the PR's checks are pending
  Proof: unit tests with checks pending vs all finished, failing on the old rule.
- [x] Other pending tasks stop counting after the bound
  Proof: unit tests at 59 and 61 minutes of `updatedAt`; a board-level test where a coordinator with only a stale pending task is nudged and then reads stalled.
- [x] Docs and decision updated
  Proof: the "What runs" paragraph and `D0136.1` quoted or named in report.md.
- [x] The chosen tests and the docs gate pass; `braid check` prints `braids OK`
  Proof: the commands and their summary lines in report.md.

## Autonomy

PM-run (thread 9b3a8157-f696-45de-ac39-f35a4a90cf9b): a sprinter (fast lane), launched during the programme hold as the user's exception. Security, data and outward: always ask. Merging into main stays the user's.

## Plan

Change `working()` (or split it into a helper that takes the threads read and the PR checks), thread the needed inputs through its callers, add the tests, update docs/board.md and the decision, then run the tests the change reaches, the docs gate and braid check.
