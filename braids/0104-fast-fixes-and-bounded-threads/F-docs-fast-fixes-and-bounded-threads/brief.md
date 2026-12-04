---
id: '0104/F'
title: "Docs: Fast fixes and bounded threads"
status: To Do
labels: ["kind:task", "tier:L"]
dependencies: ['0104/A', '0104/B', '0104/C', '0104/D', '0104/E']
order: 60
---

## Goal

The project's docs describe braid as it is after this braid: the fast lane, `braid pr wait`, the size valve and the item times, as a whole, not strand by strand.

Expected size: about 100 lines in 6 files.

## Start here

- The braid's log and the reports of 0104/A to E, from the first strand.
- The docs listed under `docs` in `BRAID.md`: README.md, docs/getting-started.md, docs/cli.md, docs/board.md, docs/autonomy.md, the CLI's help text, docs/development.md, docs/decisions.md, docs/braids-format.md, docs/roadmap.md, docs/npm-distribution.md.

## Change

- Read everything the braid changed, from its first strand, and bring those docs up to date as a whole: overview and README (what the fast lane is, in a line or two), getting started, the roadmap's status, the decisions record (one entry each where missing: the blocking wait, the fast lane, the size valve), the CLI help.
- List in `report.md` each doc checked as updated or unchanged.
- Drop the context reset at every strand border (and the wave border) from the hand-off: `.agents/skills/braid/references/handoff.md` (its intro line and the first row of its table) and `.agents/skills/braid/SKILL.md` ("After the merge" step 7, and any other line that names the strand border as a trigger, for example in `braid-pm`). Resets come from the size valve (its size or cache trigger), the time rule (the coordinator's daily reset, the PM's `pm.context-reset`) and a known long wait. Bring the docs that describe the strand-border reset in line (`docs/decisions.md`: a new entry that changes D0106.1 and D0116.1, with the old wording moved to `docs/decisions-history.md` as that file does; `docs/getting-started.md`'s `pm` line, "every strand or wave border").
- Draft for the final report the proposed lines for `BRAID.md` (`limits.thread-items`, possibly `models.fix`) and `AGENTS.md`, if any; don't edit those files.

## Already decided

- No edits to `BRAID.md`, `AGENTS.md` or `CLAUDE.md`; proposals only. The skills change only for the strand-border reset below.
- The context reset at every strand border goes: decided by the user ("per-strand resets replaced by the size valve", quoted in the braid's background), relayed by the PM on 2026-12-04. That is why this strand edits the skills and is tier L.

## Out of scope

- New behaviour; anything found missing becomes a leftover.

## Completion

- [ ] Docs from BRAID.md `docs` that this braid makes untrue are updated, or report.md says none are affected
  Proof: report.md lists each doc in `docs` checked as updated or unchanged.
- [ ] The hand-off reference no longer resets at every strand border: resets come from the size valve (size or cache trigger), the time rule and a known long wait; the braid skill, the braid-pm skill and the docs say the same
  Proof: `rg -n -i "strand border|wave border|another strand is left" .agents/skills docs` finds no live rule that resets at a strand or wave border (only decisions-history and the dated record); the handoff table's rows are the size valve, the time rules and the long wait; output in report.md's Verified section.
- [ ] The proposed `BRAID.md` and `AGENTS.md` lines are written for the final report
  Proof: a `Proposed:` section in report.md with the exact lines.
- [ ] The gate command from BRAID.md passes
  Proof: the gate's output in report.md's Verified section, with the test counts.
- [ ] report.md written: what changed, why, validation, anything open, with the Verified and Assumed or not checked sections
  Proof: report.md in the PR.
