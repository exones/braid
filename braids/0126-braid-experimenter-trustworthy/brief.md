---
id: '0126'
title: "braid-experimenter: trustworthy measurements and comparisons"
status: In Progress
labels: ["kind:story", "tier:L"]
dependencies: []
related: ['0104', '0092', '0117']
delivery: epic
autonomy: free
---

## Goal

Programme pm/autonomous-dev-machine (PM thread 9b3a8157-f696-45de-ac39-f35a4a90cf9b); the user's explicit go on 2026-12-04. A new skill, `braid-experimenter`, that items which measure something load: performance, memory, "are the outputs identical", before/after comparisons. It holds what makes a comparison trustworthy, so the general skills (`braid`, `braid-worker`, `braid-reviewer`) stay free of these rules. For the agents that run such items in any project using braid, and for the user who has to trust their verdicts.

The rules the user named, at least:
- like for like: the same parameters, the same data size and state (never an empty database against one with a million rows), the same machine and build settings;
- a quiet machine: nobody else running, load checked before and during the run, and said in the result;
- noise first: run the same build twice to measure run-to-run variation before comparing two builds;
- no empty comparisons: a check that compared nothing fails; wait for writes to settle; two reads must match before a result counts;
- "can't decide" is a valid result when the noise is as big as the difference;
- record what was run (commands, versions, environment) so someone else can repeat it.

## Plan

| Strand | Title | Kind, tier | Needs |
| --- | --- | --- | --- |
| 0126/A | Research: how to compare runs you can trust (2026) | spike, M | none |
| 0126/B | The braid-experimenter skill and how items load it | story, L | A |
| 0126/C | Docs: braid-experimenter | task, L | A, B |

A answers the research question by the braid-researcher method and proposes the skill's rule list with sources. B writes the skill from A's report, the user's rules above and the field lessons in [lessons-client-a.md](lessons-client-a.md), wires the loading, and points the general skills to it in one line each. C brings the docs up to date as a whole; tier L because its decisions entry and getting-started text describe agent instructions.

## Already decided

- The user, binding: a separate skill, not rules in the general skills; a short research step first.
- **How an item loads it (proposed in the plan, the PM approves with the plan):** a label `experiment` on the item, like `ui`. The coordinator sets it at planning on every item whose Completion has a comparison or measurement proof; `braid launch` then adds "Also use the braid-experimenter skill" to the worker's and the reviewer's task for that item, so loading doesn't depend on an agent remembering. The braid skill's planning step (proof design) names the label and the skill in one line; the worker skill's evidence rule and the reviewer skill each get one pointer line. The full rules live only in the new skill. Described in `docs/getting-started.md` (the skills list), `README.md` (the skills row), `docs/braids-format.md` (the label) and a new `docs/decisions.md` entry.
- The field lessons: 19 experiment lessons from another programme's measurement work, forwarded by the PM on 2026-12-04, verbatim in [lessons-client-a.md](lessons-client-a.md) and cited as `[L<n>]`. They are a source of the skill alongside 0126/A's research; A checks them against the literature (agrees, sharpens, or contradicts), B adopts them.
- Related to 0104 (Fast fixes and bounded threads, on `braid/0104-fast-fixes-and-bounded-threads`): 0104/E edits the worker and coordinator skills. B touches `braid-worker/SKILL.md` and `braid/SKILL.md` by one line each; B merges `main` before its PR, and this braid's final PR merges `main` first. If 0104 hasn't reached `main` by then, its text wins and B's line is re-placed.
- Related to 0117 (Worker pre-PR self-check, on `braid/0117-worker-pre-pr-self-check`): it rewrites the worker skill's checks and caps its length; B's pointer is one line in the evidence rule, merged after 0117 if 0117 lands first.
- Related to 0092 (Shorter skills: a small core, rules in code, a light path; Outline on `main`): this braid follows its direction (situational rules out of the always-loaded skills, loading by code). Whichever is planned second reads the other.
- Related to 0124 (Changes know their impact; an outline in the PM's plan, not resolvable here): no file overlap expected.
- The skill is installed like the others by `scripts/Install-Skills.ps1` (it picks up every `.agents/skills/braid-*` folder); its test list in `test/pester/Install-Skills.Tests.ps1` names it.

## Out of scope

- Benchmark tooling or a measurement command in the CLI (a later idea, if A suggests one, goes to "For later items").
- Changing how general proofs and readiness tables work for non-measurement items.

## Autonomy

PM-run (thread 9b3a8157-f696-45de-ac39-f35a4a90cf9b): security, data and outward: always ask. architecture, dependency and scope: ask when expensive to reverse (the platform or technology, the form of the product, a contract with another braid); scope: also ask for any change to the goal or the Completion boxes; otherwise decide and log it. Before merging a story or the final PR into main, send the PM the PR and its head, and merge only on the PM's go.

## Completion

- [x] `.agents/skills/braid-experimenter/SKILL.md` exists with the user's six rules, the research's adopted rules (each citing a source id or a field lesson `[L<n>]`) and a result shape that allows "can't decide"
  Proof: 0126/B merged on the braid branch; its report maps each rule to its source.
- [x] An item labelled `experiment` gets the skill named in its worker's and reviewer's launch task; an item without it doesn't
  Proof: 0126/B's launch tests in CI on the final PR.
- [x] The general skills hold only a pointer, no measurement rules
  Proof: 0126/B's diff of `braid`, `braid-worker`, `braid-reviewer` skills: one line each.
- [x] `sources.md` in 0126/A's folder, and its report cites source ids
  Proof: 0126/A merged.
- [x] Docs describe the skill, the label and the decision
  Proof: 0126/C's report lists each doc checked as updated or unchanged.
