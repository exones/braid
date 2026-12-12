---
id: '0152/E'
title: "GitHub reads batched, with a short cache and --fresh"
status: To Do
labels: ["kind:task", "tier:M", "experiment", "ask:architecture"]
dependencies: ['0152/A']
order: 50
---

## Goal

GitHub reads stop costing about 0.7 s each, one after the other: the pull requests and checks a command needs come from one GitHub call where possible (GraphQL through `gh api graphql`), independent calls run in parallel, and, as the user decides in the plan, a short cache in `.braid/` serves data up to about 30 s old, with `--fresh` to read GitHub now.

Expected size: about 450 lines in 8 files.

## Start here

- `src/board/github.ts`: the one `gh` runner, sync and async, and its callers (`rg -n "from \"../board/github" src`).
- The commands that read GitHub: `view`, `requests`, `status`, `facts`, `launch`, `accept` (measure which with 0152/A's trace switch).
- `.braid/` state and its readers (`src/braids/state.ts`): where a cache file would live and how state files are written safely today.
- The brief of 0152 for the measured cost (`view` 3.7 s with gh, 1.3 s without; `requests` 13 s and 4.2 s).

## Change

- Batch: the PR lookups of one command in one GraphQL query; independent calls started together instead of one after the other.
- Cache (approved by the user at the plan): a cache file in `.braid/` keyed by query, with its time; a read command uses an answer younger than 30 s; `--fresh` on the read commands bypasses it; a writing command (`accept`, `launch`, merges) always reads GitHub fresh where its decision depends on it (CI state, mergeable, head sha).
- Shared: `src/board/github.ts`, used by the board service and many commands.

## Already decided

- `braid accept`, merges and every check that guards a merge read GitHub fresh, never from the cache: a stale "checks green" must never allow a merge.
- The cache file is local state: losing or corrupting it only costs one fresh read; it is never committed and never hand-edited.
- When `gh` is missing or GitHub is offline, the commands behave as today (same messages and exit codes).
- Output unchanged for the same GitHub state, checked with 0152/A's output check (with `--fresh` and with a warm cache).

## Out of scope

- The board service's own GitHub polling.

## Completion

- [ ] `view`, `list` and `requests` on this repository answer in under 1 s with a warm cache and are measurably faster with `--fresh`
  Proof: 0152/A's benchmark, before and after, on this repository after an A/A run, three columns: before, after with `--fresh`, after with a warm cache; gh process counts per command.
- [x] No merge or acceptance decision reads the cache
  Proof: a test where the cache says checks are green and GitHub says they failed: `braid accept` refuses; the list of call sites that bypass the cache in report.md.
- [x] Output unchanged for the same GitHub state; gh missing and offline behave as before
  Proof: 0152/A's output check on this repository with `--fresh`; tests with `gh` off the PATH and with a failing `gh` give the old messages and exit codes.
- [x] Docs from BRAID.md `docs` that this change makes untrue are updated (the new `--fresh` flag in the CLI's help text and `docs/cli.md`), or report.md says none are affected
  Proof: report.md lists each doc checked as updated or unchanged.
- [x] The worker gate from BRAID.md passes
  Proof: the gate's output in report.md's Verified section, with the test counts.
- [x] report.md written: what changed, why, validation, anything open, with the Impact, Verified and Assumed or not checked sections
  Proof: report.md in the PR.

## Plan

- Trace first: every read command makes exactly one `gh pr list` (view, list, requests, status), so there is nothing to start in parallel or to batch into one GraphQL query; the cost is that call (0.7 s per call, 2.4 s without the check rollup, 8 s with it for 500 PRs).
- Split the full read: open PRs with checks (0.7 s) plus all PRs without the rollup (2.4 s), merged in memory; falls back to one full call if a PR opened between the two.
- Cache: `src/board/ghcache.ts`, `.braid/github-cache.json` in the main checkout (found from the worktree's `.git` files, no git process), the stdout of each `gh pr list` by its arguments with its time; opt-in by an age that only `list`, `view`, `requests` and `status` pass; `--fresh` passes 0 (reads and stores). Deciding commands pass nothing.
- Measure: A, A/A (same base build), B `--fresh`, B warm, interleaved, on this repository, with process counts; output check old against new for warm and `--fresh`.
