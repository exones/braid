---
id: '0159/C'
title: "Cleanup request and T3-lock edge cases"
status: To Do
labels: ["kind:story", "tier:M"]
dependencies: ['0159/A']
order: 30
---

## Goal

The cleanup request `braid clean` opens for the user is always right: the dry run and `--yes` agree on a T3-locked folder, a folder kept only because T3 couldn't be read says "retry later" and never lands in the user's request, the request survives the close-while-writing race and is refreshed or withdrawn on every run, and docs/cli.md says what counts as the same list. The scrub also closes the gaps the PM's live check of 0158 found. Closes leftovers 2026-12-11-vui4, 2026-12-11-vwss, 2026-12-09-u4a8, 2026-12-09-py2b, 2026-12-14-koyl, 2026-12-14-xp60 and 2026-12-14-ifsi (read each with `braid inbox show <id>`; re-check each on main first and say in report.md which were already fixed).

Expected size: about 350 lines in 6 files, most of it tests.

## Start here

- The seven leftovers, in full.
- D0158.1 in `docs/decisions.md`: the scrub's rule.
- `src/braids/cleanup-request.ts`: `syncCleanupRequest`, `setContext`, `scrub` and `localPrefixes` (as 0158 left them).
- `src/commands/clean.ts`: `ask`, `t3Kept`, `rest`, and where the t3-create lock is decided (`t3CreateLock` in `src/braids/remove-worktree.ts`) on the item, plan, review and rest paths.
- `test/clean-request.test.ts`, `test/clean-leftovers.test.ts`.
- `docs/cli.md`, the cleanup request part.

## Change

- vui4: the dry run decides a t3-create-locked folder by the same rule `--yes` uses when T3 can't be read (keep, "retry later"); such a "retry later" keep is not the user's action and stays out of the cleanup request.
- vwss: `syncCleanupRequest` reports what really happened when the request closed between read and write (open a new one, or say so); the t3-create unlock paths get tests on the plan, review and rest paths too.
- u4a8: an open cleanup request is refreshed or withdrawn on a run that finds nothing to ask (the early return in `ask`); a quoted submodule path (spaces, non-ASCII) still names the changed submodule pointer.
- koyl: a `file://host/` before a drive path drops the host too; words after an unquoted drive or share path are not lost (where the path ends is decided as for other paths, without leaving a name behind).
- xp60: an unquoted spaced path under a private root (`/Users`, `/mnt`, …) leaves no surname or folder name behind; a bare `host:` drops the host.
- ifsi: the known prefixes (home, repository and their parents) match only at a left boundary (not after a path character), so `/api/home/settings` stays whole and the rest of the line is kept.
- py2b: docs/cli.md says what counts as the same list (same folders and same reasons, or whatever the code settles on, stated exactly); a request an older build opened on a running braid moves to the kept folders' braid (or the newest Done braid) on the next run.

## Already decided

- Request text stays scrubbed of local paths, user names and host names; the requests branch is public.
- 0158 (Cleanup requests never carry pieces of local paths) is in `main` (#557, 5c85f5a) and merged into the braid branch.
- The PM (2026-12-14) added the scrub gaps koyl, xp60 and ifsi from its live check of #557. Keep D0158.1's rule: scrub by shape and private roots; routes, slash commands and URLs stay. Where the rule needs a line more (the left boundary, a bare `host:`), amend D0158.1 in docs/decisions.md.
- When unsure whether a word is part of a private path, err toward scrubbing it, but never scrub a route or slash command.

## Out of scope

- Changing D0158.1's rule beyond the three gaps; records holding another thread's folder (0159/A).

## Plan

1. Scrub: one end rule for every unquoted path (goes on past a space unless the next word is clearly the message's own, a route, a slash command or a URL); known prefixes only at a left boundary; `file://` and bare `host:` hosts go.
2. Request: refresh before the "no braid" early return; open a new one when the write found it closed; move one off a running braid that holds no kept folder; count the cut-off folders in the list key.
3. T3 lock: the dry run applies `--yes`'s rule from the `worktree list` already read; the keep reason starts with `busy, retry later`, so it asks nothing.
4. Tests with each leftover's input, checked to fail on the base; cli.md, braids-format.md, D0158.1, D0085.3.

## Completion

- [x] The dry run and `--yes` agree on a T3-locked folder, and a T3-unreadable keep stays out of the user's request.
  Proof: a regression test for vui4 that fails on main and passes here.
- [x] The request survives the race, and every run refreshes or withdraws it.
  Proof: tests for vwss (forced close between read and write; unlock paths on plan, review and rest) and u4a8 (both cases); report.md maps handle → test.
- [x] The scrub closes koyl, xp60 and ifsi, and routes and slash commands still stay.
  Proof: a test per leftover with its exact input from the leftover, failing on main and passing here; 0158's route and slash-command tests still pass.
- [x] What counts as the same list is documented, and an older build's request moves.
  Proof: docs/cli.md in the PR; a test for py2b (2).
- [x] Docs from BRAID.md `docs` that this change makes untrue are updated, or report.md says none are affected
  Proof: report.md lists each doc checked as updated or unchanged.
- [x] The worker gate from BRAID.md passes
  Proof: the gate's output in report.md's Verified section, with the test counts.
- [x] report.md written: what changed, why, validation, anything open, with the Impact, Verified and Assumed or not checked sections
  Proof: report.md in the PR.
