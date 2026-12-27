---
id: '0201/K'
title: "The merged tests know the new trace format"
status: Planned
labels: ["kind:task", "tier:S"]
dependencies: []
order: 95
---

## Goal

CI passes on the final PR: a test that came with `main` expects the trace database's schema 4, and this braid makes it 5.

Expected size: about 5 lines in 2 files.

## Start here

- The review of the final PR: https://github.com/exones/braid/pull/840#issuecomment-8106782164
- `test/pace-tick.test.ts:604` (from 0135, Work at the pace of the usage): `"4"` with the message "no migration".
- `src/trace/metrics-items.ts`, `mergedInRange`; `src/trace/compare.ts:142`, which writes the same filter out again.

## Change

- `test/pace-tick.test.ts`: assert `String(SCHEMA_VERSION)`, which the file imports already. What the test proves (the tick migrates nothing) stays.
- `src/trace/compare.ts`: use `mergedInRange` instead of its own copy of the filter; the result stays the same.

## Already decided

- No other test names schema 4 as the present one (searched `schema_version` in `test`).
- `messages` rows that keep an old project hash are a leftover, not this item.

## Out of scope

- Anything else in `src/` and the docs.

## Plan

1. `test/pace-tick.test.ts`: the last assertion expects `String(SCHEMA_VERSION)`; it failed before the change and must pass after it.
2. `src/trace/compare.ts`: take the merged strands from `mergedInRange`.
3. Type check, report.md, PR into the braid branch.

## Completion

- [x] The test holds at the present schema
  Proof: `test/pace-tick.test.ts` fails before the change with actual 5, expected 4, and passes after it.
- [ ] The comparison takes its merged strands from `mergedInRange`
  Proof: the diff; the existing comparison tests pass in CI.
- [x] Docs from BRAID.md `docs` that this change makes untrue are updated, or report.md says none are affected
  Proof: report.md says so.
- [x] The worker gate from BRAID.md passes
  Proof: the type check's output in report.md's Verified section.
- [x] report.md written: what changed, why, validation, anything open, with the Impact, Verified and Assumed or not checked sections
  Proof: report.md in the PR.
