# 0088/N: clean sees new files whatever git is set to

## What changed

- Both `git status --porcelain` calls in `src/braids/remove-worktree.ts` pass `--untracked-files=all` (the lines of 0097/B, PR #656). New files keep a worktree or submodule also with `status.showUntrackedFiles=no`. With `all` a new folder holding only empty files no longer keeps a worktree, as the empty-file rule says; an untracked nested repository is still listed as its folder and keeps it.
- A folder git can't open (Windows: a path past 260 characters without `core.longpaths`; elsewhere no read permission) is now a reason to keep: `status` and `add -A` exit 0, only warn, and leave the file out. This covers the worktree, its submodules and, in `src/braids/leftovers.ts`, orphan folders, where the file would have been deleted as part of a folder that "matches origin".
- A worktree or submodule with files marked assume-unchanged, which `core.ignoreStat=true` does to every file git writes, is kept: `status` doesn't look at them.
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

Local tests were paused by the user (2026-12-23): **no test was run here**, not the new ones either. CI on the pushed head is the only test run, and nothing has shown that the new tests fail on the code before this strand. The queued gate run was cancelled before it got a slot.

New tests: `test/clean-leftovers.test.ts` (hidden new files and nested repository, `core.ignoreStat`, a folder git can't open), `test/clean-abandoned.test.ts` (the orphan with such a folder), `test/clean-submodules.test.ts` (a submodule set not to show new files), with `test/support/unopened.ts`.

## Docs

- `docs/cli.md`: updated (recorded child's local-only commits, detached `t3-*`, what holds a finished folder, hidden files).
- `docs/board.md`: updated (the sweep pushes to `braid-requests`, `off` doesn't stop a running sweep, `--no-pause`).
- `README.md`, `docs/getting-started.md`, `docs/autonomy.md`, `docs/development.md`, `docs/decisions.md`, `docs/braids-format.md`, `docs/roadmap.md`, `docs/npm-distribution.md`: unchanged (searched for the clean, sweep and `--no-pause` wording; the user decided nothing new).

## Open

- The folder-git-can't-open check matches git's English warning (`warning: could not open directory`); a translated git would not be caught.

For later items:
- A new untracked symlink whose target is missing counts as gone and doesn't keep a worktree (`realChanges`); with `--untracked-files=all` this now applies inside new folders too.

Needs the user: none

## Impact

- components: `braid clean` and the board's sweep keep more folders: hidden new files, assume-unchanged files, folders git can't open.
- docs: `docs/cli.md`, `docs/board.md`, the `--no-pause` help line.
- client communication: none for agents; README unchanged.

## Verified

- The settings in the table hide or show work as stated: log, `Found:` of 2026-12-23.
- The code, tests included, type-checks: `npm run typecheck`, exit 0.

## Assumed or not checked

- not run here, local tests paused: every test, new and existing, and the worker gate. Only CI runs them.
- assumed: the new tests fail on the code before this strand; the scratch checks show the git behaviour they rely on, but no test ran against either version.
- not checked: the Linux variant of the unopened-folder tests (`chmod 000`) outside CI.
- inferred: the two status lines merge cleanly with PR #656; they are identical there, and no merge was tried.
