---
id: '0174/A'
title: "Done on the record"
status: Planned
labels: ["kind:story", "tier:L"]
dependencies: []
order: 10
---

## Goal

A story's or final PR's merge into `main` is recorded as Done on the record (`lifecycle/<item>.json` on `braid-requests`, as the PM's answer to the plan request decides; see the braid's log), and every reader trusts the record first: `statusOf`, so `braid status`, `braid list`, the board and now `braid check --plan`. A status change never edits a working tree that isn't the brief's own branch.

Expected size: about 400 lines in 10 files, half of it tests.

## Start here

- `src/braids/lifecycle.ts`: the events, `recordEvent`, `statusOf`, `braidStatuses`, `goalMerged`; the header and D105 in `docs/decisions.md` say why Done was no event.
- `src/commands/done.ts`: `braid accept`, and `--merge` (where braid itself merges).
- `src/commands/moves.ts`: `braid drop` and `braid backlog`, the pattern for a move recorded away from the brief's branch (0162/A).
- `src/commands/edit.ts`: `recordFor` and where `--status` writes the brief.
- `src/cli.ts`, the `check` branch with `--plan`, and `planNotes` in `src/braids/plan.ts`: reads `loadBraids(root)` (stored only).
- `src/braids/check.ts`: `behindRecord`.
- `src/commands/clean.ts` and `src/board/` (where the board reads GitHub and writes the record, e.g. the wakes): the places that see a merge happen.
- `src/commands/braids.ts`: `live()`, the reader to reuse.

## Change

As the PM's answer decides. With the recommended answer (a `done` event):

- `src/braids/lifecycle.ts`: a `done` event (`at`, the PR number or link, the merge commit, `thread`); `statusOf` reads it as Done unless a later move (`backlog`, `planned`, `dropped`) follows it; a merged PR still reads Done without it (older items).
- Writers, each a call that checks and records in one: `braid accept --merge` after its merge; `braid clean <id>` when it finds the item's PR merged; the board when it reads a merged story or final PR whose record lacks Done (deriving stays pure, D106: the write is a settle step, like the broke clock); `braid edit <id> --status Done`, only when the PR is merged (else it refuses and names `braid drop --why`).
- `braid edit --status` in a checkout that isn't on the brief's branch (the main checkout, or a braid living on its braid branch) records the move and leaves the working tree untouched, as `braid drop` does; on the brief's own branch it writes the brief as today.
- `braid check --plan` reads the live statuses (`live()`), and notes a row that says dropped while its braid isn't Dropped (r2v7: "a row the PM drops without braid drop is caught").
- `braid check`: a brief stored Done that neither the record nor a merged PR carries is a warning naming the command (1gdq).
- Shared: `statusOf`, used by the board (`src/board/model.ts`, `wake.ts`, `inputs.ts`), `braid list`, `braid status`, `braid requests`, `braid edit`, `braid check`. Shared: the record format on `braid-requests`, read by installed CLIs in other projects.

## Already decided

- See the braid's brief, and its log for the PM's answer on where Done is recorded.
- An unknown event kind is skipped by older CLIs (`eventOf`); so a new kind reads as "no Done" there and they fall back to the merged PR, as today.
- Writing the record from a read command is not allowed (`braid status`, `braid list`, `braid check` write nothing).

## Out of scope

- The stale-branch reading and the stale marker (0174/B). Skills.

## Plan

1. `lifecycle.ts`: a `done` event (`at`, `pr` number, `merge` sha or null, `thread`), parsed by `eventOf`; `statusOf` reads Done when the last of `done`/`backlog`/`planned`/`dropped` is `done`, before every other rule; `doneOn(life)` says whether the record carries Done. `countedMerge` (the merged PR that makes an item Done: a strand's or story's own, a braid's only under `goalMerged`) shared with `braidStatuses`. `recordDone(root, id, pr, merge, thread)` (sync and async) appends a `done` event only when the record doesn't carry Done yet.
2. Writers: `braid accept` (a strand's merge, a story's or final PR's `--merge`, and an accept of an already merged item) records `done` after the merge, with the merge commit read from `gh pr view`; `braid clean --yes` records it for each item whose merged PR counts and whose record lacks it; the board gets a wake step (`doneRecorder`) that does the same after each read (async, under the branch lock), never in the derivation.
3. `braid edit --status`: when the item has a braid or strand branch (local or on origin) and HEAD isn't on it, the status is only recorded (Backlog, Planned, Done; Dropped names `braid drop --why`; Working names the branch), the working tree untouched; other fields with it are refused. `--status Done` anywhere needs a counted merged PR, else refuses naming `braid drop <id> --why`; it records `done` too.
4. `braid check --plan`: statuses from the record over `loadKnownBraids` (`recordStatuses`, offline: `braid check` reads no GitHub); a row that says done for a braid the record doesn't carry as Done isn't judged; a row that says dropped while its braid isn't Dropped is noted, naming `braid drop`.
5. `braid check`: a brief stored Done of a started item with no `done` on the record is a warning naming `braid edit <id> --status Done` (if its PR merged) and `braid drop <id> --why`; offline.
6. Tests: `statusOf` units; each writer on a scratch repo with a bare origin and a stubbed `gh`; edit in a main checkout with `git status --porcelain` empty; check --plan and check warnings. Docs: decisions.md (D105 narrowed), braids-format.md (the record's events), cli.md and help text for edit, check, clean, accept.

## Completion

- [x] A story's merge recorded by each writer (accept --merge, clean, the board's settle step, edit --status Done) reads Done in `statusOf` without any PR passed
  Proof: a test per writer on a scratch repo with a bare origin: the record holds Done after the call; `statusOf(stored Working, life, null)` reads Done. The known bad case: the same test on the old code reads Working.
- [x] A later move after Done wins (drop, backlog), and an item merged before this change with no Done on the record still reads Done from its merged PR
  Proof: unit tests on `statusOf` for both.
- [x] `braid edit <id> --status <word>` in a checkout not on the brief's branch records the move and leaves `git status` clean; `--status Done` without a merged PR refuses and names `braid drop --why`
  Proof: tests in a main checkout with the braid on its braid branch; `git status --porcelain` empty after.
- [x] `braid check --plan` reads the same status as `braid status` (a braid Done from its merged PR or the record raises no "row says done" note), and notes a row that says dropped while the braid isn't Dropped
  Proof: tests with a plan row `done` for a braid stored Working with Done on the record (no note), and the old code's note as the bad case.
- [x] `braid check` warns on a brief stored Done that the record and the PRs don't carry
  Proof: a test.
- [x] Docs from BRAID.md `docs` that this change makes untrue are updated, or report.md says none are affected
  Proof: report.md lists each doc checked as updated or unchanged.
- [x] The worker gate from BRAID.md passes
  Proof: the gate's output in report.md's Verified section, with the test counts.
- [x] report.md written: what changed, why, validation, anything open, with the Impact, Verified and Assumed or not checked sections
  Proof: report.md in the PR.
