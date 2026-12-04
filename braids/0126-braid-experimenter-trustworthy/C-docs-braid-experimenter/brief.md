---
id: '0126/C'
title: "Docs: braid-experimenter"
status: To Do
labels: ["kind:task", "tier:L"]
dependencies: ['0126/A', '0126/B']
order: 30
---

## Goal

Read everything 0126 changed, from 0126/A, and bring the docs from `docs` in `BRAID.md` up to date as a whole for the new skill and the `experiment` label.

Expected size: about 30 to 60 lines in 4 to 6 files.

## Start here

- `braid view 0126` and its log; 0126/A's and 0126/B's reports.
- `docs/getting-started.md` (the skills list), `README.md` (the skills row), `docs/braids-format.md` (labels), `docs/decisions.md` (a new entry: why a separate skill, how it loads, the research behind it, citing 0126/A).

## Change

- The docs above, and `docs/roadmap.md` status if it lists this work; the CLI help only if 0126/B changed a usage line.

## Out of scope

- Skill text (0126/B's).

## Plan

- Read 0126/A's and 0126/B's reports, the merged skill and `src/commands/launch.ts` (the label line).
- Add `braid-experimenter` to the skills list in `docs/getting-started.md` and the skills row in `README.md`; describe the labels braid and its skills read in the `labels` row of `docs/braids-format.md`, `experiment` among them; add the launch line to `braid launch` in `docs/cli.md`; add D0126.1 to `docs/decisions.md` and its dated line to the history's decision log.
- Check the other docs in `BRAID.md` `docs` and list each in report.md. Proof: the docs-only gate (`npm run verify`; the picker suggests no tests).

## Completion

- [x] The skills list, the README row, the label in the format doc and a decisions entry describe `braid-experimenter` as built
  Proof: the diff of those files; each statement matches 0126/B's merged skill and launch code.
- [x] Docs from BRAID.md `docs` that this change makes untrue are updated, or report.md says none are affected
  Proof: report.md lists each doc checked as updated or unchanged.
- [x] The worker gate from BRAID.md passes
  Proof: the gate's output in report.md's Verified section, with the test counts.
- [x] report.md written: what changed, why, validation, anything open, with the Impact, Verified and Assumed or not checked sections
  Proof: report.md in the PR.
