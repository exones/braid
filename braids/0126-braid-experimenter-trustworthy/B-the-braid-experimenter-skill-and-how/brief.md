---
id: '0126/B'
title: "The braid-experimenter skill and how items load it"
status: To Do
labels: ["kind:story", "tier:L"]
dependencies: ['0126/A']
order: 20
---

## Goal

Write the `braid-experimenter` skill and make the items that measure something load it: a label `experiment` on the item makes `braid launch` name the skill in that item's worker and reviewer task, and each general skill gets one pointer line. For agents running measurement or comparison items in any project, so their verdicts can be trusted; the general skills stay free of these rules.

Expected size: about 150 to 250 lines in 8 to 10 files.

## Start here

- `braids/0126-braid-experimenter-trustworthy/brief.md`: the user's six rules and the decisions.
- `braids/0126-braid-experimenter-trustworthy/A-research-how-to-compare-runs-you-can/report.md`: **Proposed rules** (15 rules with source ids) and **Proposed result shape**; these are the draft. Also "Field lessons against the literature" and "Assumed or not checked".
- `braids/0126-braid-experimenter-trustworthy/lessons-client-a.md`: the 19 field lessons `[L<n>]`.
- `.agents/skills/braid-researcher/SKILL.md`: a short sibling skill; its shape (front matter, `agents/openai.yaml`) is the model.
- `.agents/skills/braid-worker/SKILL.md` ("Evidence"), `.agents/skills/braid-reviewer/SKILL.md` (Evidence line and blocking bar), `.agents/skills/braid/SKILL.md` (Plan step 5, "Done and its proof") and `.agents/skills/braid/assets/brief.md` ("Fields", `labels`): where the pointers go.
- `src/commands/launch.ts` (the worker and reviewer `task` text) and `test/launch.test.ts`.
- `test/pester/Install-Skills.Tests.ps1`: the installed skills list.

## Change

