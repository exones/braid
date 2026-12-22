# 0085 report: braid clean works in repos with submodules

## What changed

- **0085/A (PR #531):** one safe removal, `removeWorktree` (`src/braids/remove-worktree.ts`), used by every place clean removes a worktree. It refuses the main checkout, the caller's checkout and folders that aren't a linked worktree of this repository, and keeps a worktree when it or any submodule (nested too) has uncommitted or untracked files, unpushed commits, an unpushed submodule branch, a submodule stash, or files in an uninitialised submodule folder. Then `git worktree remove --force` once; no `git submodule deinit`, which rewrites the shared `.git/config` (D0085.1).
- **0085/B (PR #532):** `braid clean` without a number sweeps every finished item. Merged means the tip is in `origin/<base>` (a strand's braid branch, then main) or the local base, or, for a squash merge, the tip is the merged PR's head or an ancestor of it; never this checkout's HEAD. Unrecorded `t3-*` checkouts are removed only when T3's live-thread list (`src/t3/live.ts`: every T3 project, subagents at any depth, matched by folder) shows no thread in them, HEAD is on a remote branch, the work is merged and nothing is uncommitted or unpushed; without braid's T3 sign-in, or `access: cli`, all are kept. One `keep <path>: <why>` line per worktree, then a count (D0085.2).
- **0085/C (PR #533):** what clean should remove but can't becomes one `action` request per project (key `cleanup`) to the user, listing each folder by its own name and item with size and reason; no local paths reach the public request record. Each run without a number opens, replaces, leaves or withdraws it (D0085.3).
- **0085/D (PR #534):** the docs read as a whole and brought up to date.
- **0085/E (PR #536):** fix from the PM's live check of the final PR: the cleanup request opens on the newest braid among the kept folders' items, else the project's newest Done braid, else none (clean says why), never on a running braid; a kept worktree whose submodule pointer changed says so.

## Why

The user, 2026-11-26 and again 2026-12-09 after C: filled up twice in a day: `git worktree remove` refused worktrees with submodules, so clean silently left item and reviewer checkouts behind. The PM measured it read-only in a project with submodules: `braid clean --yes` printed 162 skips and removed nothing (about 123 for submodules, 39 merged branches misjudged against a stale local HEAD or a squash merge).

## Validation

- Every strand ran the quick gate and CI (`verify` on ubuntu-latest and windows-latest) green at its merged head; each had an independent review (A and B deep, C standard, D light) with every blocking finding fixed and re-checked.
- New tests: `test/clean-submodules.test.ts`, `test/clean-sweep.test.ts`, `test/clean-request.test.ts`, on temp repositories with submodules and faked GitHub and T3; no real checkout touched.

## Docs

Updated by D and the strands: `README.md`, `docs/cli.md`, `docs/braids-format.md`, `docs/board.md`, `docs/getting-started.md`, `docs/roadmap.md`, `docs/decisions.md` (D0085.1 to D0085.3). Each is listed in 0085/D's report.

## Open

- Leftovers: 2026-12-09-qaam (unpushed submodule tags still go with a worktree), 2026-12-09-4x01 (two edges of the path scrub in the cleanup request), 2026-12-09-u4a8 (two cleanup request edges after 0085/E).
- Not live until this PR merges into main and braid is reinstalled (`scripts/Install-Skills.ps1`); the installed `braid` is main's.

## Decisions

- Plan approved by the PM with one cleanup request per project (clever-cloud-w47g); no submodule deinit (little-parrot-ex9y); unrecorded `t3-*` checkouts in scope (the user, shiny-lantern-f5fi); reviewers on Claude Sonnet 5.5 medium while cursor is over its limit (the user, early-camel-1xge).
- Coordinator decisions, logged: the merged check moved to 0085/B (it lives in clean's loops); the running check must cover running threads at any depth (the PM's condition); the cleanup request names no local paths (the record is public).

## Impact

- components: the `braid` CLI's `clean` (safe removal, merged rule, sweep, kept lines, cleanup request); new `src/braids/remove-worktree.ts`, `src/braids/cleanup-request.ts`, `src/t3/live.ts`. Handled in A to C.
- data: worktrees and local branches in users' repositories (removed only after the no-loss checks; tracked files never deleted outside `git worktree remove`); `cleanup` requests on the `braid-requests` record (existing kinds, no new file). Handled, reviewed deep.
- docs: handled by 0085/D.
- install and upgrade: no change to the package or installer; existing `.braid/` state and requests are read as before. The new behaviour arrives with the next install from main.
- client communication: `braid clean` output has new lines and a count, and a new request under Needs you. Owner: the PM, with the release news after the merge into main.

## Verified

- CI green at each strand's merged head: #531 968b1eff, #532 37eb3484, #533 206024ef, #534 eeb7afe4, #536 2e39c3ef (`gh pr checks`), `verify` on ubuntu-latest and windows-latest.
- `braid wait 0085 --timeout 0.25`: exit 0, green at eeb7afe on the braid branch.
- Reviews: #531 https://github.com/exones/braid/pull/531#issuecomment-7544595243, #532 https://github.com/exones/braid/pull/532#issuecomment-7547103300, #533 https://github.com/exones/braid/pull/533#issuecomment-7548677694, #534 https://github.com/exones/braid/pull/534#issuecomment-7549392237, #536 https://github.com/exones/braid/pull/536#issuecomment-7551198242 (the new tests fail on the old code, measured by the reviewer). The PM's live check of #535 at 58e82c83 (fixture with submodules, dry run here: 71 would go, 17 kept) passed except the request's item, fixed in 0085/E.

## Assumed or not checked

- assumed: the fixes free the space the PM measured in the project with submodules; not run there (that repository is read-only for agents). The check is a dry run there after the install.
- not checked by me: a live board showing the cleanup request; the PM's live check saw it on a fixture.
