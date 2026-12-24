# Report: only BRAID.md's front matter turns the hourly clean on

## What changed

- **The hourly clean's switch** (`src/board/sweep.ts`): `on` counts only as an unindented key between the `---` lines of `BRAID.md`. An example, a code block, a comment, a nested map or a block of text turns nothing on. `off`, an unknown value and a misspelt key count wherever they did. `braid doctor` uses the same reading; its "not on" text now says "in BRAID.md's front matter".
- **The line about a gone folder with its own commit** (`src/braids/remove-worktree.ts`): it now ends `pruning leaves commit <short id> on no branch`, also in the cleanup request (no path).
- **A checkout moved by hand to beside its old place** keeps git's record, braid's record and the branch. The line names the folder, says it may have been moved or copied there, keeps the reason the record is also needed (a commit, staged changes, an unfinished operation, submodule git folders, a lock), and offers `git worktree repair` in it, not `prune`. Only the folders directly beside the recorded place are read (their `.git` file), never a link.
- **The same folder is no longer an orphan** (`src/braids/leftovers.ts`): without this, the run that tells the user to repair the moved folder could also list or remove it as an orphan folder.

## Why

The live check of the early PR #706 found that an example below the front matter turned the hourly clean on, and that the lines about a moved folder didn't help the user keep what they had.

## Validation

- `npm run typecheck` passed (tests included in the type check). No test ran on this computer and the local gate is only the type check; CI's run is the proof.
- Red proof: draft PR #787 holds only the test files on the old code. Its CI result is not read yet. It does not have the orphan assertion or review round 1's test: those have no run on the old code.
- New and changed tests: `test/board-sweep.test.ts` ("clean-sweep: on counts only as a top-level key of the front matter; an off anywhere still wins"), `test/doctor.test.ts` (the hourly sweep line), `test/clean-gone.test.ts` ("a recorded checkout moved by hand keeps git's record, …" for the commit id; "a checkout moved by hand to beside its old place with only an unstaged change …" for the moved folder, and "a checkout moved to beside with work of its own is named with the reason, …" for a commit, staged changes and a lock, added in review round 1, with an unfinished operation and a check that the cleanup request's text has no path added after the re-check). A deleted folder still losing its records is held by the existing "a checkout whose folder is gone and whose work is safe loses its records".

## Docs

- Updated: `docs/board.md` (turning it on and off), `docs/cli.md` (what it never removes), `docs/getting-started.md` (the `clean-sweep` line), `docs/decisions.md` (D0088.3, D0088.5).
- Unchanged: `README.md`, `docs/autonomy.md`, the CLI's help text, `docs/development.md`, `docs/braids-format.md`, `docs/roadmap.md`, `docs/npm-distribution.md`.

## Anything open

- A folder moved anywhere else than beside its old place can't be seen; the docs say so.
- Review suggestions not taken (review of e9af51ff): a moved checkout of an unfinished item's child can end with a line that names neither the move nor the folder, because `clean` asks about the gone folder only when nothing else keeps it, and the folder is no longer listed as an orphan (the folder itself stays); with two copies beside only the first is named; a failing `git rev-list` reads as a commit on no branch (it errs to keeping).

For later items: none

Needs the user: none

## Impact

- components: the board's hourly clean is on only from the front matter; `braid clean` keeps a moved checkout's records and doesn't treat that folder as an orphan; `braid doctor`'s "off" text.
- upgrade: a project whose `clean-sweep: on` is indented or below the front matter is no longer swept.
- docs: the four files above.

## Verified

- The type check passes on the final code: `npm run typecheck`, exit 0.

## Assumed or not checked

- assumed: the new and changed tests pass, and fail on the old code: none has run yet (CI, PR #787 for the old code).
- assumed: the full suite is green on Windows and Ubuntu: CI has not finished.
- inferred: no other test relies on an `on` outside the front matter, or on a moved-beside folder being an orphan: from a search of `test/`.
