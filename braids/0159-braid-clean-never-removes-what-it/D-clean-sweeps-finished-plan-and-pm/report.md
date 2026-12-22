# 0159/D report

## What changed

`braid clean` now sweeps finished planning and PM worktrees by the same safe rules as worker checkouts:

- A `plan/<slug>` branch whose planning PR was squash-merged goes with its worktree. `plans` now uses the merged PR's head (new `planHeads` in the GitHub read) and no longer keeps it forever.
- A detached `plan-<slug>` worktree in the braid folder goes once its commit is in `origin/<main>` or a braid branch and it is clean.
- A `pm-<slug>` worktree on `pm/<slug>` goes only when its plan `state` is `done` or `stopped`, its commits are on `origin/pm/<slug>` and that branch's plan file says `done` or `stopped` too (a stale local ref can't remove a live PM's folder), T3 was read and lists the folder for no thread, and it is clean. A running or held programme's is kept as `programme running` or `programme held`. The branch `pm/<slug>` is never deleted.

Why: leftover 2026-12-05-c562 (these folders piled up after 0138).

Gaps found on main first: the squash-merge case above, and `rest` only named `pm-*` and detached `plan-*` as "no record or branch ties it". Merged `plan/` branches with a merge commit were already handled.

## Docs

- docs/cli.md (`braid clean` row) and the help text in src/cli.ts: updated.
- README.md, docs/getting-started.md, docs/board.md, docs/autonomy.md: checked, unchanged (they don't describe what clean sweeps beyond `t3-*` checkouts in a way this makes untrue).
- docs/decisions.md: nothing the user decided in this item.

## Verified

- Gate (after the review round): `npm run verify -- -Tests <12 files>`, exit 0, 106 tests, 106 pass, 0 fail (docs-gate passed). The picker marked every test (src/cli.ts is shared); I ran the clean tests (clean-*, start-clean), cli.test.ts and the github tests instead, since the change reaches only clean.ts, the GitHub read and a help line. The start-clean "still in use" test did not fail.
- New `test/clean-programmes.test.ts` (6 tests, adding T3 unreadable, a plan tip ahead of the PR head, and a stale local plan against a running origin one): done and stopped PM worktrees removed with `pm/<slug>` kept; running, held, unpushed, dirty, thread-used and T3-listed ones kept with their reasons; detached merged plan worktree removed, dirty and unmerged ones kept; squash-merged `plan/` branch removed by PR head, dirty one kept.
- A dry run changes nothing: asserted in the first test.

## Assumed or not checked

- assumed: that the old squash-merge case failed before the change: it passed no PR head to the merged test (read in code, not run on the old build).
- The everix project was not dry-run.

## Impact

- components: `braid clean` removes more worktrees (finished `plan-*` and `pm-*`).
- docs: the `braid clean` row in docs/cli.md and the `clean` help line.
- no change to data formats, `.braid/` state or the record branches.

For later items: none.
Needs the user: none.
