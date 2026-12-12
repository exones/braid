---
id: '0159/C'
title: "Cleanup request and T3-lock edge cases"
status: To Do
labels: ["kind:story", "tier:M"]
dependencies: ['0159/A']
order: 30
---

## Goal

The cleanup request `braid clean` opens for the user is always right: the dry run and `--yes` agree on a T3-locked folder, a folder kept only because T3 couldn't be read says "retry later" and never lands in the user's request, the request survives the close-while-writing race and is refreshed or withdrawn on every run, and docs/cli.md says what counts as the same list. Closes leftovers 2026-12-11-vui4, 2026-12-11-vwss, 2026-12-09-u4a8 and 2026-12-09-py2b (read each with `braid inbox show <id>`; re-check each on main first and say in report.md which were already fixed).

Expected size: about 250 lines in 5 files, most of it tests.

## Start here

- The four leftovers, in full.
- `src/braids/cleanup-request.ts`: `syncCleanupRequest`, `setContext`, the scrub (0158 changes it).
- `src/commands/clean.ts`: `ask`, `t3Kept`, `rest`, and where the t3-create lock is decided (`t3CreateLock` in `src/braids/remove-worktree.ts`) on the item, plan, review and rest paths.
- `test/clean-request.test.ts`, `test/clean-leftovers.test.ts`.
- `docs/cli.md`, the cleanup request part.

## Change

- vui4: the dry run decides a t3-create-locked folder by the same rule `--yes` uses when T3 can't be read (keep, "retry later"); such a "retry later" keep is not the user's action and stays out of the cleanup request.
- vwss: `syncCleanupRequest` reports what really happened when the request closed between read and write (open a new one, or say so); the t3-create unlock paths get tests on the plan, review and rest paths too.
- u4a8: an open cleanup request is refreshed or withdrawn on a run that finds nothing to ask (the early return in `ask`); a quoted submodule path (spaces, non-ASCII) still names the changed submodule pointer.
- py2b: docs/cli.md says what counts as the same list (same folders and same reasons, or whatever the code settles on, stated exactly); a request an older build opened on a running braid moves to the kept folders' braid (or the newest Done braid) on the next run.

## Already decided

- Request text stays scrubbed of local paths, user names and host names; the requests branch is public.
- Related to 0158 (Cleanup requests never carry pieces of local paths, on `braid/0158-cleanup-requests-never-carry-pieces-of`): it rewrites the scrub in the same file. This strand starts after 0158 is in `main` and `main` is merged into the braid branch; it doesn't change the scrub itself.

## Out of scope

- The scrub's rules (0158); records holding another thread's folder (0159/A).

## Completion

- [ ] The dry run and `--yes` agree on a T3-locked folder, and a T3-unreadable keep stays out of the user's request.
  Proof: a regression test for vui4 that fails on main and passes here.
- [ ] The request survives the race, and every run refreshes or withdraws it.
  Proof: tests for vwss (forced close between read and write; unlock paths on plan, review and rest) and u4a8 (both cases); report.md maps handle → test.
- [ ] What counts as the same list is documented, and an older build's request moves.
  Proof: docs/cli.md in the PR; a test for py2b (2).
- [ ] Docs from BRAID.md `docs` that this change makes untrue are updated, or report.md says none are affected
  Proof: report.md lists each doc checked as updated or unchanged.
- [ ] The worker gate from BRAID.md passes
  Proof: the gate's output in report.md's Verified section, with the test counts.
- [ ] report.md written: what changed, why, validation, anything open, with the Impact, Verified and Assumed or not checked sections
  Proof: report.md in the PR.
