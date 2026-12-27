---
id: '0212'
title: "The board asks git only when something moved"
status: Planned
labels: ["kind:story", "tier:S", "sprinter"]
dependencies: []
delivery: epic
---

## Goal

The running board asks git for branch positions only when a branch has really moved, so it starts far fewer git processes and shows nothing later than today. For everyone who runs the board; it removes repeated work and isn't a cure for a slow computer.

Expected size: about 200 lines in 6 files (inferred, not counted).

## Start here

Line numbers are from `main` at ef578c0d8, before 0204. Check each against today's `main` first and note what moved in the log.

- `src/braids/gitbranch.ts:437-451,485`: `tips` keeps its answer only in read commands; `tipsAsync` never does.
- `src/board/signals.ts:206-213`: one refresh asks four times.
- `src/board/steerer.ts:973,1014-1031`: each round then asks again per project, for all projects.
- `src/board/valve.ts:277-283,431-436` and `src/braids/handoffs.ts:111-122`: the search for a missing hand-off runs each round, with no cache.
- `src/board/accepted-prs.ts`, `withAcceptedPrsAsync`: the answer "not this item's PR" isn't kept, so the same PR is read at each refresh.
- `test/process-budget.test.ts`: the style of an exact process count.

## Change

- `src/braids/gitbranch.ts`, `src/braids/repo.ts`: keep the answer about branch positions, keyed by the commits in the ref files, which are read each time. Keep the parsed `packed-refs` by its time and size. When the files can't answer, ask git as today.
- `src/board/valve.ts`: search again for a missing hand-off only when the record moved.
- `src/board/accepted-prs.ts`: keep a "not this item's PR" answer for 10 minutes.
- Shared: `tips` and `tipsAsync`, used by the board and by most braid commands.

## Already decided

- The user chose this on 2026-12-27 (salty-helmet-cao7): a small fix after 0204.
- Depends on 0204 (Board clicks are instant and never lost: the git work happens behind them), which edits `gitbranch.ts`: start only once it is in `main`.
- Measured on 2026-12-27 over 18 minutes: 3,944 git calls by the board, 2,315 of them (59%) for the record branch's position; about 1% of the processor. Inferred, not tried: about 70% fewer calls with this change.
- A hand-off written only in the old place (the braid's own folder) may be missed until the record moves; accepted as a known limit, name it in the report.

## Out of scope

- Rounds only for refreshed projects (the steps in `src/board/steerer.ts`).
- Starting the real git instead of its wrapper on Windows.
- T3 calls, and git commands that agents start.

## Completion

- [ ] A refresh and a round with nothing changed ask git for branch positions not at all once the answer is known.
  Proof: a test with an exact process count fails before the change and passes after.
- [ ] A moved branch is seen at the next refresh, also when it is packed, deleted, or moved by another process.
  Proof: a test per case; each one fails when the kept answer is never thrown away.
- [ ] When the ref files can't answer, git is asked as today.
  Proof: a test with a repository whose refs can't be read from the files.
- [ ] A missing hand-off is searched for again when the record moves, and not before; "not this item's PR" is asked again after 10 minutes.
  Proof: tests with a set clock and a moved record.
- [ ] The docs that describe how the board reads branches say so.
  Proof: the passage is named in the report, or the report says that none describes it.
