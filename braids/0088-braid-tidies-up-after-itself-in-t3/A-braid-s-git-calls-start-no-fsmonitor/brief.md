---
id: '0088/A'
title: "braid's git calls start no fsmonitor daemon"
status: To Do
labels: ["kind:task", "tier:S"]
dependencies: []
order: 10
---

## Goal

braid's own git calls never start an fsmonitor daemon, so a `braid` command or a gate braid runs in a repository with `core.fsmonitor=true` (everix4 shares it across 82 worktrees) adds no daemon per worktree. T3 always passes `-c core.fsmonitor=false`; braid doesn't (0083, "What else loads the machine", finding 9).

Expected size: about 60 lines in 4 files.

## Start here

- `braids/0083-how-braid-can-read-t3-lightly/report.md`, finding 9: the evidence and where T3 does it.
- `src/braids/gitio.ts`: `gitSync`, `gitAsync`, `catBatch`, `catBatchSync`, braid's git runners (they already pass `-c core.quotePath=false`).
- `rg -n '"git"' src` and the files that import `node:child_process` (`src/commands/{board,gate,mergegate,service}.ts`, `src/board/*.ts`): any git spawned outside `gitio.ts`, and the gate command braid runs.

## Change

- Every git process braid spawns passes `-c core.fsmonitor=false`.
- Commands braid runs whose children run git (the gate in `src/commands/gate.ts`, `mergegate.ts`): the environment equivalent (`GIT_CONFIG_COUNT`, `GIT_CONFIG_KEY_<n>`, `GIT_CONFIG_VALUE_<n>`), appended to any entries already in the environment, never replacing them.
- Shared: `src/braids/gitio.ts`'s git runners (`gitSync`, `gitAsync`, `catBatch`, `catBatchSync`), used by every braid command.
- A test that a braid git call carries the setting (the `spyOnGit` hook) and that the gate's environment does.

## Already decided

- braid's runtime calls only. 0087 pins git settings for test repositories; this strand doesn't change test setup.
- The setting is fixed, not an option.

## Out of scope

- Changing any repository's config, or stopping daemons that already run.

## Plan

- `src/braids/gitio.ts`: every runner (all of braid's git goes through this file) passes `-c core.fsmonitor=false`; `spyOnGit` also gets the full argument list; add `noFsmonitorEnv` that appends to `GIT_CONFIG_*`.
- Give that environment to the gate (`gate.ts`), the merge gate (`mergegate.ts`) and `gh` (`board/github.ts`), whose children run git.
- Tests in `test/git-no-fsmonitor.test.ts`; scratch-repository check of `git fsmonitor--daemon status`.

## Completion

- [x] Every git process braid spawns passes `core.fsmonitor=false`, and the gate braid runs gets it through the environment, keeping existing `GIT_CONFIG_*` entries; tests show both
  Proof: the new tests (git runner args via the `spyOnGit` hook; the gate's environment with pre-existing `GIT_CONFIG_*` entries kept) pass, and fail with the setting removed; `rg` over `src` finds no git spawn outside the runners that lacks it.
- [x] In a scratch repository with `core.fsmonitor=true`, a `braid` command that runs git and a gate run start no daemon (`git fsmonitor--daemon status` before and after, in report.md); never in `C:\code\everix4`
  Proof: in a scratch repository with `core.fsmonitor=true` and no daemon running (readiness: `git fsmonitor--daemon status` says not running), run a `braid` command that runs git and `braid gate`; status after each still says not running. Known bad case, run first as the control: a plain `git status` there starts a daemon. The commands and their output go under report.md's `## Verified`.
- [x] Docs from BRAID.md `docs` that this change makes untrue are updated, or report.md says none are affected
  Proof: report.md lists each doc checked as updated or unchanged.
- [x] The worker gate from BRAID.md passes
  Proof: the gate's output in report.md's Verified section, with the test counts.
- [x] report.md written: what changed, why, validation, anything open, with the Impact, Verified and Assumed or not checked sections
  Proof: report.md in the PR.
