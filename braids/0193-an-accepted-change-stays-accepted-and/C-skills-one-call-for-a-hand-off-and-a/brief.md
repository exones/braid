---
id: '0193/C'
title: "Skills: one call for a hand-off and a planning merge"
status: Planned
labels: ["kind:task", "tier:L", "ask:process"]
dependencies: ['0193/A', '0193/B']
order: 30
---

## Goal

The skills tell a coordinator to use the two new calls, in fewer words than today: `braid handoff <n> --file -` for a hand-off, and `braid accept <n> --plan` for the merge of a planning PR.

Expected size: about 40 lines in 6 files.

## Start here

- `.agents/skills/braid/references/handoff.md`: where the hand-off goes, its file name, its opening lines, "commit and push it".
- `.agents/skills/braid/SKILL.md`: "Plan" step 7 and the planning PR options (`gh pr merge <pr> --merge --match-head-commit`), and the lines on the hand-off.
- `.agents/skills/braid/references/resuming.md`, `.agents/skills/braid-pm/SKILL.md`, `.agents/skills/braid-worker/SKILL.md`: search for `handoffs/`, `hand-off` and `checkpoint`.
- The reports of 0193/A and 0193/B: the final names and output of the calls.

## Change

- `handoff.md`: the coordinator's hand-off is one call. Remove what the CLI now does: the file name, the opening lines, the commit and push, the branch. The PM's hand-offs stay as they are.
- `SKILL.md`: the planning PR is merged with `braid accept <number> --plan --head <sha>`.
- The worker skill's checkpoint line changes only if 0193/A's behaviour makes it untrue.
- Shared: these skills are read by every coordinator, PM and worker in every project that uses braid.

## Already decided

- The user asked for this braid and for shorter skills: "don't overblow skills". Text is replaced or removed; nothing is added beside the old text. The record branch isn't named where the text works without it (0191 renames it).
- **The user merges this PR** (AGENTS.md). It goes to them through the PM; the coordinator doesn't merge it under the preset.
- How the fresh session starts (the request, the message to the PM, the queued send, the PM's self-restart) is left alone: 0194/D changes those sentences later.
- After the final merge the PM tells the running coordinators.

Failure modes to check:
- A coordinator that follows the new text on a story with an open PR never commits to its branch.
- A fresh session finds the hand-off from the number alone.
- No other sentence still says that a coordinator's hand-off is committed on a braid branch.

## Out of scope

- Any other rule or wording. `AGENTS.md`, `CLAUDE.md`, `BRAID.md`. The skills' larger rework (0092, 0139).

## Completion

- [ ] Every place that describes a coordinator's hand-off or the planning merge names the new call, and no place describes the old way
  Proof: `rg` for `handoffs/`, `gh pr merge` and `committed and pushed` in `.agents/skills/`, with each remaining hit explained in report.md.
- [ ] The changed skill files together have no more words than before
  Proof: word counts per file before and after.
- [ ] Each command named in the changed text works as written
  Proof: each one run against a scratch repository with the CLI built from the braid branch, its output in the log.
- [ ] Docs from BRAID.md `docs` that this change makes untrue are updated, or report.md says none are affected
  Proof: report.md lists each doc checked as updated or unchanged.
- [ ] The worker gate from BRAID.md passes
  Proof: the gate's output in report.md's Verified section, with the test counts.
- [ ] report.md written: what changed, why, validation, anything open, with the Impact, Verified and Assumed or not checked sections
  Proof: report.md in the PR.
