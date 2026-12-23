---
id: '0088/O'
title: "clean keeps what it can't be sure about: the live check's findings"
status: Planned
labels: ["kind:task", "tier:L"]
dependencies: ['0088/N']
order: 34
---

## Goal

What braid does by itself never takes something it can't be sure about. The PM's live check of the early PR #706 (the hourly clean and its safety rules), at 1838c44f, failed: clean removed an open idle thread's folder when T3's data had another shape, a cut-off BRAID.md didn't stop the hourly clean, and the board archived subagents that weren't finished. After this strand each of these reads as "keep" or "don't run", with the reason said.

Expected size: about 400 lines in 15 files, tests and docs included.

## Start here

- `src/t3/thread-folders.ts`: `readStoredThreads` (its shape check looks only for a missing key), `busyOf`, `childGoesOn`; `src/t3/store.ts`.
- `src/board/sweep.ts`: `sweepSetting`, `sweepOff`, `sweepCounts`, `cliSweep`. `src/braids/frontmatter.ts` reads front matter.
- `src/board/orphans.ts`: which subagents of a deleted thread the board archives (0088/E); its caller in `src/board/tidy.ts`.
- `src/commands/clean.ts`: `endingOf` and its `closed` uses.

## Change

Blocking findings:

1. **T3's data in another shape.** In `readStoredThreads`, a `worktreePath` that is neither a string nor null makes the whole read "can't tell", as a missing key does, so every folder stays. Go through every other field read there (parent and relationship, `archived_at` and `deleted_at`, the project's folder, a session's `cwd`, run, turn and item statuses, `workspacePreparation`, pending tasks, a scheduled task's `enabled`, `next_run_at` and type) and make each unexpected type keep, never free, a folder. An empty string or a relative path as `worktreePath` counts as unexpected too. List every field in report.md with what an unexpected value does.
2. **A broken BRAID.md.** The hourly clean doesn't start when BRAID.md, in the main checkout or on `origin/<main>`, is empty, has no front matter, has front matter that isn't closed or can't be parsed, or has a key that looks like a misspelt `clean-sweep` (`clean_sweep`, `cleansweep`, `clean-sweeps`, a letter off), whatever its value. The same when the project has no BRAID.md in either place. The board says why, as it does for `off` today, and so does `braid doctor`. A file missing in one place and good in the other stays as now. This is about the sweep only: other readers of BRAID.md don't change.
3. **Archiving follows clean's rule.** The board archives a subagent of a deleted thread only when `busyOf`'s signs show nothing going on for it and its own subagents: no scheduled wake-up, pending background task, running tool call, command or subagent, owed result or open question, and no run status braid doesn't know. One rule in one place, used by both; when the read can't tell, nothing is archived.

Decided by the PM, 2026-12-23:

4. **An open item's folder stays.** An item whose PR was closed without a merge keeps its worktree, its local branch and its children's checkouts until it is Done or Dropped. Clean says so in its reason. Correct `docs/cli.md`, the help text and `docs/decisions.md` (0088/G decided otherwise).

Small ones, each only if it is a few lines; otherwise a line under "For later items:" in the report that stands on its own:

5. The hourly clean's log line names what it removed (item or folder name, branch), not only the counts; cut a long list with "and n more". It is the local log: nothing of it goes to GitHub.
6. A checkout holding an ignored junction (a linked `node_modules`) is emptied, but its folder stays, is then listed as an orphan, counts twice, and no later run removes it. Remove the link itself, never what it points to, then the folder. The junction's target staying intact is the first thing to test.
7. `braid clean`'s output says that files git ignores go with the folder.
8. `braid doctor` counts an artifact folder twice when its prune was stopped half-way and finished later.
9. From 0088/N's review: the `skip-worktree` check in `src/braids/remove-worktree.ts` takes every `lstat` error as "not on disk"; only `ENOENT` and `ENOTDIR` say that, any other keeps the checkout. And a test that a new file which can't be read by its name keeps the folder (`realChanges`).

Tests the live check could not run, in CI: T3 hanging without an answer (its command line, and the signed-in client), and an empty and a cut-off database, for clean and for the archiving: nothing is removed or archived.

## Failure modes

