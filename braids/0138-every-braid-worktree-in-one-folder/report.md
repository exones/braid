# Report: 0138 Every braid worktree in one folder

## What changed

Skill text and one decision; no code.

- `braid` skill, Plan step 6: new bullet "Worktrees you make go in `$BRAID_WORKTREES_DIR/<repo>/` (default `~/braid-worktrees/<repo>/`, the same `<repo>` as `braid start`, its rule spelled out), never next to the main checkout." Goal: "in your worktree `plan-<slug>` there, on `plan/<slug>` from `main`". Story: "in a temporary worktree `plan-<slug>` there (the story title's slug) on a new branch".
- `braid-pm` skill, "The plan file": "in a worktree of its own, `pm-<slug>` in `$BRAID_WORKTREES_DIR/<repo>/` (default `~/braid-worktrees/<repo>/`, never next to the main checkout): `git worktree add <that path> -b pm/<slug> origin/main`". "Resuming" step 1: "Check it out in a worktree of your own (`pm-<slug>`, same root)".
- `D0138.1` in `docs/decisions.md`, with its dated line in `docs/decisions-history.md` (decider: the user, 2026-12-05).

## Why

Planning and PM worktrees piled up as sibling folders of a project's main checkout because the skills left the path to each agent.

## Docs

`docs/decisions.md` and `docs/decisions-history.md` updated. `docs/braids-format.md` already describes the root and `<repo>`: unchanged. `docs/getting-started.md` and the README don't name planning worktree paths: unchanged.

## Impact

none (text only; worker folders from `braid start` and T3-made checkouts are unchanged).

## Verified

- Docs gate: `pwsh -NoProfile -File scripts/Test-DocsGate.ps1` printed `docs-gate: passed suppressed=0 exclusions=0 frozen=1 text=1807`.
- `braid check` printed `braids OK: 131 braids, 238 strands`.

## Assumed or not checked

none

## For later items

- `braid clean` could sweep finished `plan-*` and `pm-*` worktrees in the root (code).

## Needs the user

none
