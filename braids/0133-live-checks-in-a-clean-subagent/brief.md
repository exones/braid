---
id: '0133'
title: "Live checks in a clean subagent"
status: To Do
labels: ["kind:story", "tier:S", "sprinter"]
dependencies: []
delivery: epic
---

## Goal

The PM's live check is always a new, clean checker subagent: the first check of a PR and every re-check (after a fix, a moved head, a delta to cover). It is never a continuation of an earlier checker's thread. The braid-pm skill says so in "Checking the result live", as the braid skill already says for reviewers ("a fresh reviewer task, never the old thread").

## Cause

A finished `delegate_task` child in T3 keeps its thread: a `t3_thread_send` to it starts a new run with its whole earlier context. A checker continued that way carries its earlier verdict and reasoning into the re-check, so it is anchored and no longer independent, and it re-reads a large context on every call. The PM ran on this rule from 2026-12-04 (the user agreed: "Live checks in a clean subagent", yes, after 0104 merges); it isn't in the skill, so a fresh PM session can miss it.

## Start here

- `.agents/skills/braid-pm/SKILL.md`, "Checking the result live" (the checker launch and the text block that follows it).
- `.agents/skills/braid/SKILL.md` line on reviewer re-checks ("a fresh reviewer task, never the old thread") for the wording to mirror.
- `docs/decisions.md` (its Numbering paragraph) and `docs/decisions-history.md` (the decision log).

## Change

1. In braid-pm's "Checking the result live", one or two short lines: every check and re-check is a new `delegate_task` with only its task, never a `t3_thread_send` to an earlier checker; a re-check names what changed since the checked head (the commits or the delta) and the earlier failures still open, as a numbered list, not the earlier checker's reasoning. Keep the skill's style (short, no repository-only paths in skill text, as the docs gate checks).
2. A decision `D0133.1` in `docs/decisions.md` per its Numbering paragraph, with its dated line in `docs/decisions-history.md`. Decider: the user, 2026-12-04. Reason: the cause above.

## Already decided

- Only braid-pm changes; the braid skill's reviewer rule stays as it is.
- One PR into `main`. It changes a skill, so the user merges it. Nothing personal in any commit (no user, machine or private project names, no local paths).
- Run the docs gate and what the change reaches; never the full suite locally, CI runs it.

## Out of scope

- Any change to how the checker is launched otherwise (model, isolation, title, its task text beyond the re-check line).
- Changes to `AGENTS.md`, `CLAUDE.md` or `BRAID.md`.

## Completion

- [x] braid-pm says every live check and re-check is a new clean checker, never a continuation
  Proof: the added lines quoted in report.md, with their section.
- [x] Decision recorded
  Proof: `D0133.1` in `docs/decisions.md` and its line in `docs/decisions-history.md`, named in report.md.
- [x] The docs gate and the chosen tests pass; `braid check` prints `braids OK`
  Proof: the commands and their summary lines in report.md.

## Autonomy

PM-run (thread 9b3a8157-f696-45de-ac39-f35a4a90cf9b): a sprinter (fast lane). Security, data and outward: always ask. Merging into main stays the user's.

## Plan

Add one bullet to braid-pm "Checking the result live"; add D0133.1 to decisions.md and its history line; run the docs gate and braid check.
