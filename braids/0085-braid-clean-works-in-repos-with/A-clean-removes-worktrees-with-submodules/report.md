# 0085/A report: clean removes worktrees with submodules, safely

## What changed

- New `src/braids/remove-worktree.ts`, the one way clean removes a worktree:
  - `notLinkedWorktree` refuses the main checkout, the caller's checkout, and any folder that is not a linked worktree of this repository or where git answers for another checkout.
  - `worktreeUnsafe` checks every initialised submodule, nested ones first, and then the worktree itself:
    - no uncommitted change or untracked file (`status --porcelain --ignore-submodules=none`);
    - each submodule's HEAD and local branches are on its remote-tracking refs, and no submodule has a stash: these live in its git dir under `.git/worktrees/<name>/modules` and go with the worktree;
    - no submodule folder without `.git` holds files: `git status` doesn't report them, and `--force` would delete them;
    - the worktree's HEAD is in this checkout's HEAD, on a local branch, on a remote-tracking ref or at the merged PR's head;
    - a submodule that can't be read keeps the worktree.
  - `worktreeKept` combines both checks for a dry run.
  - `removeWorktree` runs both checks, then `git worktree remove --force` and `git worktree prune`. It reports "removed" only when the folder is gone.
- `src/commands/clean.ts`: all four removal sites use it: planning worktrees, recorded children's checkouts, old `-review` checkouts and item worktrees. Their existing checks stay in front of it. A dry run now gives the same keep reason as `--yes`, for example `skip 0001/A: worktree … and branch … (PR #5 merged): submodule lib/nested has uncommitted changes or untracked files`.
- No `git submodule deinit` anywhere. The brief asked for it before the removal, but the new test showed that deinit inside a linked worktree edits `submodule.<name>.*` in the shared `.git/config`. That de-registers the submodule in the main checkout too: its `git submodule status` turned `-`. That is the kind of damage everix4's main checkout showed. `worktree remove --force` takes the worktree's submodules and their git dirs under `.git/worktrees/<name>/modules` with it. The PM approved this on 2026-11-28 (request little-parrot-ex9y, answer A). It is decision D0085.1.
- A superproject commit held by a local branch counts as safe, because branches live in the shared repository and clean deletes one only by its own checks. A submodule's commits still need a remote, because its branches go with the worktree's git dir. `test/reviews.test.ts` pins this behaviour.

## Why

`git worktree remove` refuses a worktree with checked-out submodules, so `braid clean` left them all behind, each with a line that was easy to miss. In the PM's project about 123 of 162 skipped worktrees had this cause.

## Validation

- `test/clean-submodules.test.ts`: one fixture with a superproject, a submodule `lib` with a nested `nested`, `file://` remotes, strand A merged and strand C kept. It covers:
  - ten kept cases: a change in a submodule, an untracked file in a submodule, a commit in a submodule on no remote, a change in the nested submodule, an unreadable submodule, a submodule branch with a commit on no remote while HEAD is pushed (in `lib` and in `lib/nested`), a stash in the nested submodule, files in a submodule folder that is not initialised, and a change in the worktree itself;
  - refusal of the main checkout, this checkout and a folder that is no worktree;
  - a dry run;
  - a failed removal, which keeps the worktree with a line, and the next run, which finishes;
  - the main checkout's and the kept worktree's submodules unchanged afterwards.
- `test/start-clean.test.ts`: two expected messages updated to the new wording.

## Docs

- `docs/cli.md`: the `braid clean` row.
- `docs/decisions.md`: D0085.1. It was D121 until the braid branch took that number.

## Open

- The merged check is not in the safe-removal function. The PM's project had 39 merged branches judged not merged, against a main checkout 7 commits behind origin, plus squash merges. That check is `merge-base --is-ancestor <branch> HEAD` in clean.ts's item and plan loops, before the removal is reached. It goes to 0085/B, as the PM offered.
- `git worktree remove --force --force` (the PM's run) also removes locked worktrees. Clean uses a single `--force`, so a locked worktree stays with git's reason in its line. A lock is someone's deliberate hold.
- The fixture test takes about 6–9 minutes on this loaded machine, because each clean run spawns many git processes.

For later items: 0085/B: the merged check against `origin/<base>` and squash merges (above).
Needs the user: none

## Impact

- clean: every worktree removal goes through `removeWorktree`. A worktree with uncommitted, untracked or unpushed work, in it or in a submodule, is now kept with a reason in a dry run too. Before, a dry run said "would remove" and `--yes` then failed. Search: `worktree", "remove"` in src finds only `src/braids/remove-worktree.ts`; `removeWorktree|worktreeKept` finds only `src/commands/clean.ts` and the tests.
- clean output: new keep reasons (`submodule <path> has uncommitted changes or untracked files`, `… has commits that are on no remote (branch <b>)`, `… has a stash`, `submodule folder <path> is not initialised but holds files`, `… can't be read`, `its worktree has uncommitted changes or untracked files`, `its worktree has commits on no branch and no remote`) replace `its worktree has changes` and git's `worktree not removed (…)` for a dirty worktree. Search: nothing in src or the board parses these lines; only the tests match them.
- docs: the `braid clean` row in docs/cli.md and decision D0085.1.

## Verified

- Removal with submodules, kept cases, dry run, failed removal, untouched main and other checkout: `node --test test/clean-submodules.test.ts`, 16/16 pass (review round 1 added the branch, nested branch, stash and uninitialised-folder cases).
- Files in an uninitialised submodule folder are invisible to `git status`: the test asserts that `git status --porcelain --ignore-submodules=none` in the worktree prints nothing before clean keeps it (log, Found, 2026-12-09).
- deinit damaged the main checkout's submodule registration: the same test failed with `status: '-36364a3… lib'` against the expected initialised status while deinit ran (log, 2026-11-28).
- Existing clean and review behaviour: `node --test test/start-clean.test.ts test/reviews.test.ts test/clean-submodules.test.ts`, 53/53 pass.
- Gate (review round 1): `npm run verify` exit 0 in 5 min 50 s. The docs gate passed, tsc and the build passed, and the test picker chose 18 files (clean-submodules, start-clean and reviews among them): 214 tests, 214 pass, 0 fail, 0 skipped.

## Assumed or not checked

- inferred: Linux behaves the same (`worktree remove --force` with submodules, a hidden `.git` file only on Windows). CI on ubuntu runs the test.
- assumed: a detached worktree commit on no branch and no remote is kept by the `rev-list … --not --remotes --branches` check. No test reaches it through clean, because the item loop's merged check stops such a branch first.
- not checked: the PM's real project. Clean was never run against a real repository (`C:\code\everix4` is read-only).