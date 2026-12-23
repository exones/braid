# 0088/N: clean sees new files whatever git is set to

## What changed

- Both `git status --porcelain` calls in `src/braids/remove-worktree.ts` pass `--untracked-files=all` (the lines of 0097/B, PR #656). New files keep a worktree or submodule also with `status.showUntrackedFiles=no`. With `all` a new folder holding only empty files no longer keeps a worktree, as the empty-file rule says; an untracked nested repository is still listed as its folder and keeps it.
- A folder git can't open (Windows: a path past 260 characters without `core.longpaths`; elsewhere no read permission) is now a reason to keep: `status` and `add -A` exit 0, only warn, and leave the file out. This covers the worktree, its submodules and, in `src/braids/leftovers.ts`, orphan folders, where the file would have been deleted as part of a folder that "matches origin".
- A worktree or submodule with files marked assume-unchanged, which `core.ignoreStat=true` does to every file git writes, is kept: `status` doesn't look at them. So is one with a `skip-worktree` file that is on disk; a sparse checkout's skipped files aren't there, so it still goes.
- `status` and the orphan check's `add -A` run with `LC_ALL=C`, so git's warning is found whatever the user's language is.
- From the review: `realChanges` uses `lstat`, so a link is never an empty file (with `--untracked-files=all` a new folder holding only a link to nothing or to an empty file would have been removed), and an entry that can't be looked at keeps the folder.
- Docs: `docs/cli.md`, `docs/board.md` and the `--no-pause` help line in `src/cli.ts`.

## Why

The board runs `braid clean --yes` by itself every hour; a setting that hides work let it delete that work.

## Other git settings checked

Scratch repositories, git 2.55 on Windows.

| Setting | Result |
| --- | --- |
| `status.showUntrackedFiles=no` | hid a new file; fixed |
| `core.ignoreStat=true` | hid a changed tracked file, also with `-c core.ignoreStat=false` afterwards; fixed |
| `core.longpaths=false` | hid a new file past 260 characters, in `status` and in the orphan check's `add -A`; fixed |
| `core.excludesFile` | hides only what it ignores; left |
| `core.untrackedCache=true` | a new file in an empty folder still showed; left |
| `core.sparseCheckout` (orphan check) | `add -A` exits 1 for a file outside the cone, so the folder is kept; left |
| `core.ignoreCase=true` | on a case-sensitive folder hid `A.txt` beside `a.txt`. It takes forcing the setting against the file system; left |
| `core.checkStat`, `core.trustctime` | a same-size rewrite with the old modification time is missed, also with the default settings on Windows; left |

## Validation

Local tests were stopped by the user (2026-12-23): **no test and no local gate was run here**; the queued gate run was cancelled before it got a slot. The tests ran only in CI (Verified, below).

New tests: `test/clean-leftovers.test.ts` (hidden new files and nested repository, `core.ignoreStat`, a folder git can't open, a new folder holding only a link, `skip-worktree` with a sparse checkout), `test/clean-abandoned.test.ts` (the orphan with a folder git can't open), `test/clean-submodules.test.ts` (a submodule set not to show new files), with `test/support/unopened.ts`. The unopened-folder tests take the system and global git config out and check that git warns there.

## Docs

- `docs/cli.md`: updated (recorded child's local-only commits, detached `t3-*`, what holds a finished folder, hidden files).
- `docs/board.md`: updated (the sweep pushes to `braid-requests`, `off` doesn't stop a running sweep, `--no-pause`).
- `README.md`, `docs/getting-started.md`, `docs/autonomy.md`, `docs/development.md`, `docs/decisions.md`, `docs/braids-format.md`, `docs/roadmap.md`, `docs/npm-distribution.md`: unchanged (searched for the clean, sweep and `--no-pause` wording; the user decided nothing new).

## Reviews

- [First review](https://github.com/exones/braid/pull/710#issuecomment-7992219139): three blocking findings (links, the tests' git config, translated git), all fixed, with the `skip-worktree` and `git worktree lock` suggestions.
- [Re-check at 168699f9](https://github.com/exones/braid/pull/710#issuecomment-8005754933): nothing blocking.

## Open

- Nothing in this strand.
- #656 (0097/B) also changes `git()` in `remove-worktree.ts`: its `gitSync` line now conflicts with this PR's `LC_ALL=C`, and the merge must keep both.

For later items (the coordinator puts them in the next strand):
- `isFile` counts any `lstat` error as "not on disk", so a `skip-worktree` file that can't be looked at doesn't keep the folder.
- No test covers the `catch` in `realChanges` (on Linux a new file with a name that isn't UTF-8 would).

Needs the user: none

## Impact

- components: `braid clean` and the board's sweep keep more folders: hidden new files, assume-unchanged and on-disk `skip-worktree` files, new links, folders git can't open.
- docs: `docs/cli.md`, `docs/board.md`, the `--no-pause` help line.
- client communication: none for agents; README unchanged.

## Verified

- The settings in the table hide or show work as stated: log, `Found:` of 2026-12-23.
- The code, tests included, type-checks: `npm run typecheck`, exit 0.
- CI's full suite is green on the final code, 168699f9 (https://github.com/exones/braid/actions/runs/51415750742): Windows 2141 tests, 2140 passed, 0 failed, 1 skipped; Ubuntu 2141 tests, 2137 passed, 0 failed, 4 skipped. The link test passed on both.
- The new tests fail on the code before this strand (65397880 with the PR's test files, de07f814, proof PR #712, closed): https://github.com/exones/braid/actions/runs/51330790725, Windows 2141 tests, 2116 passed, 24 failed, 1 skipped; Ubuntu 2141 tests, 2113 passed, 24 failed, 4 skipped. The same 24 on both, all from this PR's tests:
  - `keep: an orphan with a new file in a folder git can't open, though the files it can read match a commit on origin`
  - `new files keep the folder where git is set not to show them, and so does a nested repository`
  - `a change git is set not to look at (core.ignoreStat) keeps the folder`
  - `a new file in a folder git can't open keeps the folder`
  - `a changed skip-worktree file keeps the folder; a sparse checkout, whose skipped files aren't there, goes`
  - `kept: an untracked file in a submodule set not to show new files`, and 18 failures that follow it in that one story test (the old code removed the shared worktree).
- The link test passes on the old code, as expected: it listed the new folder as one entry and kept it. It guards the `lstatSync` line in `realChanges`, which `--untracked-files=all` needs.
- An earlier run at a702581d (https://github.com/exones/braid/actions/runs/51330722147) had no failing test but failed the leak check (three temp folders the tests left); 168699f9 removes them.

## Assumed or not checked

- not run here, local tests stopped: every test and the worker gate.
- inferred: the link test fails on this PR's first head, 6e20f0b75, which used `statSync`; no run had both.
- not checked: a translated git; `LC_ALL=C` is by reading.
- inferred: the conflict with PR #656 named under Open; no merge was tried.
