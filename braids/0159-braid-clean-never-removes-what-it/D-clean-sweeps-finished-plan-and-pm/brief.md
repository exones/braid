---
id: '0159/D'
title: "clean sweeps finished plan and PM worktrees"
status: To Do
labels: ["kind:story", "tier:M"]
dependencies: ['0159/B']
order: 25
---

## Goal

Finished planning worktrees (`plan-<slug>`) and PM plan worktrees (`pm-<slug>`) in `$BRAID_WORKTREES_DIR/<repo>/` stop piling up: `braid clean` removes them when they are finished and hold nothing, by the same safe rules as worker checkouts, and keeps a live one with its reason. Closes leftover 2026-12-05-c562 (read it with `braid inbox show 2026-12-05-c562`; re-check on main first: `plans` in clean.ts already removes merged `plan/` branches and their worktrees).

Expected size: about 200 lines in 3 files.

## Start here

- `src/commands/clean.ts`: `plans` (merged `plan/<slug>` branches and their worktrees) and `rest`.
- `src/braids/plan.ts`: a programme's plan file (`pm/<slug>.md` on `pm/<slug>`) and its `state` (`running`, `held`, `done`, `stopped`).
- `test/clean-sweep.test.ts`.

## Change

- `plan-*`: a planning worktree whose `plan/` branch is merged, or gone with its braid Done, is removed when clean and pushed; otherwise kept with its reason. Cover what `plans` misses today (find the gaps first and say them in the log).
- `pm-*`: a PM worktree is removed only when its programme's plan `state` is `done` or `stopped`, the worktree is clean, its branch is on the remote, and no thread holds it (0159/A's keep rule). A running or held programme's worktree is kept with "programme running".

## Already decided

- When in doubt, keep and say why. The record branch `pm/<slug>` itself is never deleted (it is the programme's record).
- Fixtures for `--yes`; the everix project only for dry runs.

## Out of scope

- Worker checkouts (unchanged); speed (0159/E, F).

## Completion

- [ ] A finished, clean, pushed `plan-*` or `pm-*` worktree is removed; a live one is kept with its reason.
  Proof: fixture tests: a merged plan worktree removed, a dirty one kept; a `done` programme's worktree removed, a `running` one kept, one with an unpushed commit kept; the `pm/<slug>` branch survives.
- [ ] Docs from BRAID.md `docs` that this change makes untrue are updated, or report.md says none are affected
  Proof: report.md lists each doc checked as updated or unchanged.
- [ ] The worker gate from BRAID.md passes
  Proof: the gate's output in report.md's Verified section, with the test counts.
- [ ] report.md written: what changed, why, validation, anything open, with the Impact, Verified and Assumed or not checked sections
  Proof: report.md in the PR.
