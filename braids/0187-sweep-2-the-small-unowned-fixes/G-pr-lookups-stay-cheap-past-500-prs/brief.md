---
id: '0187/G'
title: "PR lookups stay cheap past 500 PRs"
status: Planned
labels: ["kind:task", "tier:S"]
dependencies: []
order: 55
---

## Goal

Fix three leftovers of 0187/A's own work, before it reaches main: the lookup of a merged PR by head branch runs far too often (fdx1), `braid list` and `braid view` miss an open PR past the 500 newest (7o9v), and the board's async read of old open PRs has no test (hfh2). One PR into the braid branch `braid/0187-sweep-2-the-small-unowned-fixes`.

Expected size: about 100 lines in 2 source files and their tests.

## Start here

- `braid inbox show 2026-12-22-fdx1`, `2026-12-22-7o9v`, `2026-12-22-hfh2`.
- `src/board/accepted-prs.ts`: `startedBranches`, `byBranch`, `RETRY_MS`. The miss cache lives in the process, so every `braid list` or `braid view` asks GitHub once per started item without a PR (read from the code by 0190's coordinator and checked by this braid's; not measured).
- `src/board/github.ts`: `readPrStates` (no top-up), `withOpen` and `readGithubAsync` (0187/A's top-up, 8hr9).
- `test/head-branch-lookup.test.ts`, `test/github-old-open.test.ts`: 0187/A's tests.

## Change

- fdx1: look up by head branch only when the PR list came back full (500 rows), since only then can a PR have left it. In a full list, bound what is left: a miss is also remembered across CLI runs, or another bound the report gives a reason for.
- 7o9v: `readPrStates` gets the same open-PR top-up as the board's list, also only when the list came back full.
- hfh2: a test that `readGithubAsync` keeps an open PR older than the 500 newest.
- Shared: `readPrStates` (`braid list`, `view`, `edit`, `coordinate`) and `withAcceptedPrs` (the board too).

## Already decided

- Added on 2026-12-22 at the request of 0190's coordinator: fdx1 is a cost 0187/A introduced, so it is fixed before 0187's final PR.
- y0sm and 8hr9 stay fixed: 0187/A's tests keep passing unchanged, unless a fixture's list must be full to be realistic (say so in the report).

## Out of scope

- Other GitHub reads. Skills, AGENTS.md, CLAUDE.md, BRAID.md.

## Completion

- [x] A `braid list` or `braid view` with started items and a PR list that isn't full makes no head-branch lookup
  Proof: a test that counts the runner's gh calls with several started items without a PR: 0 lookups; it fails on the braid branch's code. With a full list the test shows the bound holds.
- [x] `braid list` and `braid view` show an open PR older than the 500 newest
  Proof: a test through `readPrStates` with a full list and an older open PR; it fails on the braid branch's code.
- [x] The async read's top-up is tested
  Proof: the test's name in report.md; it fails when the `withOpen` call is taken out of `readGithubAsync`.
- [x] Docs from BRAID.md `docs` that this change makes untrue are updated, or report.md says none are affected
  Proof: report.md lists each doc checked as updated or unchanged.
- [x] The worker gate from BRAID.md passes
  Proof: the gate's output in report.md's Verified section, with the test counts.
- [x] report.md written: what changed, why, validation, anything open, with the Impact, Verified and Assumed or not checked sections
  Proof: report.md in the PR.

## Plan

1. `Github.full` marks a PR list that came back full (500 rows); the head-branch lookup runs only then.
2. In a full list, a miss is remembered for 10 minutes across read commands, in `.braid/head-lookups.json`; deciding commands don't read it.
3. `readPrStates` adds the open-PR top-up when the list is full.
4. Tests for each, and for `readGithubAsync`'s top-up.
