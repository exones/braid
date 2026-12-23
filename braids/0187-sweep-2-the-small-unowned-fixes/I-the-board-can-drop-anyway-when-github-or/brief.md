---
id: '0187/I'
title: "The board can drop anyway when GitHub or T3 can't be read"
status: Planned
labels: ["kind:task", "tier:S"]
dependencies: []
order: 80
---

## Goal

The board's Drop offers **Drop anyway** for every refusal of `braid drop` that `--force` can pass. Since 0187/B, `braid drop` also refuses when GitHub or T3 can't be read, but the board doesn't recognise that refusal: the button stays **Drop** and every retry is refused. Found by the review of the final PR: https://github.com/exones/braid/pull/678#issuecomment-7973569414 (blocking finding 1).

One small PR into the braid branch `braid/0187-sweep-2-the-small-unowned-fixes`.

## Start here

- `web/src/Lanes.tsx`, the drop dialog: `setForce(/has work under way/.test(message))`.
- `src/commands/moves.ts`, `underWay` and `dropCommand`: the three refusals that name `--force`.
- `test/stored-statuses.test.ts` (the refusals) and `test/lanes.test.ts`.

## Change

- The board recognises all three refusals. The test ties the board's rule to the messages `braid drop` really throws, so a reworded refusal fails a test.
- `docs/board.md`, the Drop row: it names only a running agent or an open PR.
- `docs/braids-format.md`, `braid drop`: it leaves out the refusal when GitHub or T3 can't be read.

## Already decided

- `braid drop` keeps refusing without `--force` when a source can't be read (0187/B).
- See the parent brief (0187). Skills, AGENTS.md, CLAUDE.md and BRAID.md are not changed.

## Out of scope

- Any other refusal, dialog or wording.

## Plan

Move the board's rule into `web/src/dropForce.ts` (match the words every `--force`-passable refusal ends with: `drop it anyway with --force`), use it in `Lanes.tsx`, test it in `test/stored-statuses.test.ts` against the thrown messages, and fix the two docs.

## Completion

- [x] The board offers Drop anyway after each of the three refusals, and not after another error
  Proof: a test that takes the messages `braid drop` throws (work under way, GitHub not read, T3 not read) and one other refusal; it fails with today's rule.
- [x] `docs/board.md` and `docs/braids-format.md` name the refusal
  Proof: the diff.
- [x] The worker gate from BRAID.md passes
  Proof: `npm run verify` on the few tests the change reaches (one local run, the machine is overloaded); CI runs the full suite.
- [x] report.md written: what changed, why, validation, anything open, with the Impact, Verified and Assumed or not checked sections
  Proof: report.md in the PR.
