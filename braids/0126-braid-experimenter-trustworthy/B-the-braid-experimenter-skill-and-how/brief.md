---
id: '0126/B'
title: "The braid-experimenter skill and how items load it"
status: Outline
labels: ["kind:story", "tier:L"]
dependencies: ['0126/A']
order: 20
---

## Goal

Write the `braid-experimenter` skill and make items that measure load it: a label `experiment`, named by `braid launch` in the worker's and reviewer's task, and one pointer line in each general skill. Outline: detailed after 0126/A merges.

Expected size: about 150 to 250 lines in 8 to 10 files.

## What works at the end

- `.agents/skills/braid-experimenter/SKILL.md` (and `agents/openai.yaml` like its siblings): the user's six rules, A's adopted rules, the field lessons in [lessons-sfil.md](../lessons-sfil.md), a readiness table for both sides, a noise run first, the result shape with "can't decide", and the reproducibility record. Short: rules, not essays.
- `src/commands/launch.ts`: for an item with the `experiment` label, the worker's and reviewer's task adds the skill; tests in `test/launch.test.ts`.
- One pointer line each in `braid/SKILL.md` (Plan step 5, proof design: set `experiment`), `braid-worker/SKILL.md` (Evidence) and `braid-reviewer/SKILL.md`; `braid/assets/brief.md` lists the label.
- `test/pester/Install-Skills.Tests.ps1` names the new skill.

## Open questions

- Does the skill also apply to a spike that measures (likely yes: the label goes on any item)?
- Does the reviewer check a comparison against the skill's result shape (likely: a verdict without a noise run is blocking)?
