---
id: '0138'
title: "Every braid worktree in one folder"
status: To Do
labels: ["kind:story", "tier:S", "sprinter"]
dependencies: []
delivery: epic
---

## Goal

Every worktree a braid agent makes for itself lands in one folder per project, the one `braid start` already uses for workers: `$BRAID_WORKTREES_DIR/<repo>/`, by default `~/braid-worktrees/<repo>/`. Planning and PM worktrees get set names, so a user (and later `braid clean`) can tell what each one is.

## Cause

Seen 2026-12-05 in another project: about 25 planning and PM worktrees sat next to the main checkout, as sibling folders `<repo>-plan-<x>`, `<repo>-pm-<x>`, `<repo>-wt-<x>`, mixed with the user's own projects. Many belong to braids long finished. The skills never say where: the braid skill's "Plan" step plans a goal "in your worktree on `plan/<slug>`" and a story "in a temporary worktree", and the braid-pm skill says `git worktree add <path> -b pm/<slug> origin/main` (and "Resuming" step 1 "in a worktree of its own"), with `<path>` left to each agent. Only `braid start` (workers) has a fixed root. The user chose to fix it now (friendly-bucket-ktvq, B, 2026-12-05).

## Start here

- `.agents/skills/braid/SKILL.md`, "Plan" steps around lines 60 to 72 (goal and story planning worktrees, and removing the story's temporary one).
- `.agents/skills/braid-pm/SKILL.md`, "The plan file" (the `git worktree add` line) and "Resuming" step 1.
- `.agents/skills/braid/references/workflow.md` (who holds which branch; the worktree troubleshooting row) for a matching line if one is needed.
- `docs/braids-format.md` (`braid start`: `$BRAID_WORKTREES_DIR/<repo>/<number>-<letter>`, `<repo>` being the project's name in the project list, else the main checkout's folder name) for the root and how `<repo>` is chosen.
- `docs/decisions.md` (its Numbering paragraph) and `docs/decisions-history.md`.

## Change

1. Name the root once, in the braid skill (a short clause or bullet where planning worktrees are first made), pointing at `braid start`'s rule: `$BRAID_WORKTREES_DIR/<repo>/`, default `~/braid-worktrees/<repo>/`, with the same `<repo>`.
2. Set names in that root: a coordinator's planning worktree `plan-<slug>` (goal and story alike, the slug of `plan/<slug>` or the story title), a PM's plan worktree `pm-<slug>`. Worker folders stay as `braid start` makes them (`<number>` or `<number>-<letter>`); T3-made child checkouts are T3's and out of scope.
3. The braid-pm skill's `git worktree add <path> …` line and "Resuming" step 1 use the PM name; the braid skill's planning steps use the plan name. Never next to the main checkout.
4. One decision `D0138.1` in `docs/decisions.md` per its Numbering paragraph, with its dated line in `docs/decisions-history.md`. Decider: the user, 2026-12-05. Reason: the cause above.

## Already decided

- Skill text and the decision only; no code. One PR into `main`, merged by the user (it changes skills). Nothing personal in any commit: no user, machine or private project names, no local paths (write `~/braid-worktrees/<repo>/`, never a real drive path).
- Keep each change to a clause or a line; no new section.
- Run the docs gate and `braid check`; never the full suite locally, CI runs it.

## Out of scope

- Moving or deleting existing worktrees anywhere.
- `braid clean` sweeping finished planning and PM worktrees (code; propose it under "For later items" in report.md).
- `AGENTS.md`, `CLAUDE.md`, `BRAID.md`.

## Completion

- [x] The braid skill names the root and the `plan-<slug>` name where planning worktrees are made
  Proof: the changed lines quoted in report.md, with their sections.
- [x] The braid-pm skill's plan-file and Resuming steps use `pm-<slug>` in that root
  Proof: the changed lines quoted in report.md.
- [x] Decision recorded
  Proof: `D0138.1` in `docs/decisions.md` and its line in `docs/decisions-history.md`, named in report.md.
- [x] The docs gate passes and `braid check` prints `braids OK`
  Proof: the commands and their summary lines in report.md.

## Autonomy

PM-run (thread 9b3a8157-f696-45de-ac39-f35a4a90cf9b): a sprinter (fast lane), on the user's answer B to friendly-bucket-ktvq. Security, data and outward: always ask. Merging into main stays the user's.
