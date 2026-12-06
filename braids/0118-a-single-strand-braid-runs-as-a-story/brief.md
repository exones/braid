---
id: '0118'
title: "A single-strand braid runs as a story"
status: To Do
labels: ["kind:story", "tier:S", "sprinter"]
dependencies: []
delivery: epic
---

## Goal

A plan that comes out with exactly one strand is planned and run as a story: no braid branch, no strand folder, no braid PR, one worker PR into `main`. A braid branch with strands is used only for two or more strands. A story that grows into phases still becomes a braid with strands, as today. The user asked for this on 2026-12-03. Two additions (2026-12-03): where the meaning matters, "story" is made clear as "a braid with no strands (a story)": one set of work, one worker, one PR into `main` (fast lanes are exactly this; no global rename); and strands are sized like the PR a normal developer would open, split only at a real boundary, never per file, layer or step.

Expected size: about 10 to 30 changed lines in 4 to 7 files, skills and docs only.

## Cause

A braid planned with one strand makes two PRs for one set of changes: the worker's strand PR into the braid branch, then the braid branch's PR into `main`, each with its own CI run, merge and wait. In the user's words, "useless ceremony for just one set of changes". A story already delivers the same work in one PR straight into `main`. The planning step says "work for one PR is a story; anything bigger, or with phases, is a goal with strands", but nothing stops a plan from ending up as a goal with a single strand.

## Start here

- `.agents/skills/braid/SKILL.md`: "Plan" step 4 (the shape: story or goal) and step 6 (Goal / Story creation); "Grow and adjust" (**Phases**, **Prerequisite of a lone story**, **New work is a strand by default**).
- `.agents/skills/braid/references/workflow.md`: the first bullet (story vs goal) and the branches table (Story, Planned goal, Grown story).
- `.agents/skills/braid-pm/SKILL.md`: "Slicing a goal into braids" and where it sketches outlines and plan rows.
- `.agents/skills/braid/assets/brief.md` if its Outline part names strands in a way that implies a goal.
- Code that tells a story from a goal: it goes by the number of strands, not a label (`src/commands/done.ts:355`, `src/commands/start.ts:89`, `src/board/model.ts:814`, `src/braids/requests.ts:876`, `src/braids/lifecycle.ts:220`), plus `src/braids/check.ts` for any `kind:` or strand-count rule.
- `docs/decisions.md`: the Numbering paragraph at the top and D0113.1 as a recent example; `docs/decisions-history.md`, the decision log.

## Change

1. **Planning rule.** In the braid skill's "Plan" step 4 and in the workflow's first bullet, one or two lines: a plan with exactly one strand is a story (planned and run as one, step 6's Story path); a braid with strands needs two or more. Change lines; add no section.
2. **Growing stays.** Read "Grow and adjust" and the workflow's Grown story row against the new rule; they should still read correctly (a story that grows gets two or more strands). Fix wording only if it now contradicts the rule.
3. **The PM.** In braid-pm, the same rule where it sketches braids and outlines: a braid whose work is one strand is a story. One line.
4. **Code check.** Confirm whether `braid new`, `braid strand new`, `braid check` (including its rules on `kind:goal` / `kind:story` labels, if any), the board and the PM plan rules assume a goal always has a braid branch or refuse a story that was planned from one strand. Change code only if something would refuse or mis-show it; otherwise report "no code change needed" with the lines that show it.
5. **Docs and decision.** `D0118.1` in `docs/decisions.md` per the Numbering paragraph, with the reason (two PRs, two CI runs and two merges for one set of changes), and its dated line in `docs/decisions-history.md`'s decision log. Update any doc from `BRAID.md` `docs` that the rule makes untrue (search for "strand", "goal", "one PR").
6. **Story wording.** Where the skills and docs say "story" and the meaning matters, say it is a braid with no strands: one set of work, one worker, one PR into `main`. Not a global rename.
7. **Strand size.** In the braid skill's step 4 and plan check, the braid-pm slicing rules and D0118.1: a strand is a coherent change a reviewer takes in one sitting, roughly up to a day; split only where one part must merge first, for a separate area or owner, for risk worth isolating, or at a user decision; never per file, layer or step. The plan check merges strands that always change together or are too small to review alone.

## Already decided

- The rule and its reason are the user's (2026-12-03).
- The skill and decision edits are asked for by the user; the user merges the PR.
- Nearby open PRs: #455 (PM context reset as a BRAID.md setting) and #456 (worker pre-PR self-check) edit skill text close to this. If one merges first, merge `main` and resolve, keeping both.
- Nothing personal in any commit.

## Out of scope

- Converting existing goals or epics that have one strand.
- Any change to how a growing story becomes strands, beyond wording.

## Completion

- [ ] The rule (one strand → a story; strands only for two or more) is in the braid skill's planning step, the workflow reference and the braid-pm skill, worded consistently, and "Grow and adjust" still reads correctly
  Proof: the diff of the three files, and report.md quoting each changed line and the Grow and adjust lines read.
- [ ] No code refuses or mis-shows a one-strand plan run as a story
  Proof: report.md names the code lines that decide story vs goal and the `braid check` label rules, with the conclusion; any code change has a targeted test that fails on the old code.
- [ ] `D0118.1` is in `docs/decisions.md` with its reason, and its line in the decision-history log
  Proof: the diff of both files.
- [ ] Docs from BRAID.md `docs` that this change makes untrue are updated, or report.md says none are affected
  Proof: report.md lists each doc checked as updated or unchanged, and the output of `braid check` and `pwsh -NoProfile -File scripts/Test-PlanDocs.ps1` (the docs check) passing.
- [ ] "A braid with no strands (a story)" is stated where the meaning matters, with no global rename
  Proof: the diff, and report.md quoting each changed line.
- [ ] The strand-size rule (normal developer's PR, real boundaries only, over-splitting merged at plan check) is in the braid skill, braid-pm and D0118.1
  Proof: the diff of the three files, and report.md quoting each line.
