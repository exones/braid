# 0159/B: clean's branch and folder guards

## What changed

- `deleteBranchAt` (`src/commands/clean.ts`) keeps a branch a worktree has checked out (`checked out in worktree <path>, kept`); `update-ref -d` didn't refuse it (xv4b). The stray doc comment of `mergedTip` is back above it.
- `submoduleUnsafe` (`src/braids/remove-worktree.ts`) keeps a worktree whose submodule has a tag on a commit no remote has, naming the tag (qaam).
- `braid clean <number|id>` prints the skip lines for unreadable folders of its own braid (hnu4).
- `failureReason` says `no message from git` for status 0 with no text, never `exit 0` (zdvr).
- One `GIT_MAX_BUFFER` constant in `src/braids/gitio.ts`, now also `gitSync`'s default `maxBuffer` (a caller's own value wins), so no reader falls back to Node's 1 MB (q0iv).
- `deleteBranchAt` keeps the branch when `git worktree list` can't be read (test: a repository that isn't there).
- `rest()`'s sweep of unrecorded `t3-*` checkouts keeps any folder in the T3 snapshot's `checkouts` (running or idle thread), `T3 lists it as the checkout of thread <id>` (0159/A's follow-up).

## Leftovers re-checked on main

| Handle | Test (test/clean-guards.test.ts) | On main |
|---|---|---|
| xv4b | "xv4b: deleteBranchAt keeps a branch a worktree has checked out…" | fails (deleted) |
| qaam | "qaam: a submodule tag on a commit no remote has keeps the worktree…" | fails (worktree removable) |
| 7uiu | "7uiu: a recorded worker child's item branch goes with its checkout…" | **already fixed on main**: passes there too; kept as a pin |
| hnu4 | "hnu4: braid clean <number> and <id> print the skip line…" | fails (no line) |
| zdvr | "zdvr: a worktree git can't run in keeps its reason, which never says exit 0" | fails |
| q0iv | `rg "256 \* 1024 \* 1024" src` | one hit, the constant in gitio.ts |
| idle sweep | "an idle coordinator's merged t3-* checkout is not swept as unrecorded" | fails (would remove) |

xv4b's other gaps: a plan-branch removal in the old-against-new scenario and a planted-difference proof live in the 0152/F `run/` script and record, not in product code; not worth redoing here (the new guard has its own test that fails on main). The stale `run/clean-repo.txt` build ids are a record, left as is. Leftover zq6u's other points (a pin test for `checkouts`, subagents' folders as holders) are not part of this item.

## Docs

`docs/cli.md` (the `braid clean` row): updated (checked-out branch kept, tags, number/id skip lines, listed idle checkouts kept). `README.md`, `docs/getting-started.md`, `docs/board.md`, `docs/autonomy.md`, `docs/development.md`, `docs/decisions.md`, `docs/braids-format.md`, `docs/roadmap.md`, `docs/npm-distribution.md`, CLI help: unchanged (they don't describe these cases).

## Open

- Gate was run with an explicit set (clean-*, start, start-clean, reviews, branches, unreadable-other-items), not the 121-file suggestion: gitio is shared by nearly everything and CI runs the full suite. The start-clean "still in use" test passed here this time.

For later items: none

Needs the user: none

## Impact

- components: `braid clean` keeps a checked-out branch, an idle thread's `t3-*` folder and a worktree with an unpushed submodule tag, and prints skips for `<number|id>`; `GIT_MAX_BUFFER` is exported from gitio (searched `rg "maxBuffer"`: five files, all switched; nothing else read it).
- docs: `docs/cli.md`.

## Verified

- Gate: `npm run verify -- -Tests` on the 12 files above, exit 0, `ℹ tests 128, pass 128, fail 0` (11 min), output in the artifacts folder of 0159.
- Five new tests fail on main's src and pass here; 7uiu passes on both (log `Found:` 2026-12-13).

## Assumed or not checked

- assumed: the full suite is green; CI runs it.