- `.agents/skills/braid-experimenter/SKILL.md` (new) and `agents/openai.yaml`: front matter whose description says when to load it (an item labelled `experiment`: performance, memory, output equivalence, before/after); the rules, short imperatives, grouped (setup, noise and verdict, equivalence checks, running the experiment, the record), each ending with its sources (`0126/A [S<n>]`, `[L<n>]` or the user's rule); the readiness table for both sides; the result shape with the four verdicts and the equivalence verdicts. What the worker skill's Evidence rule already says (readiness tables, a check failing on a known bad case, measured against inferred) stays a pointer, not a copy. Rules, not essays: aim at or under the size of braid-researcher's SKILL.md plus the rule list.
- `src/commands/launch.ts`: when the item's own labels include `experiment`, the worker's and the reviewer's task get one more line naming the skill (`Also use the braid-experimenter skill (sibling folder): this item measures or compares.`). Research launches are unchanged. Tests in `test/launch.test.ts`: with the label, both tasks name it; without it, neither does.
- One pointer line each, no rules copied:
  - `.agents/skills/braid/SKILL.md`, Plan step 5 "Done and its proof": an item whose proof is a comparison or measurement gets the `experiment` label, which loads braid-experimenter for its worker and reviewer.
  - `.agents/skills/braid/assets/brief.md`, Fields, `labels`: `experiment` next to `ui`.
  - `.agents/skills/braid-worker/SKILL.md`, Evidence: with the `experiment` label, follow braid-experimenter for the run and the verdict.
  - `.agents/skills/braid-reviewer/SKILL.md`: for an `experiment` item, judge the comparison by braid-experimenter; a verdict that breaks it (no A/A run, a verdict the noise doesn't allow, an equality check not shown to compare anything) is blocking.
- `test/pester/Install-Skills.Tests.ps1`: the expected skills list includes `braid-experimenter`.
- Docs that this makes untrue (BRAID.md `docs`); the docs strand 0126/C does the whole pass, so here only what the code change makes wrong (for example the CLI help, if a usage line changes; it shouldn't).
- Shared: `braid launch`'s task text, read by every coordinator; the general skills, loaded by every agent in every project.

## Already decided

- The label goes on any item that measures, a spike included; it is the item's own label (a braid's label doesn't pass to its strands). The coordinator sets it at planning.
- Adopt 0126/A's 15 Proposed rules and result shape as the draft; wording may tighten, a rule may merge with another, none is dropped without a `Decided:` log entry saying why.
- 0126/A's quotes from S12, S14, S17, S18, S20 to S23 and S26 to S29 were not re-opened by its worker or reviewer: the skill cites rules by source id and copies no quote; if you copy one, re-read it at its source first.
- Related to 0104 (Fast fixes and bounded threads) and 0117 (Worker pre-PR self-check): both edit `braid-worker/SKILL.md`. Merge `main` into your branch before opening the PR; keep your worker line to one line, placed so it survives their wording.
- Leftover 2026-12-04-hdpx (a helper that runs a measurement matrix) is out of scope.

## Out of scope

- A measurement command or script (leftover 2026-12-04-hdpx).
- Docs beyond what the code change makes wrong (0126/C).
- Any other rewording of the general skills.

## Plan

1. `.agents/skills/braid-experimenter/SKILL.md`: front matter, Start (when it applies, what the worker skill's Evidence rule already covers), the rules grouped as Setup, Noise and verdict, Equivalence checks, Running the experiment, The record, each citing `[S<n>]`, `[L<n>]` or `[U<n>]` (the user's six rules); the readiness table for both sides; the result shape with the four verdicts and the equivalence verdicts. `agents/openai.yaml` as braid-researcher's.
2. `.agents/skills/braid-experimenter/references/sources.md`: one line per source id (title, link) and per field lesson, so the citations resolve where the skill is installed in another project (the research folder isn't installed). No quotes copied.
3. `src/commands/launch.ts`: when the item's own labels include `experiment`, append the line to the worker and review tasks; research unchanged. Tests in `test/launch.test.ts`: labelled worker and review name it; the unlabelled ones don't; a labelled research launch doesn't. Run them before the change to see them fail.
4. One pointer line each in `braid/SKILL.md` (Plan step 5, Done and its proof), `braid/assets/brief.md` (Fields, labels), `braid-worker/SKILL.md` (Evidence), `braid-reviewer/SKILL.md` (blocking bar).
5. `test/pester/Install-Skills.Tests.ps1`: the expected list includes `braid-experimenter`.
6. Merge `main`, run the worker gate from the picker's suggestion plus the Install-Skills and docs-gate suites, write report.md, PR into the braid branch.

## Completion

- [x] `.agents/skills/braid-experimenter/SKILL.md` holds the user's six rules and 0126/A's adopted rules, each citing its source (`[S<n>]` of 0126/A, `[L<n>]` or the user's rule), the readiness table for both sides and the result shape with "can't decide"
  Proof: report.md maps each of the 15 Proposed rules and the six user rules to the skill line that holds it, or to a `Decided:` entry for a merge or change.
- [x] An item labelled `experiment` gets the skill named in its worker's and reviewer's launch task; an item without the label doesn't; research launches are unchanged
  Proof: new tests in `test/launch.test.ts` fail before the change and pass after; `node dist/cli.js launch <id> --role worker` on a temporary labelled braid shows the line (output in report.md).
- [x] The general skills hold only a pointer: one line each in `braid/SKILL.md`, `braid/assets/brief.md`, `braid-worker/SKILL.md` and `braid-reviewer/SKILL.md`, no measurement rules copied
  Proof: the diff of those four files, one added or changed line each, quoted in report.md.
- [x] The skill is installed with the others
  Proof: `Install-Skills.Tests.ps1` names it and passes (Pester output in report.md).
- [x] Docs from BRAID.md `docs` that this change makes untrue are updated, or report.md says none are affected
  Proof: report.md lists each doc checked as updated or unchanged.
- [x] The worker gate from BRAID.md passes
  Proof: the gate's output in report.md's Verified section, with the test counts.
- [x] report.md written: what changed, why, validation, anything open, with the Impact, Verified and Assumed or not checked sections
  Proof: report.md in the PR.
