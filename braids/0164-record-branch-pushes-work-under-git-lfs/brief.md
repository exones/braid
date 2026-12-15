---
id: '0164'
title: "Record-branch pushes work under Git LFS locking"
status: To Do
labels: ["kind:story", "tier:S", "sprinter"]
dependencies: []
delivery: epic
---

## Goal

In a repository that uses Git LFS file locking, pushes of braid's record branches fail (leftover 2026-12-14-nulz, reported by another project's PM): a sprinter's `braid note --idea` wrote the entry to the local `braid-inbox` branch, but the push failed with a Git LFS locking error, so the note stayed local until a later inbox write pushed it, and the writer wasn't told clearly. braid's record branches (`braid-inbox`, `braid-requests`) hold no LFS files, so LFS's pre-push lock verification has nothing to check there.

## Start here

- `src/braids/gitbranch.ts`: the record-branch writer (lock, fetch, one commit, push; the push near `["push", "--porcelain", REMOTE, …]`).
- Every other push of a record branch: `rg -n '"push"' src`. Code-branch pushes (`src/commands/start.ts`, `src/commands/done.ts`) are out of scope: they can carry LFS files.

## Already decided

- Record-branch pushes run with LFS lock verification off for that one command (`git -c lfs.locksverify=false push …`), harmless where LFS isn't installed.
- When a record-branch push still fails, the writer says plainly that the entry is committed locally only, the git error's first line, and that the next braid write pushes it (or how to push by hand). No silent local-only writes.
- 0162 (States and lanes say what moves without you) adds a writer for `pm/<slug>` in its strand 0162/B; this item merges first, and 0162/B uses the same push options (the PM tells its coordinator).
- Tier S fast lane: one PR into main, the user merges.

## Completion

- [x] Every record-branch push passes `-c lfs.locksverify=false`
  Proof: a test that records the git arguments of an inbox write and a request write.
- [x] A failed record-branch push says it is local only and why
  Proof: a test with a remote that refuses the push, and its output.
- [x] Where git-lfs is installed, a push to a remote with LFS locking configured succeeds for an inbox note
  Proof: the commands and output in report.md, or "not run" with the reason under `## Assumed or not checked`.
- [x] The worker gate from BRAID.md passes
  Proof: its summary line in report.md.
- [x] report.md written with `## Verified` and `## Assumed or not checked`
  Proof: report.md in the PR.
