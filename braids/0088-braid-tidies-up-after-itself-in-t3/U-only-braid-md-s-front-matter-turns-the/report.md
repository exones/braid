# Report: only BRAID.md's front matter turns the hourly clean on

## What changed

- **The hourly clean's switch** (`src/board/sweep.ts`): `on` counts only as an unindented key between the `---` lines of `BRAID.md`. An example, a code block, a comment, a nested map or a block of text turns nothing on. `off`, an unknown value and a misspelt key count wherever they did. `braid doctor` uses the same reading; its "not on" text now says "in BRAID.md's front matter".
- **The line about a gone folder with its own commit** (`src/braids/remove-worktree.ts`): it now ends `pruning leaves commit <short id> on no branch`, also in the cleanup request (no path).
- **A checkout moved by hand to beside its old place** keeps git's record, braid's record and the branch. The line names the folder, says it may have been moved or copied there, keeps the reason the record is also needed (a commit, staged changes, an unfinished operation, submodule git folders, a lock), and offers `git worktree repair` in it, not `prune`. Only the folders directly beside the recorded place are read (their `.git` file), never a link.
- **The same folder is no longer an orphan** (`src/braids/leftovers.ts`): without this, the run that tells the user to repair the moved folder could also list or remove it as an orphan folder.

## Why

The live check of the early PR #706 found that an example below the front matter turned the hourly clean on, and that the lines about a moved folder didn't help the user keep what they had.

## Validation

- Final code 89763533, CI's full suite: Ubuntu 2766 tests, 2762 pass, 0 fail, 4 skipped (https://github.com/exones/braid/actions/runs/51530508327/job/159255453411); Windows 2766 tests, 2763 pass, 0 fail, 3 skipped (https://github.com/exones/braid/actions/runs/51530508327/job/159255453167). The run belongs to #706, whose head is that commit.
- Before `main` was merged, at 3fcaf5c0, CI was green on both systems: https://github.com/exones/braid/actions/runs/51523852536
- The local gate and local tests did not run (stopped by the user on 2026-12-23). Only `npm run typecheck` ran here.
- Red proof, draft PR #787 with only the test files on the old code: Ubuntu 2744 tests, 2736 pass, 4 fail, 4 skipped (https://github.com/exones/braid/actions/runs/51522953430/job/159230838847); Windows 2744 tests, 2736 pass, 5 fail, 3 skipped (https://github.com/exones/braid/actions/runs/51522953430/job/159230839234). The four are the new tests; the fifth on Windows is "the board serves the braid favicon files" (ECONNRESET), unrelated, the known leftover 2026-12-24-wqop. Tests and assertions added after #787 (the orphan line, review round 1's moved folder with work of its own, the `braid-requests` tests) have no run on the old code.
- New and changed tests: `test/board-sweep.test.ts` ("clean-sweep: on counts only as a top-level key of the front matter; an off anywhere still wins"), `test/doctor.test.ts` (the hourly sweep line), `test/clean-gone.test.ts` ("a recorded checkout moved by hand keeps git's record, …" for the commit id; "a checkout moved by hand to beside its old place with only an unstaged change …" for the moved folder; "a checkout moved to beside with work of its own is named with the reason, …" for a commit, staged changes, an unfinished operation, a lock and the pathless cleanup text), `test/artifacts-prune.test.ts` (a text or an event only on the earlier `braid-requests` still cites and dates, after the merge of `main`). A deleted folder still losing its records is held by the existing "a checkout whose folder is gone and whose work is safe loses its records".
- Reviews: e9af51ff blocking (https://github.com/exones/braid/pull/788#issuecomment-8022984727), fixed; 3fcaf5c0 nothing blocking (https://github.com/exones/braid/pull/788#issuecomment-8023059711); with `main` merged, 293493fb nothing blocking (https://github.com/exones/braid/pull/706#issuecomment-8024050978). The commits after it get a re-check, still to come.
- Live check by the PM at 89763533: passed. Three small text faults are leftovers 2026-12-24-efra, 2026-12-24-b1cn and 2026-12-24-gxrf, for a later PR.

## Docs

- Updated: `docs/board.md` (turning it on and off), `docs/cli.md` (what it never removes; "Cited files stay" says `braid-records`), `docs/getting-started.md` (the `clean-sweep` line), `docs/decisions.md` (D0088.3, D0088.5).
- Unchanged: `README.md`, `docs/autonomy.md`, the CLI's help text, `docs/development.md`, `docs/braids-format.md`, `docs/roadmap.md`, `docs/npm-distribution.md`.

## Anything open

- A record locked by hand that also holds a commit on no branch still gets the line with `git worktree unlock` and `prune` that doesn't name the commit: the lock is the reason it gives. The same for a folder whose drive looks away.
- A folder moved anywhere else than beside its old place can't be seen; the docs say so.
- Review suggestions not taken (review of e9af51ff): a moved checkout of an unfinished item's child can end with a line that names neither the move nor the folder, because `clean` asks about the gone folder only when nothing else keeps it, and the folder is no longer listed as an orphan (the folder itself stays); with two copies beside only the first is named; a failing `git rev-list` reads as a commit on no branch (it errs to keeping).

For later items: none

Needs the user: none

## Impact

- components: the board's hourly clean is on only from the front matter; `braid clean` keeps a moved checkout's records and doesn't treat that folder as an orphan; `braid doctor`'s "off" text.
- upgrade: a project whose `clean-sweep: on` is indented or below the front matter is no longer swept.
- docs: the four files above.

## Verified

- The full suite is green on Windows and Ubuntu on the final code 89763533: the two job links and counts under Validation; log, `Measured:` of 2026-12-24.
- The new tests fail on the old code: the red-proof jobs of #787 under Validation (four new tests on both systems).
- The product as built does what this report says: the PM's live check at 89763533, passed.
- The type check passes: `npm run typecheck`, exit 0.

## Assumed or not checked

- assumed: the tests and assertions added after #787 would fail on the old code: they have no run there.
- assumed: nothing in the commits after 293493fb needs a change: their re-check is still to come.
- inferred: no other test relies on an `on` outside the front matter, or on a moved-beside folder being an orphan: from a search of `test/` and the green full suite.
