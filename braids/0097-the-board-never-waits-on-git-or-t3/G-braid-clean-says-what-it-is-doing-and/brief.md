---
id: '0097/G'
title: "braid clean says what it is doing and stops a stuck step"
status: Planned
labels: ["kind:story", "tier:M"]
dependencies: ['0097/B', '0097/U']
order: 55
---

## Goal

`braid clean` names the step it is on, and no step can hang it for half an hour: git calls and the record push have a time limit, and a folder delete that stops making progress is given up in a state the same command finishes. In another project a `clean --yes` printed nothing useful for over 30 minutes and was stopped with a worktree half deleted (leftover 5rby; the PM's choice of behaviour, 2026-12-22).

Expected size: about 200 lines in 5 files.

## Start here

- `src/braids/remove-worktree.ts`: `removeWorktree`'s `attempt` runs `git worktree remove --force` through `gitSync`, with no limit; git reports no progress and deletes in its own order, so `.git` may go first or last. The half-deleted path (0097/B) deletes the folder, then its record, with `rmSync`.
- `src/commands/clean.ts`: `progress("removing …")`, the `still reading, N s` line, the branch deletes, `recordMergedDone` (the push of the record).
- 0097/B's report.md: every step after the T3 read, with its limit and output.
- `src/braids/gitio.ts`: `gitSync`'s and the async runner's `timeout`.

## Change

- Every step prints what it does before it starts (reading T3, checking a folder, deleting a folder, deleting a branch, pushing the record), and the repeated line names that step instead of `still reading`.
- Git reads and the push of the record get a time limit in line with 0097/A's; a step that hits it is named with its limit, and what it was about is kept.
- A folder delete has no total limit. After about 2 minutes in which nothing more was deleted it stops, keeps the git record, and prints that the same command finishes it.
- For that to be true, braid deletes the checked folder itself in a fixed order: the checks as today, then the folder's `.git` file, then the rest, then the record. A stop at any point after the checks then leaves the state 0097/B finishes. A worktree with submodules can't be finished that way today: keep `git worktree remove` for it, or say in report.md what was chosen and why.
- `src/commands/clean.ts`: `memoT3` and `noting` pass the runner's options (`signal`) on; today they drop them, so a `t3` process already running isn't stopped when the T3 read hits its limit (0097/I's review).
- The T3 answers a dry run got over the sign-in are kept when the 20 s budget runs out, and no thread is asked twice; today they are thrown away and the `t3` command line starts over (`readSignedIn` in `src/t3/read.ts`; found by the worker of #732). The reads of recorded threads after it get a total limit too. Each checkout kept because its thread wasn't reached is named with that reason, never silently (the PM, 2026-12-23).
- From the live check of #732 (the PM, 2026-12-23): `docs/cli.md` says a link counts "whatever it points at", which isn't true for a new folder that holds only a junction; correct the sentence to what the code does. T3 calls already running when clean's 60 s limit is reached add up to 28 s: they end at the limit too.
- From the live check of #778 (the PM, 2026-12-24; leftover 2026-12-24-gpmi): in the lookup of merged pull requests for many branches at once, an answer of `"nodes": [null]` with an error beside it is read as "no merged PR"; it counts as unanswered, so clean removes nothing, as `docs/cli.md` says. And `clean --yes` prints `removing <folder>` for folders it then keeps: until the last checks passed it says `checking <folder>`.
- Shared: `src/braids/remove-worktree.ts` (clean, and every other caller of `removeWorktree`).

## Already decided

- The PM (2026-12-22): the behaviour above; a better one may be proposed if the code says otherwise (stop with a proposal, don't build it).
- What clean may remove doesn't change: `worktreeUnsafe`, `notLinkedWorktree` and the half-deleted checks of 0097/B stay as strict as they are.
- 0088 (braid tidies up after itself in T3) takes leftovers m735 (a stopped removal that left `.git`) and cfys (folders whose record is gone), and also edits `src/commands/clean.ts`: smallest diff there.

## Out of scope

- m735 and cfys; the T3 read itself (0097/A, 0097/B), except its limits and what it keeps when one is hit, as above.

## Completion

- [x] Every step of a clean is named before it starts, and a slow one is repeated under its own name
  Proof: tests with a slow fake for the T3 read, the folder delete, a branch delete and the record push each see that step's name; none sees `still reading` outside the T3 read.
- [x] A git call or record push that hangs ends at its limit, is named, and nothing it was about is lost
  Proof: tests with a hanging git and a hanging push, limit shortened; the item's checkout, branch and record are still there after the hung read, and the next run finishes after the hung push.
- [x] A `t3` process still running when clean's T3 read hits its limit is stopped
  Proof: a test with a T3 runner double that never answers sees its `signal` aborted at the shortened limit; it fails with today's wrappers.
- [x] When T3's budget runs out, clean uses the answers it has, asks no thread twice, and names each checkout it keeps because its thread wasn't reached
  Proof: a test with more recorded threads than the shortened budget covers: the answered ones are judged, the rest are named with that reason, and the calls are counted.
- [x] A lookup of many branches that answers one of them with `null` and an error counts as unanswered, and `removing <folder>` is printed only for a folder whose checks all passed
  Proof: a test with that answer sees clean refuse and remove nothing, and one with a folder kept by a late check sees no `removing` line for it; both fail before the change.
- [x] A folder delete that keeps deleting is never stopped; one without progress stops after the limit, and the same command finishes it
  Proof: tests on a temp repo: a slow delete that outlasts the limit completes; a stuck one stops with the message and the git record kept, and a second clean removes the folder, the record and the local branch. The stop is tried right after `.git` is deleted and in the middle of the folder.
- [x] No folder with work is deleted that clean keeps today
  Proof: the existing tests of `remove-worktree.ts` and clean pass unchanged, except those that name the old progress text; a test shows `.git` is deleted only after every check passed.
- [x] Docs from BRAID.md `docs` that this change makes untrue are updated, or report.md says none are affected
  Proof: report.md lists each doc checked as updated or unchanged.
- [x] CI's full suite is green on Windows and Ubuntu on the final code (local tests stopped by the user on 2026-12-23)
  Proof: the CI runs of the PR's head, linked in report.md.
- [x] report.md written: what changed, why, validation, anything open, with the Impact, Verified and Assumed or not checked sections
  Proof: report.md in the PR.

## Plan

- Steps: `step()` in clean prints each line and renames the heartbeat (`still <step>, N s`); `removeWorktree` calls `onDelete` after the last check, so `checking` comes before and `removing` only then.
- Limits: 60 s on clean's git calls (`withGitLimitAsync`; a late call keeps what it judged); the record push keeps its 60 s limit.
- Delete: braid's own child process (`delete-folder.js`), stall 120 s; disposable files first, then `.git`, then the rest, ignore files last; submodules and locked stay with `git worktree remove`.
- T3: options passed through; a signed read out of budget returns what it has (clean only); later shows have a total limit.
- Null node in the PR lookup counts as unanswered; `docs/cli.md`.
