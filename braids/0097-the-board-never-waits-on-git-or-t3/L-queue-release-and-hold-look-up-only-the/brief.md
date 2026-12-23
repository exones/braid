---
id: '0097/L'
title: "Queue, release and hold look up only the PRs they need"
status: Planned
labels: ["kind:story", "tier:M"]
dependencies: []
order: 44
---

## Goal

`braid queue`, `braid queue --take`, `braid release` and a programme's hold answer in a time that doesn't grow with the project's age, for PMs and coordinators of large projects. In a project with about 2300 PRs, on `main` on 2026-12-23, `braid queue <n>` took 12 minutes, `braid queue --take --programme <slug>` 15 and `braid release --programme` 5 to 6, with nothing printed before the end (leftover 2026-12-23-r7x5).

Expected size: about 250 lines in 8 files.

## Start here

- First merge `origin/braid/0097-early-aij` (the early PR #715, reviewed) into the item's branch: it holds `main` with #678 (0187, Sweep #2), which adds the lookup by head branch. The braid branch gets it later.
- `src/commands/braids.ts`: `live` and `liveRead`. They take the braids asked about, but hand `withAcceptedPrs` the lifecycle of every item of the project.
- `src/board/accepted-prs.ts`: `withAcceptedPrs` runs one `gh pr view` after another for each accepted item whose PR isn't in the list (`missing`), then one `gh pr list --head` per started item without a PR (`startedBranches`). Merged answers are kept in `.braid/accepted-prs.json`, on disk only in a read-only run; a missed branch lookup is kept for 10 minutes for read commands only.
- `src/commands/queue.ts`, `src/commands/pauses.ts`, `src/board/switch.ts`, `src/commands/moves.ts`, `src/commands/launch.ts`, `src/commands/edit.ts`: the callers. Some pass one braid, some every known braid (`loadKnownBraids(root)`).

## Change

- `src/commands/braids.ts`, `src/board/accepted-prs.ts`: look up PRs only for the items whose status the command needs: the braids passed in, their strands and what they depend on.
- The callers that pass every known braid: pass only those the command decides about or prints (the programme's rows, the braids in the line, their dependencies).
- `src/board/accepted-prs.ts`: a command that writes also uses the merged PRs kept on disk, because a merge is final, and keeps the new ones it reads.
- The GitHub calls of one command don't grow with the PRs, braids or records of the project that it doesn't decide about or print: a command that decides looks up to 8 items by single calls and more by one query per 50, and leaves none out; a command that prints the list of all braids stops at 8 single calls or 4 queries and names what it left out; `view <id>` and `status <id>` aren't limited.
- Progress on standard error once a command has run for a few seconds, saying what it reads and how many are left, as `braid clean` does.
- `src/commands/done.ts`: a GitHub read that times out in `braid accept` (`spawnSync gh ETIMEDOUT`, idea 2026-12-23-93kv) is tried once more before accept refuses. Only a read is repeated, never the merge.
- Shared: `live` and `withAcceptedPrs`, used by list, view, status, launch, next, the board's Go and Release, and the board's refresh (`withAcceptedPrsAsync`).

## Already decided

- The PM, 2026-12-23: a strand of its own, not a wider 0097/H (An ordinary braid ask and handover start fewer git processes).
- Safety: what decides a start, a hold or a release is never read from a stale answer. Only a merged PR may come from disk. An open, closed or missing PR, a kept miss of a branch lookup, and a failed read are asked again, and what still can't be read is unknown, never "not merged" or "nothing there".
- That these lookups take most of the 12 and 15 minutes is read from the code, not measured: measure it first, by counting the calls.
- It may run beside another strand when no file is changed by both.

## Out of scope

- `braid next` and `braid wait --for pm` reading the whole board (leftover 2026-12-23-vuph).
- git processes of ask and handover (0097/H), and `braid clean`.
- What `status` and `accept` ask T3 without a thread list: 0097/K (A clean by id asks T3 only about its own threads).

## Plan

1. Narrow at one place each: `live` (src/commands/braids.ts) looks up only the items of the braids passed in and of what they depend on; `read` and `readItem` (coordinate.ts) do the same for a read of one braid (never for a read that commits alarms); `braid queue --take` passes the programme's braids; the sprinter's launch passes the fixes in flight.
2. Bound (src/board/accepted-prs.ts): up to 8 lookups are one `gh` call each, as before; more go into `gh api graphql` queries of 50, newest items first, at most 4 for a command that only prints. What is left or unanswered stays unknown and is named on standard error.
3. Progress on standard error once the lookups have run for 2 s.
4. `braid accept` repeats a timed-out GitHub read once; never a write.

## Completion

- [ ] `queue <n>`, `queue --take`, `release` (one braid and `--programme`), a hold (one braid and a programme's), `clean <id>`, `launch` and `accept` ask GitHub only about the braids they decide about and what those depend on, so their `gh` calls don't grow with the rest of the project; a command that decides looks up to 8 items by single calls and more by one query per 50, and leaves none out; a command that prints the list of all braids stops at 8 single calls or 4 queries and gives the number and the first five of what it left out; `view <id>` and `status <id>` aren't limited: `view` reads one braid's items only, and `status` saves alarms, which a cut read would get wrong
  Proof: a test with a fake `gh` runs each on a project with 20 and with 2000 accepted items outside the PR list and counts the calls: equal in both; one with more than 200 items to decide about leaves none out; one of `braid list` with more than 200 stops at 4 queries and gives the number and the first five of what it left out. The first fails on the code before this strand.
- [x] Each of them decides the same as before in every case it can tell
  Proof: a table test over the item states (merged and kept, merged and not kept, open, closed, branch deleted, GitHub down) compares the decision with the one expected; a stale kept miss or a failed read never makes a braid start, a hold skip an agent, or a release go through.
- [x] A kept merged PR is used by a writing command, and nothing but a merged PR is taken from disk there
  Proof: a test with a filled `.braid/accepted-prs.json` sees no `gh pr view` for it; one with a kept miss sees the call.
- [x] `accept` repeats a timed-out PR read once and then goes on or refuses as before; a timed-out merge is never repeated
  Proof: tests with a fake `gh` that times out once, twice, and in the merge.
- [x] A command that runs longer than a few seconds says what it is doing
  Proof: a test with a slow fake `gh` finds the progress line on standard error and nothing extra on standard output.
- [x] Docs from BRAID.md `docs` that this change makes untrue are updated, or report.md says none are affected
  Proof: report.md lists each doc checked as updated or unchanged.
- [x] CI's full suite is green on Windows and Ubuntu on the final code (local tests stopped by the user on 2026-12-23)
  Proof: the PR's checks at its head; report.md says that the local gate didn't run.
- [x] report.md written: what changed, why, validation, anything open, with the Impact, Verified and Assumed or not checked sections
  Proof: report.md in the PR.
