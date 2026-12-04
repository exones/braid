---
id: '0131'
title: "Reread braid skills after a compaction"
status: To Do
labels: ["kind:story", "tier:S", "sprinter"]
dependencies: []
delivery: epic
---

## Goal

After a context compaction, an agent working under a braid skill rereads that skill's `SKILL.md` and every reference file it says to read before its next action, instead of acting on remembered rules. The rule lives in `AGENTS.md`, which survives a compaction; braid recommends the same line to projects that use it.

## Cause

T3 can compact an idle Claude thread just before its prompt cache expires. A compaction is a lossy summary: skills and the reference files an agent read earlier become a paraphrase, and rules then get followed roughly. `AGENTS.md` / `CLAUDE.md` are loaded again after a compaction, so a rule there survives it; a line inside a skill could be summarized away with the skill.

The user (2026-12-04) asked for this line and explicitly allowed the change to `AGENTS.md`:

> After a context compaction, if you are working under a braid skill (braid, braid-pm, braid-worker, braid-reviewer, braid-researcher, and braid-experimenter once it exists), reread that skill's SKILL.md and every reference file it tells you to read before your next action. Don't act on remembered rules.

## Start here

- `AGENTS.md` ("Where to look", or a short new section where it fits best).
- `docs/getting-started.md`: the part about using the skills in other projects (setting up a repository).
- `docs/decisions.md` (the Numbering paragraph at the top) and `docs/decisions-history.md` (the decision log).

## Change

1. Add the line to `AGENTS.md`. The wording may be tightened; the meaning stays (all six skill names, SKILL.md plus every reference file it tells you to read, before the next action, don't act on remembered rules).
2. `docs/getting-started.md`: recommend that a project using braid adds the same line to its own `AGENTS.md` (or `CLAUDE.md`), with the reason in one sentence (compaction summarizes skills; `AGENTS.md` is loaded again). Say that braid 0124 (Changes know their impact) will later add a fuller checklist of what a project's `AGENTS.md` should hold; don't build that checklist here.
3. Decision `D0131.1` in `docs/decisions.md` per its Numbering paragraph, with its dated line in `docs/decisions-history.md`'s decision log. Decider: the user, 2026-12-04. Reason: the cause above.

## Already decided

- The skills themselves don't change (a line inside a skill could be summarized away with it).
- `AGENTS.md` is not a skill; the docs gate's rule against repository-only paths in skill text doesn't apply to it, but the docs gate must pass.
- One PR into `main`. It changes `AGENTS.md`, so the user merges it. Nothing personal in any commit (no user, machine or private project names, no local paths).
- Run the test picker's suggestion plus what the change reaches (docs checks); never the full suite locally, CI runs it.

## Out of scope

- The fuller `AGENTS.md` checklist (braid 0124).
- Any change under `.agents/skills/`, `CLAUDE.md` or `BRAID.md`.

## Completion

- [x] The rule is in `AGENTS.md`
  Proof: the added line quoted in report.md, with its section.
- [x] getting-started recommends the line to projects using braid
  Proof: the changed paragraph of `docs/getting-started.md` quoted in report.md, with the reason sentence and the pointer to 0124.
- [x] Decision recorded
  Proof: `D0131.1` in `docs/decisions.md` and its line in `docs/decisions-history.md`, named in report.md.
- [x] The docs gate and the chosen tests pass; `braid check` prints `braids OK`
  Proof: the commands and their summary lines in report.md, with what was added to or dropped from the picker's suggestion and why.
