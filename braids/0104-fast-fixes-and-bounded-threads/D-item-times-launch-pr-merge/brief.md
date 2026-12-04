---
id: '0104/D'
title: "Item times: launch, PR, merge"
status: To Do
labels: ["kind:story", "tier:M"]
dependencies: []
order: 40
---

## Goal

A PM or the user can see per item how long it took from launch to PR to merge, read from records braid already keeps, so the fast lane can be compared with the full process. Where the records don't hold enough, the report says what is missing; no new store.

Expected size: about 250 lines in 4 files.

## Start here

- **#438 (one-shot experiment, closed) as a reference, not a merge:** branch `experiment/one-shot-fast-fixes` at 1abd9349 (`git show origin/experiment/one-shot-fast-fixes:<path>`). Start from `src/commands/times.ts` and its 2 tests in `test/times.test.ts`; its board and web bits only if they fit this brief. Its review (2026-12-02) found nothing in `times.ts`; its should-fix items concern 0104/C and 0104/E.
- `src/braids/lifecycle.ts`: the `started` and `accepted` events on the record branch, with their times and threads.
- `src/braids/requests.ts`: requests and handovers, with their times.
- `src/commands/launch.ts`: what `braid launch` records (the start, children).
- `src/commands/decisions.ts` or `src/commands/facts.ts`: small read-only commands to copy the shape from.
- `docs/cli.md`.

## Change

- A read-only command, `braid times [<id>] [--since <date>]` (the name may change if the worker finds a better existing home, such as a flag on `braid status`; log the choice): one line per item: launched (the `started` event), PR opened, PR merged (both from GitHub with `gh`), the spans between them, and the handover time where there is one. A braid also shows its strands and a total. Items without a record say which time is missing.
- Tests with the record branch and `gh` faked: a full item, an item never launched through `braid launch`, an open PR, a strand and its braid.
- Run it on this repository's merged braids and put a few lines of its output in the report, with what the records lack (for example review time, CI time, a fast-lane item's fix coordinator start).
- `docs/cli.md`: its row.

## Already decided

- Only existing records: the record branch's events and GitHub's PR times. Missing data goes into the report, not into a new store.
- Reads only; never writes the record branch.

## Out of scope

- A board view of the times.
- Changing what `braid start`, `braid launch` or `braid accept` record.

## Completion

- [x] A command prints per item the launch, PR-opened and merged times and the spans between them, and names a time it has no record for
  Proof: tests with faked records and `gh` for a full item, an unlaunched one, an open PR and a braid with strands; each fails if a span is wrong.
- [x] Its output on this repository's merged braids is in the report, with what the records lack
  Proof: the command and a few lines of its output under report.md's Verified; the missing data listed.
- [x] Docs from BRAID.md `docs` that this change makes untrue are updated, or report.md says none are affected
  Proof: report.md lists each doc checked as updated or unchanged.
- [x] The gate command from BRAID.md passes
  Proof: the gate's output in report.md's Verified section, with the test counts.
- [x] report.md written: what changed, why, validation, anything open, with the Verified and Assumed or not checked sections
  Proof: report.md in the PR.

## Plan

New `src/commands/times.ts` (from #438's, extended): `braid times [<id>] [--since <date>]`, dispatched like `decisions`. Items come from the lifecycle `started` events and from `gh pr list` (one call); the first handover is the item's earliest request with a PR (`loadRecord`). One line per item, a braid with indented strands and a total. Tests with faked lifecycle, requests and `gh`; docs/cli.md row and the help line.
