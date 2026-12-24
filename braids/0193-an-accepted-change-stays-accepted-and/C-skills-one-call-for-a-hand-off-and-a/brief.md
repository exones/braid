---
id: '0193/C'
title: "Skills: one call for a hand-off"
status: Planned
labels: ["kind:task", "tier:L", "ask:process"]
dependencies: ['0193/A']
order: 15
---

## Goal

The skills tell a coordinator to write a hand-off with one call, `braid handoff <n> --file -`, in fewer words than today.

Expected size: about 25 lines in 4 files.

## Start here

- `.agents/skills/braid/references/handoff.md`: where the hand-off goes, its file name, its opening lines, "commit and push it".
- `.agents/skills/braid/SKILL.md`: the lines on the hand-off.
- `.agents/skills/braid/references/resuming.md`, `.agents/skills/braid-pm/SKILL.md`, `.agents/skills/braid-worker/SKILL.md`: search for `handoffs/`, `hand-off` and `checkpoint`.
- The report of 0193/A: the final form and output of the call.

## Change

- `handoff.md`: the coordinator's hand-off is one call. Remove what the CLI now does: the file name, the opening lines, the commit and push, the branch. The PM's hand-offs stay as they are.
- `SKILL.md` and `resuming.md`: only the words the call makes untrue.
- The worker skill's checkpoint line changes only if 0193/A's behaviour makes it untrue.
- Shared: these skills are read by every coordinator, PM and worker in every project that uses braid.

## Already decided

- The user asked for this braid and for shorter skills: "don't overblow skills". Text is replaced or removed; nothing is added beside the old text. The record branch isn't named where the text works without it (0191 renames it).
- Limits on this computer until the user lifts them (the PM, 2026-12-24): no local tests, builds, type checks or gates, stop no process, no script that lists or watches processes, no bursts of commands. CI proves: open a draft PR early and batch fixes, since a CI run takes 35 to 40 minutes.
- **The user merges this text** (AGENTS.md) with the early PR into `main`, which names its skill files. The coordinator merges this strand's PR into the braid branch after its review and green CI on both systems (the PM, 2026-12-24).
- How the fresh session starts (the request, the message to the PM, the queued send, the PM's self-restart) is left alone: 0194/D changes those sentences later.
- After the merge into `main` the PM tells the running coordinators.

Failure modes to check:
- A coordinator that follows the new text on a story with an open PR never commits to its branch.
- A fresh session finds the hand-off from the number alone.
- No other sentence still says that a coordinator's hand-off is committed on a braid branch.

## Out of scope

- The merge of a planning PR (0193/D). Any other rule or wording. `AGENTS.md`, `CLAUDE.md`, `BRAID.md`. The skills' larger rework (0092, 0139).

## Plan

- `handoff.md`: name the call in the table and in one paragraph; keep the PM's file rules in their own paragraph; drop the commit and branch from the report line and the request's context.
- `braid-pm/SKILL.md`: the same report line. `resuming.md`: drop where the file is. `braid-worker/SKILL.md`: the two checkpoint lines 0193/A made untrue. `braid/SKILL.md`: nothing untrue found, so unchanged.
- `docs/decisions.md`, D0120.1: the report line no longer names the branch.
## Completion

- [x] Every place that describes a coordinator's hand-off names the new call, and no place describes the old way
  Proof: `rg` for `handoffs/` and `committed and pushed` in `.agents/skills/`, with each remaining hit explained in report.md.
- [x] The changed skill files together have no more words than before
  Proof: word counts per file before and after.
- [x] Each command named in the changed text works as written
  Proof: each command and option checked against 0193/A's code and its tests that ran on CI, named in report.md.
- [x] Docs from BRAID.md `docs` that this change makes untrue are updated, or report.md says none are affected
  Proof: report.md lists each doc checked as updated or unchanged.
- [ ] The worker gate from BRAID.md passes, on CI
  Proof: both `verify` runs on the PR's code commit, linked in report.md, with their type check and test counts; the gate isn't run on this computer while the limit below holds.
- [x] report.md written: what changed, why, validation, anything open, with the Impact, Verified and Assumed or not checked sections
  Proof: report.md in the PR.