- A shape check that is too strict keeps everything for ever: the shapes of the T3 version in use must pass. Check with a read-only query on the real database which types each field has today, and report the counts only.
- A stricter BRAID.md check stops the sweep in every project: the BRAID.md files braid writes (the template) and this repository's own must pass, in LF and CRLF, with and without a BOM.
- The archiving query runs on every tidy round: it must not read all threads each time when there is no candidate.
- Removing a junction with a recursive delete can empty its target: use the call that removes only the link.

Regression tests: one per numbered change, each red on the code before this strand.

## Already decided

- The PM, 2026-12-23: change 4, "the rule for the user is simple and the cost is only disk space"; archiving counts as blocking because it touches living work.
- The coordinator, 2026-12-23: a project with no BRAID.md at all isn't swept: nobody there could have turned it off.
- `main` (0187) changed what counts as work in `src/board/tidy.ts` (`working`: a pending background task counts only while it is live). That rule is for settling; archiving can't be undone for running work, so change 3 keeps the stricter one.
- 0097/B (braid clean ends in seconds, PR #656) changes `src/commands/clean.ts`, `src/braids/remove-worktree.ts` and `src/t3/read.ts`, 0097/J `src/board/t3-mcp.ts` and `src/t3/read.ts`: move no code there.
- Local tests are paused by the user since 2026-12-23: only `npm run typecheck` here, CI runs the tests. The PM, the same evening: this PC's virus protection cut it off the network because of processes being run and killed. So stop no process, list or watch no processes, no command loops, no bursts of parallel commands, no clean dry run over a whole project; change 1's look at the real database is one read-only query. A red run on the old code comes from a draft PR with only the test files, as 0088/N did it.

## Out of scope

- A whole-project comparison with `main`, repeated kills of the artifact prune, a run by hand on Linux: name them in report.md as not run.
- Making `clean-sweep` off by default (the user decides at #706's merge).

## Plan

1. `src/t3/thread-folders.ts` and `store.ts`: every field read there is checked for the type and words T3 writes today (counted with one read-only query); anything else is "goes on" or "can't tell".
2. `src/board/orphans.ts` picks the candidates from the threads table alone, then asks `childGoesOn` of `thread-folders.ts` for each.
3. `src/board/sweep.ts`: `sweepOff` also names a missing, broken or misspelt BRAID.md; the log line names what went.
4. `src/commands/clean.ts`: a closed PR's item that isn't Done or Dropped is skipped with its reason; the ignored-files line.
5. `src/braids/remove-worktree.ts`: leftover links go with `unlink`, never a recursive delete; `isFile` trusts only ENOENT and ENOTDIR. `src/braids/pruned-record.ts`: one entry for a prune that was stopped and finished.
6. Tests per change, docs, CI; then the tests alone on the old code in a draft PR.

## Completion

- [x] A thread whose folder has an unexpected type keeps every folder, and so does each other field in change 1
  Proof: a test per field, red on the code before; the table in report.md.
- [x] No hourly clean starts on an empty, unparsable or cut-off BRAID.md, a misspelt `clean-sweep` key, or no BRAID.md, and the reason is said; the template's and this repository's BRAID.md still pass
  Proof: a test per case through `sweepOff` and the sweeper, red on the code before for the cases that swept.
- [x] A subagent with any sign of going on isn't archived, and none is when the read can't tell
  Proof: a test per sign (scheduled wake-up, background task, tool call, unknown run status), red on the code before.
- [x] An item whose PR closed without a merge keeps its worktree, branch and children's checkouts until it is Done or Dropped
  Proof: a test through `braid clean --yes` in a scratch repository, red on the code before.
- [x] An empty or cut-off database, or one that can't be read, removes and archives nothing; with only T3's command line hanging, only merged, clean worktrees of a merged item (its old review checkout included) or a merged planning branch go, when the database shows no thread there (D0159.1), and clean says that the database decided
  Proof: tests that CI ran, named in report.md.
- [x] Changes 5 to 9 are done, or noted under "For later items:" with why
  Proof: a test for each one done, the target of the junction intact.
- [x] Docs from BRAID.md `docs` that this change makes untrue are updated
  Proof: report.md lists each doc checked as updated or unchanged.
- [x] CI's full suite is green on Windows and Ubuntu on the final code (local tests stopped by the user on 2026-12-23)
  Proof: the link to that run in report.md, which also says that the local gate didn't run.
- [x] report.md written: what changed, why, validation, anything open, with the Impact, Verified and Assumed or not checked sections
  Proof: report.md in the PR.
