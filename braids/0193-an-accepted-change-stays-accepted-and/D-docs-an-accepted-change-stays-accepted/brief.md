---
id: '0193/D'
title: "Docs: An accepted change stays accepted, and squash merges work"
status: Planned
labels: ["kind:task", "tier:S"]
dependencies: ['0193/A', '0193/B', '0193/C']
order: 40
---

## Goal

The docs say as a whole how braid merges and where hand-offs live, once the braid's other strands are merged.

Expected size: about 60 lines in 6 files.

## Start here

- `git diff origin/main...HEAD` on the braid branch, from its first strand, and the reports of 0193/A, 0193/B and 0193/C.

## Change

- `docs/cli.md`: `braid handoff`, `braid accept` (the merge method, `--plan`), `braid log --checkpoint`, `braid ci`.
- `docs/braids-format.md`: the tree with `handoffs/`, the record branch's folders, "Branches" on squash merges, the accept section.
- `docs/board.md`: "Long threads". `docs/getting-started.md`: which merge methods a repository may allow.
- `docs/decisions.md`: one row for hand-offs on the record branch (it changes D0106.1 and D0120.1), one for the merge method. `docs/roadmap.md`: status.
- `README.md` and the CLI's help text, only where they are untrue.

## Already decided

- How it works goes in the reference docs; why, in `docs/decisions.md`. Skills are not changed here.
- Say "the record branch" without its name where the text works without it (0191 renames it).

## Out of scope

- Behaviour changes. Rewording of docs this braid doesn't touch.

## Completion

- [ ] Every doc in BRAID.md `docs` was read against the braid's changes, from its first strand
  Proof: report.md lists each doc as updated or unchanged.
- [ ] Docs from BRAID.md `docs` that this change makes untrue are updated, or report.md says none are affected
  Proof: report.md lists each doc checked as updated or unchanged.
- [ ] The worker gate from BRAID.md passes
  Proof: the gate's output in report.md's Verified section, with the test counts.
- [ ] report.md written: what changed, why, validation, anything open, with the Impact, Verified and Assumed or not checked sections
  Proof: report.md in the PR.
