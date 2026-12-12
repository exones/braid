---
id: '0152/F'
title: "Writing commands and clean: their read part fast"
status: To Do
labels: ["kind:task", "tier:M", "experiment"]
dependencies: ['0152/C', '0152/D', '0152/E']
order: 60
---

## Goal

The writing commands' read part (`launch`, `ask`, `answer`, `accept`, `forward`, `note`) and `clean`'s dry run (over 5 minutes in agento on 2026-12-11) get the same treatment, reusing what 0152/C, D and E built: under 1 s of reading before the command's own writes and pushes.

Expected size: about 350 lines in 8 files.

## Start here

- 0152/C, D and E's reports: the batched readers and the GitHub cache to reuse.
- `src/commands/clean.ts`, `src/braids/worktrees.ts`, `src/braids/remove-worktree.ts`: what `clean --dry-run` reads per branch and per worktree.
- `src/commands/launch.ts`, `src/commands/requests.ts` (`ask`, `answer`, `forward`), `src/commands/done.ts` (`accept`), `src/commands/inbox.ts` (`note`).
- 0152/A's trace switch, run on each command, for where the time goes.

## Change

- Each command's read part uses the batched readers; `clean` reads all branches, worktrees and their merge state in a fixed number of git processes.
- The push, fetch and commit each command makes stay as they are (their network time is out of this goal); the benchmark measures them with a local remote, or measures the read part separately, as the worker decides and states.
- Lower the budgets in 0152/A's process-budget test.

## Already decided

- What a writing command writes, commits and pushes doesn't change, checked by comparing the resulting commits (tree and message) old against new on the fixture.
- `accept` and merges keep reading GitHub fresh (0152/E's rule).

## Out of scope

- Network time of fetch and push.

## Completion

- [x] `clean`'s dry run on this repository answers in under 1 s; the writing commands' read part in under 1 s; closed on these numbers by the user's decision of 2026-12-12 (sleepy-cloud-fuz7): accept is exempt like facts (it decides merges and reads GitHub fresh), clean's dry run is accepted at about 1.5 s (from about 125 s); accept loading fewer braids is leftover 2026-12-12-tpwa
  Proof: 0152/A's benchmark, before and after, after an A/A run; for the writing commands, the time up to their first write (or with a local bare remote), stated in report.md.
- [x] Same writes and output
  Proof: each writing command run old and new on two copies of the fixture: identical output and identical resulting commits (trees and messages); `accept` old and new on two copies of the done-test world (identical output, merge calls and record files); `clean --yes` old and new on a fixture (the same branches and worktrees removed); `clean --dry-run` output identical on this repository.
- [x] Docs from BRAID.md `docs` that this change makes untrue are updated, or report.md says none are affected
  Proof: report.md lists each doc checked as updated or unchanged.
- [x] The worker gate from BRAID.md passes
  Proof: the gate's output in report.md's Verified section, with the test counts.
- [x] report.md written: what changed, why, validation, anything open, with the Impact, Verified and Assumed or not checked sections
  Proof: report.md in the PR.

## Plan

- `clean`: one read of the project for all braids (it started one per braid: 1098 git processes, 2m38s); a dry run reads GitHub, T3, T3's live list and the record fetch through the 30 s caches (`--fresh` asks now), skips the Done-date walk, and runs as a read run; `--yes` reads everything now as before. Branch-tip merge checks by one listing, ref reads from files.
- Writing commands: run as read runs (ref memo, kept object caches), prime the working tree, one `git var -l` for the identity when it is plain, one `fetch` instead of `ls-remote` then `fetch` (J's note: done, for every fetching command).
- Measure: a new script for writing commands (own copy of a fixture per run, first-write time from the trace, fetch and gh time taken out), A/A of two builds of 2a3627bd, interleaved; equal output and commit ids on two copies with a stopped clock and seeded random bytes.
- Read part: time from program start to the first process that writes, minus the time of fetch and gh before it; stated per command. Local bare remote for the fetch.
