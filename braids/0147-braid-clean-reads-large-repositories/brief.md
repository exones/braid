---
id: '0147'
title: "braid clean reads large repositories"
status: To Do
labels: ["kind:story", "tier:S", "sprinter"]
dependencies: []
delivery: epic
---

## Goal

Programme pm/autonomous-dev-machine (PM thread 9b3a8157-f696-45de-ac39-f35a4a90cf9b), fast lane. Found by the PM's dry run of `braid clean` after 0085 (braid clean works in repos with submodules) merged: in a large repository with submodules (about 1 MB or more of `git ls-files --stage` output), clean removes nothing. Every merged worktree is kept with `its worktree can't be read (...)`, and the reason line holds the whole index listing (lines of about 1 MB each, a 7 MB dry-run output).

Cause: `src/braids/remove-worktree.ts` runs its git calls through a local `git()` that calls `gitSync` without `maxBuffer`, so Node's `spawnSync` default of 1 MB applies; `git ls-files -z --stage` in `submodules()` overflows it (ENOBUFS), the result counts as a failure, and `first(r)` prints stdout because stderr is empty.

After this story, in a repository whose index listing is larger than 1 MB, `braid clean` reads its worktrees and removes the safe ones as it does in a small one, and any "can't be read" reason is one short line.

## Already decided

- Give every git call in `src/braids/remove-worktree.ts` a large `maxBuffer` (the 256 MB the other readers use, `src/braids/branches.ts`), and look for other `gitSync` calls on clean's path (`src/commands/clean.ts`, the t3-* and sweep readers) that read output which grows with the repository; give them the same.
- A failure reason prefers the spawn error's message (for example ENOBUFS) over stdout, and is capped to one short line (about 200 characters): a reason never carries command output.
- No other behaviour changes; the checks of 0085 stay as they are.

## Completion

- [x] `braid clean` reads a worktree whose `git ls-files --stage` output is over 1 MB and removes it when it is safe
  Proof: a test with a fixture whose index listing passes 1 MB (generated files in one commit), failing on the old code.
- [x] A "can't be read" reason is one line of at most about 200 characters and never holds command output
  Proof: a unit test on the reason with a forced failure.
- [x] report.md written: what changed, Verified, Assumed or not checked
  Proof: report.md in the PR, with ## Verified and ## Assumed or not checked.
