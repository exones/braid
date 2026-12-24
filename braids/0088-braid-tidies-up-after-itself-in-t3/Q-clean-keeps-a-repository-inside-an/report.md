# 0088/Q: clean keeps a repository inside an ignored folder

`braid clean` no longer deletes a git worktree or a clone with work in it because it lies in an ignored folder of a finished worktree. The pin import that made #706's CI red is fixed too. PR: https://github.com/exones/braid/pull/748

## What changed

1. **Another worktree of this repository inside the folder keeps it**, whatever its state (`notLinkedWorktree` in `src/braids/remove-worktree.ts`). Once it is gone, the outer one goes at a later run. The terminal names the inner one. The public cleanup request lists the outer folder and says only that a worktree inside would go with it and is to be settled first.
2. **Any other repository inside keeps the folder when it holds work** (`ignoredRepository`). Clean looks for a `.git` in the ignored folders, at any depth, and in every folder with a tracked file; also in those of a submodule and of a repository it finds. Each is judged as a submodule is: uncommitted or new files, a stash, a commit or tag on no remote, or one that can't be read.
   - A worktree of its own outside the folder keeps it too, for a submodule as well: that one's commits lie in the git folder that would go. One whose folder is gone counts only when it is locked.
   - A fresh `git init` without a file or a commit holds nothing.
   - One with everything on its remote goes with the folder.
3. **The same for a half-deleted worktree and an orphan folder** (`src/braids/leftovers.ts`).
4. **CI:** `test/clean-abandoned.test.ts` imports the pin first.

Never looked into: links, `node_modules`, and the root `temp/` (D0154.1 calls it disposable), except in a half-deleted worktree, where nothing is disposable.

## Why

The clean sweep runs every hour with nobody watching, and `git status` says nothing of a repository in an ignored folder. The review of #706 found it (its blocking finding 2).

## The tests

All in `test/clean-inside.test.ts`, 15 tests on real repositories. "Red before" is the proof run on the code before this strand.

| Completion box | Tests | Red before |
| --- | --- | --- |
| Another worktree inside | `a worktree of the repository in an ignored folder keeps the finished worktree around it, clean or not; once it is gone the outer one goes` (by id and whole project, dry and `--yes`) | yes |
| A clone inside | `a clone in an ignored folder keeps the worktree while it holds an uncommitted file` and `… a commit on no remote` (both ways) | yes |
| | `a repository in an ignored folder that has no remote or can't be read keeps the worktree` | yes |
| | `a clone in an ignored folder with everything on its remote goes with the worktree` | no: it went before too |
| Links, `node_modules` | `an ignored link and a node_modules are not looked into: the worktree goes, and what the link points to stays whole` | no: it went before too |

The other nine cover a clone in a clone or a submodule, a submodule in an ignored folder, half-deleted and orphan folders, a folder with a tracked file (two), a worktree of its own outside (two), a fresh `git init` and the root `temp/`. All nine were red before.

## What it costs

Measured on repositories made in the scratch area:

- **Listing the ignored folders:** nothing measurable. The two `git status` calls clean already makes list them (86 to 133 ms before, 88 to 95 ms now).
- **Walking them:** about 0.15 ms a folder; 266 to 357 ms for 2,041 folders.
- **Looking at the folders with a tracked file:** 151 to 191 ms for 4,021 folders (19,800 files), plus 2 to 5 ms to list them. `git status` there takes 118 to 129 ms.

The last two run only when nothing else keeps the folder. An orphan folder costs one more git process, and each repository found a few.

## Validation

Local tests are stopped on this computer: **no test and no local gate ran here**, only `npm run typecheck`. CI ran the tests (Verified, below).

## Docs

- Updated: `docs/cli.md` (what goes with a folder, what keeps it, what is still lost), `docs/decisions.md` (D0085.1, D0085.3, D0154.1).
- Unchanged, searched for `braid clean`: `README.md`, `docs/getting-started.md`, `docs/board.md`, `docs/autonomy.md`, `docs/development.md`, `docs/braids-format.md`, `docs/roadmap.md`, `docs/npm-distribution.md`, the help text in `src/cli.ts`. `docs/board.md` and `docs/braids-format.md` name in brackets what a cleanup request is about; the new reason, another worktree inside, isn't among them.

## Reviews

- https://github.com/exones/braid/pull/748#issuecomment-8012802151, blocking: a repository in a folder with a tracked file, and a clone with a worktree of its own outside. Both fixed.
- https://github.com/exones/braid/pull/748#issuecomment-8013002041, blocking: a folder with another worktree inside no longer reached the cleanup request. It does again.
- https://github.com/exones/braid/pull/748#issuecomment-8013095487, not blocking. Its suggestion, the warning in the request, is in 95fbe2f2.

## Open

- **Still deleted with the folder**, as `docs/cli.md` says: a bare repository, one in a `node_modules`, and any but a worktree of this repository in the root `temp/`.
- **The leak check on Ubuntu:** the first attempt of the final run passed every test there, but the job was red, since the check after the tests found one `braid-home-*` folder left behind. The coordinator reran only that job on the same commit and it passed. The cause isn't known (leftover 2026-12-23-gkvd).
- The PR is larger than the 200 lines expected: the two review rounds added cases.

For later items:

- A shallow clone of a tag (`git clone --depth 1 --branch <tag>`), common in build caches, has no remote-tracking ref, so it keeps the folder around it until someone removes it. Safe, but it could be told from work.
- The bracketed lists in `docs/board.md` and `docs/braids-format.md` could name the new reason.

Needs the user: none

## Impact

- components: `braid clean` and the board's hourly clean keep more: a finished worktree, half-deleted worktree or orphan folder with another worktree or a repository with work inside. The cleanup request can list a folder for these reasons.
- docs: `docs/cli.md` and `docs/decisions.md`, as above.

## Verified

- The code, tests included, type-checks: `npm run typecheck`, exit 0, on the final code.
- CI's full suite is green on the final code, 95fbe2f2: https://github.com/exones/braid/actions/runs/51464575672. Windows 2557 tests, 2554 passed, 0 failed, 3 skipped. Ubuntu, second attempt, 2557 tests, 2553 passed, 0 failed, 4 skipped; the first attempt is under Open. The commit after it changes only `braids/`.
- The new tests are red on the code before: only the test files on 3cb1b1d1 (6db1e2ce, proof PR #747, closed, branch deleted), https://github.com/exones/braid/actions/runs/51463387687. The same 13 tests failed on Windows and Ubuntu, and no other: 13 of the 15 above.
- The times: log, the three `Measured:` entries of this strand.
- How git answers in a broken `.git` folder, and the refs of a shallow clone of a tag: log, the `Found:` entries.

## Assumed or not checked

- not run here: every test, the worker gate, and `braid clean` itself on any real project.
- not shown red on the old code: what the tests got after 6db1e2ce, which is the cleanup request with an unrecorded inner worktree, its warning text, and the locked worktree outside. They are green on the final code only.
- not shown by a red run: that a fresh `git init` goes. That test was red before for its other half, a new file that must keep the folder.
- inferred: the time a whole clean gains. Only the single steps were measured, not a run.
