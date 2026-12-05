---
id: '0137'
title: "Coordinators show their launcher and wait on the right signal"
status: To Do
labels: ["kind:story", "tier:S", "sprinter"]
dependencies: []
related: ['0136']
delivery: epic
---

## Goal

Two small changes to the skill text, in one PR:

1. **Launcher link.** A coordinator thread launched by a PM, or by another coordinator, shows in T3 where it came from ("delegated from 🧭 <repo> pm: <goal>").
2. **Waiting on the right signal.** A coordinator waits for its workers and reviewers by their own reports, never through a PR watch or another indirect signal, so the board's stall check sees an idle coordinator.

## Cause

1. `t3_thread_launch` accepts `delegatedFrom` (the launching thread's `environmentId`, `threadId` and `title`), and T3 then shows the link on the new thread. Seen working 2026-12-05 in another project, for a thread started as a task from a PM. braid's skills launch coordinators without it, so a coordinator thread shows no link to its PM.
2. Seen 2026-12-05 in another project (0046): with the final PR open and green, the coordinator kept a T3 PR watch on it while waiting for a strand's worker. The worker had stopped, so no new head came and the watch waited for a signal that never arrived. The board counted the watch as work and missed the stall for hours. The board side is fixed in 0136 (#492: a watch counts only while that PR's checks are pending). The skill side is this change. The user agreed on 2026-12-05.

## Start here

- `.agents/skills/braid-pm/SKILL.md`, "Running" step 3 (the coordinator launch).
- `.agents/skills/braid/SKILL.md`, "Plan" step 0.1 (a coordinator launching a new coordinator thread), and the "Watch rule" bullet in "Run an item" (around line 103), plus "Say waiting only when something will wake you" in "Talking to the user".
- `docs/decisions.md` (its Numbering paragraph) and `docs/decisions-history.md`.

## Change

1. In both launch places, add that the launch passes `delegatedFrom` with the launching thread's environment id, thread id and title, so T3 shows the link. Keep it to a clause; no new section.
2. In the Watch rule: a coordinator waits for a worker, reviewer or researcher by that subagent's own report (T3 wakes the parent when its run ends), never through a PR watch or another indirect signal. It watches a PR only while that PR's own checks or review are the next event. When a PR is green and the next event is elsewhere (for example a strand still to merge into a braid whose final PR is open), it unwatches the PR and says what it really waits for. Keep the existing rule for when watches start and end; reword it only as far as needed.
3. One decision `D0137.1` in `docs/decisions.md` per its Numbering paragraph, with its dated line in `docs/decisions-history.md`. Decider: the user, 2026-12-05. Reason: the cause above.

## Already decided

- Skill text and the decision only; no code. One PR into `main`, merged by the user (it changes skills). Nothing personal in any commit: no user, machine or private project names, no local paths.
- Run the docs gate and `braid check`; never the full suite locally, CI runs it.

## Out of scope

- Code that launches threads (there is none for coordinators today), and `AGENTS.md`, `CLAUDE.md`, `BRAID.md`.
- Other waits (gates, CI waits) beyond the Watch rule's wording.

## Completion

- [ ] Both launch places pass `delegatedFrom`
  Proof: the changed lines quoted in report.md, with their sections.
- [ ] The Watch rule says to wait on the subagent's report, never on a PR watch as a proxy, and to unwatch a green PR whose next event is elsewhere
  Proof: the changed lines quoted in report.md.
- [ ] Decision recorded
  Proof: `D0137.1` in `docs/decisions.md` and its line in `docs/decisions-history.md`, named in report.md.
- [ ] The docs gate passes and `braid check` prints `braids OK`
  Proof: the commands and their summary lines in report.md.

## Autonomy

PM-run (thread 9b3a8157-f696-45de-ac39-f35a4a90cf9b): a sprinter (fast lane), launched during the programme hold as the user's exception. Security, data and outward: always ask. Merging into main stays the user's.

## Plan

Edit the two launch lines and the Watch rule; add D0137.1 and its history line; run the docs gate and braid check.
