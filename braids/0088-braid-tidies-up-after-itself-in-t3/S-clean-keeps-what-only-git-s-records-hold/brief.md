---
id: '0088/S'
title: "clean keeps what only git's records hold; the hourly clean is off by default"
status: Planned
labels: ["kind:task", "tier:L"]
dependencies: ['0088/R']
order: 37
---

## Goal

`braid clean` no longer loses work that only git's own record of a worktree holds: the commit of a folder that isn't at its place, and a change git holds aside during an unfinished rebase or merge. And the board's hourly clean is off unless a project turns it on. Both hold the early PR #706 back: its live check at 9c3f4843 failed on the first, and the PM decided the second after three live checks that each found a new way to lose work.

Expected size: about 350 lines in 12 files, most of it tests.

## Start here

- `src/braids/remove-worktree.ts`: `dropGoneRecord`, `worktreeRecords`, `headUnsafe`, `worktreeUnsafe`, `submoduleUnsafe`, `halfDeletedUnsafe`.
- `src/commands/clean.ts`: `free` (the in-use check) and the four callers of `dropGoneRecord`.
- `src/braids/leftovers.ts`: a `….braid-probe` folder is left out there.
- `src/board/sweep.ts`: `SWEEP_BY_DEFAULT` and the reasons it gives; `docs/board.md`, "Clean sweep".

## What the live check found

Measured in scratch repositories at 9c3f4843. The removal code for F1 to F4 is the same in `main` (read, not run), so a typed `braid clean --yes` has them too.

| | Found | Here |
| --- | --- | --- |
| F1 | A detached checkout with a stopped rebase: `git status` was empty, and the autostash with an uncommitted change went with the folder | fix, test |
| F2 | The in-use check renames a folder to `<name>.braid-probe`. When it can't rename it back, the first run says "still in use"; the next finds no folder at its place, says "removed" and drops git's and braid's records. The folder's commit is then on no ref and in no worktree | fix, test |
| F3 | The same for a recorded checkout someone moved by hand | fix, test |
| F4 | A commit only the folder's own reflog holds goes | said in the text of #706 and in the docs, not built |

## Change

1. **A record goes only when nothing depends on it (F2, F3).** Before git's record of a worktree whose folder isn't there is dropped, and before braid's own record and the branch go with it, the record is checked: its HEAD is safe by the same rule as a folder's (`headUnsafe`), its index holds nothing HEAD doesn't, it has no operation in progress (2), and no submodule git dirs with something a remote lacks (or simply any: keep). Otherwise the record stays, with a reason that says where the folder was expected and that it may have been moved, and it goes in the cleanup request. One path for all four callers.
   - A record that does go is never reported as a removed checkout: the line says the folder was already gone (moved or deleted) and only its record was dropped. The same line for a recorded child whose folder git doesn't list any more (leftover 2026-12-24-qhtl).
2. **An operation in progress keeps the folder (F1):** a rebase, am, merge, cherry-pick, revert or bisect that isn't finished, or an autostash, by what git keeps in the worktree's own git dir. For the worktree, a half-deleted one, a submodule and a separate repository in an ignored folder alike. The reason names the operation, the public one no path.
3. **A leftover `….braid-probe` folder (F2).** When renaming back fails, `free` tries again for a moment and then says so in its reason, with the folder's present name. At its start a run that removes things looks for `<path>.braid-probe` beside each worktree git lists that isn't at its place, and renames it back; when it can't, the folder and all records stay and the line says so. A dry run only says it. A `.braid-probe` folder that belongs to no listed worktree is reported and kept, never removed.
4. **The hourly clean is off by default:** `SWEEP_BY_DEFAULT` is false, and `clean-sweep: on` in a project's `BRAID.md` turns it on. Off by default is no fault: the board doesn't warn about it, and `braid doctor` says it is off and how to turn it on. Every rule that makes an unsure `BRAID.md` count as off stays. The low-disk note, the leftovers list, `braid doctor` and the archiving of subagents stay on; what they say about the last clean must be true where no sweep ever ran. D0088.3 and the docs follow (`docs/board.md`, `docs/cli.md`, `docs/getting-started.md`).
5. **Docs:** what can't be got back also names a commit only the folder's reflog holds, and a file written in the moment between the last look and the removal.
6. **Only if each is a few lines,** else a line under "For later items:" that stands on its own: a dry run says a locked worktree would go though `--yes` keeps it; a worktree someone made by hand outside the usual folders, on a merged `plan/…` branch, goes.

