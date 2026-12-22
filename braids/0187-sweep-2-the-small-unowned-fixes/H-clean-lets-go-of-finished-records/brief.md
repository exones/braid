---
id: '0187/H'
title: "clean lets go of a folder only finished records hold"
status: Planned
labels: ["kind:task", "tier:S"]
dependencies: []
order: 58
---

## Goal

Leftover 2026-12-13-w7fx: when two finished records of `braid clean` name the same folder, each holds the folder for the other, so neither the records nor the worktree ever go. A record whose own item is finished and whose thread isn't running stops holding the folder. One PR into the braid branch `braid/0187-sweep-2-the-small-unowned-fixes`.

This makes clean delete folders it keeps today, so **the user decides before the merge** (a data case). The report must give what that decision needs.

Expected size: about 120 lines in 1 source file and its tests.

## Start here

- Commit 92305f59d on `braid/0187/E-clean-t3-reads-install-and-tests` holds a reviewed version of this change (`othersOf` and `doneRecord` in `src/commands/clean.ts`, tests in `test/clean-records.test.ts`, lines in `docs/cli.md`) together with lflg. Take over the w7fx part only; lflg stays with 0187/E (PR #664).
- The review of it: https://github.com/exones/braid/pull/664#issuecomment-7968781078 (suggestions 2 and 3).
- `braid inbox show 2026-12-13-w7fx`.

## Change

- The w7fx part of that commit, tightened: a finished item's child that is `queued`, `preparing` or `starting` still holds the folder (use `LIVE_STATUSES`, not `status !== "running"`), and so does one T3 gave no answer about.
- A test for each case where the folder must stay: the other record's item isn't finished; its thread is live (each live status) or T3 doesn't answer; a braid's early PR merged while the braid isn't Done; the folder has uncommitted changes; it has unpushed commits; T3 lists it as another thread's checkout.
- A test for the case where it now goes, in the dry run and with `--yes`.

## Already decided

- The folder's own checks (`worktreeKept`, `removeWorktree`, the holder and T3's list) aren't changed or skipped.
- Other braids change `clean.ts` too (0097/B, 0088/H, and 0187/E's lflg): keep the hunks small.

## Out of scope

- Anything else in `braid clean`. Skills, AGENTS.md, CLAUDE.md, BRAID.md.

## Plan

`othersOf` in `src/commands/clean.ts`: another record's hold is lifted only when both it and the record being cleaned are finished (merged item; Done braid for a braid-level record) and T3 answered that their thread is not in `LIVE_STATUSES`. Tests in `test/clean-shared-folder.test.ts` (its own file, so 0187/E's `clean-records.test.ts` doesn't collide), one per case under Change; the lines of `docs/cli.md`.

## Completion

- [x] Two finished records on one folder no longer keep it: the folder and both records go
  Proof: a test that fails on the braid branch's code.
- [x] Every case listed under Change where the folder must stay keeps it
  Proof: one named test per case in report.md, each with the check that protects it.
- [x] report.md has a section "For the user's decision", in plain words: which folders clean would now delete that it kept before, which checks still protect unsaved work, and which test proves each
  Proof: the section in report.md.
- [x] Docs from BRAID.md `docs` that this change makes untrue are updated, or report.md says none are affected
  Proof: report.md lists each doc checked as updated or unchanged.
- [x] The worker gate from BRAID.md passes
  Proof: the gate's output in report.md's Verified section, with the test counts.
- [x] report.md written: what changed, why, validation, anything open, with the Impact, Verified and Assumed or not checked sections
  Proof: report.md in the PR.
