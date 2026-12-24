---
id: '0193/D'
title: "Docs: An accepted change stays accepted, and squash merges work"
status: Planned
labels: ["kind:task", "tier:L", "ask:process"]
dependencies: ['0193/A', '0193/B', '0193/C', '0193/E']
order: 40
---

## Goal

The docs say as a whole how braid merges and where hand-offs live, once the braid's other strands are merged; and the skill merges a planning PR with braid's call.

Expected size: about 70 lines in 7 files.

## Start here

- `git diff origin/main...HEAD` on the braid branch, from its first strand, and the reports of 0193/A, 0193/B, 0193/C and 0193/E.

## Change

- `docs/cli.md`: `braid handoff`, `braid accept` (the merge method, `--plan`), `braid log --checkpoint`, `braid ci`.
- `docs/braids-format.md`: the tree with `handoffs/`, the record branch's folders, "Branches" on squash merges, the accept section.
- `docs/board.md`: "Long threads". `docs/getting-started.md`: which merge methods a repository may allow.
- `docs/decisions.md`: one row for hand-offs on the record branch (it changes D0106.1 and D0120.1), one for the merge method. `docs/roadmap.md`: status.
- `.agents/skills/braid/SKILL.md`, "Plan" step 7 and the planning PR options: the planning PR is merged with `braid accept <number> --plan --head <sha>` instead of `gh pr merge`; replaced text, no word more. This is why the tier is L and the user merges this PR.
- `README.md` and the CLI's help text, only where they are untrue.

## Already decided

- How it works goes in the reference docs; why, in `docs/decisions.md`. No other skill text is changed here.
- Say "the record branch" without its name where the text works without it (0191 renames it).

## Out of scope

- Behaviour changes. Rewording of docs this braid doesn't touch.

## Completion

- [ ] Every doc in BRAID.md `docs` was read against the braid's changes, from its first strand
  Proof: report.md lists each doc as updated or unchanged.
- [ ] The skill merges a planning PR with braid's call, in no more words than before
  Proof: word counts before and after; no `gh pr merge` left in `.agents/skills/braid/`, or each hit explained in report.md.
- [ ] Docs from BRAID.md `docs` that this change makes untrue are updated, or report.md says none are affected
  Proof: report.md lists each doc checked as updated or unchanged.
- [ ] The worker gate from BRAID.md passes, on CI
  Proof: both `verify` runs on the PR's code commit, linked in report.md, with their type check and test counts; the gate isn't run on this computer while the limit below holds.
- [ ] report.md written: what changed, why, validation, anything open, with the Impact, Verified and Assumed or not checked sections
  Proof: report.md in the PR.