## Failure modes

- Change 1: a record of a folder deleted by hand after its PR merged must still go, or records pile up for ever. The control shows one.
- Change 1: a drive or share that isn't there looks like a gone folder (`folderAway`); that rule stays.
- Change 3: two cleans at once. One may rename back a folder the other is just probing: neither may then report it as removed.
- Change 2: `BISECT_LOG`, `rebase-merge`, `rebase-apply`, `MERGE_HEAD`, `CHERRY_PICK_HEAD`, `REVERT_HEAD`, `sequencer` and `MERGE_AUTOSTASH` lie in the worktree's own git dir, not in the common one. `ORIG_HEAD`, `FETCH_HEAD` and `AUTO_MERGE` alone mean nothing is in progress.
- Change 4: a test or a project that relied on the default now needs the line. Don't weaken a test: give it `clean-sweep: on`, and add one for the default.

Regression tests: 1, 2 and 3 through `braid clean --yes`, each red on the code before this strand, shown by a draft PR with only the test files, closed afterwards. Each has a control that goes.

## Already decided

- The PM, 2026-12-24: one strand for all of this; the hourly clean is off by default in #706, because "off is the state that loses nothing"; the user can turn the default on later, which is then one small change. A commit only the reflog holds is stated, not kept, if keeping such folders would keep nearly all.
- The coordinator, 2026-12-24, `inferred:` agents amend and rebase in most checkouts, so nearly every reflog holds a commit nothing else has: F4 is stated, not built.
- The text of #706 is the coordinator's.
- The limits on this PC until the PM says otherwise: no local test run, gate or build beyond `npm run typecheck`, not one test file; CI runs the tests; stop no process, list or watch no processes, no command loops or bursts, no clean over a real project, dry run included. The real T3 database is read-only. Never touch drive F:.

## Out of scope

- Which finished threads let go of a folder (0088/L), and half-deleted folders beyond change 2 (0088/I).
- Keeping commits only notes or the reflog of a repository hold (leftover 2026-12-24-jnu4).

## Plan

1. `src/braids/remove-worktree.ts`: one check for git's record of a gone folder (`goneKept`), reached through `worktreeKept` and `removeWorktree` by all four callers, so a gone folder takes the same path as one that is there; `unfinished` for operations in progress, read from the git dir, in the worktree, half-deleted, submodule and nested repository checks and in `goneKept`; the in-use check moves here from `clean.ts` with its rename back.
2. `src/commands/clean.ts`: rename leftover probes back before anything is judged; the "already gone" lines; a dry run names a lock.
3. `src/braids/worktrees.ts`: a gone path compares equal under another spelling of its parent, else a recorded gone folder isn't found among git's.
4. `src/board/sweep.ts`: off by default, without a warning.
5. Tests in `test/clean-gone.test.ts`, each with a control; a draft PR with only the test files shows them red on the old code. Then the docs.

## Completion

- [x] A folder that couldn't be renamed back, and one moved by hand, keep git's and braid's records and the commit while something depends on them; a folder deleted by hand whose work is safe still loses its record, and the line says it was already gone
  Proof: tests that CI ran, named in report.md; the first two red on the code before.
- [x] A leftover `.braid-probe` folder is renamed back by the next run, or kept and reported
  Proof: tests that CI ran, named in report.md, red on the code before.
- [x] A rebase, merge, cherry-pick, revert, am or bisect in progress, or an autostash, keeps the folder
  Proof: a test per operation that CI ran, named in report.md; the stopped rebase with an autostash red on the code before.
- [x] The hourly clean runs only where `BRAID.md` says `clean-sweep: on`, and `braid doctor` says so where it is off
  Proof: tests that CI ran, named in report.md.
- [x] Docs from BRAID.md `docs` that this change makes untrue are updated
  Proof: report.md lists each doc checked as updated or unchanged.
- [x] CI's full suite is green on Windows and Ubuntu on the final code (local tests stopped by the user on 2026-12-23)
  Proof: the link to that run in report.md, which also says that the local gate didn't run.
- [x] report.md written: what changed, why, validation, anything open, with the Impact, Verified and Assumed or not checked sections
  Proof: report.md in the PR.
