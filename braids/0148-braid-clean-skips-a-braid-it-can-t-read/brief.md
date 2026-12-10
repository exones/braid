---
id: '0148'
title: "braid clean skips a braid it can't read"
status: To Do
labels: ["kind:story", "tier:S", "sprinter"]
dependencies: []
delivery: epic
---

## Goal

Programme pm/autonomous-dev-machine (PM thread 9b3a8157-f696-45de-ac39-f35a4a90cf9b), fast lane. Found by the PM on 2026-12-10: in a large project, `braid clean` stopped with `error: braids/<braid>/U-<slug>/brief.md: file is missing` and removed nothing. For about half an hour that project's `main` held a strand folder with only `report.md` (its `brief.md` landed in a later merge), and one bad item stopped clean for the whole repository.

Cause: `cleanCommand` (`src/commands/clean.ts`) calls `loadLiveBraids(root)` (`src/braids/branches.ts`), which loads the main checkout's working tree with `loadTree` (`src/braids/store.ts`); `loadItem` throws `FormatError` on a missing or unparsable brief and nothing on clean's path catches it. The branch copies in the same loader are already skipped on a `FormatError` (`attempt`).

After this story, `braid clean` (dry run and `--yes`) carries on when one braid or strand in the working tree can't be read: it prints one short line for it (`skip <id or folder>: can't read <file>: <reason>`), keeps every worktree and branch of that braid (it can't judge them), and handles the rest as before.

## Already decided

- Skip the smallest unit that fails: a strand that can't be read leaves out that strand only, a braid whose own brief can't be read leaves out that braid. Only `FormatError` is skipped; other errors still stop clean.
- A skipped item's worktrees and branches are kept, with that line as their reason, never removed. Kept means not counted as removable and not added to the cleanup request either.
- The change is for clean's path only. Other commands (`list`, `status`, the board) keep their current behaviour; if the lenient loading is shared code, they don't opt in. Ideas for them go under "For later items" in the report.
- `braid check` stays strict.

## Completion

- [x] `braid clean` carries on past a strand folder that has no `brief.md`, prints one `skip` line for it, keeps that braid's worktrees and removes the other safe ones
  Proof: a test with a fixture repo holding a strand folder with only report.md and a merged worktree of another braid; it fails on the old code (clean throws) and passes after.
- [x] A braid whose own brief can't be parsed is skipped the same way, and an error that isn't a FormatError still stops clean
  Proof: unit tests on both cases.
- [x] report.md written: what changed, Verified, Assumed or not checked
  Proof: report.md in the PR, with ## Verified and ## Assumed or not checked.

## Plan

- `loadTree`/`loadBraid` take an optional `skipped` list: with it a `FormatError` leaves out the smallest failing unit (strand, else braid) and is added to the list; without it nothing changes.
- `loadLiveBraids` and `read` pass it through; only `cleanCommand` supplies one and prints a `skip` line per entry. Skipped items aren't in `numbers`, so their worktrees and branches fall to `rest`, which keeps them.
- Tests in `test/clean-unreadable.test.ts`; `docs/cli.md` clean row.
