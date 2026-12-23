`braid clean <n>` now reads T3 over the stored sign-in: `readItem` goes through `readSnapshot` (0097/A), and the `thread show` calls for the item's records and their parents go through `signedShowRunner` (`src/t3/read.ts`), which answers them with `t3_thread_read`. Without the sign-in (or with a test's own runner) the `t3` command line is used as before. Other braids' old records are taken along in the signed read and left alone unless the list shows their thread working; the thread-list filter for them stays only for the command-line fallback (`fallbackReviews`). A read that hit its limit starts no further T3 call and every checkout it can't rule on is kept, as before.

Why: in a big project a dry run of one finished item took 78 s and ended with "T3 didn't answer within 60 s" (the idea sbie case). The first try of the change still fell back to the command line: the signed read waited for a second, project-wide thread list that its records promise made, ran out of its 20 s budget and was cancelled. Now it takes 6 s and the whole dry run 11 s.

Review of bdec9cfd: only T3's `thread_not_found` means "no such thread" now; any other error is no answer, so a no-folder record is kept (0170/B). The same mapping in the signed list read now falls back to the command line. Not taken: the thread detail has no `pendingBackgroundTasks`; clean's running-agent check also goes through `holder`, built from the list rows (which have them), and the `show` status is a second check. Not changed: `memoT3`/`noting` drop the abort signal, so a later call is bounded by the 15 s call timeout.

## The PM's case: clean stopped part-way

1. Does every step after the T3 read have a time limit and progress? **No time limit on any git step or on the delete; progress only partly.**
   - `git worktree list/status/rev-list/...`: `gitSync` with no timeout (`src/commands/clean.ts` `git`, `src/braids/remove-worktree.ts` `git`; `src/braids/gitio.ts` passes one only when asked). `gh` calls have `CALL_TIMEOUT_MS` (`src/board/github.ts`); the record push of `recordDone` (`src/braids/gitbranch.ts`, `git push`) has none.
   - `free()` rename probe (`clean.ts`), `git worktree remove --force` and its one retry after 1.5 s (`removeWorktree`), the new half-deleted delete (`rmSync`, 3 retries), `git worktree prune` (`clean.ts`, folder already gone), local branch delete (`deleteBranchAt`: `update-ref -d`; `git branch -d`/`-D` for a record's branch): none limited. Clean deletes no remote branch.
   - Progress: `removing <path>` before each removal and `still reading, N s` from a worker thread every 4 s of silence (stderr). A caller that captures stderr sees nothing until it ends. Which step hung there was not measured.
2. Did a second `braid clean <n> --yes` finish the job? **No before this PR.** Now yes for a folder left without `.git` whose record still names it and holds only committed or ignored files: folder, record and local branch go (`halfDeletedUnsafe`, `removeWorktree`; `test/clean-leftovers.test.ts`). Kept: uncommitted or untracked files (named), submodules, a lock. Not covered:
   - when `git worktree remove` fails on a held file, git has already dropped the record, so a second run can't finish that one (0097/G, braid clean says what it is doing and stops a stuck step, deletes `.git` first and the record last);
   - a stopped delete that left `.git` shows deletions as uncommitted changes, so it stays;
   - a record already pruned (`git worktree prune`, `git gc`) leaves an untied folder nothing may delete.

Review of bc3df9ff: a half-deleted folder under a lock other than T3's creation lock is kept; every `git status` of a worktree and its submodules passes `--untracked-files=all`, so `status.showUntrackedFiles=no` no longer hides files from the removal; `clean` no longer runs `git worktree prune`, which dropped the records of other half-deleted folders, and drops only the record of the folder that is gone (`dropGoneRecord`; skipping the prune, as suggested, would have left a removed worktree's branch "checked out"). On the half-deleted path nothing is disposable (also `temp/` and empty files), and config and index flags can't hide a change: the user's `core.excludesFile` is replaced, `core.ignoreStat`, `core.fsmonitor`, `core.untrackedCache` are off, `assume-unchanged` and `skip-worktree` are cleared in a copy of the index. `.git/info/exclude` and the folder's own `.gitignore` files still count as ignoring.

Validation: two new tests in `test/clean-item.test.ts` (a fake MCP client that counts its calls, a counting `t3` runner); the quick gate.

Docs checked: `docs/cli.md` (updated: what `braid clean <number>` reads and how the limit works), `README.md`, `docs/getting-started.md`, `docs/board.md`, `docs/autonomy.md`, `docs/development.md`, `docs/decisions.md`, `docs/braids-format.md`, `docs/roadmap.md`, `docs/npm-distribution.md` (unchanged), the CLI help text (unchanged: no usage changed).

Test picker: the suggestion was 121 of 175 files (`coordinate.ts` and `clean.ts` are shared); I ran the suggestion as given with `npm run verify`, none added or dropped.

