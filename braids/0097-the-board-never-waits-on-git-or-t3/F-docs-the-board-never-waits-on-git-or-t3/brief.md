---
id: '0097/F'
title: "Docs: The board never waits on git or t3"
status: Planned
labels: ["kind:task", "tier:S"]
dependencies: ['0097/A', '0097/B', '0097/C', '0097/D', '0097/E', '0097/G', '0097/H', '0097/I', '0097/J', '0097/K', '0097/L', '0097/M', '0097/N', '0097/O', '0097/P', '0097/Q', '0097/R', '0097/S', '0097/T', '0097/U']
order: 60
---

## Goal

The docs in `BRAID.md` `docs` describe braid as 0097 left it: how the CLI and the board read T3 (signed in first, the CLI as fallback, limits and cancelling), what `braid clean <n>` asks, what the board logs about its event loop, and how the board answers while it starts.

Expected size: about 80 lines in 5 files.

## Start here

- Every strand's report.md and PR in this braid, from 0097/A.
- `docs/board.md` ("Signed in: the read over MCP", the service log), `docs/cli.md` (accept, next, start, launch, drop, status, clean), `docs/decisions.md`, `docs/roadmap.md`, README.md.

## Change

- Bring the docs from `BRAID.md` `docs` up to date as a whole: overview and README, getting started, roadmap status, the decisions record (why the CLI reads T3 over the sign-in, why the board doesn't await a first read), help text.
- `docs/board.md`, from 0097/L's review: say that `braid status <n>` looks up the PRs of the whole project, also when it shows one braid.
- `docs/board.md`, "Falling back", from 0097/O's review: a list whose rows don't add up to its total sends the board to the command line, except the settled list, which isn't checked (D0097.3).
- The one test name that calls the settled list "only shown" (`test/t3-cli-signed-read.test.ts`, 0097/O's review): drop those words; the board messages the idle coordinators in it.
- `docs/board.md` and D0097.2/D0097.3 in `docs/decisions.md`, from the PM's live check of #750: the price of the settled list that isn't checked is wider than the text says. An idle PM thread or an idle worker can be hidden too, until its next event, a gap in T3's events or a restart.
- The same check: 15 list calls is no ceiling. The number grows with the unsettled threads of all projects (above 15 from about 110 of them); correct any doc or decision that reads as if it were.
- `docs/braids-format.md`, from 0097/N's review: after the fifth refused try, when origin has moved on, a cut-off push was given up; the time-limit point still says it may arrive.
- List in report.md each doc checked as updated or unchanged.

## Already decided

- Docs only; no code change, except the one test name under Change.

## Out of scope

- Anything a strand left open: it goes to the inbox, not into docs.

## Plan

1. Read every strand's report and compare the braid's docs diff with the code; note what strands already documented.
2. Fill only the gaps in the Change list, add the two decisions (D0097.6, D0097.7), the roadmap line and the help-text words, drop the two words from the test name.
3. Type check, `braid check`, report.md, PR into the braid branch.

## Completion

- [x] Docs from BRAID.md `docs` that the braid made untrue are updated, and report.md lists each doc checked as updated or unchanged
  Proof: report.md's list, one line per doc in `docs.public` and `docs.internal`.
- [x] The worker gate from BRAID.md passes
  Proof: the gate's output in report.md's Verified section, with the test counts.
- [x] report.md written: what changed, why, validation, anything open, with the Impact, Verified and Assumed or not checked sections
  Proof: report.md in the PR.
