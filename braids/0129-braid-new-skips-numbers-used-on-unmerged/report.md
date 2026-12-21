# 0129 report

`braid new` and `braid strand new` now also treat as taken every number and letter found in the `braids/` folder of any other worktree of the repository, committed or not.

## What changed

- `src/braids/numbers.ts`: `takenIds` reads `braids/` of each worktree from `git worktree list --porcelain` (not the current one), through one shared `readFolder` that ignores a missing or unreadable folder. Header comment updated.
- `test/edit.test.ts`: two tests. A sibling worktree holding an uncommitted `braids/0007-x/` and `braids/0001-y/B-z/` gives `braid new` 0008 and `braid strand new 1` letter C. A worktree whose folder was deleted without `git worktree prune` doesn't stop `braid new`. The remote-branch tests were already there and pass unchanged.
- Docs: `docs/cli.md` (the two rows say what "free" means, including the clone limit), `docs/decisions.md` row D0129.1, dated line in `docs/decisions-history.md`.
- `braid check` duplicate-number warning: left out. Reading `braids/` of 371 refs with one `git cat-file --batch` took 445-500 ms before parsing any tree, at the brief's 0.5 s bound; `braid check` itself already takes about 5.3 s here. The false positive (one braid renamed on two branches) would need slug handling that the brief didn't size.

## Docs checked

README.md, docs/getting-started.md, docs/board.md, docs/autonomy.md, the CLI help text: unchanged (no wording about how numbers are chosen). docs/cli.md, docs/decisions.md, docs/decisions-history.md and docs/braids-format.md (the numbering paragraph): updated. docs/development.md, docs/roadmap.md, docs/npm-distribution.md: unchanged.

## Impact

`takenIds` is used only by `newBraid` and `newStrand` in `src/commands/edit.ts`. Users of those commands now skip numbers held in sibling worktrees, and the cost is one `git worktree list` plus reading each worktree's `braids/` folder. The working-tree read of the current checkout now also swallows read errors instead of throwing. Nothing else changes.

## Verified

- New test fails on the old `takenIds`, passes on the new: log, Measured entry (14 pass 1 fail before; 15 pass after in `test/edit.test.ts`).
- Missing worktree doesn't fail `braid new`: the second new test, in the same file.
- Cost of the worktree read (this repository, 82 worktrees): log, Measured entry. `git worktree list` 120-570 ms, folder reads 20-25 ms. End-to-end `braid new --no-fetch` varies 7.7-24 s between runs on a loaded machine (3 runs each: old 7.7/11.2/10.9 s; new 23.9/11.5/12.5 s and 13.7/15.0/13.9 s), so the difference is below the noise.
- Gate: `npm run verify -- -Tests` on edit, autonomy, open, inbox-sweep, board-failure, request-words, title: 62 tests, 62 pass, 0 fail, 332 s.

## Gate set

The picker suggested 83 of 100 files, because `numbers.ts` is imported through `gitbranch.ts` and `braids.ts`. `takenIds` has one caller (`src/commands/edit.ts`: `braid new`, `braid strand new`), so I ran the tests that call `braid new` or `braid strand new` (edit, autonomy, open, inbox-sweep, board-failure, request-words) plus `title` (builds titles for new braids) and dropped the rest as import-only. CI runs the full suite.

## Assumed or not checked

- assumed: Linux behaviour of the worktree path comparison (case-sensitive there, case-insensitive on Windows); only Windows was run locally, CI covers Ubuntu.
- not checked: a worktree on a detached or locked state beyond the deleted-folder case.

For later items: a `braid check` warning for one number on two branches, if wanted, needs a cheaper ref read than 0.5 s.

Needs the user: none