Open (from the PM's case, to file): give clean's git steps and the delete a time limit with a line saying which step hit it, and print progress before each git step; treat a `.git`-still-there half delete (deletions only, clean started the removal) by writing a removal marker before removing.

Kept names are not published: clean's line in the terminal names the files (five, then the count) and a lock's words; the cleanup request on the public `braid-requests` gets the same reason with only the count ("holds 7 uncommitted or untracked files"), "its worktree is locked", or no system message, from a public variant of each such reason (`publicWhy` in `remove-worktree.ts`, handed over from the check workers), not cut out of the text. The request is the only place clean's reason goes: `recordMergedDone` writes no reason, and clean sends no notification, log entry or PR comment (`rg "worktreeKept|removeWorktree|syncCleanupRequest" src`).

Open: the first dry run of the whole `braid clean` (no item) is unchanged: it still reads the whole project. Not changed: `held-moves` still reads with the command line.

Decisions: signed in, `readItem` waits for the sign-in read before it starts the blocking GitHub and git reads, because the read only runs when the event loop does and a minute of blocked loop used up its budget; the cost is the T3 time (about 6 s) in series.
User decision (request lazy-forest-nsjl, 2026-12-22): "A. Yes, delete ignored files too, as a normal clean does". The half-deleted delete stays, ignored files included, with no extra listing of files such as `.env`.
For later items: on a whole worktree, `assume-unchanged` or `skip-worktree` can hide a modification from `git status`, and `git worktree remove --force` deletes it (as before this PR; the half-deleted path clears the flags). Also: the fallback (command line) read of the others' old records is still one `thread show` each when there is no sign-in; a list-based filter over the CLI's own `thread list` would spare them.
Needs the user: none

## Impact

- components: `readItem` (used by `clean`, `accept`, `done`-style reads of one braid; found with `rg readItem src`) now takes the sign-in when there is one, as the other commands do since 0097/A; `readSnapshot` has a new optional `fallbackReviews`; `src/t3/read.ts` has the new `signedShowRunner`; callers that pass their own runner and no `signIn` behave as before (tests).
- components: `removeWorktree`/`worktreeKept` (callers: clean, sweeps, `rg "worktreeKept|removeWorktree" src`) no longer run `git worktree prune` after a removal, nor does `clean` for a folder already gone (`dropGoneRecord`); all their `git status` calls list every untracked file.
- docs: `docs/cli.md` (`braid clean <number>`, the half-deleted row).
- install: none.
- upgrade: none; no stored data or format changes.

## Verified

- Gate: `npm run verify` (the picker's suggestion) on the last code commit 3d9927c68: 1639 tests, 1639 pass, 0 fail (`~/.braid/artifacts/agento/0097/gate-b5.log`); then, after the public-reason change, only the files it reaches (no gate): `node --test --test-concurrency=1 test/clean-leftovers.test.ts test/clean-request.test.ts`: 41 tests, 41 pass, 0 fail (`~/.braid/artifacts/agento/0097/names.log`); CI runs the rest.
- Half-deleted worktree: `test/clean-leftovers.test.ts`, "a clean stopped part-way through a delete is finished by the next run": dry run removes nothing; `--yes` removes the folder, record and branch; the folder with an untracked file stays.
- A locked half-deleted worktree is not touched: folder, record, lock and local branch are there afterwards: "a half-deleted worktree under a lock other than T3's…".
- A half-deleted folder with uncommitted or untracked files is kept and they are named: "keeps modified and staged files, whatever git's config or index flags hide" (modified, staged, `--assume-unchanged`, `--skip-worktree`, `core.ignoreStat`) and "keeps untracked files that are not ignored…" (a user config with `core.excludesFile` ignoring the file and `status.showUntrackedFiles=no`; `temp/` and an empty file; seven files: five named and "(7 in all)").
- `status.showUntrackedFiles=no` in a whole and a half-deleted worktree: "untracked files are seen whatever…".
- The public request names no file and no lock words, the terminal does: "the public cleanup request counts the kept files…" in `test/clean-leftovers.test.ts` (fails with the public variant taken out of `need`).
- A folder that is gone loses only its own record: "the prune for a folder that is gone leaves a half-deleted folder its record".
- Only the item's records and their parents are read, over the sign-in, with no `t3` call: `test/clean-item.test.ts`, "signed in reads only the item's records…": reads `coord`, `rev1`, `rev2`; six old records of braid 0002 get no read. Its control, the same run without the sign-in, asks the command line about all six old records (the old walk).
- After the limit no T3 call starts, the run ends and keeps the checkouts: the test "after the T3 limit starts no T3 call…" (limit 100 ms, a runner and a sign-in that never answer; 0 command-line calls and no MCP call after the limit, "T3 could not be read", nothing removed).
- Timing, the big other project (log entries Measured 2026-12-22 and Found), a dry run of a finished item, signed in, CPU load 100 %, 188 records in `.braid/reviews.json`, each run once, nothing removed:

| | Wall time | T3 |
| --- | --- | --- |
| before: installed braid (main) | 78 s | didn't answer within 60 s, checkout kept |
| after, first try (read waited for the second list) | 75 s | fell back to the command line, 87 s, limit hit |
| after, this branch | 11 s | 6.0 s via the sign-in, readable |

## Assumed or not checked

- assumed: the PM case's hang was in the removal; not measured, not reproduced.
- assumed: `t3_thread_read` gives `relationshipToParent`, `parentThreadId`, `worktreePath` and `branch` for a recorded thread as `thread show` does (the board's read relies on the same fields; the clean tests use a fake that gives them); not compared field by field on live data.
- not checked: `--yes` in the big project (only dry runs allowed there); the `--yes` path uses the same reads, tested only against fakes.
