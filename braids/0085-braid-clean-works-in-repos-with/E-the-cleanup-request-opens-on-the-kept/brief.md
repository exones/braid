---
id: '0085/E'
title: "The cleanup request opens on the kept folders' newest braid"
status: To Do
labels: ["kind:task", "tier:S"]
dependencies: []
order: 50
---

## Goal

Fix strand for the final PR #535 (the PM's live check, 2026-12-09): the cleanup request must open on the newest braid among the kept folders' items, as docs/cli.md and D0085.3 say, not on the project's newest braid. Today `ask()` in `src/commands/clean.ts` (about line 532) sorts the folders' items together with every braid number in the project, so the newest braid always wins: in the PM's fixture (kept folders from 0002 to 0004), the request opened on 0005, an unrelated In Progress braid, which then showed Needs You and Waiting.

Expected size: about 40 lines in 2-3 files, tests included.

## Start here

- `src/commands/clean.ts`, `ask()` and the comment above it (about lines 520-540).
- `test/clean-request.test.ts`: has only one braid, so it misses this.
- The PM's evidence: `~/.braid/artifacts/agento/0085/test-live/` (outputs 01-15, README), read-only.

## Change

- The request's item: the newest braid number among the kept folders' items; only when no kept folder has an item (common: only unrecorded `t3-*` checkouts kept), the project's newest Done braid, never a running one; with no Done braid no request opens and clean's last line says why. An open request stays on its item, as today.
- The PM's nit: when a worktree is kept because its superproject's submodule pointer changed (after the submodule's commit was pushed), the reason says so (for example `the submodule pointer of <path> changed and is not committed`), instead of only "uncommitted changes or untracked files". Small; if it isn't, say so in report.md and leave it.

## Already decided

- Everything else in 0085 passed the PM's live check; touch nothing else.
- Tests use temp repos and a temp request record only.

## Completion

- [x] With kept folders from older braids and an unrelated newer braid, the request opens on the newest kept folder's braid, and the newer braid shows no request
  Proof: a new test in test/clean-request.test.ts with an unrelated newer braid; it fails on the old code.
- [x] With only `t3-*` folders kept, an unrelated In Progress braid and an older Done braid: the request is on the Done braid and the In Progress one shows no request
  Proof: a new test in test/clean-request.test.ts; it fails on the old code.
- [x] A worktree kept for a changed submodule pointer names it in its reason, or report.md says why not
  Proof: a test, or the line in report.md.
- [x] Docs from BRAID.md `docs` that this change makes untrue are updated, or report.md says none are affected
  Proof: report.md lists each doc checked as updated or unchanged.
- [x] The gate command from BRAID.md passes
  Proof: the gate's output in report.md's Verified section, with the test counts.
- [x] report.md written: what changed, why, validation, anything open, with the Impact, Verified and Assumed or not checked sections
  Proof: report.md in the PR.
